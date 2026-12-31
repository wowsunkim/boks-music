# Boks Music by @boksajang

프로젝트 단위로 AI 음악을 만들고 관리하는 Electron 데스크톱 앱입니다.

## 요구 사항

| 항목 | 내용 |
|---|---|
| 운영체제 | Windows 10/11 (NVIDIA GPU 필요) · macOS 14 이상, Apple Silicon (Metal) |
| Node.js | 22.12 이상 (소스에서 실행하거나 빌드할 때) |
| 메모리 | Windows: RAM 16GB 이상, 음악 모델 구성에 따라 NVIDIA VRAM 6GB 이상 · macOS: 통합 메모리 16GB 이상 (24GB 이상 권장) |
| 디스크 | 음악 엔진 구성에 따라 Windows 48~69GB 이상, macOS 13~25GB 이상 여유 공간 |
| AI 에이전트(선택) | 구독 계정으로 로그인한 Claude Code CLI 또는 Codex CLI |

## 실행

```powershell
npm ci
npm start
```

개발자 모드(Vite 개발 서버 + Electron)로 실행됩니다.

## 맥에 설치하기

Apple Silicon(M 시리즈) 맥용 비공식 버전입니다. 원작자가 배포하는 버전이 아닙니다.

- [사용법 매뉴얼](docs/mac/manual.md): 곡 만들기부터 영상까지의 사용법과 실제 활용 사례
- [맥 버전 PRD](docs/mac/PRD.md): 기능별 확인 상태, 구조, 측정 결과, 남은 위험

### 1. 앱 설치

1. [릴리스 페이지](https://github.com/wowsunkim/boks-music/releases)에서 최신 맥 버전의 `mac-arm64.dmg` 파일을 받아 엽니다.
2. **Boks Music**을 응용 프로그램 폴더로 옮기고 실행합니다.
3. Apple 공증을 받지 않은 앱이라 처음에는 실행이 차단됩니다. 출처를 믿을 수 있다면 **시스템 설정 → 개인정보 보호 및 보안**에서 **그래도 열기**를 누르세요.

<details>
<summary>소스에서 직접 빌드하기</summary>

Node.js 22.12 이상과 Git이 필요합니다.

```bash
git clone -b mac-arm64 https://github.com/wowsunkim/boks-music.git
cd boks-music
npm ci
npm run package:mac
open release
```

열린 폴더의 `Boks Music-<버전>-mac-arm64.dmg`로 설치합니다. 직접 빌드한 맥에서는 차단 없이 열립니다.

</details>

### 2. 모델 저장 위치 정하기 (선택)

모델을 외장 SSD에 두려면 엔진을 설치하기 전에 **환경설정**의 모델 저장 위치에서 **위치 변경**을 누르고 폴더를 고르세요. 그 안에 `Boks Music Models` 폴더가 만들어집니다. 실행 프로그램과 Python 환경은 내장 디스크에 남습니다. 음악을 만들 때는 외장 SSD가 연결되어 있어야 합니다.

### 3. 음악 엔진 설치

**환경설정 → 음악 엔진 설치**에서 엔진을 고르고 설치합니다. 두 엔진을 모두 설치해도 됩니다.

| 구성 | 통합 메모리 기준 | 여유 공간 기준 | 할 수 있는 일 |
|---|---:|---:|---|
| YuE2 3B · BF16 | 32GB 이상 | 25GB 이상 | 음악 생성, Cover, Stem 분리, 가사 정렬, 영상, MP3 내보내기 |
| YuE2 3B · Q8_0 | 24GB 이상 | 22GB 이상 | 위와 같음 |
| YuE2 3B · Q4_0 | 16GB 이상 | 21GB 이상 | 위와 같음 |
| ACE Music V1 Flash (MLX 4비트) | 24GB 이상 | 13GB 이상 | 음악 생성 |

- YuE2는 **음악 생성만 먼저 설치**로 모델만 작게 받고, 나머지 구성은 나중에 추가할 수 있습니다.
- ACE Music만 설치하면 Cover, Stem 분리, 가사 정렬, 영상, MP3 내보내기를 쓸 수 없습니다. YuE2의 전체 구성을 함께 설치하세요. ACE Music 곡의 **구간 다시 만들기**에도 YuE2의 Stem 구성이 필요합니다.
- 맥의 Cover는 YuE2로 만듭니다.
- 앨범아트는 정사각형 이미지를 올리거나 AI로 만들 수 있습니다. 맥에서 직접 그리는 로컬 이미지 모델은 macOS 26 이상에서만 쓸 수 있고, 5~21GB를 따로 내려받습니다.

메모리 기준은 보수적으로 잡은 값입니다. 실제 실행은 통합 메모리 32GB인 M6 맥(macOS 27)에서 YuE2 Q8_0과 ACE Music으로만 확인했습니다. 영상 만들기와 마스터링도 같은 맥에서 확인했습니다.

### 데이터 위치와 삭제

만든 곡, 설정, 엔진은 `~/Library/Application Support/Boks Music`에 저장됩니다. 앱을 지워도 이 폴더와 외장 SSD의 `Boks Music Models` 폴더는 남습니다. 완전히 지우려면 필요한 곡을 먼저 내보낸 뒤 두 폴더를 직접 삭제하세요.

## 설치 구조

엔진과 모델은 저장소에 포함되지 않습니다. 앱의 **환경설정**에서 사용할 음악 엔진(**YuE2** 또는 **ACE Music V1 Flash**)을 먼저 고르면 PC 사양(GPU·VRAM·RAM·디스크)에 맞는 추천 구성을 보여 주고, **자동 설치**로 필요한 실행 엔진·Stem·FFmpeg·Python 환경을 함께 설치합니다. YuE2는 모델 콤보박스에서 구성을 직접 고를 수도 있습니다. Windows에서는 두 엔진 모두 Cover를 지원하고, macOS에서는 Cover를 YuE2로만 만듭니다. 두 엔진을 모두 설치하면 `사용할 엔진`에서 음악 생성과 Cover를 각각 바꿔 쓸 수 있습니다. 내려받는 파일은 모두 크기와 SHA-256이 고정된 사전 빌드본이며, 설치할 수 없는 구성은 이유와 함께 표시합니다.

| 경로 | 내용 |
|---|---|
| `engine-packages/ace/` | ACE Music 실행 프로그램과 Python 환경(경로 길이 제한 때문에 짧은 폴더 이름 사용) |
| `engine-packages/runtimes/` | 실행 엔진: yue2.cpp, Stem 분리 Python 환경(FFmpeg 포함), 가사 정렬, stable-diffusion.cpp |
| `engine-packages/gguf/` | YuE2 음악 모델·VAE, SheetSage2 Cover 분석 모델 |
| `engine-packages/models/` | ACE Music 모델, 가사 정렬 모델, 로컬 이미지 모델 |
| `engine-packages/stems/` | BS-RoFormer 분리 모델 |
| `engine-packages/tools/` | yt-dlp |
| `engine-packages/downloads/`, `cache/` | 내려받기 임시 파일과 엔진 캐시 |
| `app-data/` | 앱 데이터: `library.json`(목록·설정·작업 상태)과 백업, `logs/`, 영상 작업 폴더, 보컬·파형 캐시, Chromium 프로필, 임시 파일(`tmp/`) |
| `app-data/projects/`(기본 Project 저장 위치, 환경설정에서 변경) | 생성·가져온 음원, Stem, 앨범아트 |

개발자 모드는 앱 데이터를 모두 프로젝트 폴더의 `app-data/`에 두고 `%APPDATA%` 같은 전역 위치에는 저장하지 않습니다(`app-data/`는 저장소에 포함되지 않음). 영상 파일은 영상 만들기 창에서 고른 폴더에 저장됩니다.

## 음악 모델 구성 (Windows)

macOS의 구성은 [맥에 설치하기](#맥에-설치하기)를 참고하세요.

| 구성 | NVIDIA VRAM 기준 | 여유 공간 기준 |
|---|---:|---:|
| YuE2 3B · BF16 | 12GB 이상 | 52GB 이상 |
| YuE2 3B · Q8_0 | 8GB 이상 | 49GB 이상 |
| YuE2 3B · Q6_K | 7GB 이상 | 48GB 이상 |
| YuE2 3B · Q5_K_M | 6GB 이상 | 48GB 이상 |
| ACE Music V1 Flash | 8GB 이상 (Compute 7.5 이상) | 69GB 이상 |

ACE Music은 엔진 폴더 경로가 75자 이하여야 합니다(Windows 경로 길이 제한). 앱 폴더를 너무 깊은 곳에 두면 설치 화면이 이유와 함께 알려 줍니다.

## 사용 엔진과 모델

| 역할 | Windows | macOS Apple Silicon |
|---|---|---|
| 음악 생성 · Instrumental | yue2.cpp (CUDA, [YuE2-Studio](https://github.com/timoncool/YuE2-Studio) 배포본) + YuE2 3B GGUF · VAE | [audio.cpp](https://github.com/0xShug0/audio.cpp) (Metal) + YuE2 3B GGUF · VAE |
| 음악 생성 · Instrumental | [ACE Music](https://acemusic.ai) V1 Flash ([공식 저장소](https://github.com/ACE-Music/ACE-Music-V1-Flash), vLLM + PyTorch CUDA) · 모델은 사용자 PC가 공식 저장소에서 직접 받음 | ACE Music V1 Flash (공식 MLX 엔진, 4비트) · 모델은 공식 저장소에서 직접 받음 |
| Cover 분석 | SheetSage2 · MERT GGUF (YuE2·ACE Music 공용, yue2.cpp로 실행) | SheetSage2 GGUF |
| Vocal/Instrumental · 멀티트랙 Stem | BS-RoFormer ([python-audio-separator](https://github.com/nomadkaraoke/python-audio-separator), CUDA) | BS-RoFormer (MPS) |
| 마스터링 | AI 아티팩트 저감(고역 잡음층·뮤지컬 노이즈·대역 플러터)·보컬 디에싱(분리한 보컬의 치찰음만 3.5–14 kHz 대역별로 줄이고 반주는 원본 유지, 보컬이 없으면 분리 여부를 묻고 BS-RoFormer SW로 분리) → FFmpeg 2-pass loudnorm · 오버샘플링 리미터. 정리 단계는 Stem Python 환경(numpy·scipy)에서 실행 | 동일 |
| 악보 보기 | YuE2·ACE Music이 곡을 만들기 전에 쓴 ABC 악보(보컬·악기 멜로디, 코드)를 곡 폴더에 저장 · 크로마 DTW로 음원 시간에 맞춤(Stem Python, CPU) · 피아노 롤 · 오선보([abcjs](https://github.com/paulrosen/abcjs)) · ABC/MIDI/PDF 내보내기 | 동일 |
| 가사 시간 정렬 | Qwen3-ASR-1.7B · Qwen3-ForcedAligner-0.6B + 가사 기반 onset 추정 | 동일 |
| 앨범아트(로컬) | [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp) (CUDA / Vulkan / CPU) + Z-Image Turbo · FLUX.2 klein 4B GGUF | stable-diffusion.cpp (Metal) |
| 앨범아트(에이전트) | Codex CLI 이미지 도구 | 동일 |
| 가사 영상 렌더링 | 템플릿 39종: Canvas 장면(GPU) + WebCodecs 하드웨어 H.264(최대 4K), 별도 설치 없음 · 음악 결합: FFmpeg | 동일 |
| YouTube 가져오기 | yt-dlp + FFmpeg | 동일 |
| 음악 내보내기 | WAV · MP3 320 kbps(제목·앨범아트 포함) · 둘 다, 여러 곡과 Stem을 한꺼번에 저장 (FFmpeg) | 동일 |
| AI 작사 · 앨범아트 설명문 | Claude Code CLI / Codex CLI | 동일 |

AI 에이전트는 로컬 CLI의 구독 로그인으로만 실행하며 유료 API를 직접 호출하지 않습니다. 앱은 API 키·클라우드 제공자 환경 변수를 하위 프로세스에 전달하지 않고, API 키로 인증된 CLI는 사용하지 않습니다. CLI 실행 파일은 자동으로 찾으며, 필요하면 `BOKS_CLAUDE_PATH`, `BOKS_CODEX_PATH`에 절대 경로를 지정합니다.

## 소스 구성

| 경로 | 내용 |
|---|---|
| `electron/` | 메인 프로세스: 작업 대기열, 엔진 설치·실행, 에이전트 연동, 가사 정렬·영상 제작, 저장소 |
| `src/` | 렌더러(React + TypeScript): 화면과 컴포넌트, 스타일 |
| `engines/` | Python 엔진 스크립트(Stem 분리, 가사 정렬)와 모델 카탈로그 |
| `video-templates/` | 가사·경음악 영상 템플릿 39종의 정보 파일(GPU 장면). 목록은 [video-templates/README.md](video-templates/README.md) |
| `assets/` | 앱 아이콘 |
| `scripts/` | 개발 실행(`dev.mjs`), 아이콘 생성(`icons.mjs`) |

## 라이선스

이 저장소의 소스 코드는 [MIT 라이선스](LICENSE)로 배포합니다. 앱이 설치·실행하는 엔진, 모델, 런타임과 AI CLI는 이 라이선스에 포함되지 않으며 각 배포처의 라이선스와 이용 조건을 따릅니다.

ACE Music V1 Flash 모델은 [ACE Music](https://acemusic.ai)의 커뮤니티 라이선스를 따릅니다. 앱은 모델 가중치를 포함하거나 배포하지 않으며, ACE Music이 설치된 경우 사이드바에 [ACE Music](https://acemusic.ai) 링크를 표시합니다.

「비 내리는 고속도로」와 「익어가는 들녘」 템플릿의 글꼴(`electron/fonts/`)은 네이버의 나눔손글씨 다행체와 나눔명조이며, [SIL Open Font License 1.1](electron/fonts/OFL.txt)을 따릅니다.
