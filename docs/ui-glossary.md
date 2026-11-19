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
| Standard | **Topics and text** | 〃 |

## 공유 방식 (Strict / Standard 대체)

`PrivacyMode`(`"strict" | "standard"`) 값과 코드 이름은 그대로 두고 **표시 이름만** 바꾼다. 이름에 `+`나 기호를 쓰지 않는다.

| 값 | 표시 이름 | 클라우드가 받는 것 |
|---|---|---|
| `strict` | **Topics only** | 조항별 주제와 위험도만. 계약서 문구는 기기를 떠나지 않는다 |
| `standard` | **Topics and text** | 주제와 위험도, 그리고 필요할 때 민감 정보를 가린 조항 본문 |

설명 문구는 `MODE_TEXT`에 있고 Setup 화면과 Upload 화면의 툴팁이 같은 문구를 쓴다.

## 분석 화면의 진행 표시

분석 중(Analyzing) 화면에는 지금 하는 일을 한 문장으로만 보인다(`STEP_PHRASES`). 단계 이름, 조항 ID, 단계별 로그 목록은 보이지 않는다. 보낸 양("N B sent")은 상태 줄 옆에 남는다. 결과 화면의 Privacy summary에는 공유 방식과 검토 위치만 나온다.

## 새 문구를 추가할 때

- 위 표의 왼쪽 용어가 들어가면 오른쪽으로 바꾼다.
- 두 화면 이상에서 쓰는 문구는 `uiText.ts`에 둔다. 한 화면에서만 쓰는 문구는 그 화면에 둔다.
- 모델 이름(Gemini Nano 등)은 `shared/`·Remote Config·디버그 패널에서만 쓴다.
