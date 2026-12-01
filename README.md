<div align="center">

<img src="docs/assets/banner.svg" alt="Zotero to NotebookLM" width="100%">

# Zotero to NotebookLM

**Right-click a paper in Zotero → it lands in Google NotebookLM. Uploaded papers get a blue tag.**

[English](README.md) · [한국어](README.ko.md)

[![CI](https://github.com/Soohwan-Lee/zotero-to-notebooklm/actions/workflows/ci.yml/badge.svg)](https://github.com/Soohwan-Lee/zotero-to-notebooklm/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Soohwan-Lee/zotero-to-notebooklm?color=2EA8E5&label=download)](https://github.com/Soohwan-Lee/zotero-to-notebooklm/releases/latest)
[![Zotero 7+](https://img.shields.io/badge/Zotero-7%2B-CC2936?logo=zotero&logoColor=white)](https://www.zotero.org/)
[![NotebookLM](https://img.shields.io/badge/Google-NotebookLM-4285F4?logo=google&logoColor=white)](https://notebooklm.google.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2EA8E5.svg)](LICENSE)

</div>

---

## What it does

| | |
| --- | --- |
| **One-click upload** | Right-click → **Upload to NotebookLM**. A notebook named `Title (Author, Year)` is created and the PDF is uploaded. |
| **Blue "uploaded" tag** | The paper gets a `NotebookLM` tag colored Zotero blue (`#2EA8E5`), so a blue dot shows next to every paper you've sent. |
| **Notebook link** | A clickable `NotebookLM: …` link is attached under the paper so you can jump back to the notebook. |
| **Optional podcast** | **NotebookLM ▸ Upload + Generate Podcast** also starts an Audio Overview (language, length and style are configurable). |
| **Batch** | Select several papers at once — each is uploaded in turn with live progress. |

---

## Get started (5 minutes, once)

### Step 1 — Install the Zotero plugin

1. Download **`zotero-to-notebooklm.xpi`** from the [latest release](https://github.com/Soohwan-Lee/zotero-to-notebooklm/releases/latest).
2. In Zotero: **Tools → Plugins** → gear icon → **Install Plugin From File…** → pick the `.xpi`.

### Step 2 — Install the helper (bridge)

NotebookLM has no public API, so a small local helper does the uploading. Run this once in a terminal (macOS / Linux):

```bash
git clone https://github.com/Soohwan-Lee/zotero-to-notebooklm.git
cd zotero-to-notebooklm
bash scripts/setup-bridge.sh
```

It installs `zotero-notebooklm-bridge` to `~/.local/bin` and the browser used for sign-in. The plugin finds it automatically.

### Step 3 — Sign in to Google (one time)

1. Zotero → **Settings → NotebookLM** → **Connect Account**.
2. A browser window opens on NotebookLM. **Sign in with your Google account as usual.**
3. When NotebookLM finishes loading, the window closes by itself. Done — the status shows *Connected*.

> Your password is never seen by the plugin. Only the browser session cookie is stored locally in `~/.notebooklm/`. Use **Disconnect** to remove it.
> Sign-in from a terminal works too: `zotero-notebooklm-bridge login`.

---

## Daily use

```text
Right-click paper(s)
├── Upload to NotebookLM                  ← one click
└── NotebookLM ▸
    ├── Upload + Generate Podcast
    ├── Open Linked Notebook in Browser
    └── NotebookLM Settings…
```

> On Zotero 7 the two upload items appear directly in the right-click menu (no submenu).

Progress appears in the bottom-right of Zotero. When it's done, the paper shows a blue dot.

---

## Settings

Everything is under **Zotero Settings → NotebookLM**. The defaults work out of the box.

| Setting | Default | |
| --- | --- | --- |
| Upload target | New notebook per paper | Or collect everything in one existing notebook |
| Attach notebook link | On | Adds the `NotebookLM: …` link under the paper |
| Tag name / color | `NotebookLM` / blue `#2EA8E5` | Color can be turned off |
| Podcast language / length / style | Korean / Long / Deep Dive | Change the language here (English, Japanese, …). Used only by the podcast menu item |
| Wait & attach audio | Off | Waits for the podcast and saves the audio file into Zotero |
| Bridge path | auto-detect | Set only if the helper is somewhere unusual |

---

## Troubleshooting

<details>
<summary><b>zotero-notebooklm-bridge executable was not found</b></summary>

Run `bash scripts/setup-bridge.sh` again, or paste the output of `which zotero-notebooklm-bridge` into **Settings → NotebookLM → Bridge path**.
</details>

<details>
<summary><b>Sign in required” / session expired</b></summary>

Settings → NotebookLM → **Connect Account** again. If the bundled browser misbehaves, pick **Google Chrome** in the browser dropdown first.
</details>

<details>
<summary><b>No blue dot appeared</b></summary>

Zotero allows a limited number of colored tags per library. If the limit is reached the tag is still added but not colored — free a color slot, then assign blue to `NotebookLM` in the tag selector (bottom-left).
</details>

<details>
<summary><b>No PDF found</b></summary>

The paper needs a PDF stored locally (not just a link). Use Zotero's **Find Available PDF** first.
</details>

---

## Development

```bash
npm --prefix plugin install
npm test            # bridge (pytest) + plugin (vitest)
npm run typecheck
npm run build       # → dist/zotero-to-notebooklm.xpi
```

```mermaid
flowchart LR
  Z["Zotero plugin (TS)"] -- "subprocess · NDJSON" --> B["zotero-notebooklm-bridge (Python)"]
  B -- "notebooklm-py" --> N["Google NotebookLM"]
  Z --> T["Blue tag + notebook link"]
```

Releases: bump the version in `plugin/manifest.json` and `updates.json`, then push a `v*` tag — CI attaches the built `.xpi` to a GitHub Release. Protocol details: [docs/PLAN.md](docs/PLAN.md).

---

## Disclaimer

Uses the unofficial [`notebooklm-py`](https://github.com/teng-lin/notebooklm-py) library because Google offers no public NotebookLM API; changes on Google's side may break uploads temporarily. Not affiliated with or endorsed by Google or the Zotero project — Zotero and NotebookLM names and logos are trademarks of their respective owners and are used here only to identify the services this plugin connects.

MIT © 2026 Soohwan Lee
