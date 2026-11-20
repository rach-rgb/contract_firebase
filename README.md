# 계약서 분석 Web App (Firebase AI Logic)

Firebase AI Logic(Gemini)을 사용하는 계약서 분석 웹 애플리케이션입니다. 설계 문서는 [docs/](docs/README.md)를 참고하세요.

## 개발 프로세스

### 1. 가상환경 (venv)

사전 요구사항: Python 3.x

**생성** (최초 1회, 프로젝트 루트에서 실행)

```bash
py -m venv venv
```

macOS / Linux에서는 `python3 -m venv venv`를 사용합니다.

**활성화**

| 환경               | 명령                           |
| ------------------ | ------------------------------ |
| Windows PowerShell | `.\venv\Scripts\Activate.ps1`  |
| Windows CMD        | `venv\Scripts\activate.bat`    |
| Git Bash           | `source venv/Scripts/activate` |
| macOS / Linux      | `source venv/bin/activate`     |

활성화되면 프롬프트 앞에 `(venv)`가 표시됩니다.

PowerShell에서 스크립트 실행이 차단되면 현재 사용자에 한해 아래 명령으로 허용합니다.

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

**비활성화**

```bash
deactivate
```

> `venv/`는 `.gitignore`에 포함되어 커밋되지 않습니다.

### 2. CLI 설치

사전 요구사항: Node.js 20 이상(npm 포함)

**Firebase CLI** — 별도 설치 없이 `npx -y firebase-tools@latest <명령>`으로 실행하는 것을 기본으로 합니다. 전역 설치를 원하면:

```bash
npm install -g firebase-tools
firebase --version
firebase login
```

원격 환경 등 브라우저를 열 수 없으면 `firebase login --no-localhost`를 사용합니다.

**gcloud CLI** — reCAPTCHA Enterprise 키 생성, API 활성화에 사용합니다(Firebase CLI에는 해당 기능이 없음).

| 환경    | 설치 방법                                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------- |
| Windows | [설치 프로그램](https://cloud.google.com/sdk/docs/install) 실행 (또는 `winget install Google.CloudSDK`) |
| macOS   | `brew install --cask google-cloud-sdk`                                                                  |
| Linux   | [공식 안내](https://cloud.google.com/sdk/docs/install)의 패키지/아카이브 설치                           |

```bash
gcloud --version
gcloud auth login
gcloud config set project <project-id>
```

Windows에서 설치 직후 `gcloud`를 찾지 못하면 터미널을 새로 열어 PATH를 갱신합니다.

**CLI로 Firebase 프로젝트/앱/App Check 구성** (콘솔 대신 사용 가능)

```bash
# 프로젝트와 웹 앱 생성, SDK 설정 확인 (VITE_FIREBASE_* 값)
npx -y firebase-tools@latest projects:create <project-id> --display-name "<name>"
npx -y firebase-tools@latest apps:create web <app-name> --project <project-id>
npx -y firebase-tools@latest apps:sdkconfig WEB <app-id>

# reCAPTCHA Enterprise 키 생성 (VITE_APP_CHECK_SITE_KEY)
gcloud services enable recaptchaenterprise.googleapis.com firebaseappcheck.googleapis.com --project <project-id>
gcloud recaptcha keys create --display-name="<name>" --web \
  --domains="<project-id>.web.app,<project-id>.firebaseapp.com,localhost" \
  --integration-type=SCORE --project <project-id>
```

생성한 키를 App Check 앱에 등록하는 CLI 명령은 없으므로, Firebase 콘솔 → App Check에서 등록하거나 App Check REST API(`recaptchaEnterpriseConfig`)를 사용합니다.

### 3. 앱 실행을 위한 사전 작업

1. **환경 변수**: `.env.example`을 `.env`로 복사하고 `VITE_*` 값을 채웁니다. 값 확인 위치는 아래 표를 참고하세요.

   | 변수                                                                                                                                                                          | 값을 얻는 곳                                                                                                                                                       |
   | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | Firebase 콘솔 → 프로젝트 설정 → 일반 → 내 앱 → 웹 앱(`</>`) → SDK 설정 및 구성(`firebaseConfig`)                                                                   |
   | `VITE_APP_CHECK_SITE_KEY`                                                                                                                                                     | Google Cloud 콘솔 → reCAPTCHA Enterprise → 키 만들기(웹, 도메인에 `<project>.web.app`과 `localhost` 추가) → 사이트 키                                              |
   | `VITE_APP_CHECK_DEBUG_TOKEN`                                                                                                                                                  | (로컬 개발용, 선택) 비워두고 `npm run dev` 실행 → 브라우저 콘솔에 출력된 토큰을 Firebase 콘솔 → App Check → 앱 → 디버그 토큰 관리에 등록 → 같은 값을 `.env`에 입력 |

2. **AI Logic 프로비저닝**: `firebase.json`이 있는 루트에서 실행합니다(생략하면 `PERMISSION_DENIED`).

   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest projects:list
   npx -y firebase-tools@latest use <project-id>
   npx -y firebase-tools@latest init ailogic
   ```

3. **App Check 설정**: Firebase 콘솔 → App Check → 웹 앱 등록 → 공급자 reCAPTCHA Enterprise 선택, 위에서 만든 사이트 키 입력. 동작을 확인한 뒤 Firebase AI Logic(Gemini Developer API) 요청에 대해 **시행(Enforce)**을 켭니다.

4. **로컬 실행**: 데스크톱 Chrome 148 이상에서 확인합니다.

   ```bash
   npm install
   npm run dev
   ```

> 협업자는 각자 `npm run dev`로 로컬 실행하고 개별 App Check 디버그 토큰을 사용합니다. 심사위원 공유(프리뷰 채널)와 토큰 소모 방어는 [docs/operations.md](docs/operations.md)를 참고하세요.

> `VITE_*` 값은 브라우저 번들에 포함되므로 비밀이 아닙니다. 접근 제어는 App Check로 합니다. `.env`는 커밋하지 않습니다.

## 배포 프로세스

```bash
npm run build
npx -y firebase-tools@latest deploy --only hosting
```

배포 후 `https://<project>.web.app`에서 접속합니다. 온디바이스 마스킹은 온디바이스 AI를 지원하는 데스크톱 Chrome 148 이상에서만 동작합니다. 분석 대상은 영어 계약서입니다.

### 온디바이스 AI (Gemini Nano) 확인 체크리스트

로컬 테스트 시 `AI/api-not-enabled`가 뜨는 경우 아래 항목을 순서대로 확인하세요.

1. **Chrome 버전**: 데스크톱 Chrome 148 이상 사용 (모바일/태블릿 미지원). 이전 버전은 아래 플래그가 필요합니다.
2. **플래그 활성화 (`chrome://flags`)**: `#prompt-api-for-gemini-nano-multimodal-input` 등 Prompt API 관련 플래그를 `Enabled`로 설정 후 브라우저 재시작
3. **모델 상태 확인 (`chrome://on-device-internals`)**: Optimization Guide On-Device Model 상태가 다운로드 완료/사용 가능인지 확인
4. **하드웨어/저장공간**: 공식 Chrome Built-in AI 요구사항(여유 디스크 공간 및 GPU/RAM 조건) 충족 여부 확인 (미충족 시 앱에서는 **Strict mode (SCR only)**로 우회 테스트 가능)
