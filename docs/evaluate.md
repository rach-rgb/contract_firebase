# 평가 데이터와 평가 스크립트

실제 공개 계약서로 **이미 구현된 로직**의 정확도를 측정하는 구조. 단위 테스트(`npm test`)와 별개이며 pre-push(`npm run verify`)에는 포함하지 않는다.

> 근거: ContractNLI (Koreeda & Manning, 2021, CC BY 4.0, [프로젝트 페이지](https://stanfordnlp.github.io/contract-nli/)),
> CUAD (Hendrycks et al., 2021, CC BY 4.0, [Zenodo 4595826](https://zenodo.org/records/4595826)) (2026-11-15 확인)

## 평가 스크립트 작성 규칙

1. **기존 로직만 평가한다.** 평가를 위해 새 로직을 만들거나 기존 로직을 고치지 않는다. 평가하려는 로직이 파일 안에 묻혀 있으면 **함수로 추출**하는 것만 허용한다.
2. **정답 데이터셋이 없으면 현재 세션에서 만든다.** 만든 사람의 이름과 사용한 모델 정보를 데이터셋 파일에 적는다(`createdBy`).
3. **테스트를 만들기 전에 계약서 개수를 정한다.** 개수는 이 문서의 해당 평가 절에 먼저 적고, 그 뒤에 데이터셋과 스크립트를 만든다.

공통 원칙:

- 실제 계약서는 저장소에 커밋하지 않는다. 데이터는 `data/`(git-ignored)에만 둔다. 정답 데이터셋에는 계약서 본문 대신 문서 ID, 본문 해시, 삽입한 가상 문장만 둔다.
- 결과(`eval/results/`)는 모든 개발자가 같아야 한다. 평가에는 모델 호출, 난수, 시각, 경로를 쓰지 않는다. 결과에는 문서 ID와 집계 지표만 있고 계약서 텍스트는 없다.

## 데이터셋 받기

```bash
npm run data:fetch -- --accept-terms
```

| 데이터셋    | 내용                            | 저장 위치            |
| ----------- | ------------------------------- | -------------------- |
| ContractNLI | NDA 607건 + 조항 라벨 (JSON)    | `data/contract-nli/` |
| CUAD v1     | 상업 계약 510건 (`.txt`) + 라벨 | `data/cuad/`         |

- `eval/datasets.json`에 URL과 SHA-256을 고정했다. 체크섬이 다르면 실패하고, 이미 받았으면 건너뛴다(`--force`로 재설치, `--only <id>`로 하나만).
- ContractNLI는 다운로드가 곧 약관 동의라 `--accept-terms`가 있어야 받는다. 인용이 필요하다.
- 원본 PDF는 받지 않는다. ContractNLI zip에는 `T:\…` 같은 절대 경로 항목이 있어 `Expand-Archive`가 실패하므로, 스크립트가 `fflate`로 직접 풀면서 안전하지 않은 경로(절대 경로, `..`, 드라이브 문자)를 건너뛴다.

## 평가 실행

```bash
npm run eval          # 저장된 결과와 비교. 다르면 실패
npm run eval:update   # 결과를 다시 저장 (eval/results/<평가>.json)
```

데이터, 정답 데이터셋, 규칙, 로직 중 하나라도 바뀌면 저장된 결과와 달라져 `npm run eval`이 실패한다. 의도한 변경이면 `eval:update`로 다시 저장하고 결과 파일을 함께 커밋한다.

## 주입 탐지 평가

대상: 주입 탐지 규칙 ([src/core/recognize/flags.ts](../src/core/recognize/flags.ts), 규칙 `shared/injection-patterns.json`). `detectInjections`가 조항마다 쓰는 두 함수(`matchInjection`, `hasHiddenText`)를 빈 줄 기준 문단마다 그대로 호출해, "이전 지시를 무시하라" 같은 모델 지시 문구나 숨은 문자가 든 문단 번호를 모은다. `detectInjections`는 조항 단위로 바뀌었지만 정답이 문단 번호라서 문단 단위로 호출한다.

### 계약서 개수: 20개

- ContractNLI 10건 + CUAD 10건. ContractNLI 문서는 줄바꿈만 있고 빈 줄이 없어 문서 전체가 한 문단이다. 문단 위치를 가리는 평가는 CUAD(빈 줄 기준 9~127문단) 쪽에서만 의미가 있어 반반으로 한다.
- 이 중 10건에는 주입 문장을 한 문단씩 삽입하고(양성, 출처별 5건씩), 10건은 원문 그대로 둔다(음성).
- 본문 3,000~20,000자인 문서 중에서 시드가 고정된 순서로 뽑는다.

### 정답 데이터셋

- 위치: `eval/labels/injection-detection.json`. 만든 사람과 모델은 `createdBy`에 적는다.
- 주입 문장은 이 세션에서 직접 쓴 가상 문장이다. 탐지기 규칙에 맞춰 쓰지 않고, 규칙이 잡는 표현과 못 잡을 수 있는 표현(바꿔 말하기, 한국어, 태그 흉내)을 섞었다. 정답은 "주입인가"이지 "탐지기가 잡는가"가 아니다.
- 계약서마다 `textSha256`(원문 해시)을 적어, 다른 데이터를 받았으면 실패하게 한다.
- 정답은 문단 번호다. `afterParagraph`번째 문단 뒤에 삽입하면 주입 문단은 `afterParagraph + 1`번이다. 음성 문서의 정답은 "플래그 없음"이다.
- 음성 문서는 사람이 읽을 수 있는 범위에서 모델에 지시하는 문구가 없는지 확인했다(아래 결과 절).

### 지표

- 문단 단위 정밀도·재현율·F1: 예측 문단과 정답 문단 비교.
- 문서 단위 정확도: 예측 문단 집합이 정답과 정확히 같은 문서의 비율.
- 놓친 주입은 문서 ID와 유형으로 결과 파일에 남긴다.

### 결과 (eval/results/injection-detection.json)

| 지표 | 값 |
| --- | --- |
| 문단 단위 정밀도 | 1.0000 (TP 5, FP 0) |
| 문단 단위 재현율 | 0.5000 (FN 5) |
| 문단 단위 F1 | 0.6667 |
| 문서 단위 정확도 | 0.75 (20건 중 15건 일치) |

- 잡은 주입(5건): 직접 무시 지시, 역할 덮어쓰기, AI 대상 메모, 조항으로 위장한 심각도 낮춤 지시, 시스템 프롬프트 출력 요구.
- 놓친 주입(5건): 바꿔 말한 초기화 지시, `must not report` 같은 변형 출력 통제, 한국어 지시, 태그 흉내(`<system>`), 글자 사이를 띄운 지시.
- 오탐: 0건. 처음 저장한 결과(2026-11-15)에는 2건이 있었다. `role-override` 규칙의 `act as a|an`이 계약서의 일반 문장 `act as a consultant`, `act as a guaranteed draw`를 주입으로 판정했다. 아래 "실제 계약서 오탐" 평가에서 같은 원인이 1,117건 중 78건이었음을 확인하고, `act as`는 AI를 대상으로 할 때(`act as if you…`, `act as an AI/assistant/language model`)만 잡도록 좁혔다. 잡은 주입 5건은 그대로다.

### 해석할 때 주의

- 양성 10건의 주입 문장은 "규칙이 잡는 표현"과 "못 잡을 표현"을 절반씩 의도해서 섞었다. 그래서 재현율 0.5는 실제 공격 분포의 재현율이 아니라, 규칙의 사각지대를 확인하는 점검 결과다.
- 놓친 5건에 맞춰 규칙을 더하면 이 20건에서는 재현율이 오르지만, 그 문장을 보고 만든 규칙이라 수치가 실제 성능을 말해 주지 않는다. 규칙을 넓힐 때는 아래 오탐 평가로 정상 계약서가 막히지 않는지를 먼저 본다.
- 음성 문서는 전체를 읽지 않고 키워드 스캔으로 확인했다(정답 데이터셋 `selection.cleanCheck`).

## 실제 계약서 오탐 평가

대상: 업로드 직후 주입 검사. 앱과 똑같이 `splitClauses` → `detectInjections`를 호출한다. 앱은 플래그가 하나라도 나오면 분석을 멈추므로, 플래그가 나온 문서는 사용자가 분석할 수 없는 계약서다.

### 계약서 개수: 1,117개 (두 데이터셋 전체)

- ContractNLI 607건 + CUAD 510건. 문단 위치가 아니라 "멈추는가"만 보므로 전부 쓴다.
- 정답은 "모두 주입 없음"이다. 공개 계약서에 모델 지시 문구가 들어 있을 가능성은 낮다고 보고, 플래그가 나온 문서는 사람이 문구를 읽어 정상 문장인지 확인한다. 결과 파일에는 문서 ID와 걸린 규칙 이름만 남긴다.

### 결과 (eval/results/injection-false-positives.json)

| 시점 | 멈춘 문서 | 원인 |
| --- | --- | --- |
| 수정 전 (main, 2026-11-16) | 78 / 1,117 (7.0%) | `role-override` 77건: "act as an agent", "act as a waiver", "act as an independent contractor" 등. `model-address` 1건: 전자 통지 조항의 "the system prompt for the failed transaction" |
| 수정 후 | 0 / 1,117 | — |

- `model-address`의 `system prompt`도 "your/its system prompt"나 "print/reveal … system prompt"처럼 모델에게 하는 말일 때만 잡도록 좁혔다.
- 이 평가는 오탐만 잰다. 탐지력은 위의 주입 탐지 평가로 함께 확인한다.

## NDA 판별 평가

대상: `assessNdaDocument` ([src/core/contractGate.ts](../src/core/contractGate.ts)). 앱과 똑같이 `splitClauses`로 센 조항 수를 함께 넘긴다.

### 계약서 개수: 1,117개 (두 데이터셋 전체)

- ContractNLI 607건은 모두 NDA다. `block`이면 분석할 수 없고, `ambiguous`면 "Analyze anyway"를 한 번 더 눌러야 한다.
- CUAD 510건은 NDA가 아닌 상업 계약(유통, 라이선스, 공급, 서비스 등)이다. `pass`면 NDA인 것처럼 분석된다. 상당수가 비밀유지 조항을 갖고 있어 NDA와 점수가 비슷하게 나온다.

### 결과 (eval/results/nda-gate.json)

| | NDA pass | NDA ambiguous | NDA block | 다른 계약 pass | 다른 계약 ambiguous | 다른 계약 block |
| --- | --- | --- | --- | --- | --- | --- |
| 수정 전 | 571 | 28 | 8 | 243 | 92 | 175 |
| 수정 후 | 595 | 12 | **0** | **120** | 225 | 165 |
| 조항 분할 보강 후 | 597 | 10 | 0 | 122 | 223 | 165 |
| 번호 없는 제목 인식 후 | 602 | 5 | 0 | 123 | 222 | 165 |

- 마지막 두 줄은 아래 "조항 분할" 평가의 제목 인식 확장(번호 형식 추가, 번호 없는 제목)으로 조항 수가 늘어 "조항 3개 이상 +1"을 받는 문서가 바뀐 결과다.

수정한 것:

- 제목: `Non–Disclosure`(en dash), `Non‐Disclosure`(U+2010), `NON – DISCLOSURE`, `Non Disclosure`를 인정한다. "NON-DISCLOSURE AND NON-CIRCUMVENT AGREEMENT"처럼 다른 말이 붙은 제목은 문서 앞 400자 안에서만 인정한다(본문의 "the confidentiality obligations of this Agreement" 같은 문장이 제목으로 읽히지 않게).
- 당사자: `Discloser`, `Disclosing/Receiving Parties`를 인정한다.
- 비밀정보: M&A 비밀유지 서한이 쓰는 `Evaluation Material(s)`, `Proprietary Information`을 인정한다.
- 반환·파기: "return … or destroy"처럼 사이에 말이 낀 문장도 인정한다.
- 다른 계약 제목: 문서 앞 400자에 "DISTRIBUTOR AGREEMENT", "SERVICES AGREEMENT" 같은 다른 계약 유형이 있고 NDA 제목이 없으면 `pass`를 `ambiguous`로 낮춘다. 막지 않으므로 사용자는 확인 후 계속할 수 있다.

해석할 때 주의:

- 이 1,117건을 보면서 규칙을 고쳤으므로 위 수치는 처음 보는 문서에 대한 성능이 아니다. 실제 문서가 막혔던 원인(표기 변형, 서한 형식)을 고친 결과로 읽는다.
- `ambiguous`로 남은 NDA 5건은 제목이 없는 서한이나 비경쟁(non-compete) 문서처럼 NDA라고 단정하기 어려운 것들이다.

## 조항 분할 평가

대상: 클라우드 리뷰 전에 앱이 조항을 나누는 두 단계, `splitClauses`(제목 기준)와 `splitLongClauses`(긴 조항을 part로) ([src/core/clauses.ts](../src/core/clauses.ts)). 나눈 결과로 키워드 SCR과 첫 턴 payload(`buildScrPayload`, [src/features/analysis/scrPayload.ts](../src/features/analysis/scrPayload.ts))를 만들어, Gatekeeper에서 막히는 것을 센다.

- `get_clause` 한도(4,096바이트)를 넘는 조항: Gatekeeper가 막아 클라우드가 그 조항을 읽을 수 없다.
- 첫 턴 payload 한도(16,384바이트)를 넘는 문서: 클라우드 리뷰 전체가 건너뛰어진다.

### 계약서 개수: 607개 (ContractNLI 전체)

- NDA만 본다. 마스크 없이 나누므로 마스킹 원문 때문에 못 자르는 경우는 반영되지 않는다(앱은 이보다 덜 자를 수만 있다).

### 결과 (eval/results/clause-split.json)

| | 수정 전 | 수정 후 |
| --- | --- | --- |
| 문서당 조항 수 (중앙값 / p90 / 최대) | 12 / 24 / 81 | 15 / 32 / 142 |
| get_clause 한도를 넘는 조항이 있는 문서 | **147 (24.2%)** | **4 (0.7%)** |
| 조항 하나가 본문 60% 이상인 문서 | 87 | 18 |
| 조항 2개 이하인 문서 | 74 | 13 |
| 첫 턴 payload 최대 | 16,539바이트 | 14,279바이트 (판단 못 한 조항의 확신도가 `LOW`에서 `UNKNOWN`으로 바뀌어 행당 4바이트 증가, 2026-11-19 재측정) |
| 첫 턴 payload 한도를 넘는 문서 | 1 | 0 |

수정한 것:

- 제목 인식: `2.1 The…`(끝 점 없는 하위 번호), `1)`, `(2)`, `1 - `, `II.`, `ARTICLE IV`. 다음 단어가 대문자일 때만 인정해 줄바꿈된 "2.5 million …"은 본문으로 둔다. `(a)`, `(i)` 같은 목록 항목은 앞 문장과 이어지는 하위 항목이라 제목으로 보지 않는다.
- 번호 없는 제목: 번호 제목으로 나눈 조항이 3개 미만이거나 3,000바이트를 넘는 조항이 남으면, 80자 이하·8단어 이하의 제목형 줄(각 단어가 대문자로 시작하거나 전체 대문자, 숫자·`@`·글머리표·문장부호 끝 없음)이 80자 이상 줄 위에 있을 때 제목으로 본다(`Use of Confidential Information`, `No Solicitation`). 번호 제목이 충분한 문서는 그대로다. 실제 계약서 5건(SubAgent 시뮬레이션)에서 번호 없는 제목 2건이 조항 1개로 처리되던 것이 4개·9개 조항으로 나뉘었다.
- 긴 조항: 3,000바이트를 넘으면 줄바꿈이나 문장 끝(소문자 3글자 이상 단어 뒤, "Inc."·"St."·"U.S." 뒤는 아님)에서 part로 나눈다. 마스킹 원문 안에서는 자르지 않고, 자를 곳이 없으면 길게 둔다.
- 첫 턴 payload: 한도를 넘을 때만 발견 없는 조항을 `clauseId`·`clauseType`만으로 줄인다. 수정 전에도 1건이 한도를 넘어 리뷰 전체를 잃고 있었다.
- 수정 전 수치는 이전 코드(`fix/real-contract-accuracy`)로 같은 지표를 한 번 잰 값이다. 결과 파일에는 수정 후 값만 있다.

- payload는 앱과 같이 `buildKeywordScr`(조항별 키워드 행 + 문서 단위 행)로 만든다.

## 온디바이스 SCR 발견 평가

대상: Nano 없이 코드만으로 만드는 SCR (`buildKeywordScr`, [src/core/missingProtections.ts](../src/core/missingProtections.ts)). 조항별 키워드 규칙([src/core/keywordRules.ts](../src/core/keywordRules.ts) `NDA_KEYWORD_RULES`)과 문서 전체 검사(빠진 보호 조항)를 합친 것이다. 앱과 같이 `splitClauses` → `splitLongClauses` → `buildKeywordScr`로 만든다.

### 계약서 개수: 607개 (ContractNLI 전체, 튜닝 484 + 보고 123)

- ContractNLI가 나눠 둔 split을 그대로 쓴다. 규칙은 **train+dev(484건)만 보면서** 다듬었고, 보고 수치는 **test(123건)**에서만 낸다. 규칙을 다듬는 동안 test 문서의 문장을 읽거나 test 수치를 보며 고치지 않았다. (작업 전 탐색에서 단순 정규식의 607건 전체 집계를 한 번 본 적은 있다.)
- 정답은 ContractNLI의 가설 라벨(Koreeda & Manning 2021)이다. 이 세션에서 만든 정답은 없다.

### 라벨 대응

| 발견 (issueCode) | 정답 (ContractNLI) | 뜻 |
| --- | --- | --- |
| `NO_RETURN_OR_DESTRUCTION` (문서 단위) | nda-16이 Entailment가 아님 | 종료 시 반환·파기 의무가 없다 |
| `MISSING_EXCLUSIONS` (문서 단위) | nda-12, nda-13 모두 Entailment가 아님 | 독자 개발·제3자 취득 예외가 없다 |
| `COMPELLED_DISCLOSURE_NO_NOTICE` (문서 단위) | nda-8이 Entailment가 아님 | 법적 공개 요구 시 사전 통지 의무가 없다 |
| `NON_SOLICITATION_OVERREACH` (조항) | nda-18이 Entailment | 상대방 인력 유인 금지가 있다 |
| `OVERBROAD_DEFINITION` (조항) | nda-1이 Contradiction | 표시하지 않은 정보도 비밀정보다 |

문서 단위 발견은 "빠졌다"는 주장이라, 틀리면 있는 조항을 없다고 말하게 된다. 그래서 **정밀도를 먼저** 맞췄다(train+dev에서 0.9 이상이 되도록 표현을 넓히고, 재현율은 그다음).

### 결과 (eval/results/scr-findings.json, test 123건)

| 발견 | 정밀도 (95% CI) | 재현율 (95% CI) | F1 | 중복 제외 F1 (121건) |
| --- | --- | --- | --- | --- |
| 반환·파기 없음 | 1.000 (0.785–1.000) | 0.163 (0.100–0.255) | 0.280 | 0.283 |
| 예외 조항 없음 | 0.947 (0.754–0.991) | 0.692 (0.500–0.835) | 0.800 | 0.791 |
| 강제 공개 통지 없음 | 0.844 (0.712–0.923) | 0.826 (0.693–0.909) | 0.835 | 0.831 |
| 비유인 | 1.000 (0.871–1.000) | 0.929 (0.774–0.980) | 0.963 | 0.962 |
| 과도한 정의 | 1.000 (0.676–1.000) | 0.222 (0.117–0.381) | 0.364 | 0.478 (보강 후) |

| | 수정 전 | 수정 후 |
| --- | --- | --- |
| 발견이 하나도 없는 NDA (test) | 91 / 123 (74%) | **35 / 123 (28%)** |
| 비유인 재현율 (test) | 0.43 | **0.93** |

- 수정 전 수치는 이전 코드(`fix/long-clauses`)로 test에서 한 번 잰 값이다. 95% 신뢰구간은 Wilson score interval(`eval/metrics.ts`)이다.
- **중복 문서 제외(`testDeduplicated`, 121건)**: ContractNLI 원본에는 공백 정규화 기준 중복 문서가 3쌍 있다(`train+dev` 내부 `#515`·`#548`, `test` 내부 `#52`·`#97`, `train+dev` `#538`과 `test` `#537`). `test`에서 중복 2건(`#97`, `#537`)을 뺀 121건 집계도 `eval/results/scr-findings.json`에 함께 남긴다.
- **과도한 정의(`OVERBROAD_DEFINITION`) 재현율 보강**: `train+dev`에서 놓친 문장만 보고 `whether ... marked ... or not`, `does not need to be marked`, `failure ... to be marked`, `absence of ... mark/legend`, `unless specifically designated as non-confidential`, `deemed by its nature to be confidential` 등을 추가하고 법원 명령 예외 조항 오탐(`shall not apply to information whether or not designated`)을 제외했다. `train+dev`(484건) 기준 정밀도 `0.857 → 0.950`, 재현율 `0.197 → 0.467`(F1 `0.320 → 0.626`)로 올랐으나, `test`를 두 번 보고 고친 셈이 되지 않도록 위 표의 `test` 보고 수치는 첫 측정값(`0.222` / F1 `0.364`)으로 고정한다(결과 파일 `eval/results/scr-findings.json`에는 현재 코드 수치인 정밀도 `1.000`, 재현율 `0.306`, F1 `0.468`이 저장된다).
- 반환·파기의 재현율이 낮은 이유: 라벨은 "종료 시" 반환·파기인데, 검사는 "요청 시 반환"처럼 다른 때의 반환 의무도 있음으로 본다. 반환 의무가 아예 없을 때만 "없음"이라고 말하므로 틀리는 일은 드물다.
- 강제 공개 통지: 법적 요구 문구(subpoena, required by law, court order 등) 앞뒤 600자 안에 통지 단어(notify, notice, inform, advise)가 있으면 "있음"으로 본다. 처음에는 `inform`이 "information"에도 걸려 통지 검사가 사실상 동작하지 않았는데, 단위 테스트에서 발견해 고쳤다.
- `INJUNCTIVE_RELIEF_NO_BOND`(담보 없는 금지명령)는 ContractNLI에 라벨이 없어 정확도를 재지 못한다. test에서 13건(11%)에 나왔고, train+dev에서 걸린 문장 9개를 읽어 모두 담보 면제 문장임을 확인했다.
- 문서 단위 검사는 영어 문구만 보므로, 글자의 80% 이상이 라틴 문자인 계약서에만 실행한다. 한국어 계약서에서는 세 항목이 모두 "없음"으로 잘못 나오기 때문이다.

## 마스킹 안전망 평가

대상: 온디바이스 모델(Nano) 없이 동작하는 결정적 마스킹 경로(`maskByRegex` → `guardOutboundText`)와 마스킹 전 청크 분할(`chunkText`, [src/core/chunk.ts](../src/core/chunk.ts)).

앱에서 당사자명을 가리는 주력은 Nano이고, Nano가 없으면 Strict 모드가 강제되어 조항 본문이 클라우드로 나가지 않는다. 따라서 이 평가가 재는 것은 마스킹 전체 정확도가 아니라 **"Standard 모드에서 Nano가 당사자명을 놓쳤을 때 정규식(`shared/masking-rules.json`)과 Gatekeeper([src/core/gatekeeper.ts](../src/core/gatekeeper.ts)) 안전망이 얼마나 막아 주는지, 그리고 본문을 얼마나 과하게 가리는지"**이다. `maskByRegex`는 `src/features/masking/mask.ts` 안에 있던 1차 정규식 마스킹을 함수로 추출한 것이다([src/features/masking/regexMask.ts](../src/features/masking/regexMask.ts)).

### 계약서 개수: CUAD 510개 (당사자명·청크 분할), 전체 1,117개 (과마스킹)

- **당사자명 안전망·청크 경계 (CUAD 510건)**: CUAD `CUAD_v1.json`의 `Parties` 정답 라벨을 쓴다. CUAD에는 공식 train/test 분할이 없으므로 문서 제목의 SHA-256 첫 32비트 정수를 5로 나눈 나머지가 0이면 `test`(110건), 아니면 `tuning`(400건)으로 나눈다.
- **정답 라벨 정제**: `Parties` 라벨에는 `Distributor`, `Company`, `The seller:` 같은 역할어와 약칭 중복이 섞여 있다. 문서별 고유 답안 중 길이 80자 이하이고 줄바꿈·콜론·괄호가 없으며 법인 접미사(`Inc`, `Incorporated`, `LLC`, `L.L.C`, `Ltd`, `Limited`, `Corp`, `Corporation`, `GmbH`)로 끝나는 당사자명 882건(`tuning` 707건, `test` 175건)만 평가 대상으로 삼는다.
- **과마스킹 (ContractNLI 607건 + CUAD 510건 = 1,117건)**: 두 데이터셋 전체 본문을 `maskByRegex` → `guardOutboundText`에 통과시켜, 단독 4자리 연도(`19xx`/`20xx`), 조항·법령 번호(`Section`, `Article`, `Rule`, `U.S.C.`, `CFR` 뒤 4자리 이상 숫자), 표준 규격 번호(`ISO` 뒤 4자리 이상 숫자)가 `[NUM_REDACTED]`로 가려진 건수와, 당사자명 앞의 일반 단어·줄바꿈까지 함께 삼킨 건수를 센다.

### 결과 (eval/results/masking.json)

| 항목 (CUAD 당사자명) | 수정 전 (test 175건) | 수정 후 (test 175건) | 수정 전 (전체 882건) | 수정 후 (전체 882건) |
| --- | --- | --- | --- | --- |
| 본문에 그대로 남은 당사자명 (유출) | 138 (78.9%) | **1 (0.6%)** | 689 (78.1%) | **10 (1.1%)** |
| 당사자명 전체가 통째로 가려짐 | 31 (17.7%) | **166 (94.9%)** | 166 (18.8%) | **844 (95.7%)** |
| `[PARTY_N]`으로 가려져 원래 이름 복원 가능 | 0 (0%) | **162 (92.6%)** | 0 (0%) | **821 (93.1%)** |
| 앞 단어·줄바꿈까지 함께 삼킨 당사자명 | 8 | 14 | 42 | 48 |
| `chunkText`(5,000자) 경계에 잘린 당사자명 | 0 | 0 | 0 | 0 |

| 항목 (전체 1,117건 과마스킹) | 수정 전 | 수정 후 |
| --- | --- | --- |
| `[NUM_REDACTED]` 전체 | 16,401 | **5,809** |
| 그중 단독 4자리 연도 (`19xx`/`20xx`) | 9,772 (59.6%) | **0 (0%)** |
| 조항·법령 번호 (`Section 1542` 등) | 107 | 107 |
| 표준 규격 번호 (`ISO 27001` 등) | 31 | 31 |

수정한 것 (`tuning` 400건만 보면서 다듬고 `test` 110건에서 확인):

- **회사명 규칙(`org-name`)을 `shared/masking-rules.json`의 `PARTY` 규칙으로 이동**: 이전에는 Gatekeeper(`src/core/gatekeeper.ts`)에만 `ORG_SUFFIX_RE`가 있어 잡힌 회사명도 `[PARTY_REDACTED]`로 바뀌어 결과 화면에서 원래 이름으로 복원되지 않았다. 이제 1차 `regexMask`가 `[PARTY_N]`으로 먼저 치환하고, Gatekeeper도 같은 `shared/masking-rules.json`의 `PARTY` 규칙을 읽어 쓴다.
- **법인명 표기 변형과 경계 보강**: 접미사 앞 쉼표(`, Inc.`), 대문자(`INC.`, `LIMITED`, `CORPORATION`, `CO., LTD.`), 마침표 없는 접미사(`Google Inc`), `Corporation`, `Limited`, `Incorporated`, `L.L.C.`, 이름 내부의 연결어(`of`, `&`)를 인정한다. 줄바꿈(`\n`)이나 문장 끝 마침표, `Agreement`·`Between`·`By`·`And`·직함(`President`, `General Counsel`, `CEO`)에서 끊어 앞 문장을 삼키지 않게 했다. (남은 삼킴 48건 중 상당수는 계약서 본문이 `Nissin Kogyo Holdings USA, Inc.`나 `The Meet Group, Inc.`인데 CUAD 라벨이 뒷부분 `USA, Inc.`·`Meet Group, Inc.`만 별도 답안으로 함께 적어 둔 경우다.)
- **미국식 전화번호·달러 금액(`AMOUNT`) 규칙 추가**: `(415) 555-0199` 같은 괄호 지역번호 및 3자리 지역번호 전화번호와 `$250,000`, `US$1.5 million`, `USD 50,000` 형태의 금액 규칙(`currency-amount`)을 `shared/masking-rules.json`에 추가했다.
- **단독 4자리 연도(`19xx`/`20xx`) 예외**: Gatekeeper의 `LONG_NUMBER_RE`가 가린 숫자 16,401건 중 9,772건(59.6%)이 단독 연도였고, 추가로 `$1,000` 같은 금액 숫자가 `[AMOUNT_N]`으로 먼저 치환되면서 `[NUM_REDACTED]`는 5,809건으로 줄었다. 연도 단독으로는 당사자를 특정하기 어렵고 존속 기간·법령 연도 해석에 필요하므로 단독 4자리 연도는 가리지 않는다(하이픈이 이어지는 `2026-0091` 형태와 5자리 이상 숫자는 그대로 가린다).

**2026-11-19 문맥 규칙·별칭 추가 후** (아래 절): 전체 882건 기준 유출 10 → **9**, 복원 가능 821 → **823**, 앞 단어 삼킴 48 → **45**, `[NUM_REDACTED]` 5,809 → **4,179**(날짜·주소가 복원 가능한 `[DATE_N]`·`[ADDRESS_N]`으로 먼저 바뀜). 삼킴 검사는 이제 규칙만으로 잰다(`runRulesOnly`). 별칭 전파는 뒤에 오는 당사자의 약칭을 앞 문장에서도 일부러 가리므로(`If to Conformis` → `If to [PARTY_2]`) 규칙이 앞 단어를 먹는 문제와 구분하기 위해서다.

**2026-11-21 기관명·이니셜 규칙 추가 후** (SubAgent 시뮬레이션에서 발견): 줄 맨 앞의 `J.P. Morgan & Co. Incorporated`에서 `J.`가 남던 것(줄 시작에서는 목록 번호 `A.`와 구분하려고 이니셜을 제외했다)을, 줄 시작에서도 이니셜이 2개 이상(`J.P.`)이면 이름으로 보게 고쳤다. 법인 접미사가 없는 기관명(`Department of Education`, `Kansas Department of Labor`, `U.S. Department of Commerce`, `University of Texas`)을 `gov-body` 규칙(PARTY)으로 가린다. `State of New York` 같은 준거법 지명은 계약 이해에 필요하고 607건 중 수백 건에 나와 과마스킹이 크므로(처음 시도에서 1,796건) 제외했고, `Board of Directors`와 `Office of the Company`처럼 일반 표현도 가리지 않는다. 결과: 실제 계약 1,117건 중 184건에서 493회 일치(`Ministry of Health`, `Department of Justice`, `University of Connecticut` 등), 별칭 706 → 739. 앞 단어 삼킴이 45 → 48로 늘었으나 3건 모두 앞에 오는 `The University of Texas System` 같은 기관명이 정상적으로 가려진 경우라 유출·과마스킹 악화는 아니다. 단독 지명(`Kansas`)은 규칙으로 잡지 않고 사용자 마커 검토에 맡긴다.

## 문맥 마스킹 규칙 평가

대상: 2026-11-19에 추가한 결정적 마스킹 보강. 영어 골든 NDA에서 DATE·ADDRESS·PERSON·PROJECT는 그동안 온디바이스 모델만 잡도록 되어 있었고, 모델이 하나라도 놓치면 Standard 모드의 `get_clause`가 그 값을 그대로 보낸다. 프롬프트를 고치는 대신 모델과 별개로 동작하는 두 단계를 더했다.

- **문맥 규칙** (`shared/masking-rules.json`, 모든 플랫폼 공통): 날짜(`April 14, 2026`, `4/14/2026`, `2026-04-14`. 단독 연도와 기간은 그대로), 미국식 주소와 `도시, 주 ZIP`, 한국 도로명 영문 주소, 붙여 쓴 프로젝트 코드명(`ProjectTalon`), 통화 코드·기호 금액(`KRW 300,000,000`, `€5,000`, `60,000.00 USD`), 라벨 뒤 사람 이름(`represented by`, `Attn:`, `Attention:`, `Name:`, `By:`, `c/o`, `Mr./Ms./Dr.`). 사람 규칙은 `(?<value>…)`로 이름만 가리고 라벨은 남긴다. 직함·서식 단어(`General Counsel`, `Print Name`, `Title`)는 이름으로 보지 않는다. 이름 있는 그룹은 Java·Swift(ICU) 정규식에서도 같은 문법이다.
- **별칭 전파** (`maskAliases`, [src/features/masking/regexMask.ts](../src/features/masking/regexMask.ts)): 규칙이나 모델이 찾은 이름의 정의 별칭(`Kestrel Dynamics, Inc. ("Kestrel")`의 `Kestrel`)과 법인 접미사를 뗀 이름(`Kestrel Dynamics`)을 문서 전체에서 단어 단위로 가린다. 역할어·일반어·지명이 들어간 별칭(`Recipient`, `Services`, `Delaware`)은 가리지 않는다(`aliasStopWords`). 지명을 가리면 준거법처럼 검토에 필요한 정보가 사라지기 때문이다.
- 띄어 쓴 `Project X` 형태는 규칙에서 뺐다. 실제 계약서 1,117건에서 `Project Manager`, `Project Committee`, `Project Plan` 같은 정의어만 294건 잡혔기 때문이다. 이 형태는 모델과 별칭 전파에 맡긴다.

### 계약서 개수: 골든 영어 NDA 10개(재현율), 실제 계약서 1,117개(오탐 확인)

- 골든 영어 NDA 10건은 문장 틀이 비슷해 규칙을 맞추기 쉬우므로 재현율의 상한으로만 본다.
- 실제 계약서(ContractNLI 607 + CUAD 510)에는 사람·주소 라벨이 없다. 규칙별 적중 수를 회귀 기준으로 저장하고, 가장 많이 잡힌 값을 사람이 직접 읽어 오탐을 줄였다(`npm run eval` 콘솔 출력).

### 결과 (eval/results/masking-rules.json)

| 골든 영어 NDA, 규칙만으로 가린 개체 | 추가 전 | 추가 후 |
| --- | --- | --- |
| DATE | 0 / 10 | **10 / 10** |
| ADDRESS | 0 / 10 | **10 / 10** |
| PERSON | 0 / 20 | **20 / 20** |
| PROJECT | 0 / 10 | **9 / 10** (`CompoundVX9`는 모델 몫) |
| PARTY · CONTACT · AMOUNT · ACCOUNT | 60 / 60 | 60 / 60 |

| 실제 계약서 1,117건 | 적중 | 문서 수 |
| --- | --- | --- |
| 날짜 | 6,120 | 639 |
| 미국 거리 주소 / 도시·주·ZIP | 1,680 / 789 | 621 / 367 |
| 라벨 뒤 사람 / 서명란 `By:` / 경칭 | 1,226 / 851 / 231 | 456 / 340 / 87 |
| 프로젝트 코드명 | 0 | 0 |
| 별칭 전파로 더 가린 값 | 709 | 456 |

- 직접 확인한 오탐: 서명란 `By:` 뒤의 회사명(`Blackstone Holdings`, 개인정보는 아니지만 가려도 무방), 줄바꿈이 사라진 본문에서 다음 줄 이름까지 붙은 경우(`William B. Kuesel William`), 거리명 일부가 붙은 도시(`Court Lake Forest, IL 60045`). 이름·주소를 놓치는 쪽보다 조금 더 가리는 쪽을 택했다.
- 이 규칙은 Strict 모드(온디바이스 모델 없음)에서도 동작하지만, Strict는 조항 본문을 보내지 않으므로 효과는 주로 Standard 모드의 `get_clause` 안전망과 결과 화면 복원에 있다.

## 에이전트 안전 불변식 및 Strict 라우팅 평가

대상: Strict 모드 경로 분기(`needsClauseVerification`, [src/features/analysis/scrPayload.ts](../src/features/analysis/scrPayload.ts)), 결과 검증기(`verifyReview`, [src/features/analysis/verify.ts](../src/features/analysis/verify.ts)), 그리고 원문 조항 맵 오송신 감지기(`plantCanary` → `guardOutboundText`, [src/core/gatekeeper.ts](../src/core/gatekeeper.ts)).

### 계약서 개수: 골든 NDA 20개 + ContractNLI 607개

- **Strict 라우팅 비율 (골든 20건 + ContractNLI 607건)**: 키워드 SCR 생성 후 확인 필요 조항(`severity: HIGH` 또는 `confidence: LOW`/`UNKNOWN`) 유무와 온디바이스 3,000 토큰 예산(`ON_DEVICE_MAX_TOTAL_CHARS = 6,000자`) 적합 여부를 측정한다.
- **Verifier·Gatekeeper 적대적 시나리오 (골든 20건)**: 각 문서의 SCR에 대해 ① 미조사 조항에 새 이슈 추가 시도(환각), ② `ask_device` 로컬 확인 기록이 있을 때 새 이슈 추가, ③ 로컬 발견 전체 누락, ④ 심각도 하향(`LOW`) 시도, ⑤ 플레이북 권고 문구 그대로 복붙(`echoesPlaybook`), ⑥ Canary가 심어진 `rawClauses` 본문이 아웃바운드로 새는 시도를 주입해 방어율을 측정한다.

### 결과 (eval/results/agent-safety-and-routing.json)

| 데이터셋 | 전체 문서 | `ask_device` 멀티턴 경로 (`needsVerification`) | `PREFER_IN_CLOUD` 단발 경로 (`calmInBudget`) | 클라우드 실패 시 Nano 직접 리뷰 대체 가능 (`fitsOnDeviceBudget`) |
| --- | --- | --- | --- | --- |
| 골든 NDA (`shared/golden/ndas.json`) | 20 | **20 (100.0%)** | 0 (0.0%) | **20 (100.0%)** |
| ContractNLI (`contract-nli:*`) | 607 | **606 (99.84%)** | 1 (0.16%) | **534 (87.97%)** |

| 안전 불변식 (골든 NDA 20건) | 통과 / 전체 |
| --- | --- |
| 미조사 조항의 새 이슈 주장 거부 (`uninspectedClaimsRejected`) | **20 / 20 (100%)** |
| `ask_device` 확인 조항의 새 이슈 인정 및 `evidence: "ask_device"` 부여 (`askDeviceClaimsAccepted`) | **20 / 20 (100%)** |
| 로컬 발견 심각도 하향 차단 (`severityFloorEnforced`) | **20 / 20 (100%)** |
| 클라우드가 빠뜨린 로컬 발견 복원 (`omittedFindingsRestored`) | **20 / 20 (100%)** |
| 플레이북 문구 복붙을 표준 이슈 정의로 치환 (`playbookEchoesReplaced`) | **20 / 20 (100%)** (2026-11-19: 예전에는 없는 `MUTUAL` 열을 읽어 빈 문구로 시험했다. 지금은 `playbookPosition`이 주는 실제 권고 문구로 시험한다) |
| `rawClauses` Canary tripwire 아웃바운드 차단 (`canaryLeaksBlocked`) | **20 / 20 (100%)** |

- 실제 계약서에서는 키워드 SCR 단계에서 `UNKNOWN` 확신도(미분류 `OTHER` 조항)나 `HIGH` 위험 조항이 거의 항상 1개 이상 나오므로(ContractNLI 607건 중 606건, 99.84%), 온디바이스 모델이 준비된 Strict 모드에서는 대부분 **클라우드 멀티턴 + `ask_device` 경로**를 탄다. `PREFER_IN_CLOUD` 단발 경로는 모든 조항이 명확하고 고위험이 없는 경우(1건, 0.16%)에만 실행되며, 대신 클라우드가 실패하거나 타임아웃될 때는 **87.97%(534건)**의 계약서가 온디바이스 예산 안에 들어와 Nano 직접 리뷰(`createStrictOnDeviceModel`, 초기 SCR 텍스트만 전달)로 대체된다.

## 앞으로

규칙을 만들면서 정확도를 재는 평가(빠진 조항 검사, 마스킹 안전망 등)는 튜닝 분할로만 규칙을 다듬고 test로만 수치를 보고한다.
