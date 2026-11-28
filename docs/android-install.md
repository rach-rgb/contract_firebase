# Android 앱 설치 · 동작 확인 · 문제 해결

휴대폰에서 직접 테스트하는 사람을 위한 안내. 빌드·개발 환경은 [android.md](android.md).

## 설치 파일

| 항목      | 값                                                                                 |
| --------- | ---------------------------------------------------------------------------------- |
| 파일      | `build/nda-analyzer-0.1.0-debug.apk` (`npm run android:debug` 결과를 복사한 것, 커밋 안 됨) |
| 앱 이름   | NDA Analyzer (화면 제목은 *Contract Check*)                                         |
| 패키지    | `com.contractfirebase.ndaanalyzer`                                                 |
| 요구 사항 | Android 8.0(API 26) 이상. Gemini Nano(기기 내 분석)는 지원 기기에서만               |
| 빌드 종류 | **debug**: Android 디버그 키로 서명, 하단 *Debug* 패널 표시, App Check debug provider |
| SHA-256   | 빌드마다 바뀐다. `Get-FileHash build\nda-analyzer-0.1.0-debug.apk`로 받은 파일과 비교 |

release APK는 Play Integrity로 App Check를 통과해야 하는데, Play Console에 연결되지 않은 사이드로드 설치는 거부될 수 있다. 그래서 휴대폰 테스트에는 debug APK를 쓴다.

새 웹/앱 코드로 다시 만들려면:

```powershell
npm run android:debug
```

## 1. 설치

### 방법 A: USB 연결 (권장, 로그 확인 가능)

1. 휴대폰 *설정 → 휴대전화 정보 → 빌드 번호*를 7번 눌러 개발자 옵션을 켠다.
2. *설정 → 시스템 → 개발자 옵션 → USB 디버깅*을 켠다.
3. 데이터 전송이 되는 USB 케이블로 PC에 연결하고, 휴대폰에 뜨는 *USB 디버깅 허용*에서 허용한다.
4. PC에서 연결을 확인한다. `devices`에 기기가 `device`로 보이면 된다.

   ```powershell
   npm run android:doctor
   ```

5. 설치하고 실행한다(최신 코드로 다시 빌드한 뒤 설치).

   ```powershell
   npm run android:run
   ```

   이미 만든 APK만 설치하려면:

   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r build\nda-analyzer-0.1.0-debug.apk
   ```

### 방법 B: APK 파일만 옮기기 (PC 연결 없이)

1. APK를 휴대폰으로 옮긴다(Google Drive, 메일 첨부, USB 파일 전송 등).
2. 휴대폰의 *Files* 앱에서 APK를 누른다.
3. *"이 출처의 앱을 설치하도록 허용"* 안내가 나오면 설정에서 해당 앱(Files/Drive/Chrome)에 *출처를 알 수 없는 앱 설치*를 허용하고 돌아와 *설치*를 누른다.
4. Play 프로텍트가 *"알 수 없는 개발자"* 경고를 띄우면 *세부정보 → 그래도 설치*를 누른다(디버그 키로 서명된 테스트 앱이기 때문).

방법 B는 로그를 볼 수 없어서 **App Check debug token을 등록할 수 없다**. 이 경우 온라인 분석은 거부되고 앱은 기기에서 만든 결과를 보여준다(2-③ 참고). 온라인 분석까지 확인하려면 한 번은 방법 A로 연결해 토큰을 등록한다.

## 2. 온라인 분석을 위한 최초 설정 (기기마다 1회)

debug 앱은 처음 실행할 때 이 기기만의 App Check debug token을 만든다. 이 토큰을 Firebase에 등록해야 온라인(Gemini Cloud) 분석이 허용된다.

1. PC에 휴대폰을 연결한 채로 로그를 띄운다.

   ```powershell
   npm run android:logcat
   ```

2. 앱에서 아무 계약서로 *Send for analysis*까지 진행한다(3절 시나리오).
3. 로그에 다음 줄이 나온다.

   ```text
   W/FirebaseAppCheck: Debug token was rejected by server. Register it with: firebase appcheck:debugtokens:create <토큰> --project contract-firebase --app 1:296304936932:android:815162c387cf6e3f4969f1
   ```

   이 줄의 `firebase ...` 부분을 `npx -y firebase-tools@latest ...`로 실행하거나, Firebase 콘솔 → App Check → *NDA Analyzer Android* → *디버그 토큰 관리*에 토큰을 붙여 넣는다.

4. 앱 결과 화면의 *Try online again*을 누른다.

토큰은 비밀번호처럼 다룬다(커밋·채팅·스크린샷 금지). 앱을 지우거나 앱 데이터를 삭제하면 새 토큰이 생기므로 다시 등록한다. 테스트가 끝나면 지운다.

```powershell
npx -y firebase-tools@latest appcheck:debugtokens:list --project contract-firebase --app 1:296304936932:android:815162c387cf6e3f4969f1
```

```powershell
npx -y firebase-tools@latest appcheck:debugtokens:delete <리소스 ID> --project contract-firebase --app 1:296304936932:android:815162c387cf6e3f4969f1
```

## 3. 동작 확인

샘플은 저장소의 가상 계약서만 쓴다(`samples/sample-nda.txt`, `sample-nda.pdf`, `sample-nda-photo.jpg`). 실제 계약서는 쓰지 않는다. USB로 연결했다면 휴대폰 *Download* 폴더에 넣을 수 있다.

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" push samples\sample-nda.txt /sdcard/Download/sample-nda.txt
```

| 단계 | 할 일                                                             | 정상 동작                                                                                                                                       |
| ---- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| ①    | 앱 실행                                                           | *Set up private analysis* 화면, 하단 검은 *Debug* 바                                                                                            |
| ②    | 설정 화면의 상태 확인                                             | **지원 기기**: 사용 가능 또는 모델 받기 버튼 → 누르면 진행률 후 *Model ready*. **미지원 기기**: *"This phone can't run private analysis."* + 해결 방법 목록 |
| ③    | *Continue* → *New analysis*                                       | 지원 기기는 *Topics only* / *Topics and text* 둘 다 선택 가능. 미지원 기기는 *Topics only*만(안내 문구 표시)                                   |
| ④    | 파일 영역을 눌러 `sample-nda.txt` 선택                            | *Check before sending*: Party·Contact·Account·Amount 등이 `[PARTY_1]`처럼 가려짐. *Original*을 누르면 원문 확인                               |
| ⑤    | *Send for analysis*                                               | 진행 표시 후 **Analysis** 결과(위험 개수, 위험별 설명과 수정 제안). 토큰 미등록이면 *Quick analysis · Made on this device*와 노란 안내 배너      |
| ⑥    | 하단 *Debug* 바를 눌러 펼침                                       | 모델 호출 목록. 지원 기기에서는 가리기·분류 호출이 기기 내 모델로 기록됨                                                                        |
| ⑦    | 결과 화면의 다운로드                                              | Android 공유 시트 → *Files*/*Drive*에 `.md` 리포트 저장                                                                                         |
| ⑧    | *Past analyses*                                                   | 방금 분석이 목록에 남음                                                                                                                         |
| ⑨    | (지원 기기) *Topics and text*로 다시 분석                          | 결과의 근거 배지에 조항을 확인한 내역이 표시됨                                                                                                  |

### 기기 내 모델(Gemini Nano)이 실제로 쓰였는지 보기

- 하단 *Debug* 패널의 호출 목록(가리기 `mask`, 분류 `classify`, 조항 확인 `ask_device`)
- PC 로그: `npm run android:logcat`에서 `OnDeviceModel` 태그에 오류가 없고, *Model ready*까지 진행
- 원문이 나가지 않는지: 데스크톱 Chrome `chrome://inspect/#devices` → 앱의 *inspect* → *Network*에서 Gemini 요청 본문에 실명·원문이 없는지 확인

## 4. 문제 해결

### 설치

| 증상                                               | 대처                                                                                                              |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| *앱이 설치되지 않았습니다* / 패키지 충돌            | 같은 패키지의 다른 서명 앱(예: 예전 release 빌드)이 있으면 먼저 삭제: `adb uninstall com.contractfirebase.ndaanalyzer` |
| *파싱 오류* / 설치 버튼이 없음                     | Android 8.0 미만이거나 파일이 덜 받아짐. SHA-256을 비교하고 다시 옮긴다                                         |
| Play 프로텍트가 차단                               | *세부정보 → 그래도 설치*. 그래도 막히면 Play 스토어 → 프로필 → Play 프로텍트 설정에서 일시적으로 검사를 끈다(테스트 후 다시 켬) |
| `adb devices`가 비어 있음 / `unauthorized`         | 데이터 케이블 확인, USB 모드를 *파일 전송*으로, *USB 디버깅 승인 취소* 후 다시 연결해 허용                        |
| `INSTALL_FAILED_INSUFFICIENT_STORAGE`              | 저장공간 확보. Gemini Nano까지 받으려면 수 GB 여유가 필요                                                         |

### 실행 · 기기 내 분석

| 증상                                                       | 원인 · 대처                                                                                                                         |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 실행 직후 꺼짐                                             | `npm run android:logcat`에서 `AndroidRuntime` 오류 확인. `google-services.json` 없이 빌드한 APK이면 다시 빌드                         |
| 흰 화면만 보임                                             | `chrome://inspect`로 WebView 콘솔 오류 확인. 웹 빌드 없이 Gradle만 돌린 경우이므로 `npm run android:debug`로 다시 빌드              |
| 계속 *"This phone can't run private analysis."*            | 미지원 기기이거나 구성요소가 오래됨. Play 스토어에서 *Google Play 서비스*, *Android System Intelligence(AICore)* 업데이트 후 재부팅 → *Check again*. 미지원 기기면 *Topics only*로 테스트 |
| 모델 받기가 멈춤 / 실패                                    | Wi-Fi 연결, 저장공간 확보, 앱을 화면에 띄운 채 기다림(백그라운드에서는 진행 안 됨). 실패 시 앱을 다시 열고 *Check again*           |
| *Could not prepare this device.*                           | 로그의 `OnDeviceModel` 줄 확인. 다른 앱이 AICore를 쓰는 중이거나 할당량 초과일 수 있음 → 잠시 후 재시도                             |
| 분석 중 오류 / 결과가 비어 있음, 로그에 `BUSY`             | AICore 앱별 할당량. 앱이 자동으로 몇 번 재시도함. 몇 분 뒤 다시 시도                                                                |
| 분석 도중 홈으로 나갔다 오니 실패                          | 기기 내 모델은 앱이 화면에 있을 때만 동작. 화면을 켠 채로 다시 분석                                                                 |

### 온라인 분석

| 증상                                                                    | 원인 · 대처                                                                                                     |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| *Online analysis wasn't available* 배너 + *Made on this device*         | 대부분 debug token 미등록. 로그에 `Debug token was rejected` 또는 `App attestation failed (403)`가 있으면 2절대로 등록 |
| 토큰을 등록했는데도 같은 배너                                           | 앱을 지웠다 깔아 토큰이 바뀜 → 로그의 새 토큰 등록. 등록 직후 1~2분 지연될 수 있음                              |
| 네트워크 오류                                                           | Wi-Fi/모바일 데이터 확인, VPN·사내 프록시 해제                                                                 |
| 할당량(429) 관련 문구                                                   | Gemini 무료 할당량 초과. 잠시 후 *Try online again*                                                             |

### 화면

| 증상                                                | 대처                                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 하단 *Debug* 바가 *Send for analysis* 버튼을 일부 가림 | 화면을 조금 더 스크롤하거나 버튼의 보이는 부분을 누른다(debug 빌드에만 있는 바)            |
| 리포트 다운로드를 눌러도 저장 위치가 안 보임         | 공유 시트에서 *Files*(또는 *Drive*)를 골라 저장 위치를 지정                                |

## 5. 문제를 알릴 때 첨부할 것

1. 기기 모델과 Android 버전(*설정 → 휴대전화 정보*)
2. 몇 번째 단계(3절 표)에서 어떤 화면이 나왔는지 스크린샷(계약서 내용이 보이지 않게)
3. 로그. 토큰이 들어 있을 수 있으니 공유 전에 `token`이 들어간 줄은 지운다.

   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" logcat -d -v time OnDeviceModel:V NativeAppCheck:V FirebaseAppCheck:V AICore:V AndroidRuntime:E chromium:V *:S > android-log.txt
   ```
