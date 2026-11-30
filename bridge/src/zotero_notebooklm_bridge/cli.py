"""Command-line entry point emitting NDJSON events for Zotero subprocess integration."""

from __future__ import annotations

import argparse
import asyncio
import sys
from typing import Sequence

from . import __version__
from .auth import check_auth_status, logout, run_interactive_login
from .client import AUDIO_FORMAT_MAP, AUDIO_LENGTH_MAP, list_notebooks, upload_and_podcast
from .events import BridgeError, ErrorCode, emit, emit_error


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="zotero-notebooklm-bridge",
        description="Companion NDJSON CLI bridge for Zotero -> Google NotebookLM.",
    )
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")

    subparsers = parser.add_subparsers(dest="command", required=True)

    health_p = subparsers.add_parser("health", help="Report bridge and authentication status.")
    health_p.add_argument("--verify", action="store_true", help="Verify session against NotebookLM.")
    health_p.add_argument("--storage", default=None, help="Optional path to storage_state.json.")

    login_p = subparsers.add_parser("login", help="Launch browser login to Google NotebookLM.")
    login_p.add_argument(
        "--browser",
        choices=["chromium", "chrome", "msedge"],
        default="chromium",
        help="Browser channel for interactive sign-in (default: chromium).",
    )
    login_p.add_argument("--fresh", action="store_true", help="Use a clean browser profile.")
    login_p.add_argument("--timeout", type=int, default=300, help="Login wait timeout in seconds.")
    login_p.add_argument("--storage", default=None, help="Optional path to storage_state.json.")

    logout_p = subparsers.add_parser("logout", help="Remove local NotebookLM session state.")
    logout_p.add_argument("--storage", default=None, help="Optional path to storage_state.json.")

    list_p = subparsers.add_parser("list-notebooks", help="List existing NotebookLM notebooks.")
    list_p.add_argument("--storage", default=None, help="Optional path to storage_state.json.")

    upload_p = subparsers.add_parser(
        "upload",
        help="Upload PDF(s) to NotebookLM and optionally generate an Audio Overview.",
    )
    upload_p.add_argument(
        "--pdf",
        action="append",
        required=True,
        dest="pdfs",
        help="Path to PDF file (repeatable).",
    )
    upload_p.add_argument("--title", required=True, help="Notebook / paper title.")
    upload_p.add_argument("--notebook-id", default=None, help="Existing NotebookLM notebook ID.")
    upload_p.add_argument(
        "--podcast",
        action="store_true",
        help="Trigger Audio Overview generation after uploading.",
    )
    upload_p.add_argument(
        "--language",
        default="ko",
        help="Audio Overview language code (default: ko).",
    )
    upload_p.add_argument(
        "--length",
        choices=list(AUDIO_LENGTH_MAP.keys()),
        default="long",
        help="Audio Overview length (default: long).",
    )
    upload_p.add_argument(
        "--format",
        choices=list(AUDIO_FORMAT_MAP.keys()),
        default="deep-dive",
        help="Audio Overview format (default: deep-dive).",
    )
    upload_p.add_argument(
        "--instructions",
        default=None,
        help="Custom steering instructions for Audio Overview.",
    )
    upload_p.add_argument(
        "--wait",
        action="store_true",
        help="Wait for podcast generation and download audio file.",
    )
    upload_p.add_argument(
        "--download-dir",
        default=None,
        help="Directory to save downloaded podcast audio when --wait is enabled.",
    )
    upload_p.add_argument("--storage", default=None, help="Optional path to storage_state.json.")

    return parser


async def _dispatch(args: argparse.Namespace) -> None:
    if args.command == "health":
        status = await check_auth_status(args.storage, verify=args.verify)
        emit("health", **status)
        return

    if args.command == "login":
        run_interactive_login(
            args.storage,
            browser=args.browser,
            fresh=args.fresh,
            timeout_seconds=args.timeout,
        )
        return

    if args.command == "logout":
        logout(args.storage)
        return

    if args.command == "list-notebooks":
        notebooks = await list_notebooks(args.storage)
        emit("notebooks", notebooks=notebooks)
        return

    if args.command == "upload":
        await upload_and_podcast(
            pdf_paths=args.pdfs,
            title=args.title,
            notebook_id=args.notebook_id,
            podcast=args.podcast,
            language=args.language,
            length=args.length,
            audio_format=args.format,
            instructions=args.instructions,
            wait_for_audio=args.wait,
            download_dir=args.download_dir,
            storage_path=args.storage,
        )
        return

    raise BridgeError(ErrorCode.BRIDGE_ERROR, f"Unknown command: {args.command}")


def main(argv: Sequence[str] | None = None) -> int:
    # Ensure UTF-8 stdout/stderr across locales on macOS/Windows/Linux.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")

    parser = build_parser()
    args = parser.parse_args(list(argv) if argv is not None else None)

    try:
        asyncio.run(_dispatch(args))
        return 0
    except BridgeError as exc:
        emit_error(exc.code, exc.message)
        return 1
    except KeyboardInterrupt:
        emit_error(ErrorCode.BRIDGE_ERROR, "Interrupted by user.")
        return 130
    except Exception as exc:  # noqa: BLE001 — catch-all for clean NDJSON failure reporting
        emit_error(ErrorCode.BRIDGE_ERROR, f"Unexpected bridge error: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
