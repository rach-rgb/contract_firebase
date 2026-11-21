# 설계 문서 (docs/)

NDA 계약서 분석 Web App (Firebase AI Logic) 설계 문서 모음.
온디바이스(Gemini Nano)로 마스킹 → 클라우드 Gemini로 분석 → 실패 시 온디바이스 fallback.

| 문서 | 내용 |
|------|------|
| [requirements.md](requirements.md) | 요구사항 / 사용자 시나리오 / 미결 사항 |
| [architecture.md](architecture.md) | 기술 스택, Inference Mode 결정, 온디바이스 제약, 데이터 흐름 |
| [analysis-process.md](analysis-process.md) | 계약서 분석 프로세스 흐름도(mermaid), 단계별 Rule / Nano / Cloud 구분, 모드·실패 처리 |
| [data-model.md](data-model.md) | 데이터 보관 원칙, Firestore 모델, Security Rules |
| [prompts.md](prompts.md) | 마스킹·분석 프롬프트 및 구조화 출력(JSON schema) |
| [operations.md](operations.md) | 협업자/심사위원 공유 방식, 토큰 소모 방어, 접근 제어 (Spark 플랜 기준) |
| [ui-ux.md](ui-ux.md) | UI/UX 개선안, 시각 언어, 단계별 개선 (프로토타입: [design/prototype.html](design/prototype.html), 계약서 유형·마스크 편집·사용 기록 시안: [design/proposals/](design/proposals/)) |
| [ui-glossary.md](ui-glossary.md) | 화면 문구 용어 규칙(SCR·on-device·masking 등 대체어), 공유 방식 이름, 공통 문구 상수 위치 |
| [evaluate.md](evaluate.md) | 실제 공개 계약서(ContractNLI, CUAD) 다운로드, 평가 스크립트 작성 규칙, 주입 탐지 평가 |
| [android.md](android.md) | Android 앱 구성, debug/release 빌드, 실기기 설치·점검 시나리오·디버깅 도구, CI |
| [android-build-runbook.md](android-build-runbook.md) | Android 앱 빌드·PC 설치 작업 지침(다른 브랜치·세션 적용용): 가져오기, 도구, 빌드, 설치, 토큰, 막히는 곳 |
| [android-install.md](android-install.md) | 휴대폰 테스트: APK 설치, 동작 확인 단계, 문제 해결 |
| [mobile.md](mobile.md) | Android / iOS 확장 계획: Capacitor 셸 + 네이티브 온디바이스 플러그인, CI 자동 빌드, 테스트·디버깅 방법 |
| [hackathon.md](hackathon.md) | #BuildHybridAI 2026 해커톤 요구사항 / 심사 기준 / 제출 체크리스트 |
| [devpost.md](devpost.md) | Devpost 제출용 영문 설명문 초안 |
