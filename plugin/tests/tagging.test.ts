import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TAG_COLOR,
  DEFAULT_TAG_NAME,
  markItemUploaded,
  planTagColorAssignment,
} from "../src/tagging";

describe("planTagColorAssignment", () => {
  it("assigns blue color when tag is uncolored and under Zotero 9-color cap", () => {
    const existing = new Map<string, { color: string }>([["Important", { color: "#FF6666" }]]);
    expect(planTagColorAssignment(existing, "NotebookLM", true)).toEqual({
      shouldAssign: true,
      reason: "assign",
    });
  });

  it("does not overwrite already colored tag", () => {
    const existing = new Map<string, { color: string }>([
      ["NotebookLM", { color: "#576DD9" }],
    ]);
    expect(planTagColorAssignment(existing, "NotebookLM", true)).toEqual({
      shouldAssign: false,
      reason: "already-colored",
    });
  });

  it("stops safely when 9 colored tag slots are already occupied", () => {
    const existing = new Map<string, { color: string }>(
      Array.from({ length: 9 }, (_, i) => [`Tag${i + 1}`, { color: "#999999" }]),
    );
    expect(planTagColorAssignment(existing, "NotebookLM", true, 9)).toEqual({
      shouldAssign: false,
      reason: "limit-reached",
    });
  });

  it("respects disabled flag", () => {
    const existing = new Map<string, { color: string }>();
    expect(planTagColorAssignment(existing, "NotebookLM", false)).toEqual({
      shouldAssign: false,
      reason: "disabled",
    });
  });
});

describe("markItemUploaded", () => {
  afterEach(() => {
    delete (globalThis as Record<string, unknown>).Zotero;
  });

  it("resolves parent item from attachment, adds tag, and assigns #2EA8E5 blue color", async () => {
    const saveTx = vi.fn().mockResolvedValue(1);
    const addTag = vi.fn().mockReturnValue(true);
    const setColor = vi.fn().mockResolvedValue(undefined);

    const parentItem = {
      id: 42,
      libraryID: 1,
      isAttachment: () => false,
      addTag,
      saveTx,
    };

    const pdfAttachment = {
      id: 99,
      libraryID: 1,
      parentItemID: 42,
      isAttachment: () => true,
    };

    (globalThis as Record<string, unknown>).Zotero = {
      debug: vi.fn(),
      log: vi.fn(),
      Items: { get: vi.fn(() => parentItem) },
      Tags: {
        MAX_COLORED_TAGS: 9,
        getColors: vi.fn(() => new Map()),
        setColor,
      },
    };

    const res = await markItemUploaded(pdfAttachment as unknown as ZoteroItem);
    expect(addTag).toHaveBeenCalledWith(DEFAULT_TAG_NAME);
    expect(saveTx).toHaveBeenCalledTimes(1);
    expect(setColor).toHaveBeenCalledWith(1, DEFAULT_TAG_NAME, DEFAULT_TAG_COLOR);
    expect(res).toEqual({
      tagAdded: true,
      colorAssigned: true,
      colorPlanReason: "assign",
    });
  });
});
