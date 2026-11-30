"""NDJSON streaming event helpers and standardized bridge error codes."""

from __future__ import annotations

import json
import sys
from typing import Any, TextIO


class ErrorCode:
    AUTH_REQUIRED = "AUTH_REQUIRED"
    PLAYWRIGHT_MISSING = "PLAYWRIGHT_MISSING"
    FILE_NOT_FOUND = "FILE_NOT_FOUND"
    UPLOAD_FAILED = "UPLOAD_FAILED"
    AUDIO_FAILED = "AUDIO_FAILED"
    BRIDGE_ERROR = "BRIDGE_ERROR"


class BridgeError(Exception):
    """Structured domain error emitted as an NDJSON error event."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def format_event(event: str, **payload: Any) -> str:
    """Serialize an event payload as a single UTF-8 JSON line."""
    record = {"event": event, **payload}
    return json.dumps(record, ensure_ascii=False)


def emit(event: str, *, stream: TextIO | None = None, **payload: Any) -> dict[str, Any]:
    """Emit a single NDJSON line and flush immediately."""
    target = stream if stream is not None else sys.stdout
    record = {"event": event, **payload}
    target.write(json.dumps(record, ensure_ascii=False) + "\n")
    target.flush()
    return record


def emit_error(
    code: str,
    message: str,
    *,
    stream: TextIO | None = None,
    **extra: Any,
) -> dict[str, Any]:
    """Emit a standardized NDJSON error event."""
    return emit("error", stream=stream, code=code, message=message, **extra)
