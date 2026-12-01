<div align="center">

<img src="docs/assets/banner.svg" alt="Zotero to NotebookLM" width="100%">

# Zotero to NotebookLM

**Zotero에서 논문 우클릭 한 번 → Google NotebookLM에 업로드. 올린 논문엔 파란 태그가 붙습니다.**

[English](README.md) · [한국어](README.ko.md)

[![CI](https://github.com/Soohwan-Lee/zotero-to-notebooklm/actions/workflows/ci.yml/badge.svg)](https://github.com/Soohwan-Lee/zotero-to-notebooklm/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Soohwan-Lee/zotero-to-notebooklm?color=2EA8E5&label=download)](https://github.com/Soohwan-Lee/zotero-to-notebooklm/releases/latest)
[![Zotero 7+](https://img.shields.io/badge/Zotero-7%2B-CC2936?logo=zotero&logoColor=white)](https://www.zotero.org/)
[![NotebookLM](https://img.shields.io/badge/Google-NotebookLM-4285F4?logo=google&logoColor=white)](https://notebooklm.google.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2EA8E5.svg)](LICENSE)

</div>

---

## 기능

| | |
| --- | --- |
| **원클릭 업로드** | 우클릭 → **NotebookLM에 업로드**. `제목 (저자, 연도)` 이름의 노트북이 만들어지고 PDF가 올라갑니다. |
| **파란색 완료 태그** | 업로드된 논문에 `NotebookLM` 태그가 Zotero 파란색(`#2EA8E5`)으로 붙어서, 목록에서 파란 점으로 바로 구분됩니다. |
| **노트북 링크** | 논문 아래에 `NotebookLM: …` 링크가 첨부되어 언제든 노트북으로 이동할 수 있습니다. |
| **팟캐스트 (선택)** | **NotebookLM ▸ 업로드 + 팟캐스트 생성**을 누르면 오디오 개요까지 생성합니다 (언어·길이·형식 설정 가능). |
| **여러 편 한 번에** | 논문 여러 개를 선택하면 차례로 업로드하며 진행 상황을 보여줍니다. |

---

## 시작하기 (최초 1회, 약 5분)

### 1단계 — Zotero 플러그인 설치

1. [최신 릴리스](https://github.com/Soohwan-Lee/zotero-to-notebooklm/releases/latest)에서 **`zotero-to-notebooklm.xpi`** 를 내려받습니다.
2. Zotero에서 **도구 → 플러그인** → 톱니바퀴 → **파일에서 플러그인 설치…** → `.xpi` 선택.

### 2단계 — 도우미 프로그램(브릿지) 설치

NotebookLM은 공식 API가 없어서, 내 컴퓨터의 작은 도우미 프로그램이 업로드를 대신합니다. 터미널에서 한 번만 실행하세요 (macOS / Linux):

```bash
git clone https://github.com/Soohwan-Lee/zotero-to-notebooklm.git
cd zotero-to-notebooklm
bash scripts/setup-bridge.sh
```

`~/.local/bin/zotero-notebooklm-bridge` 와 로그인용 브라우저가 설치되며, 플러그인이 자동으로 찾아 씁니다.

### 3단계 — Google 로그인 (최초 1회)

1. Zotero → **설정 → NotebookLM** → **계정 연결 (로그인)** 클릭.
2. NotebookLM 브라우저 창이 열리면 **평소처럼 Google 계정으로 로그인**합니다.
3. NotebookLM 화면이 다 뜨면 창이 자동으로 닫힙니다. 끝! 상태가 *연결됨* 으로 바뀝니다.

> 플러그인은 비밀번호를 절대 보지 않습니다. 로그인 세션(쿠키)만 내 컴퓨터 `~/.notebooklm/` 에 저장되며, **연결 해제** 버튼으로 언제든 지울 수 있습니다.
> 터미널에서 `zotero-notebooklm-bridge login` 으로 로그인해도 됩니다.

---

## 사용법

```text
논문 우클릭
├── NotebookLM에 업로드                 ← 한 번 클릭
└── NotebookLM ▸
    ├── 업로드 + 팟캐스트 생성
    ├── 연결된 노트북 브라우저에서 열기
    └── NotebookLM 설정…
```

> Zotero 7에서는 업로드 메뉴 두 개만 우클릭 메뉴에 바로 표시됩니다 (서브메뉴 없음).

진행 상황은 Zotero 오른쪽 아래에 표시되고, 끝나면 논문 옆에 파란 점이 생깁니다.

---

## 설정

모두 **Zotero 설정 → NotebookLM** 에 있고, 기본값 그대로 써도 됩니다.

| 항목 | 기본값 | |
| --- | --- | --- |
| 업로드 대상 | 논문마다 새 노트북 | 기존 노트북 하나에 모아 올리기도 가능 |
| 노트북 링크 첨부 | 켜짐 | 논문 아래에 `NotebookLM: …` 링크 추가 |
| 태그 이름 / 색상 | `NotebookLM` / 파란색 `#2EA8E5` | 색상 지정은 끌 수 있음 |
| 팟캐스트 언어 / 길이 / 형식 | 한국어 / 길게 / 심층 토론 | 영어·일본어 등으로 변경 가능. 팟캐스트 메뉴에서만 사용 |
| 완료까지 대기 후 오디오 첨부 | 꺼짐 | 팟캐스트가 완성되면 오디오 파일을 Zotero에 저장 |
| 브릿지 경로 | 자동 탐지 | 특이한 위치에 설치했을 때만 입력 |

---

## 문제 해결

<details>
<summary><b>zotero-notebooklm-bridge executable was not found</b></summary>

`bash scripts/setup-bridge.sh` 를 다시 실행하거나, `which zotero-notebooklm-bridge` 결과를 **설정 → NotebookLM → 브릿지 경로** 에 붙여 넣으세요.
</details>

<details>
<summary><b>로그인 필요" / 세션 만료</b></summary>

설정 → NotebookLM → **계정 연결** 을 다시 누르세요. 기본 브라우저가 잘 안 되면 브라우저 목록에서 **Google Chrome** 을 고른 뒤 연결하세요.
</details>

<details>
<summary><b>파란 점이 안 보여요</b></summary>

Zotero는 라이브러리당 색상 태그 개수에 제한이 있습니다. 한도에 도달하면 태그는 붙지만 색은 지정되지 않으니, 안 쓰는 색상 태그를 하나 해제한 뒤 왼쪽 아래 태그 선택기에서 `NotebookLM` 에 파란색을 지정하세요.
</details>

<details>
<summary><b>PDF를 찾을 수 없음</b></summary>

논문에 PDF 파일이 로컬로 저장되어 있어야 합니다(링크만 있으면 안 됨). 먼저 Zotero의 **사용 가능한 PDF 찾기** 를 실행하세요.
</details>

---

## 개발

```bash
npm --prefix plugin install
npm test            # bridge (pytest) + plugin (vitest)
npm run typecheck
npm run build       # → dist/zotero-to-notebooklm.xpi
```

`plugin/manifest.json` 과 `updates.json` 의 버전을 올린 뒤 `v*` 태그를 push하면 CI가 빌드한 `.xpi` 를 GitHub Release에 자동으로 첨부합니다. 통신 프로토콜은 [docs/PLAN.md](docs/PLAN.md) 참고.

---

## 고지

Google이 NotebookLM 공개 API를 제공하지 않아 비공식 라이브러리 [`notebooklm-py`](https://github.com/teng-lin/notebooklm-py)를 사용합니다. Google 측 변경으로 일시적으로 동작하지 않을 수 있습니다. 이 프로젝트는 Google 및 Zotero와 무관하며, Zotero와 NotebookLM의 이름과 로고는 각 소유자의 상표이며, 이 플러그인이 연결하는 서비스를 표시하기 위해서만 사용합니다.

MIT © 2026 Soohwan Lee
