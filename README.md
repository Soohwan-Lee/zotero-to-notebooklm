<div align="center">

# Zotero to NotebookLM

**One-click Zotero 7–10 add-on to upload paper PDFs to Google NotebookLM, generate Korean Long Audio Overviews (podcasts), and mark completed papers with a blue circle tag.**

[English](README.md) · [한국어 (Korean)](README.ko.md)

[![CI](https://github.com/Soohwan-Lee/zotero-to-notebooklm/actions/workflows/ci.yml/badge.svg)](https://github.com/Soohwan-Lee/zotero-to-notebooklm/actions/workflows/ci.yml)
[![Zotero 7–10](https://img.shields.io/badge/Zotero-7.0%20--%2011.*-CC2936?logo=zotero&logoColor=white)](https://www.zotero.org/)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2EA8E5.svg)](LICENSE)

</div>

---

## Why This Exists

Reading dense research papers starts faster when you can listen to a thorough deep-dive podcast on your commute or walk. Google NotebookLM excels at turning academic PDFs into conversational **Audio Overviews** in Korean (`ko`) with extended length (`long`), yet moving papers from Zotero to NotebookLM normally requires repetitive manual steps: finding the PDF on disk, creating a notebook, uploading, waiting for indexing, choosing Korean + Long + Deep Dive, and remembering which papers in Zotero you already sent.

**Zotero to NotebookLM** automates the entire pipeline into a single right-click inside Zotero.

---

## Key Features

- **1-Click Upload + Korean Long Podcast**: Right-click any paper (or PDF attachment) in Zotero and select **NotebookLM → Upload & Generate Korean Long Podcast** (`ko`, `long`, `deep-dive`) with tailored academic steering instructions.
- **Native Account Connection in Zotero Settings**: Connect your Google NotebookLM account from **Zotero Settings → NotebookLM → Connect Account** (uses Playwright Chromium via `notebooklm-py` because Google rejects sign-in inside embedded Gecko/Electron frames).
- **Automatic Blue Circle Indicator (`#2EA8E5`)**: Automatically applies the `NotebookLM` tag and assigns Zotero's native blue tag color (`#2EA8E5`), displaying a clean blue circle dot next to uploaded papers in your Zotero items list (safely respecting Zotero's 9 colored-tag limit per library).
- **Clickable Notebook Links & Optional Audio Attachment**: Attaches a clickable `NotebookLM: <title>` link item under the Zotero entry (`Open Linked Notebook in Browser`), and optionally waits to import the finished podcast `.mp4` directly into Zotero.
- **Flexible Notebook Organization**: Create one clean notebook per paper (`Title (Author, Year)`), or route papers into a single shared notebook.
- **Bilingual UI (`en-US` / `ko-KR`)**: Full English and Korean localization across Zotero menus and preferences.

---

## Architecture

Because Google provides no official public API for NotebookLM, this project separates the Zotero desktop integration from a lightweight Python companion CLI powered by [`notebooklm-py`](https://github.com/teng-lin/notebooklm-py):

```mermaid
flowchart LR
  U["Zotero User\nRight-click Paper(s)"] --> M["Zotero Add-on (.xpi)\nMenus, Prefs & Workflow (TS)"]
  M -- "Subprocess.sys.mjs\nNDJSON stdout" --> B["zotero-notebooklm-bridge\nPython Companion CLI"]
  B -- "notebooklm-py\nAsync RPC" --> N["Google NotebookLM\nUpload PDF + Korean Long Audio"]
  B -- "One-time Google Login" --> P["Playwright Chromium\n~/.notebooklm/"]
  N -- "notebook_id / url / task_id" --> M
  M --> T["Zotero.Tags.setColor\n#2EA8E5 Blue Circle Tag"]
  M --> L["Linked URL Attachment\n(+ optional audio file)"]
```

See [docs/PLAN.md](docs/PLAN.md) for the full NDJSON streaming protocol specification.

---

## Prerequisites

- **Zotero 7, 8, 9, or 10** (`strict_min_version: 7.0`, `strict_max_version: 11.*`)
- **Python 3.10+** (with [`uv`](https://docs.astral.sh/uv/) recommended)
- **Node.js 20+** (only needed if building the `.xpi` from source)
- A **Google Account** with access to [NotebookLM](https://notebooklm.google.com/)

---

## Quickstart

### 1. Clone & Install the Companion Bridge

```bash
git clone https://github.com/Soohwan-Lee/zotero-to-notebooklm.git
cd zotero-to-notebooklm
bash scripts/setup-bridge.sh
```

This installs `zotero-notebooklm-bridge` to `~/.local/bin/zotero-notebooklm-bridge` and downloads Playwright's Chromium browser.

### 2. Build & Install the Zotero Add-on (`.xpi`)

```bash
npm --prefix plugin install
npm run build
```

This creates `dist/zotero-to-notebooklm.xpi`. To install it in Zotero:

1. Open **Zotero → Tools → Plugins** (or **Add-ons**).
2. Drag and drop `dist/zotero-to-notebooklm.xpi` onto the Plugins window (or click the gear icon → **Install Plugin From File...**).
3. Restart Zotero if prompted.

### 3. Connect Your Google NotebookLM Account

1. Open **Zotero → Settings → NotebookLM**.
2. Click **Connect Account** (a Chromium window opens to Google NotebookLM).
3. Sign in to your Google account. Once NotebookLM finishes loading, the browser closes automatically and saves your session locally (`~/.notebooklm/`).
   - *Tip:* If macOS bundled Chromium has issues on your machine, select **Google Chrome** in the Browser dropdown before clicking **Connect Account**, or run `zotero-notebooklm-bridge login --browser chrome` in your terminal.

---

## Daily Usage

1. Select one or more papers (or PDF attachments) in Zotero.
2. Right-click → **NotebookLM**:
   - **Upload & Generate Korean Long Podcast** — creates a notebook, uploads the PDF, starts a `ko` / `long` / `deep-dive` Audio Overview, attaches the clickable notebook URL, and marks the paper with the blue `NotebookLM` circle tag.
   - **Upload PDF to NotebookLM** — uploads the PDF without starting an Audio Overview.
   - **Open Linked Notebook in Browser** — opens the existing NotebookLM notebook attached to the selected paper.
   - **NotebookLM Settings…** — jumps straight to plugin preferences.
3. Watch live progress in Zotero's bottom-right progress toast. When finished, a **blue circle** appears next to the paper title in Zotero.

---

## Preferences Reference

All settings live under **Zotero Settings → NotebookLM** (`extensions.zotero-to-notebooklm.*`):

| Preference Key | Default | Description |
| --- | --- | --- |
| `notebookMode` | `per-paper` | `per-paper` (new notebook per paper) or `single` (reuse one notebook) |
| `defaultNotebookId` | `""` | Target notebook ID when `notebookMode` is `single` |
| `podcastLanguage` | `ko` | Spoken Audio Overview language (`ko`, `en`, `ja`, `zh_Hans`, `es`, `fr`, `de`) |
| `podcastLength` | `long` | Audio Overview length (`long`, `default`, `short`) |
| `podcastFormat` | `deep-dive` | Audio style (`deep-dive`, `brief`, `critique`, `debate`) |
| `podcastInstructions` | Korean deep-dive prompt | Custom steering instructions passed to NotebookLM |
| `waitAndAttachAudio` | `false` | Wait for audio generation to finish and import `.mp4` into Zotero |
| `tagName` | `NotebookLM` | Tag applied after upload |
| `tagColor` | `#2EA8E5` | Hex color for Zotero's native colored tag indicator |
| `tagColorEnabled` | `true` | Automatically assign the colored tag (blue circle indicator) |
| `attachNotebookLink` | `true` | Attach a clickable `NotebookLM` URL under the item |
| `openInBrowser` | `false` | Automatically open the notebook in your browser after upload |
| `bridgePath` | `""` | Optional explicit path to `zotero-notebooklm-bridge` (auto-detected if empty) |

---

## Companion CLI Usage

You can also run the bridge standalone from a terminal:

```bash
# Check environment, Playwright status, and Google session
zotero-notebooklm-bridge health --verify

# Sign in via browser (or switch account with --fresh)
zotero-notebooklm-bridge login --browser chromium

# List your NotebookLM notebooks as JSON
zotero-notebooklm-bridge list-notebooks

# Upload a PDF and generate a Korean Long Deep-Dive podcast
zotero-notebooklm-bridge upload \
  --pdf ./paper.pdf \
  --title "Attention Is All You Need (Vaswani, 2017)" \
  --podcast --language ko --length long --format deep-dive
```

---

## Troubleshooting

- **"zotero-notebooklm-bridge executable was not found"**: GUI apps on macOS do not inherit shell `PATH` variables. The plugin automatically probes `~/.local/bin`, `/opt/homebrew/bin`, and `/usr/local/bin`. Verify `~/.local/bin/zotero-notebooklm-bridge` exists by running `bash scripts/setup-bridge.sh`, or paste the full path from `which zotero-notebooklm-bridge` into **NotebookLM Settings → Bridge Path**.
- **Blue circle indicator did not appear**: Zotero allows at most **9** colored tags per library. If you already have 9 colored tags assigned in Zotero's tag pane, remove one unused color or click **Assign Color…** manually on the `NotebookLM` tag in the bottom-left Tag Selector.
- **`AUDIO_LENGTH_FALLBACK` warning**: Google occasionally limits `long` audio length on certain accounts or non-English locales. When `long` is rejected by the server, the bridge emits a warning and retries automatically with `default` length so your podcast is still generated.
- **Session expired (`AUTH_REQUIRED`)**: Open **Zotero Settings → NotebookLM** and click **Connect Account** again.

---

## Development & Testing

```bash
# Run Python companion bridge tests (pytest)
npm run test:bridge

# Run TypeScript typecheck & plugin unit tests (Vitest)
npm run typecheck
npm run test:plugin

# Build dist/zotero-to-notebooklm.xpi
npm run build
```

Project layout:

```text
zotero-to-notebooklm/
├── bridge/                  # Python companion CLI (notebooklm-py + NDJSON)
├── plugin/                  # Zotero 7-10 TypeScript add-on source & assets
│   ├── content/             # Icons, preferences XHTML, CSS
│   ├── locale/              # en-US & ko-KR Fluent translations
│   ├── scripts/build.mjs    # esbuild + .xpi packager
│   ├── src/                 # Add-on lifecycle, bridge client, tagging, workflow
│   └── tests/               # Vitest unit tests
├── scripts/setup-bridge.sh  # Idempotent local bridge & Playwright installer
└── docs/PLAN.md             # Architecture & NDJSON protocol spec
```

---

## Disclaimer

This plugin uses the unofficial community library [`notebooklm-py`](https://github.com/teng-lin/notebooklm-py), because Google does not currently provide a public NotebookLM API. Changes to NotebookLM's internal endpoints may temporarily affect uploads or audio generation. Use responsibly within your personal Google account limits.

## License

MIT © 2026 [Soohwan Lee](LICENSE)
