# 데이터 모델

## 원칙
- **서버로 보내지 않는 데이터**: 원본 파일, 원문 텍스트, placeholder↔원문 매핑. 모두 브라우저 메모리에만 존재하고 페이지를 떠나면 사라진다.
- 서버에 저장할 수 있는 것은 **마스킹된** 데이터와 분석 결과뿐이다.

## 클라이언트 메모리 (참고)
- `rawText`: 추출된 원문
- `maskMap`: `Map<placeholder, originalText>`
- `maskedText`: 클라우드로 보내는 텍스트

## Firestore (선택 — 저장 여부 미결)
```
users/{uid}/analyses/{analysisId}
  createdAt: timestamp
  source: "cloud" | "on-device"     // 분석을 수행한 위치
  model: string                     // 예: gemini-3.8-flash
  maskedText: string                // 선택
  result: { summary, contractType, keyTerms[], risks[] }   // placeholder 상태 그대로
```
- 저장된 결과는 placeholder 상태이므로, 다시 열었을 때 원문 값은 복원되지 않는다.

## Storage
사용하지 않는다 (원본 파일 업로드 금지).

## Security Rules
- `users/{uid}/**`: `request.auth.uid == uid`인 경우에만 읽기/쓰기.
- 그 외 경로는 모두 거부. (작성 시 `firestore-rules-creation` 스킬 사용)

## 사용 기록 (브라우저 쿠키)
외부 저장소(Firestore 등) 없이 브라우저 쿠키 `nda_history` 하나에만 저장한다. 구현: `src/core/historyCodec.ts`(인코딩), `src/core/historyEntry.ts`(항목 생성), `src/infra/historyStore.ts`(쿠키 입출력).

- 저장하는 것: id, 제목(마스킹된 파일명), 계약서 유형, 날짜, 분석 위치(cloud / on-device), 마스크 개수, 위험도별 개수, 요약, 위험 항목(위험도 높은 순). 모두 placeholder 상태 그대로.
- 저장하지 않는 것: 원문, placeholder↔원문 매핑, 사용자가 추가한 마스크의 원문 문자열.
- 용량: 쿠키 하나는 약 4KB. 인코딩된 값을 3,800자 이하로 맞춘다. 먼저 항목별 상세(저장 위험 항목 수 5 → 3 → 1 → 0, 문장 길이)를 줄이고, 그래도 넘으면 가장 오래된 기록을 지운다. 최대 8건, 최소 4건은 유지하려 한다.
- 위험도별 개수는 항목이 잘려도 전체 값을 유지한다. UI는 저장된 항목 수가 더 적으면 그 사실을 알린다.
- 속성: `Max-Age` 1년, `Path=/`, `SameSite=Strict`, https에서는 `Secure`.
- 읽기에 실패하거나 형식이 맞지 않으면 빈 기록으로 취급한다.
