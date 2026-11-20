# Android 네이티브 앱 설계

Web MVP와 같은 저장소의 `android/`에 Kotlin 네이티브 앱을 둔다. Firebase 프로젝트·AI Logic·클라우드 모델·`shared/`는
그대로 공유하고, UI·파일 입력·온디바이스 준비 UX·App Check·청크/치환 로직만 새로 쓴다
([architecture.md](architecture.md#플랫폼-확장-android--ios)의 재사용 범위).

> 근거: [Hybrid – Android](https://firebase.google.com/docs/ai-logic/hybrid/android/get-started) (Experimental,
> ML Kit Prompt API + AICore). SDK 버전·API 이름은 M1 착수 시 문서로 다시 확인한다.

## 결정 사항

| 항목 | 결정 | 이유 |
|------|------|------|
| 위치 | 같은 저장소 `android/` (독립 Gradle 빌드) | `shared/`를 빌드 시 바로 읽는다. Web과 PR 단위로 함께 변경 |
| 브랜치 | `feat/android-client` (main에서 분기) | |
| 언어/UI | Kotlin + Jetpack Compose (Material 3) | AI Logic 공식 지원. Flutter·RN은 하이브리드 미지원 |
| 상태 관리 | `ViewModel` + `StateFlow` + 단일 reducer | Web `workflowReducer.ts`의 단계 전이를 그대로 옮긴다 |
| DI | 없음 (`AppContainer` 수동 구성) | 화면 수가 적다. 얕은 추상화 금지 규칙 |
| 모듈 | `:app` (Android) + `:core` (순수 Kotlin/JVM) | 마스킹·Gatekeeper·Verifier·SCR을 JVM 테스트로 `shared/golden`에 대해 빠르게 검증 |
| applicationId | `com.contractcheck.android` (debug는 `.debug` 접미사) | **첫 Play 업로드 후 변경 불가** — 업로드 전 확정 |
| minSdk / target | minSdk 26 / compile·target 35 | `firebase-ai-ondevice` 최소 26. 온디바이스는 AICore 지원 기기만 |
| AI SDK | `firebase-ai` (BoM) + `firebase-ai-ondevice` (BoM 미포함, 별도 버전) | |
| App Check | debug 빌드: Debug provider / release: **Play Integrity** | Web의 reCAPTCHA Enterprise 대응 |
| 모델명 | MVP: `gradle.properties` → `BuildConfig` / 이후 Remote Config | Web의 `VITE_CLOUD_MODEL` 대응 |
| Firebase 설정 | `android/app/google-services.json` (git 제외, CI는 Secret) | Web의 `.env` 대응 |
| 산출물 | 개발: **debug APK** (CI 아티팩트) / 출시: **서명된 release AAB** (Play 내부 테스트) | Play Integrity는 Play 배포 빌드에서만 정상 판정 |
| 계약 Pack | NDA + MSA 모두 (MVP) | Pack은 `shared/packs/*` JSON 데이터라 로더 하나로 둘 다 지원. 추가 비용은 테스트 정도 |

## 모듈·패키지 구조

Web `src/`의 역할별 폴더를 그대로 따른다.

```
android/
├── settings.gradle.kts, build.gradle.kts, gradle.properties, gradle/libs.versions.toml
├── core/                     # 순수 Kotlin (Android 의존 없음)
│   └── src/main/kotlin/com/contractcheck/core/
│       ├── shared/           # shared/*.json 모델 + 디코더 (budgets, masking-rules, packs, schemas, prompts)
│       ├── clauses/          # 조항 분할·긴 조항 나누기 (Web core/clauses.ts, chunk.ts)
│       ├── masking/          # 정규식 마스킹, 마스크 맵, placeholder (Web features/masking/regexMask.ts, core/maskMap.ts)
│       ├── gatekeeper/       # 아웃바운드 검사·재마스킹 (Web core/gatekeeper.ts)
│       └── analysis/         # SCR, 키워드 분류, Verifier (Web features/analysis/verify.ts 등)
└── app/
    └── src/main/kotlin/com/contractcheck/android/
        ├── app/              # MainActivity, AppContainer, WorkflowViewModel, workflow reducer
        ├── features/{setup,upload,masking,analysis,history}/   # 화면 + 화면 로직
        ├── components/       # 공통 Compose UI
        ├── infra/            # Firebase 초기화, 모델 인스턴스, SharedAssets 로더, App Check
        └── ui/theme/
```

- `:core`는 Web 로직의 Kotlin 포팅이다. 규칙·프롬프트·스키마·예산 값은 **코드에 다시 쓰지 않고** `shared/`에서 읽는다.
- `:core` 테스트는 `../shared`를 직접 읽는다(`shared.dir` 시스템 프로퍼티). Web과 같은 golden 기대값으로 회귀를 확인한다.

## `shared/` 연동

- `:app` 빌드 시 `syncSharedAssets` 태스크가 `../shared`를 `build/generated/sharedAssets/shared/`로 복사하고
  APK `assets/shared/`에 넣는다. 테스트 전용인 `golden/`·`parity/`는 제외한다.
- 앱은 시작 시 `assets/shared/*.json`을 읽어 `:core` 디코더로 넘긴다. JSON 구조를 바꾸면 Web·Android 테스트가 함께 깨진다.

## AI 모델 인스턴스 (Web과 동일 정책)

| 용도 | Mode | 비고 |
|------|------|------|
| 마스킹 | `ONLY_ON_DEVICE` | 온디바이스 미지원이면 예외 → Strict 강제. **`PREFER_ON_DEVICE` 금지** |
| 조항 분류 / `ask_device` | `ONLY_ON_DEVICE` | structured output 단발 |
| 에이전트 Standard | `ONLY_IN_CLOUD` | function calling 루프. 실패 시 앱 레벨에서 온디바이스 Strict 리뷰 폴백 |
| 에이전트 Strict | `ONLY_IN_CLOUD` / `PREFER_IN_CLOUD` / `ONLY_ON_DEVICE` | Web 표와 동일 조건 |

- 클라우드 실패 fallback은 SDK 자동 전환이 아니라 **앱 레벨**에서 처리한다.
- 온디바이스 입력은 공통 예산(프롬프트 포함 3,000 토큰, 출력 256)을 쓴다. Android 실제 한도(4,000)는 `shared/budgets.json`.
- Android 고유 제약: **포그라운드에서만 실행**, 앱별 할당량 초과 시 `BUSY` → 지수 backoff 재시도. 분석 중 앱이 백그라운드로
  가면 온디바이스 단계를 일시 정지하고 복귀 시 재개한다(WorkManager로 넘기지 않는다).

### 온디바이스 준비 상태

공통 단계 `UNAVAILABLE → DOWNLOADABLE → DOWNLOADING → AVAILABLE`를 `checkStatus()` + `download()`로 매핑한다.
다운로드는 앱이 직접 시작하며 Setup 화면에서 진행률을 보여준다. `UNAVAILABLE` 기기(대다수)는 Web과 같이 **Topics only(Strict)** +
로컬 키워드 규칙으로 동작한다.

## 파일 입력

| 형식 | 방법 | 단계 |
|------|------|------|
| 붙여넣기 / `.txt` / `.md` | Storage Access Framework (`OpenDocument`), 권한 불필요 | M1 |
| PDF (텍스트 레이어) | `pdfbox-android`로 텍스트 추출 (`PdfRenderer`는 비트맵만 제공) | M3 |
| 스캔 PDF / 이미지 | `PdfRenderer` 렌더링 → ML Kit Text Recognition (온디바이스, 번들 모델) | M3 |

업로드 한도(바이트·쪽수·문자 수)는 `shared/budgets.json`의 `upload` 값을 그대로 쓴다.

## 데이터 보관·보안

- 원문과 placeholder→원래 값 맵은 **프로세스 메모리에만** 둔다. 파일·DB·로그·크래시 리포트에 쓰지 않는다.
- `android:allowBackup="false"` + `dataExtractionRules`로 클라우드 백업·기기 이전 제외.
- 원문·마스크 편집 화면은 `FLAG_SECURE`(스크린샷·최근 앱 미리보기 차단).
- 기록(M3)은 Web `HistoryEntry`와 같은 마스킹된 결과만 앱 전용 저장소(DataStore)에 저장.
- release는 R8 축소·난독화. 디버그 로그에 프롬프트·응답 본문을 남기지 않는다.

## 빌드·배포

| 빌드 | 용도 | App Check | 배포 |
|------|------|-----------|------|
| `debug` (`com.contractcheck.android.debug`) | 개발·팀 테스트 | Debug provider (토큰을 Firebase 콘솔에 등록) | CI 아티팩트 `app-debug-apk` / `adb install` |
| `release` | 출시 | Play Integrity | 서명된 AAB → Play Console 내부 테스트 트랙 (Play App Signing) |

- `google-services.json`에는 두 applicationId의 앱이 모두 등록되어 있어야 한다(Firebase 콘솔에 Android 앱 2개 등록).
- `versionCode`는 CI 실행 번호(`-PversionCode=`), `versionName`은 `gradle.properties`.
- release 서명 값은 환경 변수(`ANDROID_KEYSTORE_PATH` 등)로만 받는다. 키스토어는 저장소에 두지 않는다.
- CI: [.github/workflows/android.yml](../.github/workflows/android.yml)
  - `android/**`, `shared/**` 변경 시 `:core:test` + `assembleDebug` → APK 아티팩트
  - 수동 실행(`workflow_dispatch`) 시 `bundleRelease` → AAB 아티팩트 (Play 업로드 자동화는 M4)
  - Secrets: `ANDROID_GOOGLE_SERVICES_JSON`, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`

## 로드맵

| 단계 | 범위 | 완료 기준 |
|------|------|-----------|
| M0 | Gradle 스캐폴드, `shared/` 자산 연동, CI debug APK | CI에서 APK 생성, `:core` 예산 불변식 테스트 통과 |
| M1 | 텍스트 입력 → 조항 분할 → 온디바이스 마스킹(정규식 + 모델) → Strict 분석, NDA·MSA Pack | Web parity fixture와 같은 결과, 원문 클라우드 전송 0바이트 |
| M2 | Standard 에이전트(`get_clause`·`ask_device`·`submit_review`), Gatekeeper, Verifier, Receipt | Web 에이전트 안전성 불변식 테스트 이식 통과 |
| M3 | PDF·OCR 입력, 기록, 보고서 내보내기(공유 시트) | 업로드 한도·OCR 시나리오 통과 |
| M4 | Play Integrity, release AAB 서명, Play 내부 테스트 업로드 자동화 | 내부 테스트 트랙 설치 |

## 작업 순서

원칙: **로직(`:core`)을 먼저, 테스트로 Web과 같은 결과를 확인한 뒤 화면·모델 호출을 붙인다.** 순서마다 PR 하나를 기본으로 하고,
"검증" 열을 통과해야 다음 단계로 간다. 같은 단계 안의 ⓟ 표시 작업은 병렬로 진행할 수 있다.

### M0. 기반 (1~2일)

| # | 작업 | 산출물 | 검증 |
|---|------|--------|------|
| 0-1 | JDK 17 + Android SDK 설치, `gradle wrapper` 생성·커밋 | `gradlew`, `gradle-wrapper.jar` | 로컬 `./gradlew :core:test :app:assembleDebug` 성공 |
| 0-2 | 라이브러리 버전 최신 확인 (AGP·Kotlin·Compose BoM·Firebase BoM·`firebase-ai-ondevice`) | `libs.versions.toml` 갱신 | CI `Android` 워크플로 녹색 |
| 0-3 ⓟ | Firebase 콘솔에 Android 앱 2개(`…android`, `…android.debug`) 등록, debug SHA-1 등록 | `google-services.json` → Secret `ANDROID_GOOGLE_SERVICES_JSON` | debug APK 실행 시 Firebase 초기화 로그 |
| 0-4 ⓟ | **Parity fixture 생성 스크립트** (Web 쪽): `scripts/export-parity-fixtures.mjs`가 `shared/golden`·`samples/`를 Web `core` 함수로 처리한 결과를 `shared/parity/*.json`으로 저장 (`npm run parity:export`) | `shared/parity/` (APK 자산에서 제외) | Web CI에서 fixture가 최신인지 확인(`git diff --exit-code`) |
| 0-5 | applicationId 확정 | 이 문서 결정 표 | 팀 합의 |

### M1. 오프라인 로직 → 온디바이스 마스킹 → Strict 분석 (1~2주)

| # | 작업 | Web 대응 | 검증 |
|---|------|----------|------|
| 1-1 | `shared/` 디코더 전부: `masking-rules`, `prompts`, `schemas/*`, `contract-types`, `injection-patterns`, `packs/{nda,msa}` | `core/packs.ts` | 모든 JSON 디코딩 테스트, 알 수 없는 enum 거부 |
| 1-2 | 언어 확인 + 계약 유형 판별(pass/ambiguous/block) | `core/language.ts`, `core/contractGate.ts` | parity: 판별 결과 일치 |
| 1-3 | 조항 분할 + 긴 조항 나누기(3,000바이트, 마스킹 값 안에서 자르지 않음) | `core/clauses.ts`, `core/chunk.ts` | parity: 조항 경계·part 일치 |
| 1-4 | 정규식 마스킹, placeholder, 마스크 맵, 복원 | `regexMask.ts`, `placeholders.ts`, `maskMap.ts` | parity: 마스킹 텍스트·맵 일치, 복원 왕복 = 원문 |
| 1-5 | 인젝션·보이지 않는 문자 플래그 | `core/recognize/*` | parity + Web `injectionCases` 이식 |
| 1-6 | 키워드 분류 → SCR, 심각도, 누락 보호 조항 | `keywordClassifier.ts`, `severity.ts`, `missingProtections.ts` | parity: SCR 행 일치 |
| 1-7 | 워크플로 reducer + `WorkflowViewModel` | `app/workflowReducer.ts` | reducer 전이 테스트 이식 |
| 1-8 | 화면: Setup → Upload(붙여넣기·.txt·.md) → Review → Result (Strict, 키워드 SCR만) | `features/*` | 시나리오 A-01~A-05 (아래) |
| 1-9 | 온디바이스 준비: `checkStatus()`/`download()` → 4단계 상태, BUSY backoff, 포그라운드 처리 | `prepareModels.ts`, `useDeviceCheck.ts` | 시나리오 D-01~D-05 |
| 1-10 | 모델 마스킹(`ONLY_ON_DEVICE`) + 조항 분류 + 정규식 결과 병합 | `mask.ts`, `classify.ts` | 실기기 golden 마스킹 누락률 ≤ Web `eval/results/masking.json` |
| 1-11 | Strict 클라우드 분석(SCR만 전송) + 앱 레벨 fallback | `agent.ts`(Strict 경로), `modelErrors.ts` | 시나리오 P-01~P-03, F-01~F-03 |

### M2. Standard 에이전트 (1~2주)

| # | 작업 | Web 대응 | 검증 |
|---|------|----------|------|
| 2-1 | Gatekeeper (바이트 상한·Canary·고유명사·재마스킹) | `core/gatekeeper.ts` | Gatekeeper 테스트 전부 이식 |
| 2-2 | 도구 `get_clause`·`ask_device`·`submit_review` + 호출 상한 | `agentTools.ts`, `shared/tools.json` | 도구 테스트 이식 |
| 2-3 | 멀티턴 루프(`ONLY_IN_CLOUD`), 429·타임아웃 시 fallback 모델 1회 | `agent.ts` | 시나리오 F-01~F-04 |
| 2-4 | Verifier + Receipt + evidence 강등 | `verify.ts`, `receiptLog.ts` | verify 테스트 이식, Web 안전성 불변식 6종 |
| 2-5 | 결과 화면: 조항 표, 상태 열, Privacy Summary, 로컬 플레이북 | `Result.tsx`, `ClauseTable.tsx` | 시나리오 A-06, P-04 |

### M3. 입력 확장·기록 (1주)

| # | 작업 | 검증 |
|---|------|------|
| 3-1 ⓟ | PDF 텍스트 추출(`pdfbox-android`) + 한도(`upload.pdf`) | 시나리오 U-01~U-04 |
| 3-2 ⓟ | 스캔 PDF·이미지 OCR(ML Kit, 번들 모델) | 시나리오 U-05 |
| 3-3 ⓟ | 기록(DataStore, 마스킹 결과만, `historyCodec` 호환) | 시나리오 H-01~H-03 |
| 3-4 | 보고서 `.md`/`.zip` 내보내기 → 공유 시트 | `exportReport` 테스트 이식 |

### M4. 출시 (2~3일)

| # | 작업 | 검증 |
|---|------|------|
| 4-1 | 업로드 키 생성, Play Console 앱 생성, Play App Signing | 키스토어 Secret 등록 |
| 4-2 | Play Integrity App Check 연결, Firebase 콘솔 enforcement | 시나리오 R-02 |
| 4-3 | R8 release 동작 확인 (직렬화 keep 규칙) | 시나리오 R-01 |
| 4-4 | 내부 테스트 업로드 자동화 (Play Developer API) | 시나리오 R-03 |
| 4-5 | 개인정보처리방침·Data safety 양식 (원문 미수집 명시) | Play 심사 통과 |

## 테스트 시나리오·검증

### 테스트 계층

| 계층 | 도구 | 실행 위치 | 대상 |
|------|------|-----------|------|
| L1 JVM 단위 | JUnit (`:core:test`) | CI 매 PR | 순수 로직 전부. Web Vitest 대응 테스트를 이식 |
| L2 **Parity** | JUnit + `shared/parity/*.json` | CI 매 PR | 같은 입력에 Web과 **같은 출력**인지 (분할·마스킹·SCR·판별) |
| L3 Android 계측 | AndroidX Test + Compose UI Test (`connectedDebugAndroidTest`) | CI 에뮬레이터(API 26·35) | 화면 흐름, 자산 로딩, 상태 전이. 모델은 가짜(fake) 응답 |
| L4 실기기 수동 | 체크리스트 (아래 시나리오) | 릴리스 전 | 온디바이스 모델·네트워크·백그라운드 등 실제 환경 |
| L5 개인정보 검증 | debug 전용 송신 기록 + 프록시 캡처 | M1·M2 완료 시, 릴리스 전 | 원문·고유명사가 클라우드로 나가지 않는지 |

- 모델 호출은 `infra/` 한 곳에서만 하고, L3 테스트는 같은 시그니처의 fake 구현을 주입한다(Web `infra/debug/mock.ts` 대응, fixture는
  `src/infra/debug/fixtures/*.json`을 공유).
- **송신 기록(debug 전용)**: Gatekeeper를 통과한 모든 아웃바운드 페이로드를 메모리에 남기고, 테스트가 원래 값(마스크 맵 values)·원문
  문장이 하나도 포함되지 않았는지 검사한다(Web `cloudTap.ts` 대응). release 빌드에는 포함하지 않는다.

### 기능 시나리오 (A: 분석 흐름)

| ID | 시나리오 | 기대 결과 |
|----|----------|-----------|
| A-01 | 샘플 NDA 붙여넣기 → 분석 (온디바이스 미지원 기기) | Topics only(Strict)로 진행, 키워드 SCR 결과 표시 |
| A-02 | 샘플 MSA 선택 → 분석 | MSA Pack 조항 유형·이슈로 결과 표시 |
| A-03 | NDA 유형으로 MSA 업로드 | `ambiguous` 또는 `block`, "Analyze anyway"는 ambiguous만 |
| A-04 | 영어가 아닌 계약서 | 영어 전용 안내, 분석 진행 안 함 |
| A-05 | 분석 중 뒤로 가기/화면 회전 | 상태 유지(ViewModel), 원문 맵 중복 생성 없음 |
| A-06 | 온디바이스 지원 기기에서 Standard 분석 | `get_clause`·`ask_device` 기록이 Receipt에 표시, evidence 등급 정상 |

### 온디바이스 준비 (D)

| ID | 시나리오 | 기대 결과 |
|----|----------|-----------|
| D-01 | AICore 미지원 기기 | `UNAVAILABLE` → Strict 강제, 모델 마스킹 버튼 없음 |
| D-02 | 지원 기기, 모델 미설치 | `DOWNLOADABLE` → 사용자 동작으로 다운로드, 진행률 표시 → `AVAILABLE` |
| D-03 | 다운로드 중 앱 종료 후 재실행 | `DOWNLOADING` 상태 복원, 중복 다운로드 없음 |
| D-04 | 온디바이스 할당량 초과(`BUSY`) | backoff 재시도, 실패 시 키워드 SCR 유지 |
| D-05 | 온디바이스 처리 중 홈 버튼 | 일시 정지 후 복귀 시 재개, 원문 클라우드 전송 없음 |

### 개인정보·보안 (P) — 하나라도 실패하면 릴리스 불가

| ID | 시나리오 | 검증 방법 | 기대 결과 |
|----|----------|-----------|-----------|
| P-01 | 온디바이스 미지원 + 마커 확인 안 함 | 송신 기록 | SCR enum만 전송, 본문 0바이트 |
| P-02 | 정규식만 마스킹된 텍스트 | 송신 기록 | 클라우드로 나가지 않음 (Strict 강제) |
| P-03 | golden 20건 전체 분석 | 송신 기록 + 마스크 맵 대조 | 원래 값 문자열 0회 등장 |
| P-04 | 인젝션 문구가 든 조항 (`get_clause` 요청) | 송신 기록 | Gatekeeper가 차단, Receipt에 차단 기록 |
| P-05 | debug 빌드를 프록시(mitmproxy)로 캡처 | 실기기 수동 | 요청 본문에 원문 없음 (debug 전용 `network_security_config`로 사용자 CA 허용) |
| P-06 | 분석 후 `adb backup` / 기기 이전 | 수동 | 앱 데이터 제외됨 |
| P-07 | 원문 화면에서 스크린샷·최근 앱 화면 | 수동 | 검은 화면 (`FLAG_SECURE`) |
| P-08 | 분석 후 앱 강제 종료 → `run-as`로 앱 저장소 확인 | 수동 | 원문·마스크 맵 파일 없음, 기록은 마스킹된 값만 |
| P-09 | `adb logcat` 전체 | 수동 | 프롬프트·응답 본문·원래 값 로그 없음 |

### 실패·네트워크 (F)

| ID | 시나리오 | 기대 결과 |
|----|----------|-----------|
| F-01 | 비행기 모드에서 분석 | 온디바이스 결과(또는 키워드 SCR) 유지, 오류 안내 |
| F-02 | 클라우드 429 | fallback 모델 1회 재시도, 그 뒤 온디바이스 Strict 리뷰 |
| F-03 | 클라우드 타임아웃 | F-02와 같음, Receipt에 기록 |
| F-04 | App Check 토큰 실패 (debug 토큰 미등록) | 클라우드 단계만 실패, 로컬 결과 유지 |

### 입력 (U)

| ID | 시나리오 | 기대 결과 |
|----|----------|-----------|
| U-01 | `upload.maxBytes` 초과 텍스트 | 업로드 거부 안내 |
| U-02 | `pdf.maxPages`·`maxBytes` 초과 PDF | 거부 안내 |
| U-03 | 텍스트 레이어 PDF | 추출 텍스트가 Web `pdfText` 결과와 조항 경계 일치 |
| U-04 | 암호 걸린·손상 PDF | 오류 안내, 앱 죽지 않음 |
| U-05 | 스캔 PDF / 사진 | OCR 후 분석 진행, `minCharsPerPage` 미만 쪽만 OCR |

### 기록 (H)

| ID | 시나리오 | 기대 결과 |
|----|----------|-----------|
| H-01 | 분석 후 기록 목록 | 마스킹된 결과만 저장, 원래 이름 미표시 |
| H-02 | 기록 내보내기 `.md` | Web 내보내기와 같은 형식 (`historyCodec` 호환) |
| H-03 | 기록 삭제 | 저장소에서 완전히 제거 |

### 릴리스 (R)

| ID | 시나리오 | 기대 결과 |
|----|----------|-----------|
| R-01 | release AAB(R8)로 A-01·A-02 | debug와 같은 결과 (직렬화 클래스 제거 없음) |
| R-02 | Play 내부 테스트로 설치 → 클라우드 분석 | Play Integrity App Check 통과 |
| R-03 | 사이드로드 release APK → 클라우드 분석 | App Check 거부, 로컬 결과는 유지 |

### 기기 매트릭스 (L4)

| 구분 | 예시 | 확인 시나리오 |
|------|------|---------------|
| 온디바이스 지원 | Pixel 9 이상, Galaxy S25 등 AICore 지원 기기 | A-06, D-02~D-05, P 전부 |
| 온디바이스 미지원 | 중저가 실기기, 에뮬레이터 | A-01~A-05, D-01, P-01·P-02, F 전부 |
| 최소 SDK | API 26 에뮬레이터 | A-01, U-01 |
| 최신 SDK | API 35 에뮬레이터 | 전체 L3 |

### 단계별 완료 게이트

| 단계 | 통과해야 할 것 |
|------|----------------|
| M0 | CI 녹색, L1 예산 테스트 |
| M1 | L1·L2 전부, A-01~A-05, D-01~D-05, P-01~P-03·P-09, F-01 |
| M2 | M1 + 에이전트 안전성 불변식 6종, A-06, P-04·P-05, F-02~F-04 |
| M3 | U·H 전부, P-06~P-08 |
| M4 | R 전부 + P 전부 재실행 |

## 위험·미결 사항

- `firebase-ai-ondevice`가 Experimental(beta)이라 API가 바뀔 수 있다. 버전을 고정하고 업데이트는 별도 PR로.
- AICore 지원 기기가 적다. 대다수 사용자는 Strict 경로이므로 키워드 규칙 품질이 Android 경험을 좌우한다.
- Android 온디바이스의 structured output·`responseSchema` 지원 범위가 Web과 같은지 M1에서 확인한다.
- 로컬 개발 환경: JDK 17 + Android SDK(또는 Android Studio). Gradle wrapper(`gradlew`, `gradle-wrapper.jar`)는
  `android/`에서 `gradle wrapper`를 한 번 실행해 생성 후 커밋한다(스캐폴드에는 `gradle-wrapper.properties`만 있다).

