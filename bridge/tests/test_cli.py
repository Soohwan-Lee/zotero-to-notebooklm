import json
from pathlib import Path

from zotero_notebooklm_bridge import __version__
from zotero_notebooklm_bridge.cli import build_parser, main
from zotero_notebooklm_bridge.events import BridgeError, ErrorCode


def test_cli_parser_upload_defaults():
    parser = build_parser()
    args = parser.parse_args(
        ["upload", "--pdf", "/tmp/a.pdf", "--title", "Sample Paper", "--podcast"]
    )
    assert args.command == "upload"
    assert args.pdfs == ["/tmp/a.pdf"]
    assert args.title == "Sample Paper"
    assert args.podcast is True
    assert args.language == "ko"
    assert args.length == "long"
    assert args.format == "deep-dive"


def test_cli_health_emits_ndjson(capsys, tmp_path: Path, monkeypatch):
    monkeypatch.setattr(
        "zotero_notebooklm_bridge.auth.is_playwright_chromium_installed",
        lambda: True,
    )
    exit_code = main(["health", "--storage", str(tmp_path / "none.json")])
    assert exit_code == 0
    out = capsys.readouterr().out.strip()
    payload = json.loads(out)
    assert payload["event"] == "health"
    assert payload["version"] == __version__
    assert payload["authenticated"] is False
    assert payload["playwright_installed"] is True


def test_cli_list_notebooks_emits_ndjson(capsys, monkeypatch):
    async def fake_list(_storage):
        return [{"id": "nb-1", "title": "My NB", "url": "https://notebooklm.google.com/notebook/nb-1"}]

    monkeypatch.setattr("zotero_notebooklm_bridge.cli.list_notebooks", fake_list)
    exit_code = main(["list-notebooks"])
    assert exit_code == 0
    payload = json.loads(capsys.readouterr().out.strip())
    assert payload["event"] == "notebooks"
    assert payload["notebooks"][0]["id"] == "nb-1"


def test_cli_bridge_error_returns_nonzero_and_json_error(capsys, monkeypatch):
    async def fail_upload(**kwargs):
        raise BridgeError(ErrorCode.AUTH_REQUIRED, "Please log in first")

    monkeypatch.setattr("zotero_notebooklm_bridge.cli.upload_and_podcast", fail_upload)
    exit_code = main(["upload", "--pdf", "/tmp/a.pdf", "--title", "Paper"])
    assert exit_code == 1
    payload = json.loads(capsys.readouterr().out.strip())
    assert payload == {
        "event": "error",
        "code": "AUTH_REQUIRED",
        "message": "Please log in first",
    }
