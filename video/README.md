# 데모 영상 (Remotion)

해커톤 제출용 데모 영상의 편집 프로젝트다. 시나리오와 확정된 결정은 [docs/demo-video.md](../docs/demo-video.md)에 있다. 앱과는 별도의 npm 프로젝트이므로 이 폴더에서 명령을 실행한다.

## 처음 준비

```powershell
cd video
npm install
npm run dev     # 미리 보기. 장면별 클립·효과음·음성 파일이 저장소에 있어 바로 렌더할 수 있다
```

- 필요한 것: Node.js 20 이상, 렌더할 때 인터넷(첫 렌더에 Remotion용 Chrome을 받고, 글꼴을 Google Fonts에서 받는다).
- `public/clips/`(녹화본에서 잘라 둔 장면별 클립)는 저장소에 들어 있다. 녹화 구간을 바꿀 때만 원본 녹화와 ffmpeg가 필요하다.
- 원본 녹화(`A.mp4`, `C.mp4`, 2026-11-23 녹화, 약 104 MB. `B.mp4`는 편집에 쓰지 않음)는 git에 넣지 않고 Google Drive로 받아 `video/recordings/`에 둔다. 다른 위치면 `VIDEO_SRC_DIR` 환경 변수로 지정한다. 그다음 `npm run clips`(전체) 또는 `npm run clips -- <클립 id>`.
- ffmpeg가 PATH에 없으면 `FFMPEG` 환경 변수에 실행 파일 경로를 넣는다.
- `out/`(렌더 결과)은 git에 넣지 않는다.

## 미리 보기와 출력

| 명령                                             | 하는 일                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `npm run dev`                                    | Remotion Studio. `DemoVideo`(전체)와 장면별 컴포지션(`S1Scan` 등)을 브라우저에서 본다 |
| `npm run still -- out/qa/f2600.png --frame=2600` | 한 프레임을 PNG로 뽑는다                                                              |
| `npm run render`                                 | `out/demo.mp4`로 전체를 출력한다                                                      |
| `npm run srt`                                    | 영상에 새긴 자막과 같은 내용으로 `out/demo.en.srt`를 만든다                           |
| `npm run typecheck`                              | 타입 검사                                                                             |

## 구조

```
clips.json            녹화본 자르기 목록 (원본 파일, 시작·끝 초, 배속, 자르기 영역)
scripts/cut-clips.mjs clips.json대로 클립을 만든다
scripts/export-srt.mjs 자막을 SRT로 내보낸다
src/timeline.ts       편집의 단일 기준: 장면 순서·길이, 녹화 구간, 자막, 효과 시점, 효과음
src/theme.ts          색, 글꼴, 녹화 카드 위치
src/Film.tsx          장면을 순서대로 놓고 자막과 효과음을 얹는다
src/scenes/           장면 컴포넌트 (S1Scan, S1bTitle, S2Hybrid, AppStage, S8aAndroid, S8cProof, S8bCard, S10Outro)
src/overlays/         녹화 위에 얹는 효과 (FreezeAnnotate, TraceColumn, ReticleLock)
src/components/       녹화 재생, 자막, 아이콘
src/lib/              video-shotcraft 공용 도구 (Polish, Look: 원본 그대로 복사)
public/audio/sfx/     효과음(Freesound CC0)과 출처·분석 기록
```

장면 3–9(앱 녹화)는 `AppStage` 하나가 데이터 위치 액자와 녹화 카드를 그리고, 장면마다 `timeline.ts`의 `segs`대로 클립을 이어 붙인다.

## 자주 하는 수정

- **자막 문구나 시간 바꾸기**: `src/timeline.ts`의 해당 장면 `captions`를 고친다. 프레임은 장면 시작 기준이다. 고친 뒤 `npm run srt`도 다시 실행한다.
- **녹화 구간 바꾸기**: `clips.json`의 `start`/`end`/`speed`를 고치고 `npm run clips -- <클립 id>`로 그 클립만 다시 만든다. 클립 길이(프레임)가 바뀌면 `timeline.ts`의 그 장면 `segs`의 `to`도 맞춘다.
- **장면 길이 바꾸기**: `segs`나 `dur`만 고치면 뒤 장면, 자막, 효과 시점, 효과음 위치가 함께 밀린다(모두 `SHOTS`에서 계산).
- **녹화를 다시 찍었을 때**: 새 파일을 같은 이름으로 두고 `clips.json` 시각을 맞춘 뒤 `npm run clips`. 효과가 화면 요소를 가리키는 좌표(`overlays/*.tsx` 위쪽 상수, 클립 1920×1080 기준)는 새 녹화의 프레임을 뽑아 다시 잰다.
- **액자 색 바뀌는 순간**: `timeline.ts`의 `CUES.flipToOnline`(테이크 A의 Send 클릭), `CUES.flipToDevice`(테이크 C에서 "Reviewed on this device" 배지가 뜨는 프레임). 상수 `S7_SEND_AT`, `C9_BADGE_AT`으로 조정한다.
- **효과음**: `public/audio/sfx/`에 파일을 두면 `timeline.ts`의 `SFX` 표대로 들어간다. 파일이 없으면 그 효과음만 빠지고 렌더는 된다. 출처·라이선스는 `public/audio/sfx/FREESOUND-CREDITS.md`와 `audio-manifest.json`에 있다(스킬의 `sfx-source.py get`이 만든다).

## 내레이션 (영어 음성 버전)

`DemoVideoVoice` 컴포지션은 자막·제목 카드와 같은 문장을 영어 TTS로 읽는다. 음성은 [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)(Apache-2.0) 모델로 이 PC에서 만든다. 문장을 외부로 보내지 않는다.

음성 파일(`public/audio/voice/`)은 저장소에 들어 있으므로, 자막 문장을 바꾸지 않으면 아래 준비 없이 음성 버전을 렌더할 수 있다. 문장을 바꿨다면 처음 한 번 준비한다(약 350 MB, git에 넣지 않음). onnxruntime이 아직 Python 3.14를 지원하지 않아 3.13을 쓴다.

Windows (PowerShell):

```powershell
cd video
py -3.13 -m venv .venv-tts   # 또는 Python 3.13 실행 파일 경로
.venv-tts\Scripts\python -m pip install kokoro-onnx soundfile
mkdir tts-models
curl.exe -L -o tts-models/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl.exe -L -o tts-models/voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```

macOS / Linux:

```bash
cd video
python3.13 -m venv .venv-tts
.venv-tts/bin/python -m pip install kokoro-onnx soundfile
mkdir -p tts-models
curl -L -o tts-models/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -L -o tts-models/voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```

| 명령                   | 하는 일                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `npm run tts`          | 자막에서 문장을 뽑아(`out/narration.json`) 줄마다 `public/audio/voice/<id>.wav`를 만든다 |
| `npm run render:voice` | 음성 버전을 `out/demo-voice.mp4`로 출력한다                                              |

- 자막 문구나 시간을 바꾸면 `npm run tts`를 다시 실행한다. 특정 줄만 다시 만들려면 `npm run tts -- s6-2 s9-1`.
- 문장이 자막 창보다 길면 스크립트가 최대 1.2배까지 빠르게 다시 만들고, 그래도 넘치면 목록으로 알려 준다. 그때는 `timeline.ts`에서 그 자막의 시간을 늘린다.
- 목소리와 기본 속도는 환경 변수 `TTS_VOICE`(기본 `af_heart`), `TTS_SPEED`(기본 1.0)로 바꾼다.
- 음성은 자막이 뜬 뒤 4프레임에 시작한다(`Film.tsx`의 `VOICE_LEAD`, `tts.py`의 `LEAD`).
