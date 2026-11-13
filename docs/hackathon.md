# 해커톤: #BuildHybridAI 2026

- 페이지: https://firebasehybridaihackathon.devpost.com/ (Rules: `/rules` — 자동 조회가 403이라 **직접 확인 필요**)
- 주제: Firebase AI Logic Hybrid Inference SDK로 온디바이스 모델 우선, 불가 시 클라우드 fallback 앱 제작
- 정리 기준일: 2026-11-13 (Devpost 메인/일정 페이지 기준. 변경될 수 있으니 제출 전 재확인)

## 일정 (PST)

| 단계 | 기간 |
|---|---|
| 제출 | 2026-11-11 13:30 ~ **2026-11-30 14:00** (KST 12/1 07:00) |
| 심사 | 12/09 ~ 12/16 |
| 수상자 발표 | 12/21 |

## 필수 요구사항

- Firebase AI Logic을 사용하는 Gen AI 앱 (App Check / Remote Config / Firestore / Authentication 병행 가능)
- 플랫폼 최소 1개: **Web(Chrome)** = Gemini Nano 4 (웹앱 또는 확장), Android = Gemini Nano 4, iOS = Apple Foundation Models
- **App Check 필수** (제출물에서는 debug token 허용)
- 개발 도구 제한 없음(Claude Code 가능). 단 AI는 반드시 Firebase AI Logic으로 실행
- 신규 또는 대폭 개선한 기존 앱. 무료로 이용 가능해야 하며 제출 자료는 모두 영어
- 서로 충분히 다르면 복수 제출 가능

## 제출물

1. 동작하는 데모 앱 (호스팅 URL 강력 권장)
2. 공개 저장소(GitHub/GitLab): 소스·에셋·실행 방법 포함, value proposition 서술, **런타임에서 Firebase AI Logic을 실제 import·호출**, **오픈소스 라이선스 파일**(About 영역에 감지·표시, Apache 권장)
3. 텍스트 설명: Firebase AI Logic 사용 방식, 기능 요약, value proposition
4. 데모 영상: **3분 이내**, **YouTube 공개**, 선택 플랫폼에서 실제 동작 장면, 영어 또는 영어 자막
5. 플랫폼 선택 (주최 측이 재배정 가능)
6. 기존 앱 사용 시: 대회 기간에 새로 만든 부분 요약 (공개 사용자가 있으면 기존 앱의 핵심 가치도 설명)

## 심사 기준 (가중치 미공개)

1. **Technological Implementation** — 완성도와 하이브리드 추론 활용의 효과성
2. **Design** — PoC가 아닌 완결된 제품 경험
3. **Potential Impact** — 실제 청중·문제에 대한 구체적 근거
4. **Quality of the Idea** — 창의적이고 뻔하지 않은 사용, 문제 이해도

## 상금

Grand $10,000 / 1st Runner Up $7,000 / 2nd Runner Up $4,000 / Best iOS·Android·Web(Chrome) 각 $3,000. 총 $30,000. 상위 수상자는 Firebase 팀 인터뷰·블로그. 멀티 플랫폼은 Grand Prize에서 유리하나 단일 플랫폼도 수상 가능.

## Google Account Quota (선택)

이미지 생성 등 고급 기능용. 발급 후 4일 유효, 승인은 Google 재량, 초과 요금은 본인 부담. 남은 창: Sprint 2 (11/18 신청 → 11/19 발급), Sprint 3 (11/25 신청 → 11/27 발급). 이 프로젝트는 텍스트 추론 중심이라 불필요할 가능성이 높음.

## 이 프로젝트 적용 메모

- 카테고리: **Web(Chrome)**. 마스킹(`ONLY_ON_DEVICE`) → 클라우드 분석 → 온디바이스 fallback 구조가 "Technological Implementation" 기준에 부합
- 문서상 Nano 요구사항(Chrome 139+, SDK ≥ 12.5.0)과 대회가 명시한 **Gemini Nano 4**가 일치하는지 확인 필요 (`architecture.md`)
- 심사자 테스트 경로: Firebase Hosting 배포 + App Check debug token/reCAPTCHA 설정 + 데스크톱 Chrome에서 Nano 활성화 방법 안내(README)
- 영상: Nano 지원 데스크톱 Chrome에서 촬영, 클라우드 실패 시 fallback 장면 포함
- 실제 계약서는 커밋·영상에 노출 금지 (샘플 NDA 사용)

## 제출 체크리스트

### 법적/저장소
- [x] `LICENSE` 파일 추가 (Apache-2.0)
- [ ] 저장소를 **public**으로 전환
- [ ] GitHub About 영역에 라이선스 표시 확인
- [ ] `.env`, 실제 계약서, 비밀키 미포함 확인 (커밋 이력 포함)
- [ ] 저작권자 표기 결정 (필요 시 NOTICE/README)

### 앱
- [ ] Vite + TS + React 앱 구현 (`architecture.md` 스택)
- [ ] `firebase init ailogic` 프로비저닝 완료
- [ ] 코드에서 Firebase AI Logic 실제 import·호출 (마스킹 / 분석 / fallback)
- [ ] 마스킹은 `InferenceMode.ONLY_ON_DEVICE`, 원문·매핑은 브라우저 메모리에만 유지
- [ ] 구조화 출력(JSON schema) 적용
- [ ] App Check 적용 (debug token 허용 설정)
- [ ] Firebase Hosting 배포, 공개 URL 확보
- [ ] Nano 미지원 환경에서의 안내 UX 확인
- [ ] 샘플 NDA로 전체 흐름(마스킹 → 분석 → fallback) 검증

### 문서
- [ ] README: value proposition, 실행 방법, Nano 활성화 방법, 심사자용 테스트 안내
- [ ] README에 Firebase AI Logic 사용 위치(파일 경로) 명시
- [ ] 영어 텍스트 설명 작성 (AI Logic 사용 방식 / 기능 / value proposition)
- [ ] 기존 앱 해당 없음 확인 (신규 프로젝트)

### 영상
- [ ] 3분 이내, 영어 또는 영어 자막
- [ ] 실제 동작 장면(마스킹, 분석 결과, fallback) 포함
- [ ] YouTube **공개** 업로드 후 링크 확보

### Devpost 제출
- [ ] 플랫폼 선택: Web(Chrome)
- [ ] 저장소 URL, 데모 URL, YouTube URL, 텍스트 설명 입력
- [ ] Rules 페이지 직접 읽고 누락 조건 확인
- [ ] **2026-11-30 14:00 PST 이전** 제출 (여유 두고 하루 전 목표)
