# 계약서 분석 프로세스

업로드부터 결과 표시까지 단계별로 **어떤 처리가 규칙(Rule)·온디바이스 모델(Nano)·클라우드(Cloud) 중 어디서 일어나는지** 정리한다.
세부 설계는 [architecture.md](architecture.md), 프롬프트와 스키마는 [prompts.md](prompts.md) 참고.

## 처리 주체 범례

| 표시 | 주체 | 의미 |
|------|------|------|
| **Rule** | 규칙 기반 | 정규식·키워드·점수·상한·Verifier 등 결정적 코드. 모델 호출 없음 |
| **Nano** | 온디바이스 모델 | `InferenceMode.ONLY_ON_DEVICE` (Strict 리뷰 자동 전환은 `PREFER_IN_CLOUD`). 원문이 기기 밖으로 나가지 않음 |
| **Cloud** | 클라우드 Gemini | Standard 멀티턴(`ONLY_IN_CLOUD`) 또는 Strict 단발 JSON(`PREFER_IN_CLOUD` / `ONLY_IN_CLOUD`). SCR과 Gatekeeper를 통과한 마스킹 조항만 받음 |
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
    LANG{"0. 영어 확인<br/>isMostlyLatin<br/>[Rule]"}:::rule
    SPLIT["2. 조항 분할<br/>splitClauses<br/>[Rule]"]:::rule
    GATE{"1. 계약 유형 판별<br/>assessContractDocument<br/>[Rule]"}:::rule
    ASK["사용자 선택<br/>Analyze anyway / Dismiss<br/>[User]"]:::user
    MASKR["3-a. 정규식 마스킹<br/>[Rule]"]:::rule
    MASKN["3-b. 엔티티 추출 마스킹<br/>청크 단위<br/>[Nano]"]:::nano
    REVIEW["3-c. 마커 검토·편집<br/>[User]"]:::user
    KW["4-a. 키워드 SCR 분류<br/>classifyClauseByKeywords<br/>[Rule]"]:::rule
    NANOC["4-b. UNKNOWN 확신도 조항 재분류<br/>최대 6개, 백그라운드<br/>[Nano]"]:::nano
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
  CLEAN --> LANG
  LANG -->|라틴 문자 80% 미만| STOP1
  LANG -->|영어| SPLIT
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

> 조항 분할(2)은 계약 유형 판별(1)의 입력(조항 수 3개 이상이면 +1점)이라 판별보다 먼저 실행된다.
> 인젝션 사전 검사도 업로드 원문을 조항으로 한 번 나눠서 검사하고, 숨은 문자를 제거한 텍스트를 다시 분할해 이후 단계에 쓴다.
> `get_clause`와 `ask_device`는 한 턴에 함께 호출될 수 있다.

## 단계별 상세

| 단계 | 처리 | 주체 | 입력 | 출력 | 코드 |
|------|------|------|------|------|------|
| 0 | 텍스트 추출 | Rule | 파일 | 원문 텍스트 | `features/upload` |
| 0 | 인젝션 사전 검사 | Rule | 업로드 원문의 조항 (숨은 문자 제거 + NFKC 정규화 후 패턴 매칭, 숨은 텍스트 별도 검출) | 플래그 → 있으면 중단 | `core/recognize/flags.ts` |
| 0 | 숨은 문자 제거 | Rule | 업로드 원문 | 화면에 보이는 텍스트만 남은 원문 | `core/recognize/invisible.ts` |
| 0 | 영어 확인 | Rule | 숨은 문자를 지운 원문 | 글자의 라틴 문자 비율이 80% 미만이면 중단 ([architecture.md](architecture.md#계약서-언어)) | `core/language.ts` |
| 2 | 조항 분할 | Rule | 원문 | `Clause[]` (clauseId, heading, text, injectionFlag). 번호 제목으로 3개 미만이거나 3,000바이트 초과 조항이 남으면 "No Solicitation" 같은 번호 없는 제목줄도 조항 경계로 본다 | `core/clauses.ts` |
| 1 | 계약 유형 판별 | Rule | 원문, 조항 수, `contractType` | `pass` / `ambiguous` / `block` | `core/contractGate.ts`, `core/packs.ts` |
| 3-a | 정규식 마스킹 | Rule | 원문 | 1차 마스킹 텍스트, 플레이스홀더 맵 (`PARTY`, `CONTACT`, `ID_NUMBER`, `ACCOUNT`, `AMOUNT`) | `features/masking/regexMask.ts` |
| 3-b | 엔티티 추출 | Nano | 마스킹된 청크 | 추가로 마스킹할 엔티티 | `features/masking/mask.ts` |
| 3-c | 마커 검토 | User | 마스킹 결과 | 확정된 맵 | `features/masking` |
| 3-d | 긴 조항 분할 | Rule | 조항, 확정된 맵 | 3,000바이트 초과 조항을 마스킹 값을 자르지 않는 위치에서 `(part N)`으로 분할 | `core/clauses.ts` |
| 4-a | 키워드 SCR 분류·빠진 조항 검사 | Rule | 조항 원문, `contractType` Pack | 조항당 모든 일치 이슈 행 + 문서 단위 빠진 보호 조항(`clauseId: "DOC"`) | `core/keywordClassifier.ts`, `core/keywordRules.ts`, `core/missingProtections.ts`, `core/packs.ts` |
| 4-b | LOW 조항 재분류 | Nano | 마스킹된 조항 (각 600자), Pack enum 스키마 | 보낸 UNKNOWN 조항만 갱신된 SCR (`DOCUMENT`·인젝션 제외) | `features/analysis/classify.ts` |
| 5 | 클라우드 1차 호출 (또는 Strict 단발 리뷰) | Cloud / Nano | SCR 목록, 관점, 시스템 프롬프트(Pack의 `agent` / `agentStrictAskDevice` / `agentStrict` + `issueDescriptions`) | Standard: 도구 호출 / Strict: 조건부 멀티턴 또는 JSON 위험 목록 (`PREFER_IN_CLOUD` 실패 시 Nano가 응답) | `features/analysis/agent.ts`, `infra/modelParams.ts` |
| 6-a | `ask_device` | Nano | 원문 조항(Canary 제거, `CHUNK_MAX_CHARS` 상한), `checkId` + Pack의 `checkDescriptions` | `YES` / `NO` / `UNCLEAR` (인젝션 플래그 조항은 차단). 답은 `ToolContext.checkAnswers`에 기록해 Verifier가 쓴다 | `features/analysis/agentTools.ts` |
| 6-b | `get_clause` | Rule | clauseId | 마스킹된 조항 본문 | `features/analysis/agentTools.ts` |
| 7 | Gatekeeper | Rule | 송신 직전 텍스트 | 허용·재마스킹·차단, Receipt 기록 | `core/gatekeeper.ts` |
| 8 | 클라우드 2차 호출 (Standard) | Cloud | 도구 결과 | `submit_review` (위험 목록) | `features/analysis/agent.ts` |
| 9 | 결과 검증 (Verifier) | Rule | 위험 목록, Receipt | 추가만 허용·심각도 하한·로컬 판정 복원·온디바이스 `YES` 답의 이슈 반영(`checkFindings`)·플레이북 권고 부착 (`Analysis`) | `features/analysis/verify.ts` |

### 판정 기준 요약

- **NDA 판별** (`contractType: nda`, MSA는 `assessMsaDocument`): 제목 +3, 당사자 용어 +2, 비밀정보 정의 +2, 표준 예외 +1, 반환·파기 +1, 조항 3개 이상 +1. 6점 이상이거나 4점 이상이고 감점이 없으면 `pass`(단, 문서 앞 400자에 다른 계약 유형 제목이 있고 NDA 제목이 없으면 `ambiguous`), 제목이 있거나 2점 이상이면 `ambiguous`, 그 외 `block`. 이력서·청구서·개인정보처리방침 용어는 감점 신호.
- **키워드 SCR 분류**: 일방 변경, 위약금, 영구 존속, 잔여 조항, 권유 금지, 과도한 정의, 담보 없는 금지명령 중 일치하는 모든 규칙을 조항별 행으로 만들고, 반환·파기 의무, 표준 예외, 강제 공개 사전 통지가 문서 전체에 없으면 `DOC` 행으로 추가한다.
- **검증 턴 강제 (`needsClauseVerification`)**: SCR에 `severity: HIGH` 또는 `confidence: LOW`/`UNKNOWN` 조항이 있으면 검증이 필요한 것으로 판단한다(`needsClauseVerification(scrClauses)`). 사용 가능한 기기 도구가 있으면 1차 호출에서 `ask_device`·`get_clause`(Strict에서는 `ask_device`만)를 강제하고, 2차 호출은 `submit_review`만 허용한다 (`MAX_TURNS = 2`).
- **온디바이스 확인 답의 반영 (`checkFindings`)**: Pack의 `checkFindings`는 "이 확인에 `YES`면 이 이슈"를 정한다(예: `SURVIVES_INDEFINITELY` → `PERPETUAL_SURVIVAL`, `HAS_FIXED_PENALTY_AMOUNT` → `EXCESSIVE_LIQUIDATED_DAMAGES`). Verifier가 클라우드가 무엇을 썼든 `YES` 답이 있는 조항에 그 이슈를 추가하거나 심각도를 올리고 근거를 `ask_device`로 표시한다. 답은 기기 안에서 나온 값이라 신뢰한다. 이슈가 조항 유형(`issuesByClauseType`)에 맞지 않으면 무시한다. `NO`·`UNCLEAR`는 반영하지 않고, 관점에 따라 위험 여부가 달라지는 확인(`IS_MUTUAL_OBLIGATION` 등)과 "없음"을 뜻하는 확인(`ALLOWS_LEGAL_COMPULSION_NOTICE`)은 목록에 두지 않았다.
- **Gatekeeper**: 원문 조항 맵(`rawClauses`)이 실수로 클라우드 송신 경로에 섞이는 것을 감지하는 Canary tripwire 검출, 알려진 비밀값·이메일·URL·조직명(`shared/masking-rules.json`의 `PARTY` 규칙)·4자리 이상 숫자(단독 4자리 연도 `19xx`/`20xx` 제외) 재마스킹, 본문 4,096바이트 상한(초기 SCR은 16,384바이트, 초과 시 발견 없는 조항을 축약). 4개를 넘는 `get_clause`, 인젝션 플래그 조항(`get_clause`·`ask_device` 모두)은 거부.

## 모드별 차이 및 Strict 경로 분기

| 항목 | Standard (기본) | Strict |
|------|-----------------|--------|
| 클라우드로 가는 것 | SCR(heading 포함) + 요청한 마스킹 조항 (최대 4개) + `ask_device` 응답(`YES`/`NO`/`UNCLEAR`) | SCR만 (heading 제외, 계약서 본문 0바이트) + 조건부 `ask_device` 응답(질문당 `YES`/`NO`/`UNCLEAR` 1값) |
| `get_clause` | 허용 (Gatekeeper 통과 시) | 차단 |
| `ask_device` | 허용 (Nano 준비 시) | Nano 준비됨 + 확인 필요 조항(`HIGH` 위험 / `LOW`·`UNKNOWN` 확신도) 있을 때만 허용 |
| 온디바이스 모델 없음 | Strict로 강제 전환 (정규식 마스킹 결과는 외부로 보내지 않음) | 클라우드 단발 JSON 리뷰(`ONLY_IN_CLOUD`)로 실행 |

### Strict 모드 상세 경로 표

| Nano 상태 (`deviceReady`) | 확인 필요 조항 (`HIGH` 위험 / `LOW`·`UNKNOWN` 확신도) | 실행 경로 |
|---|---|---|
| 준비됨 | 있음 (`needsClauseVerification === true`) | 클라우드 멀티턴(`ONLY_IN_CLOUD`) + `ask_device`, 시스템 프롬프트 `agentStrictAskDevice`(본문을 볼 수 없음, `get_clause` 없음). 클라우드 실패·타임아웃 시 온디바이스 예산 이내면 Nano 직접 리뷰(`createStrictOnDeviceModel`, 초기 SCR 텍스트만 전달)로 대체 |
| 준비됨 | 없음, 온디바이스 예산 이내 | PR #28 `PREFER_IN_CLOUD` 단발 JSON 리뷰 (`onDeviceParams` 자동 전환) |
| 준비됨 | 없음, 온디바이스 예산 초과 | 클라우드 단발 JSON 리뷰 (`ONLY_IN_CLOUD`) |
| 없음 | 상관없음 | 클라우드 단발 JSON 리뷰 (`ONLY_IN_CLOUD`). 실패 시 로컬 SCR 결과 |

## 실패 처리

| 상황 | 동작 |
|------|------|
| Strict 단발 모드(`PREFER_IN_CLOUD`)에서 클라우드 `FETCH_ERROR`(429·500·오프라인·App Check 실패) | SDK가 자동으로 온디바이스 Gemini Nano(`ON_DEVICE`)로 전환해 리뷰 완료 후 동일한 Verifier 통과. 결과 화면과 Receipt에 `"Reviewed by Gemini Nano on this device"` 표시 |
| 1차 클라우드 호출이 타임아웃 (또는 `ONLY_IN_CLOUD`에서 429) | 대체 클라우드 모델(`gemini-4-hydrogen`)로 1회 전환 |
| Strict 모드(단발 또는 멀티턴) 및 Standard 모드에서 클라우드가 최종 실패/타임아웃 (Nano 준비됨 + 예산 이내) | 대화 도중 쌓인 `functionCall`/`functionResponse`는 제외하고 **초기 SCR 텍스트(`initialGuard.safeText`)만** 온디바이스 Strict 모델(`ONLY_ON_DEVICE`)에 전달해 직접 리뷰 후 Verifier 통과 (이미 수행된 `ask_device` Receipt 기록은 유지되어 Verifier가 인정) |
| 그 외 실패, 모델 전환·온디바이스 리뷰 후에도 실패, 전체 데드라인(60초) 초과 | SCR 기반 로컬 결과 (`buildScrFallbackAnalysis`, 플레이북 권고 포함)로 대체. UI에 사유 표시 |
| `ask_device` 불가·한도 초과 | `UNCLEAR` 반환 |
| Nano 재분류 실패 | 키워드 SCR 결과를 그대로 사용 |
