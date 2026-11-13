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
