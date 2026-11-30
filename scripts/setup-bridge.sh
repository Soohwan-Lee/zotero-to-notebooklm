#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BRIDGE_DIR="$REPO_ROOT/bridge"
LOCAL_BIN="${HOME}/.local/bin"
BRIDGE_BIN="${LOCAL_BIN}/zotero-notebooklm-bridge"

echo "==> Installing zotero-notebooklm-bridge from: $BRIDGE_DIR"

if command -v uv >/dev/null 2>&1; then
  uv tool install --editable "$BRIDGE_DIR" --force

  TOOL_DIR="$(uv tool dir)"
  TOOL_PYTHON="${TOOL_DIR}/zotero-notebooklm-bridge/bin/python"
  if [[ ! -x "$TOOL_PYTHON" ]]; then
    # Fallback lookup via shebang of installed entrypoint
    if [[ -f "$BRIDGE_BIN" ]]; then
      SHEBANG_PY="$(head -n 1 "$BRIDGE_BIN" | sed 's/^#!//')"
      if [[ -x "$SHEBANG_PY" ]]; then
        TOOL_PYTHON="$SHEBANG_PY"
      fi
    fi
  fi

  if [[ -x "${TOOL_PYTHON:-}" ]]; then
    echo "==> Installing Playwright Chromium browser..."
    "$TOOL_PYTHON" -m playwright install chromium
  else
    echo "Warning: Could not locate tool Python interpreter to install Chromium." >&2
    echo "Run: playwright install chromium" >&2
  fi
else
  if ! command -v python3 >/dev/null 2>&1; then
    echo "Error: Neither 'uv' nor 'python3' was found on PATH." >&2
    exit 1
  fi

  VENV_DIR="${HOME}/.local/share/zotero-notebooklm-bridge/venv"
  mkdir -p "$LOCAL_BIN" "$(dirname "$VENV_DIR")"
  python3 -m venv "$VENV_DIR"
  "${VENV_DIR}/bin/pip" install --upgrade pip
  "${VENV_DIR}/bin/pip" install -e "$BRIDGE_DIR"
  "${VENV_DIR}/bin/python" -m playwright install chromium
  ln -sf "${VENV_DIR}/bin/zotero-notebooklm-bridge" "$BRIDGE_BIN"
fi

echo "==> Verifying bridge health..."
"$BRIDGE_BIN" health

echo ""
echo "Setup complete!"
echo "  Bridge executable : $BRIDGE_BIN"
echo "  Next step (option 1): Open Zotero Settings -> NotebookLM -> Connect Account"
echo "  Next step (option 2): Run '$BRIDGE_BIN login' in this terminal"
