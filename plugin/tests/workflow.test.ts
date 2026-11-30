import { describe, expect, it } from "vitest";
import { buildAugmentedPath, buildBridgeCandidates } from "../src/bridge";
import { extractNotebookUrlFromAttachments, formatNotebookTitle } from "../src/workflow";

describe("formatNotebookTitle", () => {
  it("formats title with author and year", () => {
    expect(
      formatNotebookTitle({
        title: "Attention Is All You Need",
        firstAuthor: "Vaswani",
        year: "2017",
      }),
    ).toBe("Attention Is All You Need (Vaswani, 2017)");
  });

  it("truncates overly long titles while preserving author/year suffix", () => {
    const formatted = formatNotebookTitle({
      title: "A Very Long Research Paper Title About Multimodal Reasoning Systems Across Scientific Domains",
      firstAuthor: "Kim",
      year: "2026",
      maxLength: 50,
    });
    expect(formatted.length).toBeLessThanOrEqual(50);
    expect(formatted.endsWith("… (Kim, 2026)")).toBe(true);
  });
});

describe("extractNotebookUrlFromAttachments", () => {
  it("extracts matching NotebookLM URL attachment", () => {
    const url = extractNotebookUrlFromAttachments([
      { url: "https://arxiv.org/abs/1706.03762", title: "arXiv" },
      { url: "https://notebooklm.google.com/notebook/abc-123", title: "NotebookLM" },
    ]);
    expect(url).toBe("https://notebooklm.google.com/notebook/abc-123");
  });

  it("returns null when no NotebookLM URL is attached", () => {
    expect(extractNotebookUrlFromAttachments([{ url: "https://example.com" }])).toBeNull();
  });
});

describe("bridge path resolution helpers", () => {
  it("prioritizes explicit override before standard macOS locations", () => {
    const list = buildBridgeCandidates("/Users/alice", "mac", "/custom/bin/bridge");
    expect(list[0]).toBe("/custom/bin/bridge");
    expect(list).toContain("/Users/alice/.local/bin/zotero-notebooklm-bridge");
    expect(list).toContain("/opt/homebrew/bin/zotero-notebooklm-bridge");
  });

  it("builds deduplicated PATH entries for GUI-launched Zotero on macOS", () => {
    const pathEnv = buildAugmentedPath("/usr/bin:/bin", "/Users/alice", "mac");
    const parts = pathEnv.split(":");
    expect(parts[0]).toBe("/Users/alice/.local/bin");
    expect(parts).toContain("/opt/homebrew/bin");
    expect(parts.filter((p) => p === "/usr/bin")).toHaveLength(1);
  });
});
