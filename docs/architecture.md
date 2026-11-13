# 아키텍처

## 개요
서버리스 정적 웹앱. 클라이언트(Web)에서 Firebase AI Logic Web SDK의 **hybrid inference**로
Gemini Nano(온디바이스)와 클라우드 Gemini를 직접 호출한다. 별도 백엔드(Cloud Functions)는 두지 않는다.

> 근거: Firebase 문서 [Hybrid inference – Web](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started),
> [Models](https://firebase.google.com/docs/ai-logic/models) (2026-11-13 확인)

## 기술 스택 (결정)

> MVP(1차 배포)에서는 `.txt`/PDF(스캔본 OCR 포함) 업로드, 모델명 상수, Hosting + AI Logic + App Check만 사용한다.
> Auth, Firestore, Remote Config는 MVP 이후 — 범위는 [requirements.md](requirements.md#mvp-범위-1차-배포) 참고.

| 영역 | 선택 | 비고 |
|------|------|------|
| Frontend | Vite + TypeScript + React (SPA) | |
| AI SDK | `firebase` ≥ 12.5.0 (`firebase/ai`) | hybrid inference 최소 버전 |
| Gemini 백엔드 | Gemini Developer API (`GoogleAIBackend`) | 데이터 정책 때문에 유료 티어/Agent Platform 검토 필요 |
| 클라우드 모델 | `gemini-3.8-flash` (Stable) | Remote Config로 관리 |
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
| 마스킹 | `InferenceMode.ONLY_ON_DEVICE` | Nano를 못 쓰면 예외. 원문이 클라우드로 새는 경로 차단 |
| 분석 (1차) | `InferenceMode.ONLY_IN_CLOUD` | 실패 원인을 앱에서 직접 처리 |
| 분석 (fallback) | `InferenceMode.ONLY_ON_DEVICE` | 청크 단위 간이 분석 프롬프트 사용 |

- **금지**: 마스킹에 `PREFER_ON_DEVICE`를 쓰지 않는다. Nano가 없거나 다운로드 중이면 원문을 클라우드로 보낸다.
- 분석 fallback은 SDK 자동 fallback(`PREFER_IN_CLOUD`) 대신 앱 레벨 try/catch로 구현한다.
  - 실패 원인(App Check, 할당량, 네트워크)별로 대응하고 UI에 "간이 분석"을 표시하기 위함.
  - 온디바이스는 토큰 한도가 작아 클라우드와 같은 프롬프트를 그대로 쓸 수 없음.

## 온디바이스 제약 (문서 기준)
- 데스크톱 Chrome 139 이상. 저장 공간이 충분해야 함(최초 모델 다운로드).
- `initializeDeviceModel()`은 사용자 동작(버튼 클릭 등) 안에서, 첫 프롬프트 전에 호출.
- `ONLY_ON_DEVICE`는 모델 다운로드가 끝날 때까지 대기(수 분 걸릴 수 있음).
- 입력: 텍스트, JPEG/PNG 이미지만. **PDF/오디오/비디오, 파일 URL은 미지원.**
- 이미지 입력은 Chrome flag `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` 필요.
- 최대 **9,216 토큰**, 단발(single-turn) 요청만. 채팅·도구(function calling, grounding 등) 미지원.
  단, 청크는 Web 한도가 아닌 **플랫폼 공통 예산**(아래 "플랫폼 확장" 참고)으로 자른다.
- Structured output(JSON, enum) 지원. 설정 파라미터 이름은 구현 시 SDK 문서로 확인.
- Firebase 콘솔 AI 모니터링에 온디바이스 요청은 기록되지 않음.

## 데이터 흐름

```
[브라우저]
 업로드(PDF) ─▶ pdfjs 텍스트 추출 ─▶ 조항/페이지 단위 청크 분할 (공통 예산 ≈ 3,000 토큰, 프롬프트 포함)
     │
     ▼
 1차 정규식 마스킹 (이메일, 전화, 사업자/주민번호, 금액, 날짜, 계좌)
     │
     ▼
 Gemini Nano [ONLY_ON_DEVICE] ─▶ 개체 목록(JSON) 반환 (문서 재작성 아님)
     │
     ▼
 코드로 placeholder 치환 ([PARTY_A], [AMOUNT_1] ...)
 매핑(placeholder↔원문)은 메모리에만 보관
     │
     ▼
 정규식 재검사 + 사용자 확인 화면  ── 승인 ──┐
                                              ▼
                     Cloud Gemini [ONLY_IN_CLOUD] (App Check)
                         │ 성공             │ 실패
                         ▼                  ▼
                   구조화 분석 결과     Nano [ONLY_ON_DEVICE] 청크별 간이 분석
                         └────────┬─────────┘
                                  ▼
                 placeholder 복원 후 표시 (선택: 마스킹 결과만 Firestore 저장)
```

## 소스 구조

기능(feature) 단위로 나누고, 교차 import는 `@/`(= `src/`) 별칭을 쓴다. 테스트는 `test/`에 같은 경로로 둔다.

```
src/
  app/        App.tsx(레이아웃·화면 선택), useWorkflow.ts(stage 상태 머신, 실행 취소)
  features/
    setup/    환경 검사, 모델 준비 화면
    upload/   업로드 화면, validateFile, readFile, PDF/OCR 추출, 샘플
    masking/  마스킹(mask.ts), 마스킹 진행·검토 화면
    analysis/ 분석(클라우드 → 온디바이스 폴백), 응답 파싱·검증, 진행·결과 화면
  core/       공용 타입, 플레이스홀더, 청크 분할, 라벨
  components/ 공용 UI (Callout, Rail)
  infra/      Firebase 초기화·모델, shared/ 설정 로더, 모델 파라미터,
              modelCalls(모델 호출 포트), debug/(localhost 전용 트레이스·mock)
  styles/
```

- 도메인 코드는 모델을 `infra/modelCalls`의 `generate` / `initModel`로만 호출한다. `infra/debug`가 localhost에서만 훅을 설치해 트레이스·mock을 끼우므로, 도메인은 디버그 코드를 알지 못한다.
- `features/*`는 `core`, `components`, `infra`에 의존하고 서로 직접 의존하지 않는다. 단계 간 연결은 `app/useWorkflow`가 맡는다.

## 코드 골격 (참고)

```ts
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";

const ai = getAI(app, { backend: new GoogleAIBackend() });

// 마스킹: 온디바이스 전용
const maskModel = getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE });

// 분석: 클라우드 전용 (실패 시 앱에서 maskModel 계열 온디바이스 인스턴스로 fallback)
const cloudModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
  inCloudParams: {
    model: "gemini-3.8-flash", // Remote Config 값으로 대체
    generationConfig: { responseMimeType: "application/json", responseSchema },
  },
});
```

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
   | `shared/prompts.json` | 마스킹·분석·간이 분석 프롬프트 본문 |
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
