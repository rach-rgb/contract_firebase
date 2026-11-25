# 데모 영상 시나리오

해커톤 제출물 4번 데모 영상([hackathon.md](hackathon.md#제출물))의 촬영 대본이다. 제약은 **3분 이내**, **YouTube 공개**, 선택 플랫폼(Web/Chrome)에서 실제로 동작하는 장면, 영어 내레이션 또는 영어 자막이다. 이 문서는 한국어로 쓰고, 화면 UI와 자막은 영어로 한다.

## 제작 설계 (video-shotcraft 공동 제작)

video-shotcraft 스킬의 공동 제작 모드로 만든다. 아래는 사용자가 확인한 결정이며, 최종 점검(`final-review.md`)의 기준이다.

| 항목 | 결정 |
|---|---|
| 모드 | 공동 제작. 제품 요약 → 결정표 → 시각 방향 → 장면별 효과 매핑 → 최종 분镜 순서로 확인 |
| 제작 구조 | Remotion이 오프닝·구조 다이어그램·데이터 위치 액자·자막·강조 효과·엔딩을 만들고, 앱 장면은 실제 Chrome 녹화 mp4를 `ClipCard`로 감싸 넣는다. 앱 화면 자체는 꾸며 내지 않는다 |
| 녹화 | Claude가 Claude in Chrome으로 앱을 조작하고, 사용자가 Windows 화면 녹화(Win+Alt+R 또는 OBS, 1080p 30fps)로 녹화한다. 장면 9의 Offline 전환만 사용자가 직접 한다. 장면별 고해상도 캡처는 따로 떠서 강조 효과의 위치 기준으로 쓴다 |
| 촬영 주소 | `https://contract-firebase.web.app` (녹화 전 리허설에서 최신 빌드 확인) |
| 오디오 | 내레이션 없음, 배경음악 없음. 영어 자막을 영상에 새기고 SRT도 함께 올린다. 효과음은 아주 약하게 4곳만(아래 효과음 표) |
| 자막 규칙 | 한 줄 12단어 이하, 최소 2.5초 노출. 자막을 읽는 동안 화면을 멈추는 시간을 둔다 |
| 화면 구성 | 1920×1080 30fps. 앱 장면은 60px 데이터 위치 액자(`brand-frame-snap`) 안에 녹화본 1440×810(x 240, y 84)을 두고, 자막은 녹화본 아래(y 918~1000)에 둔다. 액자 위쪽 띠에 "ON THIS DEVICE" / "ONLINE" 라벨(앱의 "On this device" / "Online"과 같은 말). 모션 그래픽 장면은 액자 없이 종이 배경 |
| 시각 방향 | **A. 원장.** 앱 토큰을 그대로 쓴다: 배경 `#eef2f1`, 카드 `#fbfcfb`, 먹색 `#16222a`, 기기 청록 `#0b6b66`/`#d6ece9`, 클라우드 남색 `#2b3478`. 글꼴은 Schibsted Grotesk(UI·자막), Source Serif 4(제목), JetBrains Mono(URL·도구 이름·기계 라벨). 액자 색이 데이터 위치를 뜻한다(청록 = 기기, 남색 = 클라우드) |
| 스타일 프레임 | `video/styleframes/` (f1 오프닝, f2 하이브리드 분석, f3 엔딩). f2의 앱 화면은 자리 표시용이며 실제 녹화본으로 바뀐다(액자·녹화본 위치·자막 위치는 최종 배치). 엔딩 문구는 "Detailed online review. Private on this device." |
| 데이터 원칙 | 가상 샘플 NDA만 사용. DevTools는 Offline 전환 순간에만 보인다. 최종 점검에서 키·토큰·`.env` 노출을 프레임 단위로 확인한다 |

### 장면별 효과 매핑 (확정)

모두 `gallery/api/library.json`에서 이름과 샘플 영상을 확인했다. 구현할 때는 각 카드의 "参考实现" 데모 코드를 출발점으로 삼고, 카드의 "已知坑" 파라미터는 낮추지 않는다.

| 장면 | 효과 카드 · 변형 | 데모 코드 | 횟수 제한 |
|---|---|---|---|
| 1 | `scanline-annotate-focus` | `demos/effects/scanline-annotate-focus/ScanlineAnnotateFocus.tsx` | — |
| 1b | `blur-slide` | `demos/typography/blur-slide/BlurSlide.tsx` | — |
| 2 | `glow-flyline-moves · flyline-arc` (밝은 배경판: 흰 선 + 어두운 받침선, 빛 번짐 대신 진하게 하는 효과) | `demos/effects/glow-flyline-moves/FlylineArc.tsx` | 품질이 부족하면 `bezier-source-converge-merge`로 교체 |
| 3–9 | `brand-frame-snap` | `demos/effects/brand-frame-snap/BrandFrameSnap.tsx` | 색 바꿈 2회 (장면 7, 9) |
| 6 | `speed-ramp-freeze · freeze-annotate` | `demos/rhythm/speed-ramp-freeze/FreezeAnnotateReal.tsx` | 1회 |
| 8 | `draw-svg-trace` (+ 밑줄 변형) | `demos/ui-entrance/draw-svg-trace/DrawSvgTrace.tsx` | 1회 |
| 8b | `paper-title-card` | `demos/typography/paper-title-card/PaperTitleCard.tsx` | 1회 |
| 9 | `fui-hud-moves · reticle-lock-on` | `demos/effects/fui-hud-moves/ReticleLockOn.tsx` | 1회 |
| 10 | `line-carry-transition` | `demos/transition/line-carry-transition/LineCarryTransition.tsx` | 1회 |

## 제출물과 영상의 역할 분담

영상에는 심사자가 3분 안에 직접 확인하기 어려운 것만 담는다. 나머지는 다른 제출물이 맡는다.

| 제출물 | 맡는 내용 | 영상에서 처리 |
|---|---|---|
| 1. 데모 앱 URL | 심사자가 직접 실행 | 마지막 카드에 URL 표시 |
| 2. 공개 저장소 | 코드, AI Logic 호출 위치, 라이선스 | 마지막 카드에 저장소 URL 표시. 코드 화면은 넣지 않음 |
| 3. 텍스트 설명 | 기능 목록, value proposition 전체 | 영상은 핵심 메시지 3개만 다룸 |
| 4. **데모 영상** | **하이브리드 추론이 실제로 동작하는 장면**, 개인정보 보호 흐름 | 이 문서 |
| 5. 플랫폼 | Web(Chrome) | 장면 2 라벨 "Runs in Chrome · Gemini Nano + Gemini" |

## 핵심 메시지와 심사 기준

| # | 메시지 (한 문장) | 증거가 되는 장면 | 심사 기준 |
|---|---|---|---|
| M1 | 계약서 원문은 기기를 떠나지 않는다 | 온디바이스 마스킹, "Hidden version / Original" 토글, Privacy summary | Quality of the Idea, Potential Impact |
| M2 | 기기와 클라우드가 대화하며 분석한다 | 클라우드 에이전트가 `ask_device`로 기기에 확인을 요청함(진행 배너 "Checking a clause on this device"), 결과의 "Clauses reviewed" 표에 조항별 확인 위치가 남음 | **Technological Implementation** |
| M3 | 클라우드가 실패해도 답을 준다 | 온라인 AI에 닿지 않는 상태(테이크 C)로 분석 → "Analysis · Reviewed on this device", Privacy summary "Reviewed by: This device" | Technological Implementation, Design |

M2가 이 앱만의 차별점이다(단순 "온디바이스 우선, 실패 시 클라우드"가 아니라 클라우드가 기기를 도구로 호출함). 시간이 모자라도 M2와 M3 장면은 줄이지 않는다.

## 편집 (Remotion)

편집 프로젝트는 [video/](../video/README.md)에 있다. 장면 길이, 녹화 구간, 자막, 효과 시점, 효과음 위치는 모두 `video/src/timeline.ts` 한 곳에서 정하고 나머지는 거기서 계산한다. 녹화본 자르기는 `video/clips.json`과 `npm run clips`로 다시 만들 수 있다. 수정 방법은 video/README.md의 "자주 하는 수정"을 따른다.

2026-11-23 새 녹화(테이크 A·C, localhost)로 다시 편집했다. 현재 길이는 **5345f = 2:58.2**(2026-11-25 장면 8a 안드로이드 카드 132f 추가)다. 음성 버전 `out/demo-voice.mp4`는 같은 타임라인에 Kokoro TTS 음성을 얹는다(video/README.md "내레이션"). 아래 분镜의 프레임 번호는 설계 당시 값이며, 편집 기준은 `timeline.ts`다.

| 장면 | 프레임 | 녹화 구간 |
|---|---|---|
| 0 · 1 · 1b · 2 | 0–960 | — |
| 3 | 960–1140 | A 0:00–0:06 |
| 4 | 1140–1536 | A 0:12–0:28.5 (×1.25) |
| 5 | 1536–1925 | A 0:28.5–0:54.4 (×2) |
| 6 | 1925–2570 | A 0:54.5–1:13, 1:06.2(Hidden version으로 돌아온 직후)에서 90f 정지 |
| 7 | 2570–2950 | A 1:17–1:27.6 + Analysis 첫 화면에서 62f 정지(음성이 들어갈 시간), 2594(Send 클릭)에서 액자 남색 |
| 8 | 2950–3469 | A 1:27.4–1:41.2. "Clauses reviewed" 표에서 45f, 끝(Privacy summary)에서 60f 정지 |
| 8a | 3469–3601 | — (Galaxy S24 정지 화면 3장, `video/public/android/`) |
| 8c | 3601–4061 | — (실제 계약서 1,117건 검증, 음성이 들어가도록 460f) |
| 8b | 4061–4166 | — |
| 9 | 4166–5015 | C 0:00–0:02.8, 0:06–0:16 (×2), 0:16–0:32 (×4), 0:32–0:48.5 (×1.5) + 30f 정지, 0:56.5–0:59.5 + 45f 정지. 액자는 남색으로 다시 자라고("ONLINE" 취소선 + OFFLINE 칩), 4796("Reviewed on this device")에서 청록 |
| 10 | 5015–5345 | — |

최종 점검을 반영해 바꾼 것:

- 자막 글자를 56px로 키웠다(aesthetic-rules의 읽는 글자 기준). 줄이 길면 한 줄에 들어가도록 조금 줄인다.
- 온라인 AI가 받는 것을 화면끼리 일치시켰다. 장면 6 정지 주석은 "At most, the online AI sees this.", 장면 2 둘째 자막은 "The online AI reads clause topics, never your raw wording."
- 장면 8b를 60f → 105f로 늘리고, 카드가 사라질 때 종이 배경은 남겨 다음 장면과 겹치지 않게 했다.
- 장면 10 엔딩 카드가 카메라가 도착하는 동안 미리 떠오르게 해 빈 화면 구간을 없앴다.
- SRT에 제목 카드 문구(장면 1b, 8b, 엔딩)를 함께 넣었다.
- 남은 권장 사항: 장면 8·9 증거 글자 확대(punch-in), 장면 7 자막 시점에 기기 확인을 보여 주는 표시.

2026-11-23 새 녹화로 바꾼 것:

- 녹화가 localhost, 브라우저 줌 100%, 창 모드라 위쪽 Chrome 막대와 아래쪽 Debug 막대가 찍혔다. 기본 자르기 영역을 x 442, y 182, 2880×1620으로 바꿔 둘 다 빼고 앱 열만 남겼다(`b9-summary`만 y 398로 내려 Privacy summary가 화면 가운데 오게 함).
- 장면 9는 테이크 C(온라인 AI에 닿지 않는 경우)로 만들었다. 녹화 중에는 dev 서버 전용 임시 flag가 페이지의 다른 출처 요청을 모두 네트워크 끊김처럼 실패시켰다(2026-11-19에 탭 요청을 막아 시험한 것과 같은 효과, 녹화 뒤 코드에서 제거). 테이크 C는 대본과 달리 "Topics + masked text" 그대로 찍혔다. 클라우드가 답하지 못하면 어느 모드든 기기가 리뷰하므로 결과는 같고, 테이크 A와 같은 설정에서 온라인 AI만 사라진 비교가 된다. 그래서 장면 9 첫 자막을 "Now the online AI can't be reached. Same contract, same settings."로 했다. 화면만으로는 오프라인인지 알 수 없어 액자 라벨에 "ONLINE" 취소선과 OFFLINE 칩을 장면 내내 둔다.
- 테이크 B(기기에서 비공개 분석을 못 하는 경우: "not available" → Topics only)도 찍었지만, 해커톤 요건("클라우드 실패 시 fallback 장면")과 SDK의 `PREFER_IN_CLOUD` → 온디바이스 대체에 맞는 테이크 C를 M3로 쓰고 B는 쓰지 않는다.
- 액자 색 바꿈은 원래 설계대로 두 번이다: 테이크 A의 "Send for analysis" 클릭(청록→남색), 테이크 C의 "Reviewed on this device" 배지(남색→청록). 배지에 `reticle-lock-on` 괄호가 맞물리고 라벨 "Answered on this device · OFFLINE".
- 장면 7: 분석이 10초 만에 끝나 380f(마지막 62f는 정지)로 줄었다. Initial screening 중 "Clauses reviewed" 표의 Checked 열("Reviewed")이 보인다.
- 장면 8: 결과 화면을 스크롤하며 찍혀서 "Checked" 열 둘레를 그리는 동안(45f)과 Privacy summary 밑줄(60f) 동안 화면을 멈춘다. "How this was analyzed"를 펼친 부분(개발자 용어가 보임)은 쓰지 않았다.

## 최종 분镜 (설계: 5070f = 2:49 @30fps)

표기: **MG** = Remotion 모션 그래픽, **SC** = 실제 Chrome 녹화(액자 안). 프레임 번호는 설계 당시 출력 타임라인 기준(현재 값은 위 표).

| # | 프레임 (시간) | 장면 | 촬영 | 효과 · 주 동작 | 자막 (영상에 새김) |
|---|---|---|---|---|---|
| 0 | 0–90 (0:00–0:03) | 표지 | MG | 프로젝트 제목 "Contract Check" 소개: 로고가 내려앉고 제목이 초점 안으로 떠오른 뒤 부제 "Detailed online review. Private on this device." (`video/src/scenes/S0Cover.tsx`). 이후 장면은 90f 뒤로 밀린다 | (없음) |
| 1 | 0–180 (0:00–0:06) | 문제 제시 | MG | `scanline-annotate-focus`: 가상 NDA 시트(f1, `samples/sample-nda.txt`의 실제 문장: Hanbit Robotics, Northwind Analytics, Jiwoo Han, KRW 300,000,000)를 스캔선이 위에서 아래로 74f 등속으로 훑고, 지나간 항목마다 모서리 괄호가 맞물린 뒤 기계 라벨이 찍힘(`PARTY` ×2, `PERSON`, `AMOUNT`, `ACCOUNT`). 상태 줄 `SENSITIVE 00/05 → 05/05`. 기계색은 먹색, 내용 강조는 청록 | 0–90 "Want an AI to review your NDA before you sign?" · 90–180 "That means sending names, amounts and bank details online." |
| 1b | 180–360 (0:06–0:12) | 제목 | MG | `blur-slide`: "Your NDA is confidential. / *AI shouldn't see it raw.*" + 부제 "Names, amounts and bank details never leave your browser." 끝에 40f 정지 | (제목이 자막 역할) |
| 2 | 360–810 (0:12–0:27) | 하이브리드 구조 | MG | `flyline-arc` 밝은 배경판: 왼쪽 "On this device · Private analysis (Gemini Nano)"(청록), 오른쪽 "Online · Gemini"(남색) 패널. 호 3개를 차례로: ① 기기→클라우드 `clause topics`(400f), ② 클라우드→기기 `check a clause?`(560f), ③ 기기→클라우드 `YES / NO`(680f). 위쪽 라벨 "Firebase AI Logic · Hybrid inference", 아래 "Runs in Chrome" | 360–510 "Private analysis on this device hides names, numbers and amounts." · 510–660 "The online AI reads clause topics, not your contract's wording." · 660–810 "When it needs a detail, it asks this device." |
| 3 | 810–1110 (0:27–0:37) | 기기 확인 | SC | `brand-frame-snap` 시작: 청록 액자가 19f 동안 먼저 자라고(810), 녹화 창이 10f 뒤 아래에서 떨어져 들어옴. 라벨 "ON THIS DEVICE". Setup "Private analysis on this device: ready" → Continue | 840–1110 "It runs in Chrome. Private analysis on this device is ready." |
| 4 | 1110–1530 (0:37–0:51) | 업로드 | SC | 효과 없음. NDA 탭(옆 "Service agreement" 탭이 보이게), "Our role: Receiving", "What can the online AI read?: Topics and text", "Try a sample NDA"로 샘플 로드 | 1110–1320 "Pick the contract type and your side of the deal." · 1320–1530 "Load a sample NDA. It's read inside the browser." |
| 5 | 1530–1950 (0:51–1:05) | 온디바이스 마스킹 | SC (가속) | 효과 없음. "Hiding names, numbers and amounts" 진행(리허설 실측 10초 미만, 원래 속도 또는 1.5배속) | 1530–1740 "Hiding runs only on this device. Nothing goes online." · 1740–1950 "Built-in rules catch the obvious. Automatic checks find the rest." |
| 6 | 1950–2700 (1:05–1:30) | 검토 (M1) | SC | 녹화 A 0:51–1:07 순서대로: Hidden version(1950–2100) → "Original"로 전환(2100–2250) → `freeze-annotate`(2250–2408, 정지 67f): "Hidden version"으로 되돌린 직후(A 1:03) 화면이 멈추고, 마커가 label(`[PARTY_1]` 등) 둘레를 원으로 그림 + 주석 "This is all the online AI gets." → 다시 재생. 이어 "Or type text to hide"로 "Discloser"를 숨김(A 1:05–1:07). label 팝오버는 녹화하지 않아 쓰지 않는다 | 1950–2100 "Before anything is sent, see exactly what the online AI reads." · 2100–2250 "Switch to Original to check. Only you see it." · 2408–2700 "Missed something? Type it, and it's hidden too." |
| 7 | 2700–3420 (1:30–1:54) | 하이브리드 분석 (M2) | SC | **액자 색 바꿈 ①**: "Send for analysis" 클릭 프레임(≈2730)에 액자가 청록→남색으로 같은 프레임에 바뀜 + 3f 흰 섬광 + 두께 반동 + 라벨 "ONLINE". 이어 기기 결과 "Initial screening"(진행 배너 "Review in progress…")이 먼저 뜨고 13~23초 뒤 클라우드 결과 "Analysis"로 바뀌는 과정을 녹화. 진행 배너에 잠깐 뜨는 "Checking a clause on this device"(`ask_device` 단계)를 반드시 잡는다 | 2760–3000 "Only clause topics go to the online AI." · 3000–3210 "For risky clauses, it asks this device a yes/no question." · 3210–3420 "Private analysis reads the original here and answers YES or NO." |
| 8 | 3420–4020 (1:54–2:14) | 결과 | SC | "Risks to review"(근거 배지 "Confirmed in the clause" / "Based on clause topic")를 보여 준 뒤 "Clauses reviewed" 표를 펼침. `draw-svg-trace`(3540–3672): 먹선이 표의 "Checked" 열("On this device" / "Online") 둘레를 한 바퀴 그림. 이어 Privacy summary의 "Sent to the online AI" 값("Clause topics, plus the text of 1 of 5 clauses…")에 밑줄 변형(3840–3858) | 3420–3620 "Each risk shows its evidence and a suggested change." · 3620–3820 "Every clause shows where it was checked." · 3820–4020 "The privacy summary records exactly what went online." |
| 8a | (8 뒤, 132f) | 안드로이드 | MG | 종이 배경, 액자 없음. "ALSO ON ANDROID / On this phone, only clause topics go online." 아래에 Galaxy S24 화면 3장(Topics only 선택, 분석 결과, Privacy summary. 가상 샘플 NDA, 정지 화면)이 차례로 올라온다. 이 기기에는 온디바이스 모델이 없으므로 "폰에서 기기 내 분석"은 말하지 않는다. 장면 10이 장면 9의 마지막 화면을 이어받고, 장면 8b의 "this device"가 폰으로 읽히지 않도록 8 바로 뒤에 둔다 | "Also on Android: the same app, tested on a Galaxy series phone." |
| 8c | (8 뒤, 460f) | 실제 계약서 검증 | MG | 종이 배경, 액자 없음. 장면 1의 스캔선을 되살려 점 1,117개(계약서 1건 = 점 1개)를 훑으며 카운터 `0 → 1,117`("REAL PUBLIC CONTRACTS"), 점은 청록으로 채워짐(6–62f). 이어 원장 3줄이 순서대로 찍힘: `Normal contracts wrongly stopped 78 → 0`(180f), `NDAs wrongly blocked 8 → 0`(218f), `Party names left in the text 78% → 1%`(315f, 막대가 줄어듦). 380f에 출처 줄 "ContractNLI 607 NDAs · CUAD 510 contracts · CC BY 4.0 / Counts only. No contract text is shown."(`video/src/scenes/S8cProof.tsx`). 수치는 모두 `eval/results/*.json`([evaluate.md](evaluate.md)): 오탐 `injection-false-positives`(1,117건), NDA 차단 `nda-gate`(607건), 당사자명 유출 `masking`(CUAD 882명). 효과음 없음. 재현율이 낮은 항목(주입 탐지 0.5, 반환·파기 0.16)은 영상에 넣지 않고 텍스트 설명에서 한계로 밝힌다. 장면 9 뒤가 아니라 8 뒤에 둔 이유: 장면 10이 장면 9의 마지막 녹화 프레임에서 이어지는 전환이라 그 사이에 넣으면 끊긴다 | 0–180 "Tested on 1,117 real public contracts, not just samples." · 180–315 "No normal contract was wrongly stopped. No NDA was blocked." · 315–460 "Names left in the text: 78% before, 1% after." |
| 8b | 4020–4080 (2:14–2:16) | 숨 고르기 | MG | `paper-title-card`: "If the online AI can't answer, *this device does.*" (강조 단어 청록, 아래 "WORKS OFFLINE") | (카드가 자막 역할) |
| 9 | 4080–4740 (2:16–2:38) | 대체 경로 (M3) | SC | 테이크 C. 남색 액자가 다시 자라며 시작하고 라벨 "ONLINE"에 취소선 + OFFLINE 칩. Setup "ready" → Check a contract(Receiving, Topics + masked text) → 숨기기(빠르게) → Check before sending → "Send for analysis" → Initial screening → **액자 색 바꿈 ②**: "Analysis · Reviewed on this device" 배지가 뜨는 프레임에 남색→청록 + 라벨 "ON THIS DEVICE", 배지에 `reticle-lock-on`. 끝에 Clauses reviewed(전부 "On this device")와 Privacy summary "Reviewed by: This device · Clause topics only. The wording of your contract stayed on this device." | "Now the online AI can't be reached. Same contract, same settings." · "Hiding still runs only on this device." · "The request fails, so private analysis reviews it here." · "Clearly labeled, and the wording never left this device." |
| 10 | 4740–5070 (2:38–2:49) | 엔딩 | SC → MG | `line-carry-transition`: 액자의 아래 띠가 8px 선으로 가늘어지며 화면 밖으로 뻗고(4740–4790), 카메라가 선을 따라 옆으로 이동(56f), 선이 엔딩의 청록\|남색 경계선이 되며 자리 잡음(≈4880). 이어 f3 엔딩: 로고, 문구, URL. 마지막 로고 정지 ≥1s(5040–5070 포함 ≥40f 정지). | (엔딩 카드가 자막 역할) |

### 효과음 (4곳, 모두 아주 약하게)

| # | 프레임 | 소리 | 화면 |
|---|---|---|---|
| 1 | 6 | 부드러운 스캔음 (74f 길이, 끝으로 갈수록 작아짐) | 장면 1 스캔선 시작 |
| 2 | ≈2730 | 짧고 건조한 기계식 클릭 | 장면 7 액자 색 바꿈 ① (흰 섬광과 같은 프레임) |
| 3 | 장면 9 배너 프레임 | 같은 클릭 (같은 종류의 동작은 같은 소리) | 액자 색 바꿈 ② |
| 4 | ≈4880 | 가벼운 두드림 | 장면 10 선이 경계선으로 자리 잡는 순간 |

나머지 효과(괄호 맞물림, 마커, 먹선)는 무음. 효과음은 Freesound CC0에서 고르고 출처 목록을 남긴다.

### 시간이 넘칠 때 줄이는 순서

1. 장면 3 기기 확인 → 4초로 압축 (−6초)
2. 장면 5 마스킹 → 배속을 높여 10초로 (−4초)
3. 장면 2 → 호 2개(clause topics, YES/NO)로 줄여 12초 (−3초)

장면 6의 정지 주석, 7, 9는 줄이지 않는다.

### 선택 컷 (시간 여유가 있을 때만, 약 8초)

장면 5와 6 사이에 `samples/sample-nda-injection.txt` 업로드 → 인젝션 탐지로 중단되는 화면. 자막: "Hidden instructions in a contract are caught before any model sees them." 기본안에서는 뺐다.

## 녹화 계획

### 역할

- **사용자**: 앱 조작과 창 녹화를 모두 직접 한다. 녹화가 끝나면 파일 경로를 알려 준다.
- **Claude**: 녹화 파일을 분석한다(프레임 추출, 단계별 시각 표시, 30fps 변환). 그다음 Remotion으로 편집해 최종 영상을 만든다. 녹화 중에는 Chrome을 건드리지 않는다.
- Claude in Chrome으로 조작하거나 탭만 캡처하는 방식은 쓰지 않는다. Claude가 조작하면 탭에 조작 표시가 찍히고, 창 녹화에는 Claude 창이 함께 찍히기 때문이다. 탭 캡처는 초당 13–15프레임밖에 나오지 않았다(2026-11-19 시험).

### 녹화 전 준비 (한 번만)

1. **Claude in Chrome 탭이 아닌 새 Chrome 창**(Ctrl+N)에서 https://contract-firebase.web.app 을 연다. Claude 탭 그룹에서는 조작 표시가 뜰 수 있다.
2. Claude 데스크톱 앱과 다른 창은 최소화한다. 알림은 방해 금지(Win+N → 방해 금지)로 끈다.
3. Windows 설정 → 게임 → 캡처에서 **녹화 시 마우스 커서 캡처**를 켜고, 프레임 속도를 **30fps**, 비디오 품질을 **높음**으로 맞춘다.
4. 이전 기록이 있으면 Past analyses → **Clear history**로 비운 뒤 F5로 Setup 화면에 돌아온다.
5. Chrome 창에서 **F11**(전체 화면)을 누르고 **Ctrl + +**로 줌을 **150%**에 맞춘다.
6. 녹화 시작·중지: Chrome 창을 한 번 클릭해 활성화한 뒤 **Win+Alt+R**. 녹화 중에는 다른 창을 누르지 않는다(Game Bar는 활성 창을 녹화한다).
7. 마우스는 천천히 움직이고, 누를 곳 위에서 0.5초 멈춘 뒤 클릭한다. 커서가 편집 때 클릭 위치 표시의 기준이 된다.

### 테이크

| 테이크 | 장면 | 내용 | 예상 길이 |
|---|---|---|---|
| A | 3–8 | "Topics and text" 전체 흐름: Setup → Upload → Masking → Review → Analyze → Result | 약 2분 (분석 대기 포함) |
| B | 9 | "Topics only" 흐름 + Offline 대체 경로 | 약 1.5분 |

테이크마다 파일을 따로 녹화한다. 대기 시간은 편집 여유분이므로 조금 길어도 괜찮다. 실수하면 멈추지 말고 그 단계를 처음부터 다시 하고 계속 진행한다. 편집에서 잘라 낸다.

### 테이크 A 대본 (Topics and text, 온라인)

| 단계 | 동작 | 화면에서 확인할 것 | 대기 |
|---|---|---|---|
| A0 | Setup 화면에서 **Win+Alt+R**로 녹화 시작 | "Private analysis on this device: ready" | 3초 |
| A1 | **Continue** | Past analyses 화면 | 2초 |
| A2 | **New analysis** | "Check a contract" | 2초 |
| A3 | NDA 탭 위에 커서를 올렸다가, 옆 탭들을 천천히 훑는다 | NDA가 선택되어 있음 | 2초 |
| A4 | Our role **Receiving** 클릭 | Receiving이 검은색 | 1초 |
| A5 | What can the online AI read? → **Topics and text**가 검은색인지 확인(아니면 클릭) | Topics and text가 검은색 | 2초 |
| A6 | **Try a sample NDA** | "Hiding names, numbers and amounts" 진행 화면 | 끝날 때까지 (10초 미만) |
| A7 | "Check before sending"이 뜨면 그대로 둔다 | `[PARTY_1]` 같은 라벨이 보임 | 3초 |
| A8 | **Original** 클릭 | 원래 이름·숫자가 보임 | 3초 |
| A9 | **Hidden version** 클릭 | 다시 라벨로 바뀜 | 2초 |
| A10 | 본문의 **`[PARTY_1]`** 라벨 클릭 | 팝오버에 "Hanbit Robotics Co., Ltd." | 3초 |
| A11 | 팝오버 **Close** | 팝오버 닫힘 | 1초 |
| A12 | **Or type text to hide** 칸 클릭 → `proposed collaboration` 입력 → **Hide** | 본문의 해당 문구가 라벨로 바뀌고 항목 수가 늘어남 | 3초 |
| A13 | **Send for analysis** | "Initial screening"과 진행 배너 | 결과가 "Analysis"로 바뀔 때까지 (13–23초). 이동하지 말고 기다린다 |
| A14 | "Risks to review"를 마우스 휠로 천천히 내린다 | 위험 카드들 | 4초 |
| A15 | **Clauses reviewed (6)** 클릭해 펼친다 | 표의 Checked 열("On this device" / "Online") | 4초 |
| A16 | **Privacy summary**까지 내린다 | "Reviewed by", "Sent to the online AI" | 4초 |
| A17 | **Win+Alt+R**로 녹화 중지 | — | — |

### 테이크 B 대본 (Topics only, 오프라인)

녹화 **전에** 할 일:

1. Claude가 Claude in Chrome 탭을 새로고침해 Setup 화면으로 돌리고, 그 탭의 외부 요청(Firebase, Google)을 모두 실패하게 막는다. 화면에는 아무 변화가 없고, DevTools도 쓰지 않는다. 새로고침하면 차단이 풀리므로 녹화가 끝날 때까지 **F5를 누르지 않는다**.
2. 사용자는 그 탭의 창에서 F11(전체 화면)과 줌 150%를 맞추고, 창을 한 번 클릭해 활성화한다. Claude는 이 뒤로 탭을 건드리지 않는다.

DevTools Network → Offline으로 시험했을 때는 "This device"가 나오지 않았다(2026-11-19). 원인은 확인하지 못했다. 같은 날 위 차단 방식으로 Claude가 돌려 보니 6초 만에 "Analysis · Reviewed on this device"가 떴고, Privacy summary도 "Reviewed by: This device"였다.

| 단계 | 동작 | 화면에서 확인할 것 | 대기 |
|---|---|---|---|
| B0 | **Win+Alt+R**로 녹화 시작 | Setup 화면이나 "Check a contract" | 2초 |
| B1 | (Setup이면) **Continue** → **New analysis** | "Check a contract" | 2초 |
| B2 | NDA, Our role **Receiving** | Receiving이 검은색 | 1초 |
| B3 | **Topics only** 클릭 | **Topics only가 검은색으로 바뀜**. 안 바뀌면 한 번 더 누른다 | 2초 |
| B4 | **Try a sample NDA** | 숨기기 진행 화면 | 끝날 때까지 |
| B5 | "Check before sending"에서 잠시 둔다 | 라벨이 보임 | 2초 |
| B6 | **Send for analysis** | 진행 화면 | 결과까지 (약 13초) |
| B7 | 결과 제목 옆 배지를 보여 준다 | **"Reviewed on this device"** | 4초 |
| B8 | **Privacy summary**까지 천천히 내린다 | **"Reviewed by: This device"** | 4초 |
| B9 | **Win+Alt+R**로 녹화 중지 | — | — |

녹화가 **끝나면** F5를 눌러 차단을 푼다.

B7 배지가 "Reviewed on this device"가 아니거나 Privacy summary가 "The online AI"이면, 차단이 풀린 것이다(중간에 새로고침한 경우 등). Claude에게 다시 차단해 달라고 하고 테이크 B만 다시 찍는다.

### 녹화 후 넘겨줄 것

- 파일 위치. Game Bar 기본 위치는 `C:\Users\<사용자>\Videos\Captures`이다.
- 테이크 A, B가 각각 어떤 파일인지.
- 다시 한 단계가 있으면 그 단계 번호(편집 때 앞의 시도를 잘라 낸다).

### 녹화본 (2026-11-23, localhost, 사용자 조작) — 현재 편집 기준

같은 이름(`A.mp4`, `B.mp4`)으로 아래 2026-11-19 녹화본을 대체했다. 둘 다 3840×2088, 30fps. 브라우저 줌 100% 창 모드라 위쪽 약 182px에 Chrome 막대, 아래쪽 2024px부터 Debug 막대가 찍혔다(자르기 영역은 `video/clips.json`).

**A.mp4 (2:00, Topics + masked text, 온라인)**

| 시각 | 내용 | 쓰는 장면 |
|---|---|---|
| 0:00–0:06 | Setup "Private analysis on this device: ready" | 3 |
| 0:12–0:28.5 | Check a contract: 탭 훑기, Receiving, Topics + masked text, Try a sample NDA | 4 |
| 0:28.5–0:54.4 | Hiding names, numbers and amounts (26초, 2배속) | 5 |
| 0:54.5–1:13 | Check before sending → 스크롤 → Original(1:02.5) → Hidden version(1:06) → "Discloser" 입력해 숨김(1:10.5) | 6 |
| 1:13–1:17 | Show로 되돌림 (버림) | — |
| 1:17.8 | Send for analysis | 7 |
| 1:17.9–1:27.3 | Initial screening, 표의 Checked 열 "Reviewed" | 7 |
| 1:27.4–1:41.2 | Analysis, Risks to review, Clauses reviewed(On this device / Online), Privacy summary | 8 |
| 1:41.5– | "How this was analyzed" 펼침, 다운로드, Past analyses (버림) | — |

**C.mp4 (0:59, 온라인 AI에 닿지 않음 → 기기가 답함)** — 장면 9

| 시각 | 내용 | 쓰는 장면 |
|---|---|---|
| 0:00–0:02.8 | Setup "Private analysis on this device: ready" | 9 |
| 0:06–0:16 | Check a contract, Receiving (Topics + masked text 그대로), Try a sample NDA | 9 (2배속) |
| 0:16–0:32 | Hiding names, numbers and amounts | 9 (4배속) |
| 0:32–0:48.5 | Check before sending → Send(0:37.0) → Initial screening → "Analysis · Reviewed on this device"(0:45.8) | 9 (1.5배속) |
| 0:56.5–0:59.5 | Clauses reviewed 전부 "On this device", Privacy summary "Reviewed by: This device" | 9 |

**B.mp4 (0:42, 온디바이스 모델 없음 → Topics only)** — 쓰지 않음

| 시각 | 내용 | 쓰는 장면 |
|---|---|---|
| 0:00–0:04 | Setup "Private analysis on this device: not available", "Continue with topics only" | 9 |
| 0:08.5–0:15.4 | Check a contract(Mutual, Topics only), Try a sample NDA | 9 (1.5배속) |
| 0:16–0:24.5 | Check before sending → Send(0:18.9) → Initial screening → Analysis(0:22.3) | 9 |
| 0:29.5–0:34.5 | Privacy summary "Reviewed by: The online AI · Clause topics only. The wording of your contract stayed on this device." | 9 |

### 녹화본 (2026-11-19, Game Bar, 사용자 조작) — 대체됨

파일은 `video/recordings/`에 둔다(git 제외, 따로 공유). 둘 다 3840×2088, 30fps 고정이다. 맨 위 약 132px에 Chrome 탭 막대와 주소창이 찍혔으므로 편집에서 잘라 낸다(y=132부터 사용).

**A.mp4 (2:23)**

| 시각 | 내용 | 쓰는 장면 |
|---|---|---|
| 0:00–0:05 | Setup, "Private analysis on this device: ready" | 3 |
| 0:15–0:27 | Check a contract. Service agreement 탭을 잠깐 열었다 NDA로 돌아옴 → Receiving | 4 |
| 0:28–0:50 | "Hiding names, numbers and amounts" (22초, 편집에서 빠르게) | 5 |
| 0:51–0:57 | Check before sending, Hidden version | 6 |
| 0:57–1:03 | Original → Hidden version 전환 | 6 |
| 1:05–1:07 | "Discloser"를 입력해 숨김 → 12 items, "Hid "Discloser" (2×)" | 6 |
| 1:08–1:14 | Show/Undo로 되돌렸다 다시 숨김 (버림) | — |
| 1:16 | Send for analysis | 7 |
| 1:18–1:42 | Initial screening 중 Clauses reviewed 표가 실시간으로 바뀜: Checked 열 "Reviewed", "Reviewing online", "Waiting" | 7 |
| 1:45–1:55 | "Analysis" 최종 결과, Risks to review | 8 |
| 1:57–2:09 | Clauses reviewed(On this device / Online), Privacy summary | 8 |
| 2:10– | 보고서 다운로드 창과 편집기 창이 찍힘 (버림) | — |

- `[PARTY_1]` 팝오버(A10)는 녹화되지 않았다. 장면 6 자막을 "Switch to Original to check. Only you see it."로 바꿔 Original 전환 장면에 붙였다.
- 진행 배너 "Checking a clause on this device"는 이번에도 보이지 않았다. 대신 1:18–1:42의 Checked 열 실시간 변화를 장면 7의 근거로 쓴다.

**B.mp4 (1:11)**

| 시각 | 내용 | 쓰는 장면 |
|---|---|---|
| 0:18–0:27 | Check a contract, Receiving → **Topics only** 선택 | 9 |
| 0:28–0:45 | 숨기기 → Check before sending | 9 (빠르게) |
| 0:48 | Send for analysis | 9 |
| 0:51–0:56 | Initial screening | 9 |
| 0:57–1:00 | "Analysis · Reviewed on this device" | 9 |
| 1:03–1:09 | Clauses reviewed 전부 "On this device", Privacy summary "Reviewed by: This device" | 9 |

### 리허설 결과 (2026-11-19, 배포 URL, Claude in Chrome)

- **배포본 = `origin/main`(PR #41 용어 정리 반영)**. 화면 문구는 위 분镜·대본에 반영했다. 로컬 `main`은 이보다 뒤처져 있으니 Remotion 작업 전에 `origin/main`을 받는다.
- 테이크 A: 전체 흐름 정상. 마스킹 10초 미만, "11 items across 9 types were hidden". 보낸 뒤 기기 결과 "Initial screening"이 바로 뜨고 13~23초 뒤 "Analysis"로 바뀜. 결과 6건(High 1, Medium 5). Privacy summary "Sent to the online AI: Clause topics, plus the text of 1 of 5 clauses with names, numbers and amounts hidden."
- 근거 배지: `ask_device`와 `get_clause` 모두 "Confirmed in the clause"로 표시되어 결과 화면에서 구분되지 않는다(2건). 그래서 M2의 증거는 분석 중 진행 배너 "Checking a clause on this device"와 "Clauses reviewed" 표의 Checked 열로 바꿨다. 진행 배너는 짧게 지나가므로 녹화에서 놓치면 테이크 A를 다시 찍는다.
- 테이크 B: "Topics only" + Offline에서 약 13초 만에 "Analysis · Reviewed on this device"로 끝남. Privacy summary "Reviewed by: This device / Clause topics only. The wording of your contract stayed on this device." 중간 배너 문구는 리허설에서 확인하지 못했다.
- DevTools를 도킹하면 화면 폭이 791px로 줄어 레이아웃이 바뀐다. 녹화 때는 반드시 분리된 창으로 띄운다.
- Claude in Chrome 스크린샷에 커서 화살표가 그려진다. 실제 녹화에 커서가 보이는지, 조작 표시(탭 테두리 등)가 보이는지는 사용자가 화면에서 확인한다. 커서가 보이지 않으면 장면 4, 6, 7의 클릭 지점에 Remotion 커서 그래픽을 얹는다.

## 촬영 준비

- **환경**: Nano가 활성화된 데스크톱 Chrome, 배포된 공개 URL에서 촬영(localhost 금지). 모델은 미리 다운로드해 둔다.
- **입력**: `samples/sample-nda.txt`(가상 NDA)만 사용. 실제 계약서·개인정보는 절대 쓰지 않는다.
- **화면**: Chrome 창 1920×1080, 브라우저 줌 110~125%, 북마크 바·확장 아이콘·알림 숨김. DevTools는 별도 창으로 분리해 두고 녹화 영역 밖에 둔다.
- **자막**: 내레이션 없이 영어 자막만 쓴다. 영상에 새기고 같은 문장으로 SRT도 올린다.

## 연출 규칙

- 데이터 위치 색을 일관되게 쓴다: 기기 안 = 청록, 클라우드 = 남색 ([ui-ux.md](ui-ux.md#시각-언어)). 액자 색 바꿈은 영상 전체에서 2번뿐이다.
- 효과는 장면당 하나. 같은 효과가 두 번 주인공이 되지 않는다.
- 효과는 녹화본 위에 덧씌우는 연출에만 쓰고, 녹화된 앱 화면 내용은 바꾸지 않는다.
- DevTools는 Offline 전환 순간에만 보이게 한다. 콘솔의 키·토큰·`.env` 값이 화면에 나오지 않게 한다.
- 자막과 라벨은 [ui-glossary.md](ui-glossary.md)를 따른다: "online / the online AI"(cloud 아님), "private analysis"(기기에서 하는 분석), "clause topics"(SCR 아님), "hide / hidden"(masking 아님), "label"(placeholder 아님). 함수 이름(`ask_device` 등)은 화면에 쓰지 않는다.
- 모델 이름("Gemini Nano", "Gemini")과 "Firebase AI Logic"은 심사 기준을 보여 주는 장면 2와 엔딩에만 쓴다. 클라우드 모델 버전명은 쓰지 않는다(Remote Config로 바뀔 수 있음).

## 체크리스트

- [x] 공개 URL에서 "Topics and text" 흐름(마스킹 → 검토 → 분석 → 결과) 동작 (2026-11-19 리허설)
- [x] "Topics only" + Offline에서 "Reviewed on this device" 표시 확인 (장면 9)
- [x] 마스킹·분석 소요 시간 측정 (마스킹 10초 미만, 분석 13~23초)
- [ ] 녹화에서 진행 배너 "Checking a clause on this device" 확보 (장면 7)
- [ ] Claude in Chrome 조작 표시·커서가 녹화에 보이는지 확인
- [ ] 화면에 실제 계약서·개인정보·키·토큰 없음
- [ ] 영어 자막을 영상에 새기고 같은 내용의 SRT 준비
- [ ] 총 길이 3:00 이내 (현재 2:58.2, 5345f)
- [ ] YouTube **공개** 업로드, 로그아웃 브라우저에서 재생 확인 후 Devpost에 링크 입력
