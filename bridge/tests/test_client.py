from pathlib import Path
from types import SimpleNamespace

import pytest
from notebooklm import AudioFormat, AudioLength
from notebooklm.exceptions import ArtifactError

from zotero_notebooklm_bridge.client import list_notebooks, sanitize_filename, upload_and_podcast
from zotero_notebooklm_bridge.events import BridgeError, ErrorCode


class FakeNotebooks:
    def __init__(self):
        self.created_titles: list[str] = []
        self.fetched_ids: list[str] = []

    async def list(self):
        return [
            SimpleNamespace(id="nb-1", title="Transformers"),
            SimpleNamespace(id="nb-2", title="RAG Survey"),
        ]

    async def create(self, title: str):
        self.created_titles.append(title)
        return SimpleNamespace(id="nb-new-1", title=title)

    async def get(self, notebook_id: str):
        self.fetched_ids.append(notebook_id)
        return SimpleNamespace(id=notebook_id, title="Existing Notebook")


class FakeSources:
    def __init__(self):
        self.calls: list[dict] = []

    async def add_file(self, notebook_id: str, file_path: Path, **kwargs):
        idx = len(self.calls) + 1
        self.calls.append({"notebook_id": notebook_id, "file_path": Path(file_path), **kwargs})
        return SimpleNamespace(id=f"src-{idx}", title=Path(file_path).name)


class FakeArtifacts:
    def __init__(self, *, reject_long: bool = False):
        self.reject_long = reject_long
        self.generate_calls: list[dict] = []
        self.waited_tasks: list[str] = []
        self.downloaded_to: list[str] = []

    async def generate_audio(self, notebook_id: str, **kwargs):
        self.generate_calls.append({"notebook_id": notebook_id, **kwargs})
        if self.reject_long and kwargs.get("audio_length") == AudioLength.LONG:
            raise ArtifactError("long length unsupported")
        return SimpleNamespace(
            task_id="task-ko-long-1",
            status="in_progress",
            is_failed=False,
            is_rate_limited=False,
            error=None,
        )

    async def wait_for_completion(self, notebook_id: str, task_id: str, **kwargs):
        self.waited_tasks.append(task_id)
        return SimpleNamespace(task_id=task_id, is_failed=False, error=None)

    async def download_audio(self, notebook_id: str, output_path: str, artifact_id: str | None = None):
        Path(output_path).write_bytes(b"fake-audio-bytes")
        self.downloaded_to.append(output_path)
        return output_path


class FakeClient:
    def __init__(self, *, reject_long: bool = False):
        self.notebooks = FakeNotebooks()
        self.sources = FakeSources()
        self.artifacts = FakeArtifacts(reject_long=reject_long)

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return None


def test_sanitize_filename_korean_and_special_chars():
    assert sanitize_filename('Paper: "A/B" Test? (2026) — 한국어') == "Paper_ _A_B_ Test_ (2026) — 한국어"
    assert sanitize_filename("...") == "notebooklm_podcast"


async def test_list_notebooks_returns_urls():
    client = FakeClient()
    result = await list_notebooks(client_factory=lambda: client)
    assert result == [
        {"id": "nb-1", "title": "Transformers", "url": "https://notebooklm.google.com/notebook/nb-1"},
        {"id": "nb-2", "title": "RAG Survey", "url": "https://notebooklm.google.com/notebook/nb-2"},
    ]


async def test_upload_creates_notebook_and_korean_long_podcast(tmp_path: Path):
    pdf = tmp_path / "attention.pdf"
    pdf.write_bytes(b"%PDF-1.4 mock")
    client = FakeClient()
    emitted: list[tuple[str, dict]] = []

    summary = await upload_and_podcast(
        pdf_paths=[pdf],
        title="Attention Is All You Need",
        podcast=True,
        language="ko",
        length="long",
        audio_format="deep-dive",
        instructions="핵심 내용을 자세히 설명해 주세요",
        client_factory=lambda: client,
        emit_fn=lambda ev, **kw: emitted.append((ev, kw)),
    )

    assert client.notebooks.created_titles == ["Attention Is All You Need"]
    assert len(client.sources.calls) == 1
    assert client.sources.calls[0]["wait"] is True

    gen = client.artifacts.generate_calls[0]
    assert gen["language"] == "ko"
    assert gen["audio_length"] == AudioLength.LONG
    assert gen["audio_format"] == AudioFormat.DEEP_DIVE
    assert gen["instructions"] == "핵심 내용을 자세히 설명해 주세요"
    assert gen["source_ids"] == ["src-1"]

    assert summary["notebook_id"] == "nb-new-1"
    assert summary["notebook_url"] == "https://notebooklm.google.com/notebook/nb-new-1"
    assert summary["audio_task_id"] == "task-ko-long-1"
    assert [ev for ev, _ in emitted] == [
        "start",
        "notebook_ready",
        "source_uploading",
        "source_uploaded",
        "audio_generating",
        "audio_started",
        "done",
    ]


async def test_upload_existing_notebook_wait_and_download(tmp_path: Path):
    pdf1 = tmp_path / "p1.pdf"
    pdf2 = tmp_path / "p2.pdf"
    pdf1.write_bytes(b"%PDF-1.4 1")
    pdf2.write_bytes(b"%PDF-1.4 2")
    download_dir = tmp_path / "audio_out"
    client = FakeClient()
    emitted: list[tuple[str, dict]] = []

    summary = await upload_and_podcast(
        pdf_paths=[pdf1, pdf2],
        title="Batch Papers",
        notebook_id="nb-existing",
        podcast=True,
        wait_for_audio=True,
        download_dir=download_dir,
        client_factory=lambda: client,
        emit_fn=lambda ev, **kw: emitted.append((ev, kw)),
    )

    assert client.notebooks.fetched_ids == ["nb-existing"]
    assert client.notebooks.created_titles == []
    assert len(client.sources.calls) == 2
    assert client.artifacts.waited_tasks == ["task-ko-long-1"]
    assert summary["audio_path"] is not None
    assert Path(summary["audio_path"]).is_file()
    assert any(ev == "audio_completed" for ev, _ in emitted)


async def test_upload_long_fallback_to_default_emits_warning(tmp_path: Path):
    pdf = tmp_path / "paper.pdf"
    pdf.write_bytes(b"%PDF-1.4")
    client = FakeClient(reject_long=True)
    emitted: list[tuple[str, dict]] = []

    summary = await upload_and_podcast(
        pdf_paths=[pdf],
        title="Fallback Test",
        podcast=True,
        language="ko",
        length="long",
        client_factory=lambda: client,
        emit_fn=lambda ev, **kw: emitted.append((ev, kw)),
    )

    assert len(client.artifacts.generate_calls) == 2
    assert client.artifacts.generate_calls[0]["audio_length"] == AudioLength.LONG
    assert client.artifacts.generate_calls[1]["audio_length"] == AudioLength.DEFAULT
    assert summary["length"] == "default"
    assert any(ev == "warning" and kw["code"] == "AUDIO_LENGTH_FALLBACK" for ev, kw in emitted)


async def test_upload_only_skips_audio(tmp_path: Path):
    pdf = tmp_path / "only.pdf"
    pdf.write_bytes(b"%PDF-1.4")
    client = FakeClient()

    summary = await upload_and_podcast(
        pdf_paths=[pdf],
        title="PDF Only",
        podcast=False,
        client_factory=lambda: client,
        emit_fn=lambda ev, **kw: None,
    )

    assert summary["audio_requested"] is False
    assert summary["audio_task_id"] is None
    assert client.artifacts.generate_calls == []


async def test_upload_missing_file_raises_error(tmp_path: Path):
    with pytest.raises(BridgeError) as exc_info:
        await upload_and_podcast(
            pdf_paths=[tmp_path / "does_not_exist.pdf"],
            title="Missing",
            client_factory=lambda: FakeClient(),
        )
    assert exc_info.value.code == ErrorCode.FILE_NOT_FOUND


async def test_upload_missing_auth_raises_auth_required(tmp_path: Path):
    pdf = tmp_path / "paper.pdf"
    pdf.write_bytes(b"%PDF-1.4")
    with pytest.raises(BridgeError) as exc_info:
        await upload_and_podcast(
            pdf_paths=[pdf],
            title="No Auth",
            storage_path=tmp_path / "missing_storage.json",
        )
    assert exc_info.value.code == ErrorCode.AUTH_REQUIRED
