# 계약서 분석 프로세스

업로드부터 결과 표시까지 단계별로 **어떤 처리가 규칙(Rule)·온디바이스 모델(Nano)·클라우드(Cloud) 중 어디서 일어나는지** 정리한다.
세부 설계는 [architecture.md](architecture.md), 프롬프트와 스키마는 [prompts.md](prompts.md) 참고.

> 기준: `feat/hybrid-agent-scr` 브랜치(PR #19) 구현. 병합 전에는 `main`의 코드와 다르다.

## 처리 주체 범례

| 표시 | 주체 | 의미 |
|------|------|------|
| **Rule** | 규칙 기반 | 정규식·키워드·점수·상한 등 결정적 코드. 모델 호출 없음 |
| **Nano** | 온디바이스 모델 | `InferenceMode.ONLY_ON_DEVICE`. 원문이 기기 밖으로 나가지 않음 |
| **Cloud** | 클라우드 Gemini | `ONLY_IN_CLOUD`. SCR과 Gatekeeper를 통과한 마스킹 조항만 받음 |
| **User** | 사용자 | 화면에서 직접 선택·편집 |

## 전체 흐름

```mermaid
flowchart TD
  classDef rule fill:#e3f2fd,stroke:#1565c0,color:#000
  classDef nano fill:#e8f5e9,stroke:#2e7d32,color:#000
  classDef cloud fill:#fff3e0,stroke:#e65100,color:#000
  classDef user fill:#fffde7,stroke:#f9a825,color:#000
  classDef stop fill:#ffebee,stroke:#c62828,color:#000

  subgraph LOCAL["브라우저 (원문은 여기서만 존재)"]
    IN["0. 업로드·텍스트 추출<br/>pdfjs / OCR<br/>[Rule]"]:::rule
    INJ{"0. 인젝션 사전 검사<br/>조항 단위, 숨은 문자 포함<br/>[Rule]"}:::rule
    CLEAN["0. 숨은 문자 제거<br/>cleanInvisible<br/>[Rule]"]:::rule
    SPLIT["2. 조항 분할<br/>splitClauses<br/>[Rule]"]:::rule
    GATE{"1. NDA 판별<br/>assessNdaDocument<br/>[Rule]"}:::rule
    ASK["사용자 선택<br/>Analyze anyway / Dismiss<br/>[User]"]:::user
    MASKR["3-a. 정규식 마스킹<br/>[Rule]"]:::rule
    MASKN["3-b. 엔티티 추출 마스킹<br/>청크 단위<br/>[Nano]"]:::nano
    REVIEW["3-c. 마커 검토·편집<br/>[User]"]:::user
    KW["4-a. 키워드 SCR 분류<br/>classifyClauseByKeywords<br/>[Rule]"]:::rule
    NANOC["4-b. LOW 확신도 조항 재분류<br/>최대 6개, 백그라운드<br/>[Nano]"]:::nano
    PRE["로컬 SCR 결과를 먼저 표시<br/>buildScrFallbackAnalysis<br/>[Rule]"]:::rule
    G1["7. Gatekeeper: 초기 SCR 검사<br/>[Rule]"]:::rule
    TOOLS{"도구 종류"}:::rule
    AD["6-a. ask_device<br/>원문으로 YES / NO / UNCLEAR<br/>[Nano]"]:::nano
    G2["7. Gatekeeper: 조항 본문 검사<br/>Canary, 재마스킹, 4KB 상한<br/>[Rule]"]:::rule
    GC["6-b. get_clause<br/>마스킹 조항 1개 반환<br/>[Rule]"]:::rule
    NORM["9. 결과 정규화<br/>evidence 검증, 플레이북 권고<br/>[Rule]"]:::rule
    OUT["결과·Privacy Receipt·.md 리포트<br/>[Rule]"]:::rule
    FB["fallback<br/>모델 전환 후에도 실패하면 SCR 로컬 결과<br/>[Rule]"]:::rule
  end

  subgraph CLOUD["클라우드"]
    C1["5. 1차 호출<br/>SCR + 관점 입력, 도구 호출 출력<br/>[Cloud]"]:::cloud
    C2["8. 2차 호출<br/>도구 결과 입력, submit_review 출력<br/>[Cloud]"]:::cloud
  end

  STOP1["중단·오류 표시"]:::stop
  STOP2["중단"]:::stop

  IN --> INJ
  INJ -->|걸림| STOP1
  INJ -->|통과| CLEAN
  CLEAN --> SPLIT
  SPLIT --> GATE
  GATE -->|block| STOP2
  GATE -->|ambiguous| ASK
  ASK -->|Dismiss| STOP2
  ASK -->|Analyze anyway| MASKR
  GATE -->|pass| MASKR
  MASKR --> MASKN
  MASKN --> REVIEW
  REVIEW --> KW
  KW --> NANOC
  NANOC --> PRE
  PRE --> G1
  G1 --> C1
  C1 --> TOOLS
  TOOLS -->|ask_device| AD
  TOOLS -->|get_clause| G2
  G2 --> GC
  AD --> C2
  GC --> C2
  C2 --> NORM
  NORM --> OUT
  C1 -.->|타임아웃·429·오류| FB
  C2 -.->|타임아웃·429·오류| FB
  FB --> OUT
```

> 조항 분할(2)은 NDA 판별(1)의 입력(조항 수 3개 이상이면 +1점)이라 판별보다 먼저 실행된다.
> 인젝션 사전 검사도 업로드 원문을 조항으로 한 번 나눠서 검사하고, 숨은 문자를 제거한 텍스트를 다시 분할해 이후 단계에 쓴다.
> `get_clause`와 `ask_device`는 한 턴에 함께 호출될 수 있다.

## 단계별 상세

| 단계 | 처리 | 주체 | 입력 | 출력 | 코드 |
|------|------|------|------|------|------|
| 0 | 텍스트 추출 | Rule | 파일 | 원문 텍스트 | `features/upload` |
| 0 | 인젝션 사전 검사 | Rule | 업로드 원문의 조항 (숨은 문자 제거 + NFKC 정규화 후 패턴 매칭, 숨은 텍스트 별도 검출) | 플래그 → 있으면 중단 | `core/recognize/flags.ts` |
| 0 | 숨은 문자 제거 | Rule | 업로드 원문 | 화면에 보이는 텍스트만 남은 원문 | `core/recognize/invisible.ts` |
| 2 | 조항 분할 | Rule | 원문 | `Clause[]` (clauseId, heading, text, injectionFlag) | `core/clauses.ts` |
| 1 | NDA 판별 | Rule | 원문, 조항 수 | `pass` / `ambiguous` / `block` | `core/clauses.ts` |
| 3-a | 정규식 마스킹 | Rule | 원문 | 1차 마스킹 텍스트, 플레이스홀더 맵 | `features/masking/mask.ts` |
| 3-b | 엔티티 추출 | Nano | 마스킹된 청크 | 추가로 마스킹할 엔티티 | `features/masking/mask.ts` |
| 3-c | 마커 검토 | User | 마스킹 결과 | 확정된 맵 | `features/masking` |
| 4-a | 키워드 SCR 분류 | Rule | 조항 원문 | `ScrClause` (clauseType, issueCode, severity, confidence) | `core/clauses.ts` |
| 4-b | LOW 조항 재분류 | Nano | 마스킹된 조항 (각 600자) | 갱신된 SCR | `features/analysis/classify.ts` |
| 5 | 클라우드 1차 호출 | Cloud | SCR 목록, 관점, 플레이북(시스템 프롬프트) | 도구 호출 | `features/analysis/agent.ts` |
| 6-a | `ask_device` | Nano | 원문 조항, checkId | `YES` / `NO` / `UNCLEAR` | `features/analysis/agent.ts` |
| 6-b | `get_clause` | Rule | clauseId | 마스킹된 조항 본문 | `features/analysis/agent.ts` |
| 7 | Gatekeeper | Rule | 송신 직전 텍스트 | 허용·재마스킹·차단, Receipt 기록 | `core/gatekeeper.ts` |
| 8 | 클라우드 2차 호출 | Cloud | 도구 결과 | `submit_review` (위험 목록) | `features/analysis/agent.ts` |
| 9 | 결과 정규화 | Rule | 위험 목록, Receipt | evidence 검증, 플레이북 권고가 붙은 `Analysis` | `features/analysis/agent.ts` |

### 판정 기준 요약

- **NDA 판별**: 제목 +3, 당사자 용어 +2, 비밀정보 정의 +2, 표준 예외 +1, 반환·파기 +1, 조항 3개 이상 +1. 6점 이상이거나 4점 이상이고 감점이 없으면 `pass`, 제목이 있거나 2점 이상이면 `ambiguous`, 그 외 `block`. 이력서·청구서·개인정보처리방침 용어는 감점 신호.
- **키워드 SCR 분류**: 일방 변경 → 위약금 → 영구 존속 → 잔여 조항 → 권유 금지 → 준거법 순으로 처음 맞는 규칙에서 멈춘다. 아무것도 안 맞으면 `OTHER` / `NONE` / `NONE` / `LOW`.
- **검증 턴 강제**: SCR에 `severity: HIGH` 또는 `confidence: LOW` 조항이 있으면 1차 호출에서 `ask_device`·`get_clause`만 허용한다. 2차 호출은 `submit_review`만 허용한다 (`MAX_TURNS = 2`).
- **Gatekeeper**: Canary 검출, 알려진 비밀값·이메일·URL·조직명(접미사 기준)·4자리 이상 숫자 재마스킹, 본문 4,096바이트 상한(초기 SCR은 16,384바이트). 4개를 넘는 `get_clause`, 인젝션 플래그 조항은 거부.

## 모드별 차이

| 항목 | Standard (기본) | Strict |
|------|-----------------|--------|
| 클라우드로 가는 것 | SCR(heading 포함) + 요청한 마스킹 조항 (최대 4개) | SCR만 (heading 제외) |
| `get_clause` | 허용 (Gatekeeper 통과 시) | 차단 |
| 온디바이스 모델 없음 | Strict로 강제 전환 (정규식 마스킹 결과는 외부로 보내지 않음) | |

## 실패 처리

| 상황 | 동작 |
|------|------|
| 1차 호출이 타임아웃·429 | 폴백 모델(`gemini-3.5-flash-lite`)로 한 번 전환 |
| 그 외 실패, 모델 전환 후 실패, 전체 데드라인(60초) 초과 | SCR 기반 로컬 결과 (플레이북 권고 포함)로 대체. UI에 사유 표시 |
| `ask_device` 불가·한도 초과 | `UNCLEAR` 반환 |
| Nano 재분류 실패 | 키워드 SCR 결과를 그대로 사용 |
