# 아키텍처

## 개요
서버리스 정적 웹앱. 클라이언트(Web)에서 Firebase AI Logic Web SDK의 **hybrid inference**로
Gemini Nano(온디바이스)와 클라우드 Gemini를 직접 호출한다. 별도 백엔드(Cloud Functions)는 두지 않는다.

> 근거: Firebase 문서 [Hybrid inference – Web](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started),
> [Models](https://firebase.google.com/docs/ai-logic/models) (2026-11-13 확인)

## 기술 스택 (결정)

> MVP(1차 배포)에서는 `.txt`/`.md`/PDF/JPG(스캔·사진은 OCR) 업로드, 모델명 상수, Hosting + AI Logic + App Check만 사용한다.
> Auth, Firestore, Remote Config는 MVP 이후 — 범위는 [requirements.md](requirements.md#mvp-범위-1차-배포) 참고.

| 영역 | 선택 | 비고 |
|------|------|------|
| Frontend | Vite + TypeScript + React (SPA) | |
| AI SDK | `firebase` ≥ 12.5.0 (`firebase/ai`) | hybrid inference 최소 버전 |
| Gemini 백엔드 | Gemini Developer API (`GoogleAIBackend`) | 데이터 정책 때문에 유료 티어/Agent Platform 검토 필요 |
| 클라우드 모델 | `gemini-3.5-flash-lite` (기본) / `gemini-4-hydrogen` (429·타임아웃 시 1회 대체) | `VITE_CLOUD_MODEL` / `VITE_CLOUD_FALLBACK_MODEL` 환경 변수(이후 Remote Config 전환) |
| 온디바이스 모델 | Gemini Nano (Chrome 내장 Prompt API) | |
| 문서 처리 | `pdfjs-dist` (텍스트 추출), `tesseract.js` (스캔 쪽 OCR, `public/ocr` 자체 호스팅·`npm run ocr:assets`로 복사) | 온디바이스는 PDF 입력 미지원 |
| 보안 | App Check (reCAPTCHA Enterprise), Firebase Auth | |
| 저장 (선택) | Firestore — 마스킹된 분석 결과만 | [data-model.md](data-model.md) |
| 설정 | Remote Config — 모델명 | |
| 배포 | Firebase Hosting | |
| Cloud Storage | 사용하지 않음 | 클라우드로 보내는 것은 마스킹된 텍스트뿐이라 20MB 인라인 한도 문제 없음 |

## 모델 인스턴스와 Inference Mode

| 용도 | Mode | 이유 |
|------|------|------|
| 마스킹 (`maskModel`) | `InferenceMode.ONLY_ON_DEVICE` | Nano를 못 쓰면 예외. 원문이 클라우드로 새는 경로 차단 |
| 조항 분류 / 로컬 검증 (`classifyModel`, `askDeviceModel`) | `InferenceMode.ONLY_ON_DEVICE` | 조항별 SCR 생성 및 `ask_device` O/X 응답 (structured output, 단발) |
| 하이브리드 에이전트 — Standard (`createAgentModel`) | `InferenceMode.ONLY_IN_CLOUD` | `tools` + `thinkingLevel` 기반 멀티턴 추론 루프 (온디바이스는 function calling 미지원) |
| 하이브리드 에이전트 — Strict (`createAgentModel`, `createStrictOnDeviceModel`) | `ONLY_IN_CLOUD` (확인 필요 조항이 있어 `ask_device` 멀티턴 사용 시 또는 예산 초과·Nano 미지원) / `InferenceMode.PREFER_IN_CLOUD` (확인 필요 조항 없음 + 예산 내 단발) / `ONLY_ON_DEVICE` (클라우드 실패·타임아웃 대체) | 계약서 원문 0바이트 전송(SCR enum + 필요 시 `ask_device`의 `YES`/`NO`/`UNCLEAR` 응답만 클라우드로 이동). 확인 필요 조항(`HIGH` 위험 또는 `LOW`·`UNKNOWN` 확신도)이 있으면 `ask_device` 멀티턴으로 검증하고, 클라우드 실패 시 초기 SCR 텍스트만 Nano(`maxItems: 3`)에 넘겨 직접 리뷰 |

- **금지**: 마스킹 및 분류에 `PREFER_ON_DEVICE`를 쓰지 않는다. Nano가 없거나 다운로드 중이면 원문을 클라우드로 보낸다.
- **금지**: 정규식만으로 마스킹한 텍스트는 외부로 보내지 않는다. Nano가 없으면 **Strict 모드(SCR만 전송)**를 강제하거나, 사용자가 마커 편집 UI로 직접 확인한 조항만 허용한다.
- 클라우드 에이전트가 실패하거나 미지원 환경일 때는 온디바이스 1차 결과(Nano 분류 또는 로컬 정적 규칙)를 그대로 유지해 화면에 표시한다.

## 하이브리드 에이전트 및 전송 등급 (SCR + Gatekeeper)

- **전송 등급**:
  - **Strict**: SCR(조항 유형/이슈 enum, 심각도)만 전송하며 계약서 본문은 0바이트 유출 (`get_clause` 도구 제외). 단, 온디바이스 모델이 준비되어 있고 확인 필요 조항(`HIGH` 위험 / `LOW`·`UNKNOWN` 확신도)이 있으면 `ask_device` 도구로 질문당 `YES | NO | UNCLEAR` 한 값만 클라우드에 전달해 검증한다. Nano 미지원 시 기본 강제.
  - **Standard (기본값)**: SCR 전송 후, 에이전트가 요청한 조항만 Gatekeeper 검사·재마스킹을 거쳐 마스킹된 원문으로 반환.
- **에이전트 구성**: 사용자 관점 한 줄과 issueCode별 정의(Pack의 `issueDescriptions`)를 `systemInstruction`에 고정한 클라우드 플래너 + 기기 도구 2종(`get_clause`, `ask_device`) + 종료 도구(`submit_review`). 플레이북 대응 문구(각 Pack의 `playbook.json`)는 클라우드에 보내지 않고 결과에 로컬에서만 붙인다. 모델이 대응 문구를 "이슈"로 베끼는 문제(2026-11-15 lite 모델에서 확인)를 막기 위해서다.
- **결과 검증 (`src/features/analysis/verify.ts`)**: 판정은 코드가 하고 모델은 추가만 한다.
  - 없는 clauseId·issueCode, 중복은 버린다.
  - 조항의 로컬 SCR과 다른 이슈는 그 조항을 실제로 확인한 경우(Receipt에 `get_clause` 전송 또는 `ask_device` 기록)에만, 그리고 조항 유형에 맞을 때(`issuesByClauseType`)만 인정한다. Strict 모드에서도 `ask_device`로 확인한 조항은 그 근거로 이슈 추가가 인정되며, 확인하지 않은 조항의 다른 이슈는 버려진다.
  - 같은 이슈의 심각도는 로컬 SCR보다 낮아질 수 없고, 모델이 빠뜨린 로컬 판정(인젝션 포함)은 다시 넣는다.
  - 조항 이름은 모델의 `clauseRef`가 아니라 로컬 제목을 쓴다. 모델 `issue`가 플레이북 문구와 거의 같으면 issueCode 정의 문장으로 바꾼다.
  - 바뀐 내용은 Receipt `verifier` 단계와 결과 화면 한 줄로 보여준다.
- **에이전트 도구 (`shared/tools.json`)**:
  - `get_clause(clauseId, reason)` *(로컬 함수 + Gatekeeper)*: 인젝션 플래그/Strict/바이트 상한/Canary/고유명사 검사 및 재마스킹 후 마스킹된 조항 1개 반환.
  - `ask_device(clauseId, checkId)` *(전용 온디바이스 모델 호출)*: 정해진 enum 항목(`checkId`)에 대해 `YES | NO | UNCLEAR`로만 응답 (호출 상한 3~4회 적용, 미지원 시 선언 제외).
  - `submit_review(...)` *(로컬 함수)*: 최종 구조화 결과(`evidence` 포함)를 인자로 받아 에이전트 루프 종료. `evidence`는 로컬 `Receipt`의 실제 실행 기록과 대조해 검증되지 않으면 `"SCR"`로 강등.
- **에이전트 설정**:
  - `generateContent` 요청 단위 `toolConfig`를 사용해 **최대 2회 호출**로 제한.
  - SCR에 `HIGH` 위험 또는 `LOW`·`UNKNOWN` 확신도 조항이 있고 사용 가능한 기기 도구가 있으면, 1번째 호출의 `allowedFunctionNames`를 `["ask_device", "get_clause"]`(지원 범위 내)로 제한해 검증 턴을 보장하고 2번째 호출은 `["submit_review"]`만 허용.
  - `toolConfig.functionCallingConfig.mode = "ANY"`로 자유 서술을 차단.
  - `thinkingConfig.thinkingLevel` 사용 (`includeThoughts: false`, `thinkingBudget`은 Gemini 4에서 400 오류가 나므로 사용하지 않음).
  - `agentModel`에는 `responseMimeType`/`responseJsonSchema`를 두지 않고 `submit_review` 인자 스키마로 출력을 강제.
  - 병렬 호출 시 `FunctionCall.id`가 `GoogleAIBackend`에서 `undefined`이므로 요청 순서와 `name`으로 응답을 매칭.

## 데이터 흐름

```
[브라우저 (온디바이스)]
 업로드(txt/PDF) ─▶ 텍스트 추출 ─▶ 인젝션 탐지(업로드 원문, 조항 단위) ─▶ 보이지 않는 문자 정리 ─▶ NDA 문서 게이트 ─▶ 원문 1회 조항 분할 (Clause[])
     │
     ▼
 1차 정규식 마스킹 (이메일, 전화, 계좌, 금액 등) + 원문 조항 맵(`rawClauses`)에 Canary tripwire 부착
     │
     ▼
 Gemini Nano [ONLY_ON_DEVICE] (미지원 시 Strict 강제, 로컬 키워드 규칙 사용)
     ├─▶ 민감 개체 마스킹 + 사용자 Marker 편집 반영 (`masked.map` 기준 조항 정렬)
     ├─▶ 긴 조항 나누기 (`splitLongClauses`): 3,000바이트를 넘는 조항을 줄바꿈·문장 끝에서 part로 나눈다. 마스킹 원문 안에서는 자르지 않는다(조항별 `applyMaskMap`이 반쪽 값을 못 가리므로). 분석 직전 최종 마스크로 다시 나누고, 결과가 다르면 Nano 분류 대신 키워드 SCR을 쓴다
     ├─▶ 빠진 보호 조항 검사 (`missingProtections.ts`, 코드만): 반환·파기 의무, 표준 예외, 강제 공개 시 통지가 계약서 어디에도 없으면 clauseId `DOC`(clauseType `DOCUMENT`) 행으로 SCR에 추가. 영어 계약서만. 조항 수에는 세지 않고, 클라우드는 enum만 받으며 새 문서 단위 발견을 추가할 수 없다(Verifier)
     └─▶ SCR 생성: 발견 사항마다 1행(한 조항에 위험이 여럿이면 같은 clauseId로 여러 행), 키워드 1차 + 확신도 UNKNOWN 조항 백그라운드 Nano 분류, 마스킹된 헤딩 사용
     │
     ▼ (첫 요청: SCR + 관점만 전송, systemInstruction = 관점 + issueCode 정의. 16,384바이트를 넘으면 발견 없는 조항은 clauseId·clauseType만 보냄)
[클라우드 Gemini 에이전트: ONLY_IN_CLOUD + generateContent(최대 2턴) + tools + thinkingLevel]
     │  1턴 functionCall (불확실성 있으면 ask_device / get_clause 강제)
     ▼
[브라우저 Gatekeeper] (인젝션 조항 거부, 민감값/고유명사 재마스킹, Canary 0 확인, Receipt 기록)
     │  2턴 functionCall (submit_review 강제, timeout/503 시 SCR 로컬 결과 폴백)
     ▼
 결과 검증(verify.ts: 추가만 허용, 심각도 하한, 로컬 판정 복원, evidence 검증) + placeholder 실명 복원 + Privacy Receipt 출력 + .md 리포트 다운로드
```

### 프롬프트 인젝션 대응

- **탐지 (모델 호출 전)**: `src/core/recognize/flags.ts`가 `shared/injection-patterns.json` 규칙으로 조항마다 검사한다. 규칙은 지시 문구, 역할 토큰(`<|im_start|>`, `[INST]`, `### System:`), 도구 이름, 결과 위조(`"risks": []`), 보안 우회 문구를 다룬다. 검사 전에 보이지 않는 문자를 지우고 NFKC 정규화를 하므로 `ig​nore`나 전각 문자도 잡힌다. 유니코드 태그 문자(U+E0000~E007F)는 그 자체로 탐지 대상(`hidden-text`)이다.
- **현재 정책**: 탐지되면 분석을 중단하고, 해당 조항 제목("section “4. Review Notes”")으로 위치를 알린다. 제목 자체가 지시 문구이면 "part N"으로 대신한다.
- **정리 (`src/core/recognize/invisible.ts`)**: 탐지를 통과한 텍스트는 zero-width, soft hyphen, BOM, 방향 제어 문자를 지우고 태그 문자를 ASCII로 드러낸 뒤 NDA 게이트·마스킹·Gatekeeper로 넘긴다. 숨은 문자가 실명 재마스킹이나 정규식을 우회하지 못하게 하기 위해서다.
- **한계**: 규칙 기반 탐지는 알려진 문구만 잡는다(돌려 말하기, 다른 언어, 형태가 비슷한 다른 문자는 통과). 실제 방어는 구조(Strict는 본문 미전송, Gatekeeper, 결과 검증)에 둔다.

## 코드 골격 (참고)

```ts
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";

const ai = getAI(app, { backend: new GoogleAIBackend() });

// 마스킹 & 기기 질의: 온디바이스 전용
const maskModel = getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE });
const askDeviceModel = getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE });

// 에이전트: 클라우드 전용 (실패/시간 초과 시 로컬 SCR 결과로 fallback)
const agentModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
  inCloudParams: {
    model: "gemini-3.5-flash-lite", // VITE_CLOUD_MODEL (이후 Remote Config 값으로 대체)
    systemInstruction: "규칙 + 관점 한 줄 + issueCode 정의",
  },
});
```

## 계약 유형 확장 구조 (Contract Packs)

계약 유형과 무관한 공통 엔진(마스킹, 인젝션 탐지, Gatekeeper, 에이전트 루프, Verifier)과 계약 유형별 도메인 지식(`shared/packs/<id>/`)을 분리한다.

```text
shared/
  budgets.json             # 공통 토큰·업로드 예산
  contract-types.json      # 활성 계약 유형 목록 (nda, msa 등)
  injection-patterns.json  # 공통 프롬프트 인젝션 탐지 규칙
  masking-rules.json       # 공통 정규식 마스킹 규칙
  tools.json               # 에이전트 도구 선언 템플릿 (ask_device.checkId enum은 Pack에서 주입)
  schemas/                 # 응답 스키마 템플릿 (classify enum은 Pack에서 주입)
  packs/
    nda/
      pack.json            # clauseTypes, clauseTypeDescriptions, issueCodes, issueDescriptions, issuesByClauseType, checkIds, checkDescriptions, perspectiveLines, gateError
      prompts.json         # agent, agentStrict, classify, askDevice
      playbook.json        # 관점별(DISCLOSING / RECEIVING / MUTUAL) 권고 문구
    msa/
      pack.json            # MSA(용역·서비스 계약) 조항 유형·이슈·체크 정의 (SLA, LIABILITY_CAP, IP_OWNERSHIP, PAYMENT, TERMINATION 등)
      prompts.json
      playbook.json
```

- `getContractPack(contractType)`(`src/core/packs.ts`)이 선택된 계약 유형(`"nda"` 기본값, `"msa"` 등)의 Pack을 반환한다.
- 문서 게이트(`assessContractDocument`), 키워드 SCR(`classifyClauseByKeywords`, `buildKeywordScr`), 빠진 보호 조항 검사(`missingProtections`), 온디바이스 재분류(`classifyLowConfidenceClauses`), 하이브리드 에이전트(`runHybridAgent`), 결과 검증기(`verifyReview`)가 모두 `contractType`에 맞는 Pack으로 동작한다.
- `classify.json`의 `clauseType`·`issueCode`와 `tools.json`의 `ask_device.checkId`는 enum을 직접 선언하지 않고(`classify.json`은 `type: string`만), `modelParams.ts`에서 해당 Pack의 목록으로 enum을 주입한다.
- 계약 유형과 무관한 공통 값(severity·confidence·관점, `NONE`/`DOCUMENT`/인젝션 이슈 같은 sentinel)과 타입은 `src/core/enums.ts`에 한 번만 정의한다. JSON 스키마의 enum은 같은 값을 적어야 하며 `test/core/enums.test.ts`가 일치를 검사한다.
- 확신도: `LOW`는 판단했지만 확신이 낮음, `UNKNOWN`은 판단하지 못함(규칙에 안 걸렸고 모델도 안 봤거나, 모델이 결정하지 못함)을 뜻한다. 키워드 SCR은 규칙에 안 걸린 조항을 `UNKNOWN`으로 만들고, Nano 재분류는 `UNKNOWN` 조항만 보낸다(이미 모델이 본 `LOW` 조항은 다시 보내지 않는다). 둘 다 `needsClauseVerification` 대상이다.
- 온디바이스 분류 프롬프트(`buildClassifyPrompt`)에는 Pack의 `clauseTypeDescriptions`(clauseType별 정의)가 포함된다. 온디바이스 입력 예산 안에 들도록 정의는 한 줄로 짧게 유지한다.

## 플랫폼 확장 (Android / iOS)

1차는 Web. 이후 **Android → iOS** 순으로 확장한다. 서버가 없으므로 Firebase 프로젝트·AI Logic·클라우드 모델은 그대로
공유하고, 각 플랫폼 앱(Kotlin / Swift 네이티브)을 새로 만든다. Flutter는 하이브리드 문서에 없고 React Native는
AI Logic 공식 지원 대상이 아니므로, 온디바이스 마스킹을 위해 네이티브로 구현한다.

> 근거: [Hybrid – Android](https://firebase.google.com/docs/ai-logic/hybrid/android/get-started),
> [Hybrid – iOS](https://firebase.google.com/docs/ai-logic/hybrid/ios/get-started) (2026-11-13 확인)

### 플랫폼별 온디바이스 비교

| 항목 | Web | Android | iOS |
|------|-----|---------|-----|
| 온디바이스 모델 | Gemini Nano (Chrome) | Gemini Nano (ML Kit Prompt API + AICore) | **Apple Foundation Models** |
| 상태 | 표기 없음 | Experimental (Prompt API beta) | Experimental |
| SDK | `firebase` ≥ 12.5.0 | `firebase-ai` + `firebase-ai-ondevice` (BoM 미포함), minSdk 26 | `FirebaseAILogic` ≥ 12.13.0 (SPM만) |
| 입력 한도 | 9,216 토큰 | **4,000 토큰**, 출력 256 토큰 이하 권장 | **4,096 토큰** |
| Structured output | 지원 | 지원 | 지원(문서 "coming soon") |
| 모델 다운로드 | `initializeDeviceModel()` (사용자 동작 안에서) | `FirebaseAIOnDevice.download()` — 앱이 직접 | OS가 관리. 앱은 Apple Intelligence 활성화를 안내만 가능 |
| 지원 기기 | 데스크톱 Chrome 139+ | 특정 기기만 | Apple Intelligence 지원·활성 기기 |
| 한국어 | 확인 필요 | 영어·한국어 검증됨 | 문서에 없음 |
| 모드 지정 | `InferenceMode` | `InferenceMode` (Web과 동일) | `HybridModel` primary/secondary |
| 기타 | — | 포그라운드에서만 실행, 앱별 할당량 초과 시 `BUSY`(backoff 재시도) | 포그라운드에서만 실행 |
| App Check | reCAPTCHA Enterprise | Play Integrity | App Attest |

### 플랫폼 공통 설계 규칙
1. **요구사항은 "온디바이스 모델" 기준**으로 쓴다. Gemini Nano는 Web·Android 구현 세부사항이다.
2. **온디바이스 토큰 예산**: 입력은 프롬프트 포함 약 **3,000 토큰 이하**, 출력은 **256 토큰 이하**를 목표로 한다
   (가장 작은 한도인 Android 4,000 / 출력 256 권장 기준). 플랫폼별 실제 한도는 설정값으로 둔다.
3. **온디바이스 준비 상태를 공통 단계로 추상화**: `UNAVAILABLE` → `DOWNLOADABLE` → `DOWNLOADING` → `AVAILABLE`.
   - Web: `initializeDeviceModel()` / Android: `checkStatus()` + `download()` / iOS: 가용성 확인 후 Apple Intelligence 활성화 안내
4. **마스킹 출력은 개체 목록만** 받고 치환은 코드가 한다. 개체가 많아 출력 예산을 넘으면 청크를 더 잘게 나눈다.
5. **공통 파일(`shared/`)** — 플랫폼 코드가 읽는 단일 원본:

   | 파일 | 내용 |
   |------|------|
   | `shared/masking-rules.json` | 1차 정규식, 개체 유형 enum, placeholder 규칙 |
   | `shared/prompts.json` | 마스킹 프롬프트 본문 (분석·분류·기기 질의 프롬프트는 각 Pack의 `prompts.json`) |
   | `shared/schemas/*.json` | 구조화 출력 JSON schema ([prompts.md](prompts.md)) |
   | `shared/budgets.json` | 플랫폼별 온디바이스 입력/출력 토큰 한도와 공통 예산 |
   | `shared/golden/` | 가상 NDA + 기대 개체 목록 (플랫폼별 마스킹 정확도 측정용) |

   모델명은 공통 파일이 아니라 **Remote Config**로 관리한다(배포 없이 교체). MVP(Web)에서는 상수로 시작한다.
6. 클라우드 실패 시 fallback은 플랫폼 공통으로 **앱 레벨**에서 처리한다(SDK 자동 fallback 미사용).

### 재사용 범위
- 재사용: Firebase 프로젝트, AI Logic 프로비저닝, 클라우드 모델과 분석 스키마, `shared/` 파일, 데이터 보관 원칙.
- 재작성: UI, 파일 입력, 온디바이스 준비 UX, App Check 공급자 설정, 청크 분할·치환 로직(공통 규칙을 각 언어로 구현).

## 사전 작업
- `firebase.json`이 있는 디렉터리에서 `npx -y firebase-tools@latest init ailogic` (프로비저닝 필수)
- Web 앱 등록, App Check(reCAPTCHA Enterprise) 설정, 개발용 debug token은 `.env`로만 주입

## 문서 판별 & 조항 구조 보기
- **3단계 NDA 판별 (`assessNdaDocument`)**: 업로드 직후 모델 호출 0회로 `pass` / `ambiguous`("Analyze anyway" 허용, 임시 원문 ref는 `leave`/`reset` 시 즉시 폐기) / `block`을 판별한다.
- **Clauses reviewed (`ClauseTable.tsx`)**: `scrClauses`를 쿠키(`history`)에 저장하지 않고 메모리 state로만 유지하여 분석한 조항별 주제·발견 사항·위험도를 표시한다. (쿠키 기록 조회 화면에는 SCR이 저장되지 않으므로 표가 표시되지 않는다.)
- **Status 열 (`clauseStatus.ts`)**: 분석이 진행 중(`cloudPending`)일 때 `ClauseTable`을 펼치고 조항별 `Status`(Reviewed / Reviewing now / Waiting)를 보여준다. 처리 엔진(규칙·on-device·cloud)과 무관하게 분석 여부만 본다. 규칙 또는 on-device 모델이 이미 판정했거나(confidence가 `UNKNOWN`이 아님), 인젝션 플래그가 있거나, 에이전트 도구 호출(`get_clause`/`ask_device`)이 끝난 조항은 Reviewed, 아직 판정되지 않은 조항 중 문서 순서상 첫 번째는 Reviewing now, 나머지는 Waiting이다. cloud는 전체 조항을 한 요청으로 검토하므로 Reviewing now는 측정된 위치가 아니라 대기열의 맨 앞을 뜻한다. 분석이 끝나면 열을 숨긴다.
