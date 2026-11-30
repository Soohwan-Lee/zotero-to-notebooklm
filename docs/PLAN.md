# Technical Architecture & Implementation Plan

## 1. Problem & Design Constraints

1. **No Public Google NotebookLM API**: NotebookLM does not expose a REST API or OAuth app flow. Google sign-in also rejects embedded browser frames inside Electron/Gecko (including Zotero's built-in pane).
2. **Solution — Two-Part Architecture**:
   - **Zotero Add-on (`plugin/`)**: Native Zotero 7–10 bootstrapped TypeScript add-on packaged as `dist/zotero-to-notebooklm.xpi`. Handles context menus, preferences UI, progress window, Zotero item/attachment resolution, blue tag marking (`#2EA8E5`), and subprocess invocation via Gecko `Subprocess.sys.mjs`.
   - **Python Companion Bridge (`bridge/`)**: Lightweight CLI (`zotero-notebooklm-bridge`) powered by `notebooklm-py[browser]`. Manages one-time Playwright Chromium Google login (`storage_state.json` under `~/.notebooklm/`) and executes PDF upload + Audio Overview generation while streaming real-time **NDJSON** progress events to `stdout`.

```mermaid
flowchart LR
  U["Zotero User\nRight-click Paper(s)"] --> M["Zotero Plugin\nMenu & Workflow (TS)"]
  M -- "Subprocess.sys.mjs\nNDJSON stdout" --> B["zotero-notebooklm-bridge\nPython CLI"]
  B -- "notebooklm-py\nAsync RPC" --> N["Google NotebookLM\nUpload PDF + Korean Long Audio"]
  B -- "1-time login" --> P["Playwright Chromium\n~/.notebooklm/storage_state.json"]
  N -- "notebook_id / url / task_id" --> M
  M --> T["Zotero Tags.setColor\n#2EA8E5 Blue Indicator"]
  M --> L["Linked URL Attachment\n(+ optional audio file)"]
```

## 2. NDJSON Streaming Protocol (`bridge` -> `plugin`)

Every line emitted by `zotero-notebooklm-bridge` to `stdout` is a single UTF-8 JSON object (`ensure_ascii=False`) flushed immediately:

| Event | Fields | Description |
| --- | --- | --- |
| `health` | `version`, `python_version`, `playwright_installed`, `authenticated`, `storage_path`, `verified` | Bridge & auth health status |
| `login_started` | `storage_path` | Interactive Chromium sign-in opened |
| `login_succeeded` | `authenticated`, `storage_path` | Google session persisted |
| `logout_succeeded` | `authenticated`, `storage_path` | Local session removed |
| `notebooks` | `notebooks: [{id, title, url}]` | Existing notebooks list |
| `start` | `title`, `total_files`, `podcast` | Upload job started |
| `notebook_ready` | `notebook_id`, `notebook_url`, `title`, `created` | Target notebook created or selected |
| `source_uploading` | `index`, `total`, `path`, `filename` | Uploading PDF `index` of `total` |
| `source_uploaded` | `index`, `total`, `path`, `filename`, `source_id` | PDF uploaded & indexed |
| `audio_generating` | `notebook_id`, `language`, `length`, `format` | Requesting Audio Overview |
| `audio_started` | `notebook_id`, `task_id`, `language`, `length`, `format` | Podcast generation queued |
| `audio_completed` | `notebook_id`, `task_id`, `audio_path` | Downloaded audio file path |
| `warning` | `code`, `message` | Non-fatal fallback notice (e.g., length fallback) |
| `done` | `notebook_id`, `notebook_url`, `title`, `uploaded_sources`, `audio_requested`, `audio_task_id`, `audio_path` | Final summary |
| `error` | `code`, `message` | Standardized error (`AUTH_REQUIRED`, `PLAYWRIGHT_MISSING`, `FILE_NOT_FOUND`, `UPLOAD_FAILED`, `AUDIO_FAILED`, `BRIDGE_ERROR`) |

## 3. Zotero Integration Details (Zotero 7–10)

- **Manifest compatibility**: `strict_min_version: "7.0"`, `strict_max_version: "11.*"` (verified against Zotero `10.0.8`).
- **Context Menu**: Registered via `Zotero.MenuManager.registerMenu` on `main/library/item` (with XUL fallback for legacy Zotero 7 builds without `MenuManager`).
- **Blue Tag Indicator**:
  - Adds tag (default `NotebookLM`) to parent item and persists via `item.saveTx()`.
  - Checks `Zotero.Tags.getColor(libraryID, tagName)` and verifies `Zotero.Tags.getColors(libraryID).size < (Zotero.Tags.MAX_COLORED_TAGS ?? 9)` before calling `Zotero.Tags.setColor(libraryID, tagName, "#2EA8E5")`.
  - Injects lightweight CSS targeting Zotero's tag color swatches so the blue tag indicator renders as a clean circular dot (`border-radius: 50%`) in the item list.
- **macOS GUI `PATH` Isolation**: Probes `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin` and augments `PATH` via `environmentAppend` so Zotero launched from Finder always locates `zotero-notebooklm-bridge` and `uv`.

## 4. Milestones

1. Project Scaffold, License, `.gitignore`, and Architecture Plan
2. Python Companion Bridge (`bridge/`) powered by `notebooklm-py` + pytest suite
3. Zotero Plugin Core, Subprocess Bridge Client, Tagging & Workflow + vitest suite
4. Zotero UI: Context Menus, Native Preferences Pane & `en-US`/`ko-KR` Fluent Localization
5. Local Setup Script (`scripts/setup-bridge.sh`) & GitHub Actions CI
6. Professional Documentation (`README.md` & `README.ko.md`)
7. Full-Stack Verification & Clean Handoff
