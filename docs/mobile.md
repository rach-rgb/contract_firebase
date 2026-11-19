# 모바일 (Android / iOS) 확장 계획

- 작성일: 2026-11-19
- 목표: **이 GitHub 저장소 하나를 원본**으로, `main`에 push하면 웹앱은 Firebase Hosting에 배포되고 Android/iOS 앱은 CI가 자동으로 빌드한다.
- 근거: [Hybrid – Android](https://firebase.google.com/docs/ai-logic/hybrid/android/get-started), [Hybrid – iOS](https://firebase.google.com/docs/ai-logic/hybrid/ios/get-started) (2026-11-19 확인), [hackathon.md](hackathon.md), [architecture.md](architecture.md#플랫폼-확장-android--ios)

## 진행 상황

- **Android: 구현됨** (2026-11-19). 빌드·실기기 테스트 방법과 검증 기록은 [android.md](android.md). 아래 계획과 달라진 점: 플러그인 구현은 `src/infra/onDevice/native.ts` 한 파일, 워크플로 이름은 `android-build.yml`, 기록 저장소는 Android WebView에서 쿠키가 동작해 바꾸지 않음.
- iOS: 미착수.

## 결정: Capacitor 셸 + 네이티브 온디바이스 플러그인

[architecture.md](architecture.md#플랫폼-확장-android--ios)는 원래 Kotlin/Swift 네이티브 재작성을 전제로 했다. 이 계획은 그 전제를 아래처럼 바꾼다.

| 계층 | Web | Android / iOS |
|------|-----|---------------|
| UI, 워크플로, 조항 분할, 정규식 마스킹, Gatekeeper, 에이전트 루프, Verifier | `src/` (React) | **같은 `src/` 빌드 결과**를 Capacitor WebView에 탑재 |
| `shared/` (규칙·프롬프트·스키마·예산) | 그대로 import | 그대로 import (JS가 프롬프트·스키마를 만들어 네이티브에 넘김) |
| 클라우드 Gemini (에이전트) | `firebase/ai` JS SDK, `ONLY_IN_CLOUD` | **같은 JS SDK** (WebView 안에서 호출) |
| 온디바이스 모델 (마스킹·분류·`ask_device`·Strict 리뷰) | Chrome Prompt API (`firebase/ai` hybrid) | **네이티브 플러그인** → Firebase AI Logic 네이티브 SDK<br>Android: `firebase-ai-ondevice`, `InferenceMode.ONLY_ON_DEVICE` (Gemini Nano)<br>iOS: `FirebaseAILogic` `SystemLanguageModel.default`만 넘긴 세션 (Apple Foundation Models) |
| App Check | reCAPTCHA Enterprise | 네이티브 Play Integrity / App Attest 토큰을 JS SDK `CustomProvider`로 전달 |

### 이유

- **"자동 생성" 요구**: 웹 빌드(`dist/`)를 `npx cap sync`로 네이티브 프로젝트에 복사하면 웹 변경이 곧 모바일 변경이 된다. 네이티브 재작성은 로직을 세 언어로 유지해야 하고, 11/30 마감 안에 불가능하다.
- **WebView만으로는 안 되는 이유**: Android WebView·WKWebView에는 Chrome Prompt API(`LanguageModel`)가 없다. 그대로 감싸면 온디바이스 모델이 항상 `UNAVAILABLE`이 되어 Strict 모드로만 동작하고, 대회의 Android(Gemini Nano)·iOS(Apple Foundation Models) 요구도 채우지 못한다. 그래서 온디바이스 호출만 네이티브로 넘긴다.
- **기존 포트와 맞음**: 온디바이스 호출은 이미 `src/infra/modelCalls.ts`의 `Generator` / `Initializable` 인터페이스와 `src/infra/firebase.ts`의 모델 인스턴스 4개(`maskModel`, `classifyModel`, `askDeviceModel`, `createStrictOnDeviceModel`)로 모여 있다. 네이티브 플러그인이 같은 인터페이스를 구현하면 도메인 코드(`features/`)는 바뀌지 않는다.
- **하드 룰 유지**: 원문은 WebView → 네이티브 플러그인(같은 프로세스)으로만 이동하고 기기를 떠나지 않는다. 네이티브 쪽도 클라우드 fallback이 없는 모드만 쓴다. 매핑과 원문은 지금처럼 JS 메모리에만 둔다.
- Flutter·React Native는 기존 결정대로 쓰지 않는다(하이브리드 공식 문서 없음 / AI Logic 미지원).

## 저장소 구조 (추가분)

```text
capacitor.config.ts          # appId, webDir: "dist", 플랫폼별 설정
android/                     # Capacitor가 만든 Android 프로젝트 (커밋함)
  app/src/main/java/.../OnDeviceModelPlugin.kt
ios/                         # Capacitor가 만든 iOS 프로젝트 (커밋함, SPM)
  App/App/OnDeviceModelPlugin.swift
src/infra/onDevice/
  web.ts                     # 지금의 firebase/ai ONLY_ON_DEVICE 모델 (firebase.ts에서 이동)
  native.ts                  # Capacitor 플러그인을 Generator/Initializable로 감싼 구현
  index.ts                   # Capacitor.isNativePlatform()으로 하나를 고름
.github/workflows/
  firebase-hosting-deploy.yml  # 기존: 웹 배포
  mobile-build.yml             # 신규: Android/iOS 빌드·배포
```

- `android/`, `ios/`는 커밋한다(플러그인 코드와 네이티브 설정이 들어 있음). 그 안에 복사되는 웹 자산(`android/app/src/main/assets/public`, `ios/App/App/public`)은 `.gitignore`.
- `google-services.json`, `GoogleService-Info.plist`는 커밋하지 않고 CI 시크릿(base64)에서 만든다. 공개 저장소라 프로젝트 식별자 노출을 줄이기 위해서다.

## 네이티브 플러그인 API (`OnDeviceModel`)

JS가 프롬프트·스키마·예산을 `shared/`에서 만들어 넘기고, 네이티브는 모델 호출만 한다. 네이티브 코드에 규칙·프롬프트를 복제하지 않는다.

| 메서드 | 입력 | 출력 | Android | iOS |
|--------|------|------|---------|-----|
| `status()` | — | `UNAVAILABLE \| DOWNLOADABLE \| DOWNLOADING \| AVAILABLE` | `FirebaseAIOnDevice.checkStatus()` | 가용성 확인 → `AVAILABLE` / `UNAVAILABLE` (OS가 다운로드 관리) |
| `download()` | — | 진행률 이벤트 | `FirebaseAIOnDevice.download()` + `warmUp()` | 지원 안 함. Apple Intelligence 활성화 안내 |
| `generate()` | `label`, `prompt`, `systemInstruction?`, `responseSchema?` | `{ text, inferenceSource }` | `ONLY_ON_DEVICE` 모델, 단발 | `SystemLanguageModel.default`만 쓰는 세션, 단발 |

- `responseSchema`: Android는 structured output 지원. iOS는 문서상 "coming soon"이라, 미지원이면 스키마를 프롬프트에 넣고 JS 쪽 기존 파싱·검증으로 처리한다.
- 오류 코드는 JS의 `modelErrors.ts`가 읽을 수 있는 형태(`code`)로 통일한다. Android `ErrorCode.BUSY`는 지수 backoff 재시도, `PER_APP_BATTERY_USE_QUOTA_EXCEEDED`는 온디바이스 불가로 처리(→ Strict 강제).
- 온디바이스는 포그라운드에서만 동작한다(양 플랫폼). 앱이 백그라운드로 가면 진행 중 호출을 실패로 보고 현재 run을 중단한다(run id guard 사용).
- 예산: 이미 공통 예산(입력 3,000 / 출력 256 토큰, `shared/budgets.json`)이 Android 4,000·iOS 4,096 한도 안이므로 변경 없음. `platformLimits`만 플랫폼별 검증에 쓴다.
- `ON_DEVICE_MODEL_LABEL`(`src/infra/config.ts`)은 플랫폼에 따라 "Gemini Nano" / "Apple Foundation Models"로 바꾼다.

## 웹 코드에서 바뀌는 곳

| 위치 | 변경 |
|------|------|
| `src/infra/firebase.ts` | 온디바이스 모델 4개를 `src/infra/onDevice/`로 옮기고 플랫폼별 구현 선택 |
| `src/features/setup/env.ts` | `LanguageModel` 직접 조회 대신 `onDevice.status()` 사용 |
| `src/infra/firebase.ts` (App Check) | 네이티브면 `CustomProvider` + `@capacitor-firebase/app-check`의 `getToken()` 사용 |
| `src/infra/download.ts` | WebView에서는 `<a download>`가 동작하지 않음 → Capacitor `Filesystem` + `Share`로 저장/공유 |
| `src/infra/historyStore.ts` | iOS `capacitor://` 스킴에서 쿠키가 불안정 → 네이티브면 Capacitor `Preferences` 사용 (저장 내용은 동일: SCR 없음) |
| `src/infra/debug/*` | `LanguageModel.params()` 대신 플러그인 `status()` 결과 표시 |
| `vite.config.ts` | 상대 경로 base, OCR 자산(`public/ocr`)이 오프라인 번들에 포함되는지 확인 |

## CI/CD: push 한 번에 웹 + Android + iOS

```mermaid
flowchart LR
  P[push main / tag v*] --> V[npm ci + npm run verify]
  V --> W[npm run build → Firebase Hosting<br/>기존 workflow]
  V --> A[ubuntu: build → cap sync android<br/>→ gradlew assemble]
  V --> I[macos: build → cap sync ios<br/>→ xcodebuild]
  A --> AD[아티팩트 APK<br/>+ App Distribution / GitHub Release]
  I --> ID[시뮬레이터 빌드 or<br/>서명 IPA → TestFlight]
```

| 트리거 | 웹 | Android | iOS |
|--------|----|---------|-----|
| PR | (선택) Hosting preview channel | `assembleDebug` + 단위 테스트, APK 아티팩트 | 서명 없는 시뮬레이터 빌드 (컴파일 확인) |
| push `main` | live 배포 (기존) | 서명 release APK/AAB → Firebase App Distribution | 서명 IPA → TestFlight 또는 App Distribution (Apple 계정 있을 때) |
| tag `v*` | — | GitHub Release에 APK 첨부 (심사위원 설치용) | — |

필요한 GitHub Secrets (모두 `.env.example`에는 이름만 기록):

| Secret | 용도 |
|--------|------|
| 기존 `VITE_FIREBASE_*`, `VITE_APP_CHECK_SITE_KEY` | 웹·모바일 공통 빌드 (모바일 WebView도 웹 앱 설정 사용) |
| `GOOGLE_SERVICES_JSON_B64` | Android 앱 설정 |
| `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | release 서명 |
| `GOOGLE_SERVICE_INFO_PLIST_B64` | iOS 앱 설정 |
| `IOS_CERT_P12_B64`, `IOS_CERT_PASSWORD`, `IOS_PROVISION_PROFILE_B64`, `APP_STORE_CONNECT_API_KEY_*` | iOS 서명·업로드 (Apple Developer Program 필요) |
| `APP_CHECK_DEBUG_TOKEN` | CI 테스트·심사용 debug 빌드 (커밋·로그 출력 금지) |

## 사전 작업 (Firebase 콘솔/CLI)

1. `npx -y firebase-tools@latest apps:create android <package id>` / `apps:create ios <bundle id>`로 앱 등록 (`firebase-basics` 스킬)
2. `npx -y firebase-tools@latest init ailogic` — 이미 했더라도 프로젝트 단위라 재확인만
3. App Check: Android = Play Integrity(SHA-256 지문 등록), iOS = App Attest(Team ID 등록), 개발용 debug token 등록
4. 웹 API 키에 HTTP referrer 제한이 있으면 WebView 출처(`https://localhost`, `capacitor://localhost`)를 허용하거나 모바일용 키를 분리

## 일정 (대회 마감 2026-11-30 14:00 PST 기준)

| 날짜 | 작업 | 완료 기준 |
|------|------|-----------|
| 11/19–20 | Capacitor 추가, `onDevice` 포트 분리, Android 셸에서 Strict 모드 동작 | 에뮬레이터에서 업로드→Strict 분석 결과 표시 |
| 11/21–23 | Android 플러그인(`status`/`download`/`generate`), App Check CustomProvider | 지원 실기기에서 마스킹이 Gemini Nano로 실행(`inferenceSource` 확인) |
| 11/23–24 | `mobile-build.yml` Android 잡, GitHub Release APK | `main` push로 APK 생성 |
| 11/24–26 | iOS 플러그인 + iOS 잡 (Mac·Apple 계정·Apple Intelligence 기기 확보 시) | 실기기에서 Foundation Models 마스킹 |
| 11/27–29 | 다운로드/기록 저장 대체, 영상·README·제출 | 제출 체크리스트 완료 |

- **우선순위**: Web(제출 플랫폼) 품질 > Android > iOS. iOS는 Mac과 Apple Intelligence 기기가 없으면 마감 이후로 미룬다.
- 대회 제출 플랫폼은 하나만 고르지만 멀티 플랫폼은 Grand Prize에 유리하다([hackathon.md](hackathon.md)). Web 제출을 유지하고 Android를 같은 저장소의 추가 플랫폼으로 소개하는 것을 기본안으로 한다.

## 테스트 / 디버깅

### 공통

- **JS 로직**: 기존 Vitest가 그대로 모바일 로직을 검증한다. `test/infra/onDevice/native.test.ts`에서 `@capacitor/core` 플러그인을 mock해 상태 매핑·오류 코드·스키마 전달을 검사한다.
- **모델 없이 흐름 검증**: 기존 디버그 mock(`src/infra/debug/mock.ts`, `fixtures/`)을 모바일 debug 빌드에서도 켤 수 있게 해 UI 흐름을 토큰 소비 없이 확인한다.
- **어떤 모델이 처리했는지**: 응답의 `inferenceSource`를 DebugPanel과 Privacy Receipt에 표시한다. Firebase 콘솔 AI monitoring은 온디바이스 호출을 보여주지 않으므로 로컬 로그가 유일한 근거다.
- **App Check debug token**: 첫 실행 로그에 찍힌 토큰을 Firebase 콘솔 *App Check > Apps > Manage debug tokens*에 등록한다. 토큰은 `local.properties`(Android) / Xcode scheme 환경 변수 `AppCheckDebugToken`(iOS) / CI secret으로만 주입하고 커밋하지 않는다.

### Android

| 환경 | 확인 가능한 것 | 방법 |
|------|----------------|------|
| 에뮬레이터 | UI, 업로드·OCR, 클라우드 에이전트, **Strict 강제·fallback 경로** (온디바이스는 `UNAVAILABLE`일 가능성이 높음) | `npx cap run android` |
| 지원 실기기 (ML Kit 지원 기기 목록) | Gemini Nano 다운로드·마스킹·분류·`ask_device`, `BUSY` 재시도 | USB 디버깅 켜고 `npx cap run android --target <id>` |
| 라이브 리로드 | 웹 코드 수정 즉시 반영 | `npx cap run android -l --external` (PC와 같은 네트워크) |

- **WebView(JS) 디버깅**: 데스크톱 Chrome `chrome://inspect/#devices` → 앱 WebView의 *inspect*. 콘솔, 네트워크(클라우드로 나가는 요청에 원문이 없는지), DebugPanel을 웹과 똑같이 본다. debug 빌드에서만 WebView 디버깅을 켠다.
- **네이티브 디버깅**: Android Studio에서 `android/` 열고 플러그인에 breakpoint. Logcat 필터: 플러그인 태그(`OnDeviceModel`), `FirebaseAppCheck`(debug token), `AICore`.
- **CI**: PR마다 `assembleDebug` + Kotlin 단위 테스트. (선택) `reactivecircus/android-emulator-runner`로 mock 모드 스모크 테스트.

### iOS

- **필수 환경**: macOS + Xcode(iOS 26 SDK). 현재 개발 PC는 Windows이므로 로컬 빌드·디버깅에는 Mac이 필요하다. Mac이 없으면 CI(macOS runner)는 빌드 확인만 가능하다.
- **시뮬레이터**: UI·클라우드 경로·Strict 경로. Foundation Models가 시뮬레이터에서 동작하려면 호스트 Mac에 Apple Intelligence가 켜져 있어야 하는 것으로 보인다(**확인 필요**).
- **실기기**: Apple Intelligence 지원·활성 기기(Apple 지원 목록). 모델은 OS가 내려받으므로 앱은 `UNAVAILABLE` 시 "설정 > Apple Intelligence" 안내만 한다.
- **WebView(JS) 디버깅**: Mac Safari *개발* 메뉴 → 기기/시뮬레이터 → 앱 WebView. Capacitor `ios.webContentsDebuggingEnabled`는 debug 빌드에서만 켠다.
- **네이티브 디버깅**: Xcode에서 `ios/App` 열고 실행. Xcode 콘솔에서 App Check debug token, 플러그인 `os_log` 확인.
- **배포 테스트**: TestFlight(내부 테스터) 또는 Firebase App Distribution(Ad Hoc, UDID 등록 필요).

## 위험 / 확인 필요

| 항목 | 영향 | 대응 |
|------|------|------|
| 네이티브 App Check 토큰을 WebView의 JS SDK가 쓸 수 있는지 | 클라우드 호출 403 | `@capacitor-firebase/app-check` + `CustomProvider`로 먼저 검증. 안 되면 클라우드 에이전트 호출도 플러그인으로 이동 |
| 사이드로드 APK에서 Play Integrity 통과 여부 | 심사위원 설치 APK가 클라우드 호출 실패 | 심사용 빌드는 debug provider + 전용 debug token(심사 후 폐기), 할당량 방어는 [operations.md](operations.md) |
| iOS on-device structured output 미지원 | 마스킹 JSON 파싱 실패 | 프롬프트에 스키마 기술 + 기존 JS 검증, 실패 시 Strict 강제 |
| iOS에서 "온디바이스 전용" 세션이 클라우드로 넘어가지 않는지 | 원문 유출 (하드 룰 위반) | 세션에 시스템 모델만 넘기고, 응답 `inferenceSource`가 on-device가 아니면 결과를 버리고 Strict 강제 |
| 한국어 등 영어 외 계약서 | Android는 영어·한국어 검증, iOS는 문서 없음 | `budgets.onDevice.languages`는 계속 `["en"]` |
| Apple Developer Program($99/년), Mac, 지원 기기 | iOS 일정 | 미확보 시 iOS는 마감 이후 |
