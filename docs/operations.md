# 접근 제어 및 운영 방식

개발 기간(협업자)과 심사 기간(심사위원)에 웹앱을 어떻게 공유하고, Gemini 토큰 소모를 어떻게 방어할지 정리한다.

## 전제와 제약

- **Firebase Spark(무료) 플랜 고정**: Cloud Functions를 쓸 수 없으므로 서버 측 초대 코드 검증(App Check 커스텀 프로바이더)은 채택하지 않는다.
- Gemini는 브라우저에서 Google API로 직접 호출된다. 페이지 접근을 막아도 **API 호출 자체는 서버가 검증하지 못한다.** 따라서 비밀번호/링크 제한은 "차단"이 아니라 "억제" 수단이다.
- IP 제한은 Firebase Hosting이 지원하지 않고(Cloudflare/Cloud Armor 등 외부 구성 필요), 이 목적에는 맞지 않아 채택하지 않는다.
- Spark에서 Gemini Developer API는 무료 한도 안에서만 동작한다. 한도를 넘으면 과금이 아니라 호출 실패다. **최악의 경우는 쿼터 소진**이다.

## 방어 계층

| 계층 | 내용 | 상태 |
|------|------|------|
| App Check (reCAPTCHA Enterprise) | 등록된 도메인 밖의 호출·봇 차단. AI Logic 요청에 **시행(Enforce)** 적용 | 적용 (코드: `src/infra/firebase.ts`) |
| App Check 키 누락 방지 | `VITE_APP_CHECK_SITE_KEY`가 없으면 프로덕션 빌드를 실패시킴 (`vite.config.ts`). 키 없이 App Check가 조용히 꺼진 채 배포되는 것을 막는다 | 적용 |
| Limited-use App Check 토큰 | `useLimitedUseAppCheckTokens: true`로 토큰 재생 방지 | 적용 |
| AI Logic 사용자별 rate limit | 콘솔에서 사용자당 분당 요청 수를 낮게 설정 | 콘솔 설정 필요 |
| Gemini API 쿼터 상한 | Google Cloud 콘솔에서 일일 쿼터 확인·제한 | 콘솔 설정 필요 |
| 입력 토큰 상한 | 청크 분할·예산 (`shared/`), 보조 수단 | 적용 |
| 공용 계정 로그인 게이트 | Firebase Auth 이메일/비밀번호 공용 계정 1개. 억제 수단 | **미구현** (MVP 이후) |
| Hosting 보안 헤더 | `firebase.json`: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`는 시행. CSP는 **Report-Only**로 시작 | 적용 (CSP 시행 전환 필요) |
| Hosting 캐시·MIME | `index.html`은 `no-cache`, 해시가 붙은 `/assets/**`는 1년 `immutable`. pdf.js worker(`.mjs`)와 `.wasm`은 Content-Type을 명시 | 적용 |

### CSP를 시행으로 바꾸는 절차

배포 환경에서 직접 시험하기 전에는 CSP가 앱을 막을 수 있어 Report-Only로 두었다. 허용 목록: 자체 출처, reCAPTCHA(`www.google.com/recaptcha`, `www.gstatic.com/recaptcha`), Firebase·Gemini API(`*.googleapis.com`), Google Fonts, OCR wasm(`'wasm-unsafe-eval'`).

1. 배포 후 데스크톱 Chrome에서 설정 → 샘플 분석 → PDF·JPG 업로드(OCR) → 결과 → 리포트 다운로드까지 한 번 진행한다.
2. DevTools 콘솔에 `[Report Only] Refused to ...` 경고가 없는지 본다. 있으면 그 출처를 허용 목록에 더한다.
3. 경고가 없으면 `firebase.json`의 키를 `Content-Security-Policy`로 바꿔 다시 배포하고 1을 반복한다.

## 개발 기간 (협업자)

기본은 **각자 로컬 실행**이다. 공개 URL이 필요 없어 토큰 소모 위험이 가장 작다.

1. 저장소를 clone하고 `.env`를 만든다 ([README](../README.md) "앱 실행을 위한 사전 작업" 참고).
2. `npm install && npm run dev`를 데스크톱 Chrome 148+에서 연다.
3. localhost는 reCAPTCHA를 통과하지 못하므로 **협업자마다 개별 App Check 디버그 토큰**을 쓴다.
   - `VITE_APP_CHECK_DEBUG_TOKEN`을 비우고 `npm run dev` → 브라우저 콘솔에 출력된 토큰 확인
   - Firebase 콘솔 → App Check → 앱 → 디버그 토큰 관리에 **이름(협업자 식별)과 함께** 등록 → 같은 값을 자신의 `.env`에 입력
   - 협업자가 빠지면 해당 토큰만 삭제한다.
4. 배포본을 함께 봐야 할 때만 `dev` 프리뷰 채널을 쓴다.

```bash
npm run build
npx -y firebase-tools@latest hosting:channel:deploy dev --expires 7d
```

- `.env`와 디버그 토큰은 커밋하지 않고 메신저·이슈에 붙여넣지 않는다.
- 디버그 토큰은 DEV 빌드에서만 주입된다(`import.meta.env.DEV`). 프로덕션 번들에는 포함되지 않는다.

## 심사 기간 (심사위원)

전용 **프리뷰 채널**로 공유한다. 운영 사이트와 분리된, 추측하기 어려운 임시 URL이다.

```bash
npm run build
npx -y firebase-tools@latest hosting:channel:deploy review --expires 30d
```

- 만료일을 지정해 심사 후 자동으로 내려가게 한다(최대 30일, 일정에 맞춰 재배포로 연장).
- 심사 구간: 2026-12-09 ~ 2026-12-16 ([hackathon.md](hackathon.md)). 이 구간을 포함하도록 만료일을 잡는다.
- **프리뷰 URL의 reCAPTCHA 도메인 허용**: 채널 URL은 `프로젝트--채널-해시.web.app` 형태다. reCAPTCHA Enterprise 키의 허용 도메인에 포함되는지(와일드카드/상위 도메인 매칭)를 배포 전 반드시 시험한다. 허용되지 않으면 심사 경로를 App Check 디버그 토큰으로 제공하는 방안을 쓴다(해커톤 규정상 제출물의 debug token 허용).
- 공용 계정 로그인 게이트를 도입하는 경우: 비밀번호는 URL과 **다른 채널**로 전달하고, 심사 종료 후 비밀번호를 변경하거나 계정을 비활성화한다.
- 심사용 입력은 **가상의 NDA 샘플만** 사용한다 (`samples/`). 실제 계약서를 쓰게 하지 않는다.
- 심사 안내문(README)에 환경 요건을 명시한다: 데스크톱 Chrome 148+, 온디바이스 AI(Gemini Nano) 사용 가능 기기, 영어 계약서. 미지원 환경은 앱이 안내 화면을 표시한다 (`src/features/setup/env.ts`).

## 종료 절차 (심사 후)

1. 프리뷰 채널 삭제: `npx -y firebase-tools@latest hosting:channel:delete review`
2. 공용 계정 비밀번호 변경 또는 비활성화 (도입한 경우)
3. 디버그 토큰 정리: 심사·협업용 토큰을 콘솔에서 삭제
4. 쿼터 사용량과 rate limit 설정을 점검

## 이후 확장 (Blaze 전환 시)

플랜 제한이 풀리면 **초대 링크 + App Check 커스텀 프로바이더**로 "링크 보유자만 Gemini 호출 가능"을 서버에서 강제할 수 있다.

- `https://<host>/#invite=<코드>`를 Cloud Function(`exchangeInvite`)이 검증(존재·만료·폐기·사용 횟수)하고 `getAppCheck().createToken()`으로 짧은 TTL의 토큰을 발급
- 클라이언트는 `CustomProvider`로 토큰을 보관·갱신하고, AI Logic은 Enforcement로 토큰 없는 요청을 거부
- 초대 코드는 Firestore `invites/{code}`로 관리 (계약서 원문·매핑은 여전히 브라우저 메모리에만 둔다)
- 현재 구조(App Check, Limited-use 토큰)와 호환되며 공급자만 교체하면 된다.

## 미결 사항

- 공용 계정 로그인 게이트를 심사 전에 도입할지 (현재 미구현)
- 프리뷰 채널 도메인의 reCAPTCHA 허용 여부 확인
- AI Logic rate limit 값과 Gemini 쿼터 상한의 구체적 수치
