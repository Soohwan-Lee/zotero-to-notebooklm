"""Async NotebookLM client workflow for uploading PDFs and generating podcasts."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Callable

from notebooklm import AudioFormat, AudioLength, NotebookLMClient
from notebooklm.exceptions import (
    ArtifactError,
    AuthError,
    NotebookLMError,
    SourceAddError,
    SourceError,
)

from .auth import has_valid_storage_file, resolve_storage_path
from .events import BridgeError, ErrorCode, emit

AUDIO_FORMAT_MAP: dict[str, AudioFormat] = {
    "deep-dive": AudioFormat.DEEP_DIVE,
    "brief": AudioFormat.BRIEF,
    "critique": AudioFormat.CRITIQUE,
    "debate": AudioFormat.DEBATE,
}

AUDIO_LENGTH_MAP: dict[str, AudioLength] = {
    "short": AudioLength.SHORT,
    "default": AudioLength.DEFAULT,
    "long": AudioLength.LONG,
}


def notebook_url(notebook_id: str) -> str:
    """Build the canonical NotebookLM web URL for a notebook ID."""
    return f"https://notebooklm.google.com/notebook/{notebook_id}"


def sanitize_filename(name: str, max_length: int = 100) -> str:
    """Convert an arbitrary paper title into a safe cross-platform filename stem."""
    cleaned = re.sub(r'[\\/:*?"<>|\r\n\t]+', "_", name).strip(" ._")
    if not cleaned:
        return "notebooklm_podcast"
    return cleaned[:max_length].rstrip(" ._") or "notebooklm_podcast"


def _resolve_audio_format(value: str) -> AudioFormat:
    normalized = value.strip().lower()
    if normalized not in AUDIO_FORMAT_MAP:
        raise BridgeError(
            ErrorCode.BRIDGE_ERROR,
            f"Unsupported audio format '{value}'. Expected one of: {', '.join(AUDIO_FORMAT_MAP)}.",
        )
    return AUDIO_FORMAT_MAP[normalized]


def _resolve_audio_length(value: str) -> AudioLength:
    normalized = value.strip().lower()
    if normalized not in AUDIO_LENGTH_MAP:
        raise BridgeError(
            ErrorCode.BRIDGE_ERROR,
            f"Unsupported audio length '{value}'. Expected one of: {', '.join(AUDIO_LENGTH_MAP)}.",
        )
    return AUDIO_LENGTH_MAP[normalized]


def _default_client_factory(storage_path: Path) -> Callable[[], Any]:
    return lambda: NotebookLMClient.from_storage(path=str(storage_path))


def _require_storage(storage_path: Path, client_factory: Callable[[], Any] | None) -> Callable[[], Any]:
    if client_factory is not None:
        return client_factory
    if not has_valid_storage_file(storage_path):
        raise BridgeError(
            ErrorCode.AUTH_REQUIRED,
            "Not signed in to Google NotebookLM. Open Zotero Settings -> NotebookLM "
            "and click 'Connect NotebookLM Account'.",
        )
    return _default_client_factory(storage_path)


async def list_notebooks(
    storage_path: str | Path | None = None,
    *,
    client_factory: Callable[[], Any] | None = None,
) -> list[dict[str, str]]:
    """Fetch existing notebooks for the signed-in Google account."""
    resolved = resolve_storage_path(storage_path)
    factory = _require_storage(resolved, client_factory)
    try:
        async with factory() as client:
            notebooks = await client.notebooks.list()
    except (AuthError, FileNotFoundError) as exc:
        raise BridgeError(ErrorCode.AUTH_REQUIRED, str(exc)) from exc
    except NotebookLMError as exc:
        raise BridgeError(ErrorCode.BRIDGE_ERROR, str(exc)) from exc

    return [
        {
            "id": nb.id,
            "title": nb.title,
            "url": notebook_url(nb.id),
        }
        for nb in notebooks
    ]


async def upload_and_podcast(
    *,
    pdf_paths: list[str | Path],
    title: str,
    notebook_id: str | None = None,
    podcast: bool = True,
    language: str = "ko",
    length: str = "long",
    audio_format: str = "deep-dive",
    instructions: str | None = None,
    wait_for_audio: bool = False,
    download_dir: str | Path | None = None,
    source_wait_timeout: float = 180.0,
    audio_wait_timeout: float = 600.0,
    storage_path: str | Path | None = None,
    client_factory: Callable[[], Any] | None = None,
    emit_fn: Callable[..., Any] = emit,
) -> dict[str, Any]:
    """Upload one or more PDFs to NotebookLM and optionally trigger an Audio Overview."""
    if not pdf_paths:
        raise BridgeError(ErrorCode.FILE_NOT_FOUND, "At least one PDF path is required.")

    validated_paths: list[Path] = []
    for raw_path in pdf_paths:
        path = Path(raw_path).expanduser()
        if not path.is_file():
            raise BridgeError(ErrorCode.FILE_NOT_FOUND, f"PDF file not found: {path}")
        validated_paths.append(path)

    fmt_enum = _resolve_audio_format(audio_format) if podcast else None
    len_enum = _resolve_audio_length(length) if podcast else None

    resolved_storage = resolve_storage_path(storage_path)
    factory = _require_storage(resolved_storage, client_factory)

    clean_title = title.strip() or validated_paths[0].stem
    emit_fn(
        "start",
        title=clean_title,
        total_files=len(validated_paths),
        podcast=podcast,
    )

    try:
        async with factory() as client:
            if notebook_id:
                nb = await client.notebooks.get(notebook_id)
                created = False
                nb_title = getattr(nb, "title", None) or clean_title
                target_nb_id = getattr(nb, "id", None) or notebook_id
            else:
                nb = await client.notebooks.create(clean_title)
                created = True
                nb_title = getattr(nb, "title", None) or clean_title
                target_nb_id = nb.id

            target_url = notebook_url(target_nb_id)
            emit_fn(
                "notebook_ready",
                notebook_id=target_nb_id,
                notebook_url=target_url,
                title=nb_title,
                created=created,
            )

            uploaded_sources: list[dict[str, str]] = []
            total = len(validated_paths)
            for idx, pdf_path in enumerate(validated_paths, start=1):
                emit_fn(
                    "source_uploading",
                    index=idx,
                    total=total,
                    path=str(pdf_path),
                    filename=pdf_path.name,
                )
                try:
                    source = await client.sources.add_file(
                        target_nb_id,
                        pdf_path,
                        mime_type="application/pdf",
                        wait=True,
                        wait_timeout=source_wait_timeout,
                    )
                except (SourceAddError, SourceError, NotebookLMError) as exc:
                    raise BridgeError(
                        ErrorCode.UPLOAD_FAILED,
                        f"Failed to upload '{pdf_path.name}': {exc}",
                    ) from exc

                source_entry = {
                    "id": source.id,
                    "title": getattr(source, "title", None) or pdf_path.name,
                    "path": str(pdf_path),
                }
                uploaded_sources.append(source_entry)
                emit_fn(
                    "source_uploaded",
                    index=idx,
                    total=total,
                    path=str(pdf_path),
                    filename=pdf_path.name,
                    source_id=source.id,
                )

            audio_task_id: str | None = None
            downloaded_audio_path: str | None = None
            effective_length = length

            if podcast and fmt_enum is not None and len_enum is not None:
                source_ids = [item["id"] for item in uploaded_sources]
                emit_fn(
                    "audio_generating",
                    notebook_id=target_nb_id,
                    language=language,
                    length=effective_length,
                    format=audio_format,
                )
                try:
                    status = await client.artifacts.generate_audio(
                        target_nb_id,
                        source_ids=source_ids,
                        language=language,
                        instructions=instructions or None,
                        audio_format=fmt_enum,
                        audio_length=len_enum,
                    )
                except (ArtifactError, NotebookLMError) as exc:
                    if len_enum == AudioLength.LONG:
                        emit_fn(
                            "warning",
                            code="AUDIO_LENGTH_FALLBACK",
                            message=(
                                f"Long audio length was rejected for language '{language}' ({exc}); "
                                "retrying with default length."
                            ),
                        )
                        effective_length = "default"
                        try:
                            status = await client.artifacts.generate_audio(
                                target_nb_id,
                                source_ids=source_ids,
                                language=language,
                                instructions=instructions or None,
                                audio_format=fmt_enum,
                                audio_length=AudioLength.DEFAULT,
                            )
                        except (ArtifactError, NotebookLMError) as fallback_exc:
                            raise BridgeError(
                                ErrorCode.AUDIO_FAILED,
                                f"Audio Overview generation failed: {fallback_exc}",
                            ) from fallback_exc
                    else:
                        raise BridgeError(
                            ErrorCode.AUDIO_FAILED,
                            f"Audio Overview generation failed: {exc}",
                        ) from exc

                if getattr(status, "is_failed", False) or getattr(status, "is_rate_limited", False):
                    err_detail = getattr(status, "error", None) or getattr(status, "status", "failed")
                    raise BridgeError(
                        ErrorCode.AUDIO_FAILED,
                        f"Audio Overview generation could not start: {err_detail}",
                    )

                audio_task_id = status.task_id
                emit_fn(
                    "audio_started",
                    notebook_id=target_nb_id,
                    task_id=audio_task_id,
                    language=language,
                    length=effective_length,
                    format=audio_format,
                )

                if wait_for_audio:
                    final_status = await client.artifacts.wait_for_completion(
                        target_nb_id,
                        audio_task_id,
                        timeout=audio_wait_timeout,
                    )
                    if getattr(final_status, "is_failed", False):
                        err_detail = getattr(final_status, "error", None) or "generation failed"
                        raise BridgeError(
                            ErrorCode.AUDIO_FAILED,
                            f"Audio Overview generation failed while waiting: {err_detail}",
                        )

                    target_dir = Path(download_dir).expanduser() if download_dir else validated_paths[0].parent
                    target_dir.mkdir(parents=True, exist_ok=True)
                    output_file = target_dir / f"{sanitize_filename(clean_title)}_podcast.mp4"
                    downloaded_audio_path = await client.artifacts.download_audio(
                        target_nb_id,
                        str(output_file),
                        artifact_id=audio_task_id,
                    )
                    emit_fn(
                        "audio_completed",
                        notebook_id=target_nb_id,
                        task_id=audio_task_id,
                        audio_path=downloaded_audio_path,
                    )

            summary = {
                "notebook_id": target_nb_id,
                "notebook_url": target_url,
                "title": nb_title,
                "uploaded_sources": uploaded_sources,
                "audio_requested": podcast,
                "audio_task_id": audio_task_id,
                "audio_path": downloaded_audio_path,
                "language": language if podcast else None,
                "length": effective_length if podcast else None,
                "format": audio_format if podcast else None,
            }
            emit_fn("done", **summary)
            return summary

    except BridgeError:
        raise
    except (AuthError, FileNotFoundError) as exc:
        raise BridgeError(ErrorCode.AUTH_REQUIRED, str(exc)) from exc
    except NotebookLMError as exc:
        raise BridgeError(ErrorCode.BRIDGE_ERROR, str(exc)) from exc
