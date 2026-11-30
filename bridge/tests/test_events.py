import io
import json

from zotero_notebooklm_bridge.events import ErrorCode, emit, emit_error, format_event


def test_format_event_preserves_korean_utf8():
    line = format_event("start", title="한국어 논문 요약 테스트", total_files=2)
    parsed = json.loads(line)
    assert parsed == {
        "event": "start",
        "title": "한국어 논문 요약 테스트",
        "total_files": 2,
    }
    assert "한국어 논문 요약 테스트" in line


def test_emit_writes_single_ndjson_line_and_flushes():
    buf = io.StringIO()
    record = emit("notebook_ready", stream=buf, notebook_id="nb-123", created=True)
    raw = buf.getvalue()
    assert raw.endswith("\n")
    assert len(raw.splitlines()) == 1
    assert json.loads(raw) == record


def test_emit_error_standard_envelope():
    buf = io.StringIO()
    emit_error(ErrorCode.AUTH_REQUIRED, "Sign in required", stream=buf)
    parsed = json.loads(buf.getvalue().strip())
    assert parsed == {
        "event": "error",
        "code": "AUTH_REQUIRED",
        "message": "Sign in required",
    }
