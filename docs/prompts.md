# 프롬프트 / 출력 스키마

모델·모드 결정은 [architecture.md](architecture.md) 참고. 프롬프트 본문은 PoC 후 확정한다.

- **언어**: 스키마의 `description`과 모델 출력은 영어로 한다. 분석·간이 분석 프롬프트에는 계약서 언어와 관계없이 영어로 응답하라고 명시한다. 단, 마스킹 개체의 `text`는 원문 그대로(번역 금지) 반환해야 치환할 수 있다.
- 프롬프트 본문의 원본은 마스킹은 `shared/prompts.json`, 그 외는 `shared/packs/*/prompts.json`에, 스키마는 `shared/schemas/*.json`에 둔다. 이 문서는 설계 설명용이다.
- 온디바이스 요청(1, 3번)은 **플랫폼 공통 예산**을 지킨다: 입력 프롬프트 포함 약 3,000 토큰 이하, 출력 256 토큰 이하.

## 1. 마스킹 개체 추출 (온디바이스 모델, `ONLY_ON_DEVICE`)

- 입력: 정규식 1차 마스킹을 거친 **청크 1개** (공통 예산 이내).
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

## 2. 계약서 분석 (Cloud Gemini, `ONLY_IN_CLOUD`)

- 모델: `gemini-3.8-flash` (Remote Config 키: TODO)
- 입력: 마스킹된 전체 텍스트. placeholder는 그대로 유지하라고 지시한다.
- 출력 스키마(초안):

```json
{
  "type": "object",
  "properties": {
    "summary": { "type": "string" },
    "contractType": { "type": "string", "enum": ["MUTUAL_NDA", "ONE_WAY_NDA", "OTHER"] },
    "keyTerms": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "topic": { "type": "string", "description": "e.g. Definition of Confidential Information, Term, Return/Destruction, Governing Law" },
          "clauseRef": { "type": "string" },
          "content": { "type": "string" }
        },
        "required": ["topic", "content"]
      }
    },
    "risks": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "clauseRef": { "type": "string" },
          "severity": { "type": "string", "enum": ["HIGH", "MEDIUM", "LOW"] },
          "issue": { "type": "string" },
          "suggestion": { "type": "string" }
        },
        "required": ["severity", "issue"]
      }
    }
  },
  "required": ["summary", "keyTerms", "risks"]
}
```

## 3. 간이 분석 fallback (온디바이스 모델, `ONLY_ON_DEVICE`)

- 클라우드 분석 실패 시에만 사용. 청크(조항) 단위로 호출하고 결과를 코드에서 합친다.
- 출력(출력 256 토큰 이하): 청크별 **한 줄 요약** + **위험 최대 3개**(`severity`, `issue`만, `suggestion` 제외).
  전체 요약은 청크 요약을 이어 붙여 만든다.

```json
{
  "type": "object",
  "properties": {
    "summary": { "type": "string", "description": "One sentence" },
    "risks": {
      "type": "array",
      "maxItems": 3,
      "items": {
        "type": "object",
        "properties": {
          "severity": { "type": "string", "enum": ["HIGH", "MEDIUM", "LOW"] },
          "issue": { "type": "string" }
        },
        "required": ["severity", "issue"]
      }
    }
  },
  "required": ["summary", "risks"]
}
```

- UI에 "간이 분석(온디바이스)"임을 표시한다.

## TODO
- [ ] 각 프롬프트 본문(시스템 지시문) 작성
- [ ] 한국어 NDA 골든 세트(`shared/golden/`)로 플랫폼별 개체 추출 정확도 측정
- [ ] 각 온디바이스 런타임이 `maxItems` 등 스키마 제약을 지원하는지 확인
- [ ] 온디바이스 structured output 설정 파라미터 확인
