# Android 앱: 빌드 · 실기기 테스트 가이드

- 작성일: 2026-11-19
- 구조와 결정 배경: [mobile.md](mobile.md)
- 휴대폰 테스트(설치·확인·문제 해결)만 필요하면: [android-install.md](android-install.md)
- 다른 브랜치에 같은 작업을 적용하는 작업 지침: [android-build-runbook.md](android-build-runbook.md)

웹앱(`src/`)을 Capacitor WebView에 그대로 싣고, WebView에 없는 온디바이스 모델만 네이티브 플러그인(Firebase AI Logic `ONLY_ON_DEVICE`, Gemini Nano)으로 호출한다. **웹 소스를 바꾸면 다음 APK 빌드에 그대로 들어간다**(빌드마다 `vite build` → `cap sync`).

## 구성

| 위치                                                       | 역할                                                                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `capacitor.config.ts`                                      | 앱 ID `com.contractfirebase.ndaanalyzer`, 웹 빌드 위치(`dist`), 브리지 로그 끔                               |
| `src/infra/platform.ts`                                    | `isNativeApp`(Android 앱 안인지), debug 빌드 Vite 모드 이름                                                  |
| `src/infra/onDevice/native.ts`                             | 네이티브 플러그인을 웹과 같은 `Generator`/`Initializable` 포트로 감쌈, App Check 토큰 전달                   |
| `src/infra/firebase.ts`                                    | 온디바이스 모델을 플랫폼별로 선택, Android에서는 App Check `CustomProvider`                                  |
| `src/features/setup/env.ts`                                | Android에서는 네이티브 상태로 진단하고 휴대폰용 안내 문구 표시                                               |
| `src/infra/download.ts`                                    | Android에서는 리포트를 앱 캐시에 쓰고 공유 시트로 넘김                                                       |
| `android/app/src/main/java/.../OnDeviceModelPlugin.kt`     | `status` / `download`(+`warmUp`) / `generate`. `ONLY_ON_DEVICE`, 응답이 온디바이스가 아니면 거부, BUSY 재시도 |
| `android/app/src/main/java/.../JsonSchemaConverter.kt`     | `shared/schemas`의 JSON Schema → SDK `JsonSchema` (스키마는 웹과 같은 단일 원본)                             |
| `android/app/src/main/java/.../NativeAppCheckPlugin.kt`    | 네이티브 limited-use App Check 토큰을 JS SDK에 전달                                                          |
| `android/app/src/{debug,release}/java/.../AppCheckSetup.kt` | debug = App Check debug provider, release = Play Integrity                                                   |
| `scripts/android.mjs`                                      | 환경 점검, 빌드, 설치·실행, 로그                                                                             |
| `.github/workflows/android-build.yml`                      | PR·`main` push마다 검증 + debug/release APK 빌드 + Kotlin 단위 테스트, APK를 아티팩트로 업로드               |

## 빌드 종류

| 명령                      | Vite 모드       | App Check                  | 디버그 도구(DebugPanel), WebView 디버깅 | 산출물                                                  |
| ------------------------- | --------------- | -------------------------- | --------------------------------------- | ------------------------------------------------------- |
| `npm run android:debug`   | `android-debug` | debug provider             | 켜짐                                    | `android/app/build/outputs/apk/debug/app-debug.apk`     |
| `npm run android:release` | `production`    | Play Integrity             | 꺼짐                                    | `android/app/build/outputs/apk/release/app-release.apk` (서명 값이 없으면 `app-release-unsigned.apk`) |
| `npm run android:run`     | `android-debug` | debug provider             | 켜짐                                    | debug APK를 연결된 기기에 설치하고 실행                 |

- Android 앱도 `https://localhost`에서 열리므로, 디버그 도구는 호스트 이름이 아니라 Vite 모드(`android-debug`)로 켠다(`src/infra/debug/local.ts`). release APK에는 디버그 도구가 들어가지 않는다.
- Capacitor 브리지 로그는 모든 빌드에서 끈다(`loggingBehavior: "none"`). 켜 두면 App Check 토큰과 온디바이스 모델 출력(계약서 일부)이 Logcat에 남는다.

## 1. 개발 PC 준비 (Windows, 최초 1회)

관리자 권한 없이 사용자 폴더에 설치한다. Android Studio는 필요 없다.

| 도구                                         | 설치 위치                                   |
| -------------------------------------------- | ------------------------------------------- |
| JDK 21 (Temurin)                             | `%LOCALAPPDATA%\Programs\jdk-21`            |
| Android SDK 명령줄 도구, platform-tools(adb), `platforms;android-36`, `build-tools;36.0.0` | `%LOCALAPPDATA%\Android\Sdk` |
| (선택) 에뮬레이터 + `system-images;android-36;google_apis;x86_64` | 같은 SDK 폴더                    |

1. JDK 21 zip을 [Adoptium](https://adoptium.net/temurin/releases/?version=21)에서 받아 `%LOCALAPPDATA%\Programs\jdk-21`에 풀고, [Android 명령줄 도구](https://developer.android.com/studio#command-line-tools-only)를 `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest`에 푼다.
2. 사용자 환경 변수 `JAVA_HOME`, `ANDROID_HOME`을 위 경로로 설정하고 PATH에 `%JAVA_HOME%\bin`, `%ANDROID_HOME%\platform-tools`를 추가한다.
3. SDK 라이선스에 동의하고 패키지를 설치한다.

   ```powershell
   sdkmanager --licenses
   ```

   ```powershell
   sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"
   ```

4. Firebase Android 설정 파일을 받는다(커밋 금지, `android/.gitignore`에 포함).

   ```powershell
   npx -y firebase-tools@latest apps:sdkconfig ANDROID 1:296304936932:android:815162c387cf6e3f4969f1 -o android/app/google-services.json
   ```

5. 웹과 같은 `.env`가 필요하다(`VITE_FIREBASE_*`). 그다음 점검한다.

   ```powershell
   npm run android:doctor
   ```

   JDK, SDK, adb, 연결된 기기, `google-services.json`이 모두 ✓이면 준비 완료다. 스크립트는 `JAVA_HOME`/`ANDROID_HOME`이 없어도 위 기본 위치를 찾는다.

## 2. 실기기 준비

1. **지원 기기 확인**: Gemini Nano는 ML Kit GenAI Prompt API 지원 기기에서만 동작한다(최신 Pixel, Galaxy 플래그십 등. ML Kit 지원 기기 목록 확인). 미지원 기기에서도 앱은 **Topics only(Strict)** 모드로 끝까지 동작한다.
2. **업데이트**: Play 스토어에서 Google Play 서비스와 *Android System Intelligence(AICore)*를 최신으로 올린다.
3. **개발자 옵션 켜기**: 설정 → 휴대전화 정보 → *빌드 번호*를 7번 누른다.
4. **USB 디버깅 켜기**: 설정 → 시스템 → 개발자 옵션 → *USB 디버깅* 켜기.
5. USB로 PC에 연결하고 휴대폰에 뜨는 *USB 디버깅 허용* 대화상자에서 허용한다. (Wi-Fi로 하려면 개발자 옵션 → *무선 디버깅* → *페어링 코드로 기기 페어링* 후 `adb pair <ip:port>` / `adb connect <ip:port>`.)
6. 연결 확인:

   ```powershell
   npm run android:doctor
   ```

   `devices`에 기기가 `device` 상태로 보이면 된다(`unauthorized`면 휴대폰에서 허용을 다시 누른다).

## 3. 설치하고 실행

```powershell
npm run android:run
```

웹 빌드 → `cap sync` → `assembleDebug` → `adb install` → 앱 실행까지 한 번에 한다. 웹 코드를 고친 뒤에도 같은 명령을 다시 실행하면 된다.

### App Check debug token 등록 (debug 빌드, 기기마다 최초 1회)

debug 빌드는 Play Integrity 대신 debug provider를 쓴다. 등록 전에는 클라우드 분석이 403으로 거부되고 앱은 *"Online analysis wasn't available"* 배너와 함께 기기 내 결과를 보여준다.

1. 로그를 띄우고 앱에서 *Send for analysis*를 한 번 누른다.

   ```powershell
   npm run android:logcat
   ```

2. `FirebaseAppCheck`의 *"Debug token was rejected by server. Register it with: firebase appcheck:debugtokens:create <토큰> ..."* 줄에 나온 명령을 그대로 실행하거나, Firebase 콘솔 → App Check → 앱(NDA Analyzer Android) → *디버그 토큰 관리*에 붙여 넣는다.
3. 앱에서 *Try online again*을 누른다. 결과 제목이 *Analysis*(배너 없음)이면 클라우드 경로가 동작한 것이다.

토큰은 비밀값이다. 커밋·스크린샷·이슈에 올리지 않고, 테스트가 끝나면 지운다.

```powershell
npx -y firebase-tools@latest appcheck:debugtokens:list --project contract-firebase --app 1:296304936932:android:815162c387cf6e3f4969f1
```

```powershell
npx -y firebase-tools@latest appcheck:debugtokens:delete <리소스 ID> --project contract-firebase --app 1:296304936932:android:815162c387cf6e3f4969f1
```

앱 데이터를 지우거나 재설치하면 새 토큰이 만들어지므로 다시 등록해야 한다.

## 4. 실기기 점검 시나리오

샘플은 `samples/`의 가상 NDA만 쓴다(실제 계약서 금지). 휴대폰에 넣으려면:

```powershell
adb push samples/sample-nda.txt /sdcard/Download/sample-nda.txt
```

| #   | 확인할 것                       | 방법                                                         | 기대 결과                                                                                                   |
| --- | ------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| 1   | 앱 실행                         | `npm run android:run`                                        | *Set up private analysis* 화면, 하단 *Debug* 바(debug 빌드만)                                               |
| 2   | 온디바이스 모델 상태            | 설정 화면                                                    | 지원 기기: *available* 또는 다운로드 버튼. 미지원/에뮬레이터: *"This phone can't run private analysis."*    |
| 3   | Gemini Nano 다운로드            | 다운로드 버튼, 앱을 앞에 둔 채 대기                          | 진행률 표시 후 *Model ready*. AICore가 이미 받아 둔 경우 즉시 완료                                         |
| 4   | 업로드 · 마스킹                 | *New analysis* → 파일 영역 → `sample-nda.txt`                | *Check before sending*에 Party·Contact·Account·Amount 등이 가려짐. 지원 기기는 Nano 마스킹 결과까지 반영 |
| 5   | 온디바이스 실행 확인            | 하단 *Debug* 바 펼치기                                       | `mask`/`classify` 호출이 on-device로 기록됨                                                                 |
| 6   | 클라우드 분석                   | *Send for analysis*                                          | *Analysis* 결과(배너 없음). debug token 미등록이면 기기 내 결과 + 배너                                      |
| 7   | Topics and text 모드            | 지원 기기에서 *Topics and text* 선택 후 분석                 | 결과의 근거 배지에 조항 확인 내역이 보임                                                                    |
| 8   | 리포트 저장                     | 결과 화면의 다운로드                                         | Android 공유 시트가 열리고 Files/Drive 등에 저장 가능                                                       |
| 9   | 원문이 나가지 않는지            | `chrome://inspect` → Network 탭에서 Gemini 요청 본문 확인    | 원문·실명 없이 SCR(Topics only) 또는 가려진 텍스트만 전송                                                   |
| 10  | 백그라운드 전환                 | 분석 중 홈 버튼                                              | 온디바이스 호출은 실패 처리되고 앱이 멈추지 않음(포그라운드 전용)                                           |

## 5. 디버깅 도구

| 대상                        | 도구                                                                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 웹 코드(JS)                 | 데스크톱 Chrome에서 `chrome://inspect/#devices` → 앱 WebView의 *inspect*. 콘솔·네트워크·DOM을 웹과 똑같이 본다(debug 빌드만).                             |
| 모델 호출 흐름              | 앱 하단 *Debug* 패널(debug 빌드만): 호출별 소요 시간·입력 길이. 마스킹 응답은 민감값이라 표시·로그하지 않는다.                                            |
| 네이티브 로그               | `npm run android:logcat`: `OnDeviceModel`(플러그인), `NativeAppCheck`, `FirebaseAppCheck`(debug token), `AICore`, `chromium`(WebView) 태그만 출력          |
| 화면 캡처                   | `adb exec-out screencap -p > screen.png`                                                                                                                   |
| 네이티브 코드 단위 테스트   | `android` 폴더에서 `gradlew testDebugUnitTest` (스키마 변환기가 `shared/schemas` 전부를 변환하는지 검사)                                                   |
| 웹 코드 단위 테스트         | `npm test` (`test/infra/onDevice/native.test.ts`가 플러그인을 mock해 상태 매핑·타임아웃·스키마 전달 검사)                                                  |

자주 보는 문제:

| 증상                                                    | 원인 · 조치                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `devices`가 비어 있음 / `unauthorized`                  | USB 디버깅 허용 대화상자 다시 수락, 케이블(데이터 지원) 확인                                    |
| 설정 화면이 계속 *can't run private analysis*           | 미지원 기기이거나 AICore 미업데이트. Topics only로는 계속 테스트 가능                            |
| 분석 결과에 *Online analysis wasn't available* 배너     | debug token 미등록(Logcat의 `FirebaseAppCheck` 경고 확인) 또는 네트워크/할당량 문제               |
| `OnDeviceModel` 로그에 BUSY                             | AICore 앱별 할당량. 플러그인이 0.5s→1s→2s로 재시도하고, 계속되면 잠시 후 다시 시도               |
| release APK가 설치되지 않음                             | 서명되지 않은 APK. 아래 서명 값 설정                                                            |

## 6. Release(프로덕션) 빌드

1. 업로드 키를 만든다(한 번, 저장소 밖에 보관).

   ```powershell
   keytool -genkeypair -v -keystore $HOME\nda-release.jks -alias nda -keyalg RSA -keysize 2048 -validity 10000
   ```

2. `android/local.properties`(커밋 안 됨) 또는 환경 변수에 서명 값을 넣는다.

   ```properties
   ANDROID_KEYSTORE_PATH=C:/Users/<you>/nda-release.jks
   ANDROID_KEYSTORE_PASSWORD=...
   ANDROID_KEY_ALIAS=nda
   ANDROID_KEY_PASSWORD=...
   ```

3. `npm run android:release`로 빌드한다.
4. Play Integrity가 이 앱을 인정하도록 서명 키의 SHA-256을 Firebase 콘솔 → 프로젝트 설정 → NDA Analyzer Android → *SHA 인증서 지문*에 추가하고, App Check → 앱에서 *Play Integrity*를 등록한다. Play Integrity는 Play Console에 연결된 앱을 기준으로 판정하므로, 사이드로드한 release APK는 거부될 수 있다(심사용 배포 방식은 [mobile.md](mobile.md#위험--확인-필요)).

## 7. CI (GitHub Actions)

`android-build.yml`이 PR과 `main` push마다 실행된다: `npm run verify` → debug APK → Kotlin 단위 테스트 → release APK → APK 아티팩트 업로드. 필요한 Secrets:

| Secret                                                                                    | 없으면                                           |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `VITE_FIREBASE_*`, `VITE_APP_CHECK_SITE_KEY` (웹 배포와 공유)                              | 웹 빌드 실패                                     |
| `GOOGLE_SERVICES_JSON_B64` (`google-services.json`을 base64로)                             | APK는 빌드되지만 휴대폰에서 Firebase가 시작 안 됨 |
| `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | release APK가 서명 없이 만들어짐                 |

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("android\app\google-services.json")) | Set-Clipboard
```

## 8. 검증 기록 (2026-11-19, 에뮬레이터 `sdk_gphone64_x86_64`, Android 16 / API 36)

- `npm run android:debug`, `npm run android:release`: 빌드 성공(release는 서명 값이 없어 unsigned)
- `gradlew testDebugUnitTest`: 3개 통과 / `npm run verify`: 통과
- 앱 실행 → 네이티브 상태 `UNAVAILABLE`(에뮬레이터에는 Gemini Nano 없음) → Android 안내 문구 표시 → Topics only 강제
- `sample-nda.txt` 업로드 → 정규식 마스킹(6개 항목) → 전송
  - debug token 미등록: App Check 403 → 기기 내 결과로 대체(배너 표시)
  - debug token 등록 후: 네이티브 App Check 토큰으로 클라우드 Gemini 분석 성공(7개 위험)
- **미검증**: 실기기에서 Gemini Nano 다운로드·마스킹·분류·`ask_device`(지원 기기 필요), release 빌드의 Play Integrity
