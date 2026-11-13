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

### 2. 앱 실행을 위한 사전 작업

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

4. **로컬 실행**: 데스크톱 Chrome 139 이상에서 확인합니다.

   ```bash
   npm install
   npm run dev
   ```

> `VITE_*` 값은 브라우저 번들에 포함되므로 비밀이 아닙니다. 접근 제어는 App Check로 합니다. `.env`는 커밋하지 않습니다.

## 배포 프로세스

```bash
npm run build
npx -y firebase-tools@latest deploy --only hosting
```

배포 후 `https://<project>.web.app`에서 접속합니다. 마스킹·분석은 온디바이스 AI를 지원하는 데스크톱 Chrome 139 이상에서만 동작합니다.
