<div align="center">

# Zotero to NotebookLM

**Zotero 7–10에서 논문 PDF를 클릭 한 번으로 Google NotebookLM에 업로드하고, 한국어 긴(Long) 팟캐스트를 자동 생성하며, 완료된 논문에 파란색 원 태그를 달아주는 플러그인**

[English](README.md) · [한국어 (Korean)](README.ko.md)

[![CI](https://github.com/Soohwan-Lee/zotero-to-notebooklm/actions/workflows/ci.yml/badge.svg)](https://github.com/Soohwan-Lee/zotero-to-notebooklm/actions/workflows/ci.yml)
[![Zotero 7–10](https://img.shields.io/badge/Zotero-7.0%20--%2011.*-CC2936?logo=zotero&logoColor=white)](https://www.zotero.org/)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2EA8E5.svg)](LICENSE)

</div>

---

## 제작 배경

읽고 싶은 논문을 미리 팟캐스트로 만들어 두고 이동 중에 들으면 훨씬 빠르게 핵심을 파악할 수 있습니다. 하지만 Zotero에서 논문을 골라 로컬 PDF 경로를 찾고, NotebookLM에 새 노트북을 만들고, 파일을 올린 뒤 언어(한국어)·분량(길게)·형식(심층 토론)을 매번 고르고, Zotero에 업로드 여부를 표시하는 과정은 생각보다 번거롭습니다.

**Zotero to NotebookLM**은 이 모든 과정을 Zotero 우클릭 메뉴 **한 번**으로 자동화합니다.

---

## 주요 기능

- **딸깍 1-Click 업로드 + 한국어 긴 팟캐스트 생성**: Zotero에서 논문(또는 PDF 첨부파일)을 우클릭하고 **NotebookLM → PDF 업로드 및 한국어 긴 팟캐스트 생성**을 누르면 `한국어(ko)` · `길게(long)` · `심층 토론(deep-dive)` 오디오 개요가 즉시 생성 요청됩니다.
- **Zotero 설정 내 간편 Google 계정 연동**: Google 보안 정책상 Zotero 내부 패널에서는 Google 로그인이 차단되므로, **Zotero 설정 → NotebookLM → 계정 연결 (로그인)** 버튼을 통해 전용 Chromium 브라우저 창을 띄워 안전하게 1회 로그인하고 로컬(`~/.notebooklm/`)에 세션을 유지합니다.
- **파란색 원 태그 자동 표시 (`#2EA8E5`)**: 업로드가 완료된 논문에 `NotebookLM` 태그를 추가하고 Zotero 기본 파란색(`#2EA8E5`)을 자동 지정하여, 라이브러리 목록에서 **논문 제목 옆 파란색 원**으로 한눈에 업로드 여부를 구분할 수 있습니다 (라이브러리당 최대 9개 색상 제한 안전 준수).
- **NotebookLM 웹 링크 첨부 및 선택적 오디오 저장**: Zotero 항목 하위에 클릭 가능한 `NotebookLM: <논문 제목>` 링크를 자동 첨부하며, 원할 경우 생성 완료까지 대기해 `.mp4` 오디오 파일을 Zotero에 직접 첨부할 수도 있습니다.
- **유연한 노트북 구성**: 논문마다 새 노트북(`제목 (저자, 연도)`)을 만들거나, 하나의 공유 노트북에 모아서 업로드할 수 있습니다.
- **한국어 / 영어 UI 지원**: Zotero 언어 설정에 맞춰 한국어(`ko-KR`)와 영어(`en-US`) 메뉴 및 설정 화면을 모두 지원합니다.

---

## 동작 구조

Google은 현재 NotebookLM의 공식 공개 API를 제공하지 않으므로, Zotero 확장 프로그램(`.xpi`)과 [`notebooklm-py`](https://github.com/teng-lin/notebooklm-py) 기반의 로컬 Python 컴패니언 CLI(`zotero-notebooklm-bridge`)가 NDJSON 스트림으로 통신하는 구조로 설계했습니다.

```mermaid
flowchart LR
  U["Zotero 사용자\n논문 우클릭"] --> M["Zotero 플러그인 (.xpi)\n메뉴, 설정 UI, 태그, 진행창"]
  M -- "Subprocess.sys.mjs\nNDJSON stdout" --> B["zotero-notebooklm-bridge\nPython 컴패니언 CLI"]
  B -- "notebooklm-py\nAsync RPC" --> N["Google NotebookLM\nPDF 업로드 + 한국어 긴 팟캐스트"]
  B -- "1회 Google 로그인" --> P["Playwright Chromium\n~/.notebooklm/"]
  N -- "notebook_id / url / task_id" --> M
  M --> T["Zotero.Tags.setColor\n#2EA8E5 파란색 원 태그"]
  M --> L["NotebookLM URL 첨부\n(+ 선택적 오디오 저장)"]
```

세부 프로토콜 명세는 [docs/PLAN.md](docs/PLAN.md)에서 확인할 수 있습니다.

---

## 사전 준비물

- **Zotero 7, 8, 9 또는 10** (`strict_min_version: 7.0`, `strict_max_version: 11.*`)
- **Python 3.10 이상** ([`uv`](https://docs.astral.sh/uv/) 권장)
- **Node.js 20 이상** (소스에서 `.xpi`를 직접 빌드할 경우)
- [NotebookLM](https://notebooklm.google.com/) 접근이 가능한 **Google 계정**

---

## 설치 및 연동 방법

### 1단계: 컴패니언 브릿지 & Chromium 설치

```bash
git clone https://github.com/Soohwan-Lee/zotero-to-notebooklm.git
cd zotero-to-notebooklm
bash scripts/setup-bridge.sh
```

이 스크립트는 `~/.local/bin/zotero-notebooklm-bridge`를 설치하고 로그인용 Playwright Chromium 브라우저를 함께 준비합니다.

### 2단계: Zotero 플러그인(`.xpi`) 빌드 및 설치

```bash
npm --prefix plugin install
npm run build
```

빌드가 완료되면 `dist/zotero-to-notebooklm.xpi` 파일이 생성됩니다.

1. Zotero 상단 메뉴에서 **도구 → 플러그인(Plugins)** 창을 엽니다.
2. 생성된 `dist/zotero-to-notebooklm.xpi` 파일을 플러그인 창에 끌어다 놓거나, 톱니바퀴 아이콘 → **파일에서 플러그인 설치…** 를 선택합니다.
3. 안내에 따라 Zotero를 재시작합니다.

### 3단계: Google NotebookLM 계정 연결

1. **Zotero → 설정 → NotebookLM** 탭을 엽니다.
2. **계정 연결 (로그인)** 버튼을 클릭합니다.
3. 새로 열린 브라우저 창에서 Google 계정에 로그인해 NotebookLM 화면에 들어가면 창이 자동으로 닫히며 연동이 완료됩니다.
   - *참고:* macOS 환경에서 기본 Chromium 실행에 문제가 있다면 브라우저 드롭다운에서 **Google Chrome**을 선택하거나, 터미널에서 `zotero-notebooklm-bridge login --browser chrome`을 실행하세요.

---

## 사용 방법

1. Zotero 라이브러리에서 팟캐스트로 만들고 싶은 논문(또는 PDF 첨부파일)을 하나 이상 선택합니다.
2. 마우스 우클릭 → **NotebookLM** 메뉴에서 원하는 작업을 선택합니다:
   - **PDF 업로드 및 한국어 긴 팟캐스트 생성**: 노트북 생성 → PDF 업로드 → 한국어(`ko`) · 긴 분량(`long`) · 심층 토론(`deep-dive`) 팟캐스트 생성 요청 → NotebookLM 링크 첨부 → 파란색 `NotebookLM` 원 태그 부착까지 한 번에 수행합니다.
   - **NotebookLM에 PDF만 업로드**: 팟캐스트 생성 없이 PDF 업로드와 파란색 원 태그 부착만 수행합니다.
   - **연결된 노트북 브라우저에서 열기**: 해당 논문에 연결된 NotebookLM 페이지를 기본 브라우저로 엽니다.
   - **NotebookLM 설정…**: 설정 패널로 바로 이동합니다.
3. 우측 하단 Zotero 진행률 창에서 실시간 진행 상태를 확인할 수 있으며, 완료되면 논문 제목 옆에 **파란색 원**이 표시됩니다.

---

## 설정 항목 안내

**Zotero → 설정 → NotebookLM** (`extensions.zotero-to-notebooklm.*`)에서 모든 동작을 세밀하게 조정할 수 있습니다.

| 설정 키 | 기본값 | 설명 |
| --- | --- | --- |
| `notebookMode` | `per-paper` | `per-paper` (논문마다 새 노트북 생성) 또는 `single` (지정한 노트북 하나에 업로드) |
| `defaultNotebookId` | `""` | `single` 모드 사용 시 대상 노트북 ID |
| `podcastLanguage` | `ko` | 팟캐스트 언어 (`ko`, `en`, `ja`, `zh_Hans`, `es`, `fr`, `de`) |
| `podcastLength` | `long` | 팟캐스트 분량 (`long`, `default`, `short`) |
| `podcastFormat` | `deep-dive` | 팟캐스트 형식 (`deep-dive`, `brief`, `critique`, `debate`) |
| `podcastInstructions` | 한국어 논문 심층 토론 프롬프트 | NotebookLM 오디오 생성 시 전달할 맞춤 지시사항 |
| `waitAndAttachAudio` | `false` | 생성이 끝날 때까지 대기한 뒤 `.mp4` 오디오를 Zotero에 첨부할지 여부 |
| `tagName` | `NotebookLM` | 업로드 완료 시 추가할 태그 이름 |
| `tagColor` | `#2EA8E5` | Zotero 태그 색상 (기본값: Zotero Blue) |
| `tagColorEnabled` | `true` | 파란색 원(색상 태그) 자동 지정 활성화 여부 |
| `attachNotebookLink` | `true` | 논문 하위에 NotebookLM 웹 링크 첨부 여부 |
| `openInBrowser` | `false` | 업로드 직후 브라우저에서 노트북 자동 열기 여부 |
| `bridgePath` | `""` | 브릿지 실행 파일 수동 경로 (비워두면 자동 탐색) |

---

## 터미널 CLI 단독 사용 예시

Zotero 밖에서도 브릿지 CLI를 직접 실행해 상태를 확인하거나 테스트할 수 있습니다.

```bash
# 브릿지, Playwright, Google 로그인 세션 상태 확인
zotero-notebooklm-bridge health --verify

# 브라우저로 Google 계정 로그인 (--fresh로 계정 전환 가능)
zotero-notebooklm-bridge login --browser chromium

# 내 NotebookLM 노트북 목록 조회
zotero-notebooklm-bridge list-notebooks

# PDF 업로드 및 한국어 긴 팟캐스트 생성
zotero-notebooklm-bridge upload \
  --pdf ./paper.pdf \
  --title "Attention Is All You Need (Vaswani, 2017)" \
  --podcast --language ko --length long --format deep-dive
```

---

## 문제 해결 (FAQ)

- **`zotero-notebooklm-bridge executable was not found` 오류가 날 때**: macOS Finder에서 Zotero를 실행하면 터미널의 `PATH`를 상속받지 못합니다. 플러그인이 자동으로 `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin`을 탐색하지만, 다른 경로에 설치한 경우 터미널에서 `which zotero-notebooklm-bridge` 결과를 복사해 **NotebookLM 설정 → 브릿지 경로**에 입력해 주세요.
- **파란색 원이 자동으로 생기지 않을 때**: Zotero는 라이브러리당 색상 태그를 최대 **9개**까지만 허용합니다. 이미 9개의 색상 태그를 모두 사용 중이라면 사용하지 않는 태그 색상을 1개 해제하거나, 왼쪽 아래 태그 목록에서 `NotebookLM` 태그를 우클릭해 수동으로 색상을 지정할 수 있습니다.
- **`AUDIO_LENGTH_FALLBACK` 경고가 표시될 때**: Google 계정/언어 정책에 따라 일부 요청에서 `long` 분량이 거절될 수 있습니다. 이 경우 플러그인이 실패로 중단하지 않고 경고를 띄운 뒤 자동으로 `default` 분량으로 재시도합니다.
- **세션 만료 (`AUTH_REQUIRED`) 오류가 발생할 때**: **Zotero 설정 → NotebookLM**에서 **계정 연결 (로그인)** 을 다시 눌러 세션을 갱신해 주세요.

---

## 개발 및 테스트

```bash
# Python 컴패니언 브릿지 테스트 (pytest)
npm run test:bridge

# TypeScript 타입 체크 및 플러그인 단위 테스트 (Vitest)
npm run typecheck
npm run test:plugin

# dist/zotero-to-notebooklm.xpi 빌드
npm run build
```

---

## 주의사항

본 프로젝트는 Google의 공식 API가 아닌 비공식 오픈소스 라이브러리 [`notebooklm-py`](https://github.com/teng-lin/notebooklm-py)를 기반으로 동작합니다. Google NotebookLM 내부 사양 변경 시 업로드 또는 오디오 생성 기능이 일시적으로 영향을 받을 수 있으며, 개인 계정 허용량 범위 내에서 사용하는 것을 권장합니다.

## 라이선스

MIT © 2026 [Soohwan Lee](LICENSE)
