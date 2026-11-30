import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from notebooklm.exceptions import AuthError

from zotero_notebooklm_bridge.auth import (
    check_auth_status,
    has_valid_storage_file,
    logout,
    run_interactive_login,
)
from zotero_notebooklm_bridge.events import BridgeError, ErrorCode


def test_has_valid_storage_file(tmp_path: Path):
    storage = tmp_path / "storage_state.json"
    assert has_valid_storage_file(storage) is False

    storage.write_text("{invalid json", encoding="utf-8")
    assert has_valid_storage_file(storage) is False

    storage.write_text(json.dumps({"cookies": []}), encoding="utf-8")
    assert has_valid_storage_file(storage) is False

    storage.write_text(json.dumps({"cookies": [{"name": "SID", "value": "123"}]}), encoding="utf-8")
    assert has_valid_storage_file(storage) is True


async def test_check_auth_status_unauthenticated(tmp_path: Path, monkeypatch):
    storage = tmp_path / "missing.json"
    monkeypatch.setattr(
        "zotero_notebooklm_bridge.auth.is_playwright_chromium_installed",
        lambda: True,
    )
    status = await check_auth_status(storage_path=storage, verify=True)
    assert status["authenticated"] is False
    assert status["verified"] is False
    assert status["playwright_installed"] is True
    assert status["storage_path"] == str(storage)


async def test_check_auth_status_verify_live_and_expired(tmp_path: Path, monkeypatch):
    storage = tmp_path / "storage_state.json"
    storage.write_text(json.dumps({"cookies": [{"name": "SID"}]}), encoding="utf-8")
    monkeypatch.setattr(
        "zotero_notebooklm_bridge.auth.is_playwright_chromium_installed",
        lambda: True,
    )
    monkeypatch.setattr(
        "zotero_notebooklm_bridge.auth.read_account_email",
        lambda _p: "researcher@example.com",
    )

    class ValidClient:
        class _Notebooks:
            async def list(self):
                return []

        notebooks = _Notebooks()

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

    status_ok = await check_auth_status(
        storage_path=storage,
        verify=True,
        client_factory=lambda _p: ValidClient(),
    )
    assert status_ok["authenticated"] is True
    assert status_ok["verified"] is True
    assert status_ok["account_email"] == "researcher@example.com"

    class ExpiredClient:
        class _Notebooks:
            async def list(self):
                raise AuthError("expired session")

        notebooks = _Notebooks()

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

    status_bad = await check_auth_status(
        storage_path=storage,
        verify=True,
        client_factory=lambda _p: ExpiredClient(),
    )
    assert status_bad["authenticated"] is False
    assert status_bad["verified"] is False


def test_run_interactive_login_missing_playwright(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(
        "zotero_notebooklm_bridge.auth.is_playwright_chromium_installed",
        lambda: False,
    )
    events: list[tuple[str, dict]] = []
    with pytest.raises(BridgeError) as exc_info:
        run_interactive_login(
            storage_path=tmp_path / "storage.json",
            browser="chromium",
            emit_fn=lambda ev, **kw: events.append((ev, kw)),
        )
    assert exc_info.value.code == ErrorCode.PLAYWRIGHT_MISSING
    assert events[0][0] == "login_started"


def test_run_interactive_login_success_and_logout(tmp_path: Path, monkeypatch):
    storage = tmp_path / "storage_state.json"
    monkeypatch.setattr(
        "zotero_notebooklm_bridge.auth.is_playwright_chromium_installed",
        lambda: True,
    )
    monkeypatch.setattr(
        "zotero_notebooklm_bridge.auth.read_account_email",
        lambda _p: "user@gmail.com",
    )

    def fake_run(cmd, **kwargs):
        assert "-m" in cmd and "notebooklm" in cmd and "login" in cmd
        storage.write_text(json.dumps({"cookies": [{"name": "SID"}]}), encoding="utf-8")
        return SimpleNamespace(returncode=0, stdout="", stderr="")

    monkeypatch.setattr("zotero_notebooklm_bridge.auth.subprocess.run", fake_run)

    events: list[tuple[str, dict]] = []
    res = run_interactive_login(
        storage_path=storage,
        emit_fn=lambda ev, **kw: events.append((ev, kw)),
    )
    assert res["authenticated"] is True
    assert res["account_email"] == "user@gmail.com"
    assert [ev for ev, _ in events] == ["login_started", "login_succeeded"]

    out = logout(storage_path=storage, emit_fn=lambda ev, **kw: events.append((ev, kw)))
    assert out["removed"] is True
    assert not storage.exists()
    assert events[-1][0] == "logout_succeeded"


async def test_is_playwright_chromium_installed_offloads_when_loop_running(monkeypatch):
    import threading
    from zotero_notebooklm_bridge import auth as auth_mod

    caller_thread = threading.current_thread()
    probe_threads: list[threading.Thread] = []

    def fake_probe() -> bool:
        probe_threads.append(threading.current_thread())
        return True

    monkeypatch.setattr(auth_mod, "_probe_playwright_chromium_sync", fake_probe)
    assert auth_mod.is_playwright_chromium_installed() is True
    assert len(probe_threads) == 1
    assert probe_threads[0] is not caller_thread
