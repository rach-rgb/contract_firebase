# UI/UX 개선안

대상: [requirements.md](requirements.md)의 MVP 흐름(환경 확인 → 모델 준비 → 업로드 → 마스킹/확인 → 분석 → 결과).
인터랙티브 프로토타입: [design/prototype.html](design/prototype.html) (브라우저로 열기. 우측 상단 "Prototype controls"에서 상태 이동, 클라우드 실패 시뮬레이션 가능).

> UI 문구는 CLAUDE.md 규칙에 따라 영어, 이 문서는 한국어.

## 설계 원칙

이 앱의 핵심 가치는 "원문이 기기를 떠나지 않는다"는 **증명**이다. 사용자는 계약서를 올리는 데 불안해하므로, UI는 데이터가 지금 어디에 있는지를 항상 보여준다.

1. **데이터 위치를 상시 표시**: 좌측 레일이 단계를 "이 기기 / 클라우드 / 이 기기"로 나누고(청록 = 기기 안, 남색 = 클라우드), 그 아래 "Where your data is" 원장이 원문·매핑·전송 여부를 단계별로 갱신한다.
2. **승인 전에 전송 내용을 눈으로 확인**: 확인 단계에서 "What the cloud sees"(남색 placeholder)와 "Your original"(청록 하이라이트)을 토글한다.
3. **실패도 정직하게**: 간이 분석은 작은 배지가 아니라 본문 상단 배너 + 레일 문구 변경 + 제목 배지로 알린다.
4. **색만으로 구분하지 않음**: 위험도는 아이콘 모양(▲ ◆ ●) + 텍스트 + 요약 막대.

## 시각 언어

| 항목 | 값 |
|------|----|
| 바탕/문서 | paper `#EEF2F1` / sheet `#FBFCFB`, 잉크 `#16222A` |
| 기기 안(남는 것) | 청록 `#0B6B66`, 틴트 `#D6ECE9` |
| 클라우드로 나가는 것 | 남색 `#2B3478` (placeholder 칩) |
| 경고(간이 분석) | 앰버 `#F3E2B0` / `#4F3A00` |
| UI 서체 | Schibsted Grotesk (한글 fallback Noto Sans KR) |
| 계약서 본문·요약 | Source Serif 4 (문서라는 점을 드러냄) |
| placeholder | JetBrains Mono (코드 토큰이므로 고정폭이 의미 있음) |

다크 모드(`prefers-color-scheme`)와 `prefers-reduced-motion`을 지원한다. 연출 모션은 마스킹 단계의 "문장 지워지는 스윕" 한 곳뿐이다.

## 단계별 개선

| 단계 | 현재(App.tsx) | 개선 |
|------|---------------|------|
| 환경 확인 | 상단 노란 배너 + 비활성 버튼 | 첫 화면(Check this device)에서 기기 모델 상태를 3단계로 진단하고, 불가(`unavailable`)면 원인과 해결 방법을 나열. 차단하지 않고 "Continue in Strict mode" 또는 "Check again" 제공. 마스킹은 클라우드로 우회하지 않음 |
| 모델 준비 | "1. Prepare…" 카드, 진행률 바 | 다운로드 시작 전 "계약서는 업로드되지 않음" 안내, `role="progressbar"`, 완료 토스트 후 자동 이동 |
| 업로드 | 기본 file input | 드래그앤드롭 영역(키보드 접근 가능), 제약(.txt, UTF-8, 50KB) 상시 표시, 오류는 파일명·크기 포함 인라인, **샘플 NDA 버튼**(수동 검증 지원) |
| 마스킹 | 텍스트 한 줄 + 스피너 | 문서 줄이 위에서 아래로 지워지는 스윕, "Part n of 4", 취소 |
| 확인 | `<pre>` 한 덩어리 | 문서 시트, 원문/마스킹 토글, 유형별 필터 칩(개수), placeholder 클릭 시 원문 확인과 **탐지 출처(정규식 / 온디바이스 모델)** 표시, 하단 고정 액션 바 |
| 확인(예외) | 없음 | 마스킹 0건이면 공유 방식별 안내(Topics only: 문구는 기기에 남음 / Topics and text: 요청된 조항은 쓰인 그대로 감) + 버튼을 "Send anyway"로 변경 |
| 분석 | 텍스트 한 줄 | 기기에서 조항 주제를 만드는 동안 불확정 바. 온라인 검토는 결과 화면에서 조항별 상태로 이어지고, 실패하면 결과 화면이 경고 배너와 함께 이 기기의 결과를 보여 준다 |
| 결과 | 요약 + 색 테두리 리스트 | 요약 우선, 위험도 요약 막대, 구분선 리스트(카드 아님), 복원된 값은 점선 밑줄(툴팁에 출처 placeholder), "Real names / As Gemini wrote it" 토글, 요약 복사, "Analyze another file"(메모리 삭제) |

## 상태 목록 (프로토타입에서 모두 확인 가능)

Prepare model, Upload(오류 포함), Masking, Review, Review(마스킹 0건), Analyzing(클라우드), Analyzing(fallback, 프로토타입에만 있음. 앱은 결과 화면의 경고 배너로 대신한다), Result(클라우드), Result(간이 분석), 기기 진단(available / downloadable / unavailable).

## 구현 시 참고

- 현재 `src/app/workflowReducer.ts`의 `stage` 상태(`setup | upload | masking | review | analyzing | result`)와 1:1로 대응한다. 새 상태는 필요 없다. 단, 레일의 "Analyze on this device" 표시에는 `cloudFailed`를, 결과 화면에는 `analysis.source`를 쓴다.
- 확인 단계의 원문/마스킹 토글과 "탐지 출처" 표시를 위해 `MaskResult`에 항목별 `{ type, original, source: "regex" | "model" }`가 필요하다(현재는 `placeholder → 원문` 맵만 있음).
- 유형 표시명은 `shared/masking-rules.json`의 `entityTypes`를 키로 하는 표시용 매핑을 `shared/`에 두는 것을 권장한다.
- 폰트는 Google Fonts를 쓰므로 CSP를 쓰는 경우 `fonts.googleapis.com`, `fonts.gstatic.com` 허용이 필요하다. 원문 보호 관점에서 자체 호스팅(`public/fonts`)도 고려한다.
- 모바일은 MVP에서 차단되지만, 레이아웃은 900px 이하에서 레일을 진행 막대로 접도록 이미 반응형이다.

## 미결

- [x] 마스킹 수동 편집: Marker / Eraser로 구현 (아래 "마스크 직접 편집" 참고)
- [ ] 결과 화면에 원문 조항 위치로 이동하는 링크 제공 여부(조항 참조가 안정적으로 나오는지 선행 검증 필요)

## 계약서 유형 · 마스크 직접 편집 · 사용 기록 (B안 "Case file + marker")

시안 3종(`design/proposals/`) 중 B를 고르고, 마스크 편집은 C의 마커/지우개 방식으로 바꿔 구현했다. 최종 시안: [design/proposals/b2-casefile-marker.html](design/proposals/b2-casefile-marker.html).

| 항목 | 결정 |
|------|------|
| 화면 구성 | 상단 바(Analyses / New analysis)를 추가. **Analyses(사용 기록)가 모델 준비 직후의 첫 화면**. 업로드~결과 단계는 기존처럼 좌측 레일(데이터 위치 원장 포함)을 유지하고, 사용 기록 화면만 레일 없이 전체 폭을 쓴다 |
| 계약서 유형 | 업로드 화면의 폴더 탭. NDA만 선택 가능, 나머지(Service agreement, Employment, Lease, Software license, Sales and purchase, Freelance, Partnership)는 "(soon)"으로 비활성. 목록과 점검 항목은 `shared/contract-types.json`이 단일 출처 |
| 마스크 편집 | 검토 화면 도구 모음의 **Marker / Eraser**. Marker로 본문을 선택하면 같은 문자열이 전부 마스킹되고(기본 유형 Other), 입력창으로도 추가한다. Eraser로 placeholder를 누르면 원문이 복원된다. Marker 상태에서 placeholder를 누르면 유형 변경 / "Show again" 팝오버. 변경마다 "Undo" 제공 |
| 사용 기록 | 행을 누르면 **사이드 패널 없이 그 아래로 펼침**: 요약과 위험도 높은 순 3건. "Show detail"을 누르면 저장된 전체 항목과 수정 제안을 같은 자리에서 보여준다 |
| 연속성 연출 | 제외. "Welcome back" 문구와 "Reopen result" 버튼 없음 |

### 제약과 설계 이유
- 사용자가 직접 추가한 마스크는 원문 문자열이므로 **기록에 저장하지 않는다**.
- 기록을 다시 열면 placeholder 상태로만 보인다. 매핑을 저장하지 않기 때문이다(CLAUDE.md 하드 룰).
- 마스크 편집은 메모리의 `MaskResult`만 바꾼다(`features/masking/editMask.ts`). 원문은 `maskedText`와 매핑에서 복원 가능하다.
- 기록 제목은 파일명인데 파일명에 당사자명이 들어갈 수 있다. 저장 전에 마스킹된 값의 단어를 placeholder로 바꾼다(`maskTitle`).
- 쿠키는 사이트로 가는 모든 요청에 실려 서버에 도달하므로, 마스킹된 텍스트와 메타데이터 외에는 넣지 않는다.

### 미결
- [ ] 일반 쿠키 대신 기록을 어디까지 줄일지(현재는 최근 8건 이하, 쿠키 용량에 맞춰 상세도를 단계적으로 줄임). 더 길게 보관하려면 저장소를 다시 정해야 한다.
