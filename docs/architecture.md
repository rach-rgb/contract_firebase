# 아키텍처

## 개요
서버리스 정적 웹앱. 클라이언트(Web)에서 Firebase AI Logic Web SDK의 **hybrid inference**로
Gemini Nano(온디바이스)와 클라우드 Gemini를 직접 호출한다. 별도 백엔드(Cloud Functions)는 두지 않는다.

> 근거: Firebase 문서 [Hybrid inference – Web](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started),
> [Models](https://firebase.google.com/docs/ai-logic/models) (2026-11-13 확인)

## 기술 스택 (결정)

> MVP(1차 배포)에서는 `.txt` 업로드, 모델명 상수, Hosting + AI Logic + App Check만 사용한다.
> PDF 처리, Auth, Firestore, Remote Config는 MVP 이후 — 범위는 [requirements.md](requirements.md#mvp-범위-1차-배포) 참고.

| 영역 | 선택 | 비고 |
|------|------|------|
| Frontend | Vite + TypeScript + React (SPA) | |
| AI SDK | `firebase` ≥ 12.5.0 (`firebase/ai`) | hybrid inference 최소 버전 |
| Gemini 백엔드 | Gemini Developer API (`GoogleAIBackend`) | 데이터 정책 때문에 유료 티어/Agent Platform 검토 필요 |
| 클라우드 모델 | `gemini-3.8-flash` (Stable) | Remote Config로 관리 |
| 온디바이스 모델 | Gemini Nano (Chrome 내장 Prompt API) | |
| 문서 처리 | `pdfjs-dist` (텍스트 추출), 필요 시 Tesseract.js | 온디바이스는 PDF 입력 미지원 |
| 보안 | App Check (reCAPTCHA Enterprise), Firebase Auth | |
| 저장 (선택) | Firestore — 마스킹된 분석 결과만 | [data-model.md](data-model.md) |
| 설정 | Remote Config — 모델명 | |
| 배포 | Firebase Hosting | |
| Cloud Storage | 사용하지 않음 | 클라우드로 보내는 것은 마스킹된 텍스트뿐이라 20MB 인라인 한도 문제 없음 |

## 모델 인스턴스와 Inference Mode

| 용도 | Mode | 이유 |
|------|------|------|
| 마스킹 | `InferenceMode.ONLY_ON_DEVICE` | Nano를 못 쓰면 예외. 원문이 클라우드로 새는 경로 차단 |
| 분석 (1차) | `InferenceMode.ONLY_IN_CLOUD` | 실패 원인을 앱에서 직접 처리 |
| 분석 (fallback) | `InferenceMode.ONLY_ON_DEVICE` | 청크 단위 간이 분석 프롬프트 사용 |

- **금지**: 마스킹에 `PREFER_ON_DEVICE`를 쓰지 않는다. Nano가 없거나 다운로드 중이면 원문을 클라우드로 보낸다.
- 분석 fallback은 SDK 자동 fallback(`PREFER_IN_CLOUD`) 대신 앱 레벨 try/catch로 구현한다.
  - 실패 원인(App Check, 할당량, 네트워크)별로 대응하고 UI에 "간이 분석"을 표시하기 위함.
  - 온디바이스는 토큰 한도가 작아 클라우드와 같은 프롬프트를 그대로 쓸 수 없음.

## 온디바이스 제약 (문서 기준)
- 데스크톱 Chrome 139 이상. 저장 공간이 충분해야 함(최초 모델 다운로드).
- `initializeDeviceModel()`은 사용자 동작(버튼 클릭 등) 안에서, 첫 프롬프트 전에 호출.
- `ONLY_ON_DEVICE`는 모델 다운로드가 끝날 때까지 대기(수 분 걸릴 수 있음).
- 입력: 텍스트, JPEG/PNG 이미지만. **PDF/오디오/비디오, 파일 URL은 미지원.**
- 이미지 입력은 Chrome flag `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` 필요.
- 최대 **9,216 토큰**, 단발(single-turn) 요청만. 채팅·도구(function calling, grounding 등) 미지원.
- Structured output(JSON, enum) 지원. 설정 파라미터 이름은 구현 시 SDK 문서로 확인.
- Firebase 콘솔 AI 모니터링에 온디바이스 요청은 기록되지 않음.

## 데이터 흐름

```
[브라우저]
 업로드(PDF) ─▶ pdfjs 텍스트 추출 ─▶ 조항/페이지 단위 청크 분할 (≤ 9,216 토큰, 프롬프트 포함)
     │
     ▼
 1차 정규식 마스킹 (이메일, 전화, 사업자/주민번호, 금액, 날짜, 계좌)
     │
     ▼
 Gemini Nano [ONLY_ON_DEVICE] ─▶ 개체 목록(JSON) 반환 (문서 재작성 아님)
     │
     ▼
 코드로 placeholder 치환 ([PARTY_A], [AMOUNT_1] ...)
 매핑(placeholder↔원문)은 메모리에만 보관
     │
     ▼
 정규식 재검사 + 사용자 확인 화면  ── 승인 ──┐
                                              ▼
                     Cloud Gemini [ONLY_IN_CLOUD] (App Check)
                         │ 성공             │ 실패
                         ▼                  ▼
                   구조화 분석 결과     Nano [ONLY_ON_DEVICE] 청크별 간이 분석
                         └────────┬─────────┘
                                  ▼
                 placeholder 복원 후 표시 (선택: 마스킹 결과만 Firestore 저장)
```

## 코드 골격 (참고)

```ts
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";

const ai = getAI(app, { backend: new GoogleAIBackend() });

// 마스킹: 온디바이스 전용
const maskModel = getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE });

// 분석: 클라우드 전용 (실패 시 앱에서 maskModel 계열 온디바이스 인스턴스로 fallback)
const cloudModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
  inCloudParams: {
    model: "gemini-3.8-flash", // Remote Config 값으로 대체
    generationConfig: { responseMimeType: "application/json", responseSchema },
  },
});
```

## 사전 작업
- `firebase.json`이 있는 디렉터리에서 `npx -y firebase-tools@latest init ailogic` (프로비저닝 필수)
- Web 앱 등록, App Check(reCAPTCHA Enterprise) 설정, 개발용 debug token은 `.env`로만 주입
