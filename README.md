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

## 배포 프로세스

(추가 예정)
