# UI 용어집

화면에 보이는 영어 문구의 용어 규칙. 사용자는 법무·계약 실무자이며 AI·보안 용어를 모른다고 본다. 세 가지를 지킨다.

1. **개발 용어를 화면에 쓰지 않는다.** 내부 이름(SCR, ask_device, get_clause, step 이름, 조항 ID)은 코드·`docs/`·디버그 패널에서만 쓴다.
2. **데이터가 어디에 있는지는 숨기지 않는다.** 계약서 보호가 핵심이므로 기기와 클라우드는 같은 문형으로 구분한다.
3. **짧고 분명하게 쓴다.** 개발 용어를 풀어 쓰다가 문장이 길고 모호해지면 안 된다. 기능에는 짧은 이름 하나("private analysis")를 쓰고 한 문장으로 설명한다.

공통 문구는 [`src/core/uiText.ts`](../src/core/uiText.ts)에 상수로 두고 화면은 그것을 가져다 쓴다. 용어를 바꾸려면 이 문서와 그 파일을 함께 고친다.

## 위치 표현

| 쓰지 않음 | 쓴다 |
|---|---|
| on-device | **on this device** (문장), **On this device** (라벨) |
| cloud, in the cloud | **online** (문장·라벨 모두), AI를 가리킬 때는 **the online AI**. 클라우드는 사용자에게 저장소·서버로 들린다. 실제로 일어나는 일은 "온라인 AI가 읽는다"이다 |
| Gemini Nano, Prompt API, "AI on this device" | **private analysis** (기기에서 하는 분석 전체: 가리기, 조항 검토). 설명은 짧게: "hide names, numbers and amounts before anything goes to the cloud" |

결과 표의 **Checked** 열은 아이콘으로 구분한다: 노트북 아이콘 = on this device, 구름 아이콘 = online.

## 용어 대체

| 개발·보안 용어 | 화면 용어 | 이유 |
|---|---|---|
| SCR, SCR metadata, clause summary | **clause topics** (조항의 주제와 위험도) | SCR은 이 프로젝트가 만든 형식이다. 실제로 담긴 것은 주제와 위험도뿐이다 |
| ask_device, get_clause 등 step 이름 | **문장으로 풀어 쓴다** ("Checking a clause on this device") | 내부 함수명이다. 단계 목록과 조항 ID는 화면에 두지 않는다 |
| masking / masked | **hide / hidden** | 보안 용어 |
| placeholder | **label** (예: `[PARTY_1]`) | |
| Marker / Eraser | **Hide / Show** | 도구가 하는 일을 이름으로 쓴다 |
| pattern rule / on-device model (탐지 출처) | **a built-in rule / an automatic check** | |
| What the cloud sees | **Hidden version** (반대편은 **Original**) | 〃 |
| Hybrid analysis | **Analyzing your contract** | |
| We are | **Our role** | |
| Strict | **Topics only** | 아래 "공유 방식" 참고 |
| Standard | **Topics + masked text** | 〃 |

## 공유 방식 (Strict / Standard 대체)

`PrivacyMode`(`"strict" | "standard"`) 값과 코드 이름은 그대로 두고 **표시 이름만** 바꾼다.

| 값 | 표시 이름 | 클라우드가 받는 것 |
|---|---|---|
| `strict` | **Topics only** | 조항별 주제와 위험도만. 계약서 문구는 기기를 떠나지 않는다 |
| `standard` | **Topics + masked text** | 주제와 위험도, 그리고 필요할 때 이름·숫자·금액을 가린 조항 본문 |

설명 문구는 `MODE_TEXT`에 있고 Setup 화면과 Upload 화면의 툴팁이 같은 문구를 쓴다.

## 분석 화면의 진행 표시

분석 중(Analyzing) 화면에는 지금 하는 일을 한 문장으로만 보인다(`STEP_PHRASES`). 단계 이름, 조항 ID, 단계별 로그 목록은 보이지 않는다. 보낸 양("N B sent")은 상태 줄 옆에 남는다. 결과 화면의 Privacy summary에는 누가 검토했는지("Reviewed by")와 온라인 AI에 무엇을 보냈는지("Sent to the online AI") 두 줄만 나온다.

## 새 문구를 추가할 때

- 위 표의 왼쪽 용어가 들어가면 오른쪽으로 바꾼다.
- 두 화면 이상에서 쓰는 문구는 `uiText.ts`에 둔다. 한 화면에서만 쓰는 문구는 그 화면에 둔다.
- 모델 이름(Gemini Nano 등)은 `shared/`·Remote Config·디버그 패널에서만 쓴다.

## 근거 배지와 조항 상태

결과의 각 위험 항목에 붙는 근거 배지(`EVIDENCE_LABEL`)는 세 단계로 구분하며, "무엇을 근거로 판단했나"를 보여준다.

| 내부 값 | 배지 | 뜻 |
|---|---|---|
| `SCR` | **Topic check** | 조항의 주제와 로컬 규칙만 보고 판단했다. 조항 문구는 읽지 않았다 |
| `ask_device` | **Checked on this device** | 기기 안(온디바이스)에서 해당 조항을 직접 확인했다 |
| `get_clause` | **Checked in masked text** | 이름·숫자·금액이 가려진 조항 본문을 온라인 AI가 확인했다 |

상세한 파이프라인 단계(`SCR`, `ask_device`, `get_clause`, `Gatekeeper`, `Verifier` 및 엔진 정보)는 Privacy summary 아래 접이식 패널 **How this was analyzed**에서 확인할 수 있다.

분석이 진행되는 동안 조항 표의 **Checked** 열은 조항별 상태를 보여준다.

| 상태 | 뜻 |
|---|---|
| Reviewed | 이 기기의 검사로 판단이 끝나 더 확인할 필요가 없거나(HIGH 위험도 없고 신뢰도도 낮지 않음), 온라인 AI가 확인을 끝냈다 |
| Reviewing online | 온라인 검토를 기다리는 조항 중 맨 앞 |
| Waiting | 온라인 검토를 기다린다 |
| Blocked | 프롬프트 주입이 의심되어 온라인으로 보내지 않는다. 진행 개수(N of M)에서 제외한다 |

분석이 끝나면 같은 열이 항목별 아이콘(노트북 / 구름)으로 바뀐다.
