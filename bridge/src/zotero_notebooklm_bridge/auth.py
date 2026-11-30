"""Authentication, Playwright browser preflight, and session status helpers."""

from __future__ import annotations

import asyncio
import concurrent.futures
import json
import os
import platform
import subprocess
import sys
from pathlib import Path
from typing import Any, Callable

from notebooklm import NotebookLMClient, auth as nlm_auth, paths as nlm_paths
from notebooklm.exceptions import AuthError, NotebookLMError

from . import __version__
from .events import BridgeError, ErrorCode, emit


def resolve_storage_path(storage_path: str | Path | None = None) -> Path:
    """Return the storage_state.json path used by notebooklm-py."""
    if storage_path is not None:
        return Path(storage_path).expanduser()
    return nlm_paths.get_storage_path()


def has_valid_storage_file(storage_path: Path) -> bool:
    """Return True when storage_state.json exists and contains session cookies."""
    if not storage_path.is_file():
        return False
    try:
        data = json.loads(storage_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return isinstance(data, dict) and bool(data.get("cookies"))


def _probe_playwright_chromium_sync() -> bool:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        exe = pw.chromium.executable_path
        return bool(exe and os.path.exists(exe))


def is_playwright_chromium_installed() -> bool:
    """Return True if Playwright's Chromium binary is installed on disk."""
    try:
        try:
            asyncio.get_running_loop()
            in_loop = True
        except RuntimeError:
            in_loop = False

        if in_loop:
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                return pool.submit(_probe_playwright_chromium_sync).result(timeout=15)
        return _probe_playwright_chromium_sync()
    except Exception:
        return False


def read_account_email(storage_path: Path) -> str | None:
    """Best-effort lookup of the signed-in Google account email."""
    if not storage_path.is_file():
        return None
    try:
        meta = nlm_auth.read_account_metadata(storage_path)
        if isinstance(meta, dict):
            email = meta.get("email")
            return str(email) if email else None
    except Exception:
        return None
    return None


async def check_auth_status(
    storage_path: str | Path | None = None,
    *,
    verify: bool = False,
    client_factory: Callable[[Path], Any] | None = None,
) -> dict[str, Any]:
    """Inspect bridge environment, Playwright readiness, and NotebookLM session state."""
    resolved = resolve_storage_path(storage_path)
    has_file = has_valid_storage_file(resolved)
    authenticated = has_file
    verified = False

    if verify:
        if not has_file:
            authenticated = False
        else:
            factory = client_factory or (
                lambda p: NotebookLMClient.from_storage(path=str(p))
            )
            try:
                async with factory(resolved) as client:
                    await client.notebooks.list()
                authenticated = True
                verified = True
            except (AuthError, FileNotFoundError, NotebookLMError):
                authenticated = False
                verified = False

    return {
        "version": __version__,
        "python_version": platform.python_version(),
        "playwright_installed": is_playwright_chromium_installed(),
        "authenticated": authenticated,
        "verified": verified,
        "account_email": read_account_email(resolved) if authenticated else None,
        "storage_path": str(resolved),
    }


def run_interactive_login(
    storage_path: str | Path | None = None,
    *,
    browser: str = "chromium",
    fresh: bool = False,
    timeout_seconds: int = 300,
    emit_fn: Callable[..., Any] = emit,
) -> dict[str, Any]:
    """Launch Google NotebookLM browser sign-in and persist session state."""
    resolved = resolve_storage_path(storage_path)
    emit_fn("login_started", storage_path=str(resolved), browser=browser)

    if browser == "chromium" and not is_playwright_chromium_installed():
        raise BridgeError(
            ErrorCode.PLAYWRIGHT_MISSING,
            "Playwright Chromium browser is not installed. Run scripts/setup-bridge.sh "
            "or `playwright install chromium` first.",
        )

    cmd = [
        sys.executable,
        "-m",
        "notebooklm",
        "login",
        "--browser",
        browser,
        "--browser-timeout",
        str(timeout_seconds),
    ]
    if storage_path is not None:
        cmd.extend(["--storage", str(resolved)])
    if fresh:
        cmd.append("--fresh")

    proc = subprocess.run(
        cmd,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
    )
    if proc.stderr:
        sys.stderr.write(proc.stderr)
        sys.stderr.flush()

    if proc.returncode != 0 or not has_valid_storage_file(resolved):
        detail = (proc.stderr or proc.stdout or "").strip()
        suffix = f" ({detail.splitlines()[-1]})" if detail else ""
        raise BridgeError(
            ErrorCode.AUTH_REQUIRED,
            f"Google NotebookLM login did not complete{suffix}.",
        )

    result = {
        "authenticated": True,
        "storage_path": str(resolved),
        "account_email": read_account_email(resolved),
    }
    emit_fn("login_succeeded", **result)
    return result


def logout(
    storage_path: str | Path | None = None,
    *,
    emit_fn: Callable[..., Any] = emit,
) -> dict[str, Any]:
    """Remove persisted NotebookLM session state if present."""
    resolved = resolve_storage_path(storage_path)
    removed = False
    if resolved.exists():
        resolved.unlink()
        removed = True

    result = {
        "authenticated": False,
        "removed": removed,
        "storage_path": str(resolved),
    }
    emit_fn("logout_succeeded", **result)
    return result
