# 프롬프트 / 출력 스키마

모델·모드 결정은 [architecture.md](architecture.md) 참고. 프롬프트 본문은 PoC 후 확정한다.

- **언어**: 스키마의 `description`과 모델 출력은 영어로 한다. 분석·간이 분석 프롬프트에는 계약서 언어와 관계없이 영어로 응답하라고 명시한다. 단, 마스킹 개체의 `text`는 원문 그대로(번역 금지) 반환해야 치환할 수 있다.
- 프롬프트 본문의 원본은 마스킹은 `shared/prompts.json`, 그 외는 `shared/packs/*/prompts.json`에, 스키마는 `shared/schemas/*.json`에 둔다. 이 문서는 설계 설명용이다.
- 온디바이스 요청(1, 3번)은 **플랫폼 공통 예산**을 지킨다: 입력 프롬프트 포함 약 3,000 토큰 이하, 출력 256 토큰 이하.

## 1. 마스킹 개체 추출 (온디바이스 모델, `ONLY_ON_DEVICE`)

- 입력: 규칙 1차 마스킹을 거친 **청크 1개** (공통 예산 이내). 날짜·주소·라벨 뒤 사람 이름처럼 문맥으로 찾을 수 있는 값은 규칙이 먼저 가리므로, 모델은 문맥 없이 나오는 이름과 프로젝트명을 찾는 데 집중한다. 모델이 찾은 이름의 별칭은 코드가 전파한다(`maskAliases`, [evaluate.md](evaluate.md#문맥-마스킹-규칙-평가)).
- 출력: 문서를 다시 쓰지 않고, **마스킹할 개체 목록만** 반환한다. 치환은 코드가 한다.
  개체가 많아 출력 256 토큰을 넘을 것 같으면 청크를 더 작게 나눈다.
- 개체 유형(enum): `PARTY`(당사자/회사명), `PERSON`(개인 이름), `ADDRESS`, `CONTACT`, `ID_NUMBER`,
  `ACCOUNT`, `AMOUNT`, `DATE`, `PROJECT`(비밀정보 대상 프로젝트/제품명), `OTHER`

```json
{
  "type": "object",
  "properties": {
    "entities": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "type": { "type": "string", "enum": ["PARTY","PERSON","ADDRESS","CONTACT","ID_NUMBER","ACCOUNT","AMOUNT","DATE","PROJECT","OTHER"] },
          "text": { "type": "string", "description": "Exact string as it appears in the source text (do not translate)" }
        },
        "required": ["type", "text"]
      }
    }
  },
  "required": ["entities"]
}
```

- 반환된 `text`가 원문에 실제로 없으면 버린다(환각 방지).
- placeholder 형식: `[TYPE_N]` (예: `[PARTY_A]`, `[AMOUNT_1]`). 같은 원문은 같은 placeholder로 치환한다.

## 2. 계약서 분석 (Cloud Gemini 에이전트)

- 모델: `VITE_CLOUD_MODEL` (기본 `gemini-3.5-flash-lite`). 1차 호출이 429·타임아웃이면 `VITE_CLOUD_FALLBACK_MODEL`(`gemini-4-hydrogen`)로 1회 대체.
- 입력: 계약서 본문이 아니라 SCR(조항별 `clauseType`·`issueCode`·`severity`·`confidence`, Standard는 마스킹된 heading 포함)과 관점. 본문은 Standard의 `get_clause`로만, Gatekeeper를 거친 마스킹 조항 단위로 간다.
- 시스템 프롬프트: Pack `prompts.json`의 세 가지 중 하나 + 관점 한 줄 + issueCode 정의 (`buildAgentSystemInstruction`). 플레이북 권고 문구는 넣지 않는다.

| 프롬프트 | 쓰는 경우 | 모델이 할 수 있는 것 | 출력 |
|---|---|---|---|
| `agent` | Standard ("Topics and text") | `get_clause`(마스킹 본문), `ask_device` | `submit_review` 도구 인자 (`shared/tools.json`) |
| `agentStrictAskDevice` | Strict + 온디바이스 모델 준비 + 확인 필요 조항 있음 | `ask_device`만. 본문을 볼 수 없다고 명시 | `submit_review` 도구 인자 |
| `agentStrict` | Strict 단발(도구 없음), 온디바이스 Strict 리뷰 | 없음 | JSON (`shared/schemas/review.json`, 최대 10개) |

- 도구 루프의 프롬프트는 `get_clause` 허용 여부로 고른다(`buildAgentModelParams`). Strict 멀티턴이 Standard 프롬프트(`get_clause` 안내 포함)를 쓰지 않게 하기 위해서다.
- 모델 출력은 그대로 쓰지 않는다. Verifier(`src/features/analysis/verify.ts`)가 없는 조항·이슈를 버리고, 확인하지 않은 조항의 새 이슈를 버리고, 심각도 하한과 빠진 로컬 판정을 복원한다.

## 3. 온디바이스 Strict 리뷰 (fallback, `ONLY_ON_DEVICE` / `PREFER_IN_CLOUD`)

- 클라우드 리뷰가 실패하고, 온디바이스 모델이 준비되어 있고, `agentStrict` 프롬프트 + SCR이 온디바이스 예산 안에 들 때만 쓴다.
- `agentStrict`를 `initialPrompts`(system)로 넣고, 입력은 처음 보낸 SCR 텍스트 하나뿐이다(멀티턴의 functionCall/functionResponse는 넣지 않는다).
- 출력 스키마는 `review.json`에서 `risks`를 최대 3개로 줄인 `strictOnDeviceReviewSchema`(출력 256 토큰 예산). 모델이 빠뜨린 로컬 판정은 Verifier가 복원한다.
- 그 밖의 실패는 모델 호출 없이 SCR 기반 로컬 결과(`buildScrFallbackAnalysis`)를 보여 준다. UI에 사유를 표시한다.

## TODO
- [x] 각 프롬프트 본문(시스템 지시문) 작성 (`shared/prompts.json`, `shared/packs/*/prompts.json`)
- [ ] 영어 NDA 골든 세트(`shared/golden/`)로 플랫폼별 개체 추출 정확도 측정 (한국어는 지원하지 않음, [architecture.md](architecture.md#계약서-언어))
- [ ] 각 온디바이스 런타임이 `maxItems` 등 스키마 제약을 지원하는지 확인
- [ ] 온디바이스 structured output 설정 파라미터 확인
