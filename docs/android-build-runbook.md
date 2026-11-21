# Android 앱 빌드 · PC 설치 작업 지침 (다른 세션/브랜치 적용용)

`claude/webapp-ios-android-plan-6696db` 브랜치에서 Android 앱을 빌드하고 휴대폰(과 에뮬레이터)에 설치해 본 과정을, 다른 브랜치에서 같은 작업을 하는 세션이 그대로 따라 할 수 있게 정리한 문서다. 구조와 설계 이유는 [android.md](android.md), 휴대폰 사용자용 안내는 [android-install.md](android-install.md)에 있다. 이 문서는 **작업하는 쪽(에이전트)이 순서대로 실행하고 막히는 곳을 피하는 데** 초점을 둔다.

- 작성일: 2026-11-21
- 기준 커밋(이 저장소의 로컬 객체, worktree끼리 공유됨): `4b40545` feat(android): Capacitor Android 앱, `6942a27` docs: 설치 안내. 브랜치가 머지되면 이 해시 대신 `main`을 쓴다.
- 환경: Windows 11, Git Bash와 PowerShell, Node 24, Galaxy S24 실기기(Android 17), Android 에뮬레이터(API 36)

## 요약 (순서)

| 단계 | 할 일                                                    | 확인 방법                                                          |
| ---- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| 0    | 브랜치에 Android 지원이 있는지 확인                      | `ls android scripts/android.mjs`                                   |
| 1    | 없으면 `4b40545`를 가져오고 충돌 해결                    | `npx tsc -b`, `npm run verify` 통과                                |
| 2    | PC 도구(JDK 21, Android SDK) 확인, 없으면 설치           | `npm run android:doctor`가 JDK·SDK·adb ✓                           |
| 3    | 커밋하지 않는 설정 파일 준비(`.env`, `google-services.json`) | `android:doctor`의 google-services.json ✓                          |
| 4    | 빌드(debug, release)                                     | `android/app/build/outputs/apk/{debug,release}/*.apk` 생성         |
| 5    | 설치(휴대폰 USB 또는 에뮬레이터)                         | `npm run android:run`이 설치·실행까지 성공                         |
| 6    | App Check debug token 등록(기기마다)                     | 결과 화면 제목이 *Analysis*(배너 없음)                             |
| 7    | 동작 확인                                                | 아래 7절 체크리스트                                                |

## 0. 브랜치 상태 확인

```powershell
git branch --show-current; git status --short
```

```powershell
Test-Path android; Test-Path scripts\android.mjs; Test-Path src\infra\onDevice\native.ts
```

셋 다 `True`이면 1단계를 건너뛰고 2단계로 간다. `False`이면 1단계가 필요하다.

## 1. Android 지원 가져오기 (없는 브랜치만)

변경 범위는 `android/` 전체와 아래 파일이다. 전부 `4b40545` 한 커밋에 들어 있다.

- 새 파일: `capacitor.config.ts`, `scripts/android.mjs`, `src/infra/platform.ts`, `src/infra/onDevice/native.ts`, `test/infra/onDevice/native.test.ts`, `.github/workflows/android-build.yml`, `docs/android.md`
- 수정 파일: `package.json`(+`package-lock.json`), `.prettierignore`(`android` 추가), `.env.example`, `README.md`, `docs/README.md`, `docs/mobile.md`, `src/infra/firebase.ts`, `src/infra/download.ts`, `src/infra/debug/local.ts`, `src/features/setup/env.ts`, `test/features/setup/env.test.ts`

```powershell
git cherry-pick 4b40545 6942a27
```

`main`이 그 사이 많이 움직였다(이 문서를 쓰는 시점에 `origin/main`이 `7e930c8`). 아래 파일에서 충돌이 날 가능성이 높다.

| 파일                       | 해결 방법                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `package-lock.json`        | 충돌 구간을 고르지 말고 `package.json`만 정리한 뒤 `npm install`로 다시 만든다                                                             |
| `README.md`, `.env.example`, `docs/README.md` | 양쪽 내용을 모두 남기고 Android 섹션/변수만 추가                                                                         |
| `src/infra/firebase.ts`    | 브랜치의 변경을 유지하고 아래 3곳만 다시 적용                                                                                              |

`src/infra/firebase.ts`에 적용하는 3곳:

1. 온디바이스 모델 4개(`maskModel`, `classifyModel`, `askDeviceModel`, `createStrictOnDeviceModel`)를 `onDeviceModel(params)` 함수로 만든다. `isNativeApp`이면 `createNativeOnDeviceModel(params)`, 아니면 기존 `getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams })`를 돌려준다. **어떤 경우에도 클라우드로 넘어가는 모드를 쓰지 않는다(CLAUDE.md 하드 룰).**
2. App Check: `isNativeApp`이면 `CustomProvider({ getToken: nativeAppCheckToken })`, 아니면 기존 reCAPTCHA. 웹 전용 `FIREBASE_APPCHECK_DEBUG_TOKEN` 설정은 `import.meta.env.DEV && !isNativeApp`일 때만 한다.
3. `createAgentModel`의 `PREFER_IN_CLOUD` 분기는 `!isNativeApp`일 때만 쓴다(Android 앱은 SDK의 브라우저 온디바이스 대체가 없으므로 에이전트가 직접 대체).

충돌을 풀었으면 반드시 실행한다.

```powershell
npm install
```

```powershell
npx tsc -b
```

```powershell
npm run verify
```

브랜치에 Topics + 마스킹 텍스트 같은 최신 `main`의 UI 변경이 이미 있으면, 7절의 화면 기대값이 이 문서와 다를 수 있다(웹 소스가 곧 앱 화면이다). 기대값은 그 브랜치의 웹 동작을 기준으로 본다.

## 2. PC 도구 (사용자 폴더에 설치, 관리자 권한 불필요)

먼저 점검한다. 이 PC에는 이미 설치되어 있고 사용자 환경 변수(`JAVA_HOME`, `ANDROID_HOME`, PATH)도 설정되어 있다.

```powershell
npm run android:doctor
```

JDK, SDK, `platforms`, `build-tools`, `adb`가 모두 ✓이면 3단계로 간다. 아래는 **없는 PC에서만** 하는 설치다. 도구 설치와 SDK 라이선스 동의는 사용자의 동의를 받은 뒤 진행한다.

| 도구                                   | 위치                                  | 받는 곳                                                                                              |
| -------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| JDK 21 (Temurin)                       | `%LOCALAPPDATA%\Programs\jdk-21`      | `https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse` (zip)      |
| Android 명령줄 도구                    | `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest` | `https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip` (번호는 바뀔 수 있음. [developer.android.com/studio](https://developer.android.com/studio#command-line-tools-only) 확인) |

압축을 푼 뒤 환경 변수(`JAVA_HOME`, `ANDROID_HOME`, PATH에 `jdk-21\bin`, `platform-tools`, `cmdline-tools\latest\bin`)를 사용자 범위로 설정한다. 그다음 라이선스와 패키지:

```powershell
# 'y' 40줄을 파일로 만들어 입력으로 넘긴다. `yes | sdkmanager`로 파이프하면 Git Bash가 멈춘다.
Set-Content "$env:TEMP\sdk-yes.txt" (@('y') * 40) -Encoding ascii
$sdk = "$env:LOCALAPPDATA\Android\Sdk"; $bin = "$sdk\cmdline-tools\latest\bin"
$env:JAVA_HOME = "$env:LOCALAPPDATA\Programs\jdk-21"; $env:Path = "$env:JAVA_HOME\bin;$env:Path"
cmd /c "`"$bin\sdkmanager.bat`" --sdk_root=`"$sdk`" --licenses < `"$env:TEMP\sdk-yes.txt`""
cmd /c "`"$bin\sdkmanager.bat`" --sdk_root=`"$sdk`" platform-tools platforms;android-36 build-tools;36.0.0 < `"$env:TEMP\sdk-yes.txt`""
```

에뮬레이터가 필요하면(실기기가 있으면 생략. 디스크 약 10GB 사용):

```powershell
cmd /c "`"$bin\sdkmanager.bat`" --sdk_root=`"$sdk`" emulator system-images;android-36;google_apis;x86_64 < `"$env:TEMP\sdk-yes.txt`""
cmd /c "echo no| `"$bin\avdmanager.bat`" create avd --force -n nda_test -k system-images;android-36;google_apis;x86_64 -d pixel_8"
```

- 이 PC의 CPU 가상화 표시는 꺼져 있다고 나오지만 Windows 하이퍼바이저(WHPX)로 에뮬레이터가 동작한다(`emulator -accel-check`로 확인).
- 에뮬레이터에는 Gemini Nano가 없다. 기기 내 모델 경로는 지원 실기기에서만 확인된다.
- 디스크가 부족하면 `system-images`를 지운다. 이 PC는 C: 여유가 약 19GB이고, Chrome 기기 내 모델은 여유 공간이 10GB 아래로 내려가면 지워진다.

## 3. 커밋하지 않는 설정 파일

둘 다 `.gitignore`에 들어 있다. 커밋하지 않는다.

1. **`.env`**: `.env.example`을 복사해 채우거나, 이미 있는 메인 체크아웃의 `.env`를 복사한다. worktree(`.claude/worktrees/<이름>`)에는 `.env`가 없으므로 저장소 루트의 것을 복사한다.

   ```powershell
   Copy-Item ..\..\..\.env .env
   ```

   release(프로덕션) 빌드는 `VITE_APP_CHECK_SITE_KEY`가 비어 있으면 일부러 실패한다([vite.config.ts](../vite.config.ts)).

2. **`android/app/google-services.json`**: Firebase CLI로 받는다(로그인되어 있어야 한다: `npx -y firebase-tools@latest projects:list`).

   ```powershell
   npx -y firebase-tools@latest apps:sdkconfig ANDROID 1:296304936932:android:815162c387cf6e3f4969f1 -o android/app/google-services.json
   ```

   이 프로젝트의 Android 앱은 이미 등록되어 있다(`apps:list`로 확인). 새 Firebase 프로젝트에 등록해야 하면 `apps:create android "<이름>" --package-name com.contractfirebase.ndaanalyzer`인데, 프로젝트를 바꾸는 일이므로 사용자 승인을 받는다.

`android/local.properties`(`sdk.dir=`)는 `scripts/android.mjs`가 없으면 만들어 준다.

## 4. 빌드

```powershell
npm run android:debug
```

```powershell
npm run android:release
```

스크립트가 하는 일: `ocr:assets` → `tsc -b` → `vite build`(debug는 `--mode android-debug`) → `cap sync android` → `gradlew assembleDebug|assembleRelease`. 웹 소스를 고치면 다시 같은 명령을 실행하면 반영된다.

| 종류    | App Check      | 디버그 도구 | 산출물                                                              |
| ------- | -------------- | ----------- | ------------------------------------------------------------------- |
| debug   | debug provider | 켜짐        | `android/app/build/outputs/apk/debug/app-debug.apk`                 |
| release | Play Integrity | 꺼짐        | `.../apk/release/app-release-unsigned.apk`(서명 값이 없을 때)       |

- 처음 한 번은 Gradle 8.14.3과 의존성을 받느라 수 분 걸린다. **도구 호출의 foreground 한도(최대 10분)를 넘을 수 있으니 백그라운드로 실행하고 끝날 때까지 기다린다.**
- release는 서명 값(`android/local.properties`의 `ANDROID_KEYSTORE_PATH` 등)이 없으면 unsigned라 설치할 수 없다. 휴대폰 테스트에는 debug를 쓴다.
- 공유용 사본: `build/nda-analyzer-0.1.0-debug.apk`로 복사해 둔다(`build/`는 git에서 제외됨).
- 빌드가 끝나면 네이티브 단위 테스트도 돌린다.

  ```powershell
  Set-Location android; .\gradlew.bat testDebugUnitTest --console=plain
  ```

## 5. 설치

이 문서의 `adb` 명령은 PATH에 `platform-tools`가 있다고 가정한다. 새로 만든 환경 변수는 이미 열려 있던 셸에는 반영되지 않으므로, `adb`를 찾지 못하면 `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe` 전체 경로로 실행하거나 셸을 새로 연다. `npm run android:*` 스크립트는 PATH와 무관하게 SDK 위치를 직접 찾는다.

### 실기기 (권장)

휴대폰에서: 설정 → 휴대전화 정보 → 소프트웨어 정보 → **빌드번호 7번 탭** → 개발자 옵션 → **USB 디버깅** 켜기. Galaxy에서 연결이 막히면 설정 → 보안 및 개인정보 보호 → **자동 차단기**를 끈다(테스트 후 다시 켬). 케이블을 꽂고 휴대폰의 "USB 디버깅 허용"을 누른다.

```powershell
npm run android:doctor
```

`devices`에 `device`로 보여야 한다. `unauthorized`면 휴대폰에서 허용 창을 다시 누르거나(케이블을 뺐다 꽂음, 개발자 옵션 → USB 디버깅 권한 승인 취소), `adb kill-server` 후 다시 시도한다. 설치와 실행:

```powershell
npm run android:run
```

### 에뮬레이터

```powershell
Start-Process "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -ArgumentList '-avd','nda_test','-no-window','-no-audio','-no-boot-anim','-gpu','swiftshader_indirect','-no-snapshot'
```

부팅은 `adb shell getprop sys.boot_completed`가 `1`이 될 때까지 기다린다. 이후 `npm run android:run`은 같다. 끝나면 `adb emu kill`로 종료한다.

## 6. App Check debug token 등록 (기기마다 1회, 필수)

debug 앱은 설치(데이터 삭제 포함)할 때마다 기기만의 토큰을 만든다. 등록 전에는 온라인 분석이 `403 App attestation failed`로 거부되고 앱은 기기에서 만든 결과로 대체한다. 이것은 앱 오류가 아니라 이 단계가 빠진 것이다.

1. 토큰은 로그에서 찾는다(앱을 설치한 뒤 한 번 분석을 시도하면 기록된다).

   ```powershell
   npm run android:logcat
   ```

   `FirebaseAppCheck`의 `Debug token was rejected by server. Register it with: firebase appcheck:debugtokens:create <토큰> ...` 줄이다.

2. 등록한다. **`--display-name`을 매번 다르게 준다.** 기본 이름(`<사용자>@<호스트>`)이 이미 있으면 "A token with the display name ... already exists"로 실패하는데, 이때 `--force`를 쓰면 **기존 토큰(다른 기기)을 덮어쓰므로 쓰지 않는다.**

   ```powershell
   npx -y firebase-tools@latest appcheck:debugtokens:create <토큰> --display-name "galaxy-s24-test" --project contract-firebase --app 1:296304936932:android:815162c387cf6e3f4969f1
   ```

3. 앱 결과 화면의 *Try online again*을 누른다. 제목이 *Analysis*로 바뀌고 노란 배너가 사라지면 성공이다.

주의:

- 토큰은 비밀값이다. 문서, 커밋, 채팅, 스크린샷에 쓰지 않는다(출력할 때 `sed`로 가린다).
- 토큰 등록은 Firebase 프로젝트의 접근 설정을 바꾸는 일이므로 **사용자 승인을 받은 뒤** 한다.
- 테스트가 끝나면 지운다(`appcheck:debugtokens:list` → `appcheck:debugtokens:delete <리소스 ID>`). 이 PC에는 에뮬레이터용과 S24용 두 개가 등록되어 있을 수 있다.

## 7. 동작 확인

샘플은 `samples/`의 가상 NDA만 쓴다. 실기기에 넣으려면(Git Bash에서는 `export MSYS_NO_PATHCONV=1`을 먼저 한다):

```powershell
adb push samples\sample-nda.txt /sdcard/Download/sample-nda.txt
```

| 단계 | 할 일                                  | 정상 결과                                                                                                      |
| ---- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1    | 앱 실행                                | *Set up private analysis* 화면, 하단 *Debug* 바(debug 빌드)                                                    |
| 2    | 설정 화면                              | Nano 지원 기기: 사용 가능 또는 모델 받기. 미지원(에뮬레이터, Galaxy S24): *"This phone can't run private analysis."* |
| 3    | *Continue* → *New analysis* → 파일 선택 | 미지원 기기는 Topics only만 선택 가능                                                                          |
| 4    | `sample-nda.txt` 업로드                | 가려진 항목 요약이 즉시 나옴(아래 참고)                                                                        |
| 5    | *Send for analysis*                    | *Analysis* 결과. 토큰 미등록이면 *Quick analysis · Made on this device*와 노란 배너                            |
| 6    | Debug 바 펼침                          | 성공한 호출은 `in_cloud (STOP)`. `STOP`은 응답이 정상 종료됐다는 뜻                                            |

- **마스킹이 로딩 없이 바로 끝나는 것은 정상이다**: 기기 내 모델을 못 쓰면 `skipModel`로 정규식만 돌린다(이메일, 전화, 계좌, 금액, 일부 회사명). 이름·주소는 가려지지 않는다. 그래서 정규식만 거친 텍스트는 클라우드로 보내지 않고 Topics only를 강제한다(CLAUDE.md 하드 룰).
- 데스크톱 Chrome에서 `chrome://inspect/#devices`로 앱 WebView를 열면 콘솔과 Network를 볼 수 있다(debug 빌드만). Network에서 Gemini 요청 본문에 원문과 실명이 없는지 확인한다.
- Galaxy S24는 Gemini Nano(ML Kit Prompt API) 지원 기기 목록에 없다(Samsung은 S25부터). 로그에 `606-FEATURE_NOT_FOUND: Feature 636 is not available`이 보이는 것이 그 증거다. 기기 내 분석은 목록에 있는 기기(Pixel 9 이상, Galaxy S25 이상 등)에서만 확인할 수 있다.

## 8. 자주 막히는 곳

| 증상                                                                                   | 원인과 해결                                                                                                                            |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `gradlew.bat is not recognized`                                                        | 작업 디렉터리에서 상대 실행이 안 됨. 절대 경로로 실행한다(`scripts/android.mjs`는 이미 그렇게 함). 직접 실행할 땐 PowerShell `Start-Process -FilePath <절대경로>\gradlew.bat -WorkingDirectory <android 폴더> -Wait` 사용 |
| `SDK location not found`                                                               | `android/local.properties`에 `sdk.dir=C:/Users/<사용자>/AppData/Local/Android/Sdk` 작성(슬래시 사용). 스크립트가 자동 생성                  |
| `Could not resolve project :capacitor-preferences` 같은 플러그인 오류                  | npm 플러그인을 추가/삭제한 뒤 동기화를 안 함. `npx cap sync android`                                                                  |
| `Module was compiled with an incompatible version of Kotlin ... 2.4.0, expected 2.2.0` | Kotlin Gradle 플러그인이 낮음. `android/build.gradle`을 `kotlin-gradle-plugin:2.4.0`으로(ML Kit 의존성이 2.4로 빌드됨)                  |
| `Unresolved reference 'numInt'` 등 `JsonSchema` 오류, `Cannot access class JsonObject` | `kotlinx-serialization-json`을 컴파일 의존성에 추가(`android/app/build.gradle`에 있음)                                                 |
| `This API is part of an experimental public preview`                                   | 플러그인 클래스에 `@OptIn(PublicPreviewAPI::class)`                                                                                    |
| `FirebaseAIOnDevice.checkStatus is deprecated`                                         | `firebase-ai` 18.x는 `GenerativeModel.onDeviceExtension`(`checkStatus`, `download`, `warmUp`)을 쓴다. BoM `35.2.0`, `firebase-ai-ondevice:16.0.0-beta08` |
| `sdkmanager --licenses`에서 멈춤, Git Bash가 먹통                                      | `yes \|` 파이프 대신 위 2절처럼 입력 파일 리다이렉트. 멈춘 bash 프로세스는 종료한다                                                    |
| `adb push ... C:/Program Files/Git/sdcard/...` 경로가 이상함                           | Git Bash의 경로 변환. `export MSYS_NO_PATHCONV=1` 후 실행                                                                              |
| 화면 캡처 PNG가 열리지 않음("unrecognized bytes ef bb bf")                              | PowerShell의 `>` 리다이렉트가 바이너리를 깨뜨림. **Git Bash**에서 `adb exec-out screencap -p > 파일.png`                              |
| 화면 탭 좌표가 어긋남                                                                  | 캡처 이미지 표시 크기와 실제 해상도 비율이 다름(예: 1080x2340 기기를 923px로 표시하면 ×1.17). 원래 해상도 좌표로 `adb shell input tap x y`  |
| `adb devices`에 기기가 `unauthorized`                                                  | 5절 참고                                                                                                                               |
| 줄바꿈 경고 `LF will be replaced by CRLF`                                              | `core.autocrlf=true` 때문의 무해한 경고. 다만 CRLF 파일(`src/features/setup/env.ts` 등)에 문자열 치환 스크립트를 쓸 때는 먼저 줄바꿈을 정규화한다 |
| `npm run verify`에서 Prettier가 `android/` 파일을 지적                                 | `.prettierignore`에 `android`가 있는지 확인(`docs`도 제외 대상)                                                                       |
| 로그에 App Check 토큰이 대량으로 찍힘                                                   | Capacitor 브리지 로그가 켜진 것. `capacitor.config.ts`의 `loggingBehavior: "none"`을 유지한다(켜면 토큰과 계약서 일부가 Logcat에 남음)    |

## 9. 작업 규칙 (에이전트용)

- **사용자 승인이 필요한 일**: SDK 라이선스 동의, 도구 설치, Firebase에 Android 앱 등록, debug token 등록과 삭제, `google-services.json`이나 `.env` 생성. 승인은 일마다 따로 받는다(이전 승인을 다른 기기·다른 토큰으로 넓히지 않는다).
- **커밋하지 않는 것**: `.env`, `android/app/google-services.json`, `android/local.properties`, 키스토어, APK(`build/`, `android/app/build/`), debug token. 커밋 전에 `git add -A -n . | grep -E "google-services|local.properties|\.jks|\.env$|/build/"`가 비어 있는지 확인한다.
- **오래 걸리는 명령**(Gradle 첫 빌드, SDK 설치, 에뮬레이터)은 백그라운드로 돌리고, 멈춘 작업은 정지시킨다. foreground는 최대 10분이다.
- **원문 보호**: Android 네이티브 플러그인은 `ONLY_ON_DEVICE`만 쓴다. 로그에 프롬프트·모델 출력·토큰을 남기지 않는다. 브리지 로깅을 켜지 않는다.
- 웹 코드와 같은 규칙을 따른다: 상수·타입은 한 곳에 정의하고, 프롬프트·스키마·예산은 `shared/`가 단일 원본이다(Kotlin의 `JsonSchemaConverter`도 `shared/schemas`를 변환해 쓴다).
- 다른 세션이 이 저장소의 같은 Android 기기를 동시에 쓰면 `adb install`이 서로 덮어쓴다. 한 번에 한 세션만 기기를 쓴다.

## 10. 이 브랜치에서의 검증 기록

- `npm run android:debug`, `npm run android:release`(unsigned) 성공, `gradlew testDebugUnitTest` 3개, `npm run verify` 348개 통과
- 에뮬레이터(API 36): 설정 화면에서 기기 내 모델 `UNAVAILABLE` → Topics only 강제 → 샘플 NDA 업로드 → 토큰 등록 후 온라인 분석 성공
- Galaxy S24(Android 17): 같은 흐름. 기기 내 모델은 지원 목록에 없어 불가, 토큰 등록 후 온라인 분석 `in_cloud (STOP)`, *Analysis* 결과
- **미검증**: Gemini Nano가 지원되는 실기기의 다운로드·마스킹·분류·`ask_device`, release 빌드의 Play Integrity, GitHub Actions에서의 `android-build.yml` 실행
