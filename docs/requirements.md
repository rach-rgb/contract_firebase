# 요구사항

## 목표
NDA 계약서를 업로드하면 다음을 수행한다.

1. **마스킹 (온디바이스 전용)**: 온디바이스 모델로 중요한 계약 정보(당사자, 개인정보, 금액, 계좌 등)를 마스킹한다. 원문은 기기 밖으로 나가지 않는다.
   - 온디바이스 모델은 플랫폼마다 다르다: Web·Android는 Gemini Nano, iOS는 Apple Foundation Models ([architecture.md](architecture.md#플랫폼-확장-android--ios)).
2. **분석 (클라우드 우선)**: 마스킹된 계약서를 클라우드 Gemini로 분석한다(요약, 핵심 조항, 위험 조항).
3. **Fallback**: 클라우드 분석이 실패하면 온디바이스 모델로 간이 분석한다.

1차 배포는 Web이며, 이후 Android → iOS 순으로 확장할 수 있도록 설계한다.

## 사용자 시나리오
1. 사용자가 데스크톱 Chrome에서 앱을 연다. 지원 환경이 아니면 안내 후 업로드를 막는다.
2. "시작" 버튼으로 온디바이스 모델을 준비한다(최초 1회 다운로드, 진행률 표시).
3. NDA(PDF/텍스트)를 업로드한다 → 브라우저에서 텍스트를 추출한다.
4. 온디바이스 마스킹 결과를 미리보기로 보여주고, 사용자가 확인/수정한다.
5. 사용자가 승인하면 마스킹된 텍스트만 클라우드로 보내 분석한다.
6. 분석 결과를 보여줄 때 placeholder를 브라우저에서 원래 값으로 복원한다.
7. 클라우드 분석이 실패하면 "간이 분석(온디바이스)" 표시와 함께 조항별 분석 결과를 보여준다.

## 비기능 요구사항
- **원문 보호**: 원문 텍스트와 placeholder↔원문 매핑은 브라우저 메모리에만 둔다. 서버(Firestore/Storage/Gemini Cloud)로 보내지 않는다.
- **마스킹은 절대 클라우드로 fallback하지 않는다** (`ONLY_ON_DEVICE`).
- 지원 환경: 데스크톱 Chrome 148 이상(Windows/macOS/Linux/ChromeOS, 웹 페이지에서 플래그 없이 Prompt API를 쓰는 버전). 그 외 브라우저와 모바일에서는 온디바이스 마스킹이 불가능하므로 "Topics only"(Strict) 모드만 허용한다.
- **계약서 언어: 영어만** (2026-11-19 결정). 글자의 80% 이상이 라틴 문자가 아니면 업로드 단계에서 멈춘다. Chrome Prompt API의 지원 언어(en, ja, es, de, fr)에 한국어가 없어 온디바이스 마스킹 품질을 보장할 수 없고, 키워드 규칙·문서 게이트·OCR이 영어 기준이기 때문이다 ([architecture.md](architecture.md#계약서-언어)).
- App Check 필수, Auth로 사용자 식별, Security Rules로 접근 제한 (Auth·Rules는 MVP 이후).
- 실제 계약서 문서는 저장소에 커밋하지 않는다(테스트는 가상 NDA 샘플만 사용).
- **모바일 전환 대비**: 마스킹 규칙·프롬프트·스키마·토큰 예산은 플랫폼 코드 밖 공통 파일로 관리하고, 온디바이스 요청은 가장 작은 플랫폼 한도(Android 4,000 토큰)에 맞춘다.

## MVP 범위 (1차 배포)

목적: 빠른 배포. 아래 **배포 기준**을 만족하는 최소 기능만 구현한다.

### 배포 기준 (Definition of Done)
- [ ] 다른 사람이 Firebase Hosting URL(`https://<project>.web.app`)로 앱에 접속할 수 있다.- [x] Firebase AI Logic으로 Gemini Nano(온디바이스)와 클라우드 Gemini를 호출할 수 있다.
- [x] 텍스트(`.txt`/`.md`)·PDF·JPG 파일을 업로드할 수 있다.

### 포함 (In)
| # | 기능 | 구현 수준 |
|---|------|-----------|
| 1 | 호스팅 | Firebase Hosting 기본 도메인(`*.web.app`)에 수동 배포(`firebase deploy --only hosting`) |
| 2 | 프론트엔드 | Vite + TypeScript + React, 단일 페이지 |
| 3 | AI Logic 프로비저닝 | `init ailogic`, Gemini Developer API 백엔드 |
| 4 | App Check | reCAPTCHA Enterprise. 공개 URL이므로 MVP에서도 **필수** |
| 5 | 환경 확인 | 첫 화면에서 `LanguageModel.availability()`로 기기 상태를 3단계(`available` / `downloadable` / `unavailable`)로 진단. `unavailable`이면 원인(모바일, Chrome 아님, API 없음, 하드웨어·저장공간 부족)과 해결 방법을 표시하고 Strict 모드(SCR 전용)로 계속 진행하거나 다시 확인할 수 있음. 기기 모델은 선택 사항이며 UA 문자열로 차단하지 않음 |
| 6 | 모델 준비 | "시작" 버튼 → `initializeDeviceModel()` + 다운로드 진행률 표시 |
| 7 | 업로드 | `.txt`/`.md`(UTF-8, 최대 50KB), `.jpg`/`.jpeg`(최대 10MB·25메가픽셀, Tesseract.js OCR) 또는 `.pdf`(최대 10MB·30쪽·추출 텍스트 10만 자). 브라우저에서만 읽음. PDF는 `pdfjs-dist`로 텍스트 층을 추출하고, 텍스트가 거의 없는 쪽(스캔본)은 캔버스로 렌더링해 Tesseract.js로 OCR(영어). OCR 엔진·언어 데이터는 `public/ocr`에서 자체 호스팅(CDN 미사용). 한도는 `shared/budgets.json` |
| 8 | 청크 분할 | 빈 줄(문단) 기준으로 나누고, 플랫폼 공통 예산(프롬프트 포함 약 3,000 토큰 이하)을 지킴 |
| 9 | 마스킹 | 규칙 1차(이메일, 전화번호, 숫자형 ID, 금액, 날짜, 주소, 라벨 뒤 사람 이름, 프로젝트 코드명) + Nano `ONLY_ON_DEVICE` 개체 추출(청크당 1회 재시도) + 별칭 전파 → 코드로 placeholder 치환. 정규식·개체 유형·프롬프트는 `shared/` 공통 파일에서 읽음 |
| 10 | 확인 | 마스킹 결과 미리보기 + Marker/Eraser 수동 편집 + "분석 요청"/"취소" 버튼 (시안: [design/proposals/b2-casefile-marker.html](design/proposals/b2-casefile-marker.html)) |
| 11 | 분석 | `VITE_CLOUD_MODEL` (기본 `gemini-3.5-flash-lite`, 1차 호출 429·타임아웃 시 `gemini-4-hydrogen` 1회 대체) `ONLY_IN_CLOUD`. 조항별 SCR을 입력으로 도구 호출(`get_clause`, `ask_device`) 후 `submit_review`로 구조화 결과 반환 ([analysis-process.md](analysis-process.md)) |
| 12 | Fallback | 클라우드 호출 실패 시 SCR만으로 Nano Strict 리뷰(`ONLY_ON_DEVICE`), 그것도 어려우면 SCR 기반 로컬 결과 → 결과 화면에 사유 표시 |
| 13 | 결과 표시 | placeholder를 메모리 매핑으로 원래 값으로 복원해 표시 |

### 제외 (Out) — MVP 이후
- JPG 외 이미지 형식(PNG 등), 영어 외 OCR 언어
- Firebase Auth, Firestore 저장(새로고침하면 결과 사라짐), Security Rules
- Remote Config (MVP는 모델명을 환경 변수로 둠)
- 커스텀 도메인, CI/CD·Preview channel 자동 배포, 모바일/타 브라우저 대응
- NDA·Service agreement(MSA) 외 계약 유형 (`shared/contract-types.json`)

> 마스킹 수동 편집, 계약 유형 선택(NDA/MSA), 자동화 테스트(Vitest, `eval/`)는 MVP 이후 구현되어 범위에 포함됐다.

### MVP 위험 / 전제
- **접속 가능 ≠ 사용 가능**: URL은 누구나 열 수 있지만, 온디바이스 마스킹은 온디바이스 AI를 지원하는 데스크톱 Chrome 148 이상에서만 동작한다. 데모 대상자에게 미리 안내한다.
- Auth가 없으므로 할당량 보호는 App Check에만 의존한다. Gemini Developer API 사용량 한도를 콘솔에서 확인한다.
- Spark 플랜 고정이라 서버 측 접근 검증이 불가능하다. 협업자/심사위원 공유 방식과 토큰 소모 방어는 [operations.md](operations.md)를 따른다.
- 한국어 계약서는 지원하지 않는다(영어만, 위 비기능 요구사항).

## 미결 / 검증 필요
- [x] 한국어 NDA에 대한 Gemini Nano 개체 인식 정확도 → Chrome Prompt API 지원 언어에 한국어가 없어 **영어만 지원**으로 결정 (2026-11-19)
- [x] 스캔본 PDF: Tesseract.js(영어)로 결정, Nano 이미지/PDF 입력은 쓰지 않음(모든 입력은 텍스트로 정규화한 뒤 마스킹). JPG도 같은 OCR 경로를 쓴다. 한국어 OCR과 정확도는 실제 스캔 NDA로 실측 필요
- [ ] Gemini Developer API 유료 티어(Blaze) / Agent Platform 백엔드 선택 (심사 기간 무료 티어 일일 한도 초과 대응 및 입력 데이터 사용 정책 확인 — `ai.dev/rate-limit` 기준)
- [ ] 분석 결과를 Firestore에 저장할지 여부
- [x] 공통 골든 테스트 세트(`shared/golden/ndas.json`: 가상 영문 NDA 10건 + 한국어 NDA 10건 + 기대 개체 목록) 작성 → 정규식·복원·Gatekeeper 단위 검증(`test/core/golden.test.ts`), 온디바이스 Nano는 Chrome에서 실측 필요
- [ ] iOS(Apple Foundation Models)의 한국어 지원 여부와 structured output 문서 공개 여부
- [ ] Android 지원 기기 목록 확인 (ML Kit Prompt API / AICore)
