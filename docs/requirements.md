# 요구사항

## 목표
NDA 계약서를 업로드하면 다음을 수행한다.

1. **마스킹 (온디바이스 전용)**: Gemini Nano로 중요한 계약 정보(당사자, 개인정보, 금액, 계좌 등)를 마스킹한다. 원문은 기기 밖으로 나가지 않는다.
2. **분석 (클라우드 우선)**: 마스킹된 계약서를 클라우드 Gemini로 분석한다(요약, 핵심 조항, 위험 조항).
3. **Fallback**: 클라우드 분석이 실패하면 온디바이스(Gemini Nano)로 간이 분석한다.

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
- 지원 환경: 데스크톱 Chrome 139 이상(Windows/macOS/Linux/ChromeOS). 그 외 브라우저와 모바일에서는 마스킹이 불가능하므로 기능을 막는다.
- App Check 필수, Auth로 사용자 식별, Security Rules로 접근 제한 (Auth·Rules는 MVP 이후).
- 실제 계약서 문서는 저장소에 커밋하지 않는다(테스트는 가상 NDA 샘플만 사용).

## MVP 범위 (1차 배포)

목적: 빠른 배포. 아래 **배포 기준**을 만족하는 최소 기능만 구현한다.

### 배포 기준 (Definition of Done)
- [ ] 다른 사람이 Firebase Hosting URL(`https://<project>.web.app`)로 앱에 접속할 수 있다.
- [ ] Firebase AI Logic으로 Gemini Nano(온디바이스)와 Gemini Flash(클라우드)를 호출할 수 있다.
- [ ] 텍스트 파일(`.txt`)을 업로드할 수 있다.

### 포함 (In)
| # | 기능 | 구현 수준 |
|---|------|-----------|
| 1 | 호스팅 | Firebase Hosting 기본 도메인(`*.web.app`)에 수동 배포(`firebase deploy --only hosting`) |
| 2 | 프론트엔드 | Vite + TypeScript + React, 단일 페이지 |
| 3 | AI Logic 프로비저닝 | `init ailogic`, Gemini Developer API 백엔드 |
| 4 | App Check | reCAPTCHA Enterprise. 공개 URL이므로 MVP에서도 **필수** |
| 5 | 환경 확인 | 온디바이스 모델 사용 가능 여부 확인 → 불가하면 안내 문구와 함께 업로드 비활성화 |
| 6 | 모델 준비 | "시작" 버튼 → `initializeDeviceModel()` + 다운로드 진행률 표시 |
| 7 | 업로드 | `.txt`만(UTF-8), 최대 50KB. `FileReader`로 브라우저에서만 읽음 |
| 8 | 청크 분할 | 빈 줄(문단) 기준으로 나눠 청크당 9,216 토큰 한도 이내로 유지 |
| 9 | 마스킹 | 정규식 1차(이메일, 전화번호, 숫자형 ID) + Nano `ONLY_ON_DEVICE` 개체 추출 → 코드로 placeholder 치환 |
| 10 | 확인 | 마스킹 결과 미리보기 + "분석 요청"/"취소" 버튼 (수동 편집은 제외) |
| 11 | 분석 | `gemini-3.8-flash` `ONLY_IN_CLOUD`, structured output(`summary`, `risks[]`) |
| 12 | Fallback | 클라우드 호출 실패 시 Nano `ONLY_ON_DEVICE`로 청크별 요약/위험 → "간이 분석" 배지 표시 |
| 13 | 결과 표시 | placeholder를 메모리 매핑으로 원래 값으로 복원해 표시 |

### 제외 (Out) — MVP 이후
- PDF/이미지/스캔본 업로드, OCR
- Firebase Auth, Firestore 저장(새로고침하면 결과 사라짐), Security Rules
- Remote Config (MVP는 모델명을 상수로 둠)
- 마스킹 결과 수동 편집, `keyTerms`/`contractType` 등 상세 분석 항목
- 커스텀 도메인, CI/CD·Preview channel 자동 배포, 모바일/타 브라우저 대응
- 자동화 테스트 (MVP는 가상 NDA 샘플로 수동 검증)

### MVP 위험 / 전제
- **접속 가능 ≠ 사용 가능**: URL은 누구나 열 수 있지만, 마스킹·분석은 온디바이스 AI를 지원하는 데스크톱 Chrome 139 이상에서만 동작한다. 데모 대상자에게 미리 안내한다.
- Auth가 없으므로 할당량 보호는 App Check에만 의존한다. Gemini Developer API 사용량 한도를 콘솔에서 확인한다.
- 한국어 마스킹 정확도는 MVP에서 실측한다(아래 미결 항목).

## 미결 / 검증 필요
- [ ] 한국어 NDA에 대한 Gemini Nano 개체 인식 정확도 (Chrome Prompt API의 공식 지원 언어 확인)
- [ ] 스캔본 PDF 지원 여부 및 방식 (Tesseract.js vs Nano 이미지 입력)
- [ ] Gemini Developer API 유료 티어 / Agent Platform 백엔드 선택 (입력 데이터 사용 정책)
- [ ] 분석 결과를 Firestore에 저장할지 여부
