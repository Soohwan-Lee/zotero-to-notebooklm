import { BridgeClientError, uploadToNotebookLM } from "./bridge";
import { logger } from "./logger";
import { BridgeEvent, DoneEvent } from "./ndjson";
import { PluginPrefs, readPrefs } from "./prefs";
import { markItemUploaded } from "./tagging";

export const NOTEBOOKLM_URL_PREFIX = "https://notebooklm.google.com/notebook/";

export interface NotebookTitleInput {
  title: string;
  firstAuthor?: string;
  year?: string;
  maxLength?: number;
}

export interface AttachmentLike {
  url: string;
  title?: string;
}

export interface PaperUploadTarget {
  parentItem: ZoteroItem;
  pdfPaths: string[];
  title: string;
  firstAuthor?: string;
  year?: string;
}

export function formatNotebookTitle({
  title,
  firstAuthor,
  year,
  maxLength = 80,
}: NotebookTitleInput): string {
  const cleanTitle = title.replace(/\s+/g, " ").trim() || "Untitled Paper";
  const suffixParts = [firstAuthor?.trim(), year?.trim()].filter(Boolean);
  const suffix = suffixParts.length > 0 ? ` (${suffixParts.join(", ")})` : "";

  if (cleanTitle.length + suffix.length <= maxLength) {
    return `${cleanTitle}${suffix}`;
  }

  const availableForTitle = Math.max(16, maxLength - suffix.length - 1);
  return `${cleanTitle.slice(0, availableForTitle).trimEnd()}…${suffix}`;
}

export function extractNotebookUrlFromAttachments(attachments: AttachmentLike[]): string | null {
  for (const att of attachments) {
    const url = att.url.trim();
    if (url.startsWith(NOTEBOOKLM_URL_PREFIX)) {
      return url;
    }
  }
  return null;
}

function getParentMeta(item: ZoteroItem): { title: string; firstAuthor?: string; year?: string } {
  const title = item.getField("title", false, true) || "Untitled Paper";
  const creators = item.getCreators?.() ?? [];
  const firstCreator = creators[0];
  const firstAuthor = firstCreator?.lastName || firstCreator?.name || undefined;
  const rawDate = item.getField("date", false, true) || "";
  const yearMatch = rawDate.match(/\b(19|20)\d{2}\b/);
  return {
    title,
    firstAuthor,
    year: yearMatch ? yearMatch[0] : undefined,
  };
}

function pathExists(filePath: string): boolean {
  try {
    const file = (
      Zotero as unknown as { File: { pathToFile(p: string): { exists(): boolean } } }
    ).File.pathToFile(filePath);
    return file.exists();
  } catch {
    return false;
  }
}

export async function collectPdfTargets(selectedItems: ZoteroItem[]): Promise<{
  targets: PaperUploadTarget[];
  skippedTitles: string[];
}> {
  const byParentId = new Map<number, PaperUploadTarget>();
  const skippedTitles: string[] = [];

  for (const item of selectedItems) {
    if (item.isNote?.()) {
      continue;
    }

    if (item.isAttachment()) {
      const parent =
        typeof item.parentItemID === "number" ? Zotero.Items.get(item.parentItemID) : item;
      const targetParent = parent ?? item;
      if (!item.isPDFAttachment()) {
        skippedTitles.push(item.getField("title") || "Attachment");
        continue;
      }
      const filePath = await item.getFilePathAsync();
      if (!filePath || !pathExists(filePath)) {
        skippedTitles.push(targetParent.getField("title") || "Missing PDF");
        continue;
      }
      const existing = byParentId.get(targetParent.id);
      if (existing) {
        if (!existing.pdfPaths.includes(filePath)) {
          existing.pdfPaths.push(filePath);
        }
      } else {
        const meta = getParentMeta(targetParent);
        byParentId.set(targetParent.id, {
          parentItem: targetParent,
          pdfPaths: [filePath],
          ...meta,
        });
      }
      continue;
    }

    if (item.isRegularItem()) {
      const existing = byParentId.get(item.id);
      if (existing) {
        continue;
      }
      const best = await item.getBestAttachment();
      const candidateAttachments = best
        ? [best]
        : Zotero.Items.get(item.getAttachments()).filter((att) => att.isPDFAttachment());

      const resolvedPaths: string[] = [];
      for (const att of candidateAttachments) {
        if (!att.isPDFAttachment()) continue;
        const p = await att.getFilePathAsync();
        if (p && pathExists(p) && !resolvedPaths.includes(p)) {
          resolvedPaths.push(p);
        }
      }

      const meta = getParentMeta(item);
      if (resolvedPaths.length === 0) {
        skippedTitles.push(meta.title);
        continue;
      }

      byParentId.set(item.id, {
        parentItem: item,
        pdfPaths: resolvedPaths,
        ...meta,
      });
    }
  }

  return {
    targets: Array.from(byParentId.values()),
    skippedTitles,
  };
}

function getItemAttachmentsAsLinks(item: ZoteroItem): AttachmentLike[] {
  if (!item.isRegularItem()) {
    return [];
  }
  const attIds = item.getAttachments();
  const atts = Zotero.Items.get(attIds);
  return atts.map((att) => ({
    url: att.getField("url") || "",
    title: att.getField("title") || "",
  }));
}

async function attachNotebookLinkIfNeeded(
  parentItem: ZoteroItem,
  notebookUrl: string,
  notebookTitle: string,
): Promise<void> {
  if (!parentItem.isRegularItem()) {
    return;
  }
  const existing = getItemAttachmentsAsLinks(parentItem);
  if (existing.some((att) => att.url.trim() === notebookUrl)) {
    return;
  }
  await Zotero.Attachments.linkFromURL({
    url: notebookUrl,
    parentItemID: parentItem.id,
    title: `NotebookLM: ${notebookTitle}`,
  });
}

async function attachDownloadedAudioIfPresent(
  parentItem: ZoteroItem,
  audioPath: string | null,
  notebookTitle: string,
): Promise<void> {
  if (!audioPath || !parentItem.isRegularItem() || !pathExists(audioPath)) {
    return;
  }
  await Zotero.Attachments.importFromFile({
    file: audioPath,
    parentItemID: parentItem.id,
    title: `NotebookLM Audio: ${notebookTitle}`,
    contentType: "audio/mp4",
  });
}

function describeEventStatus(ev: BridgeEvent, withPodcast: boolean): string | null {
  switch (ev.event) {
    case "start":
      return `Preparing "${ev.title}"...`;
    case "notebook_ready":
      return ev.created ? `Created notebook: ${ev.title}` : `Using notebook: ${ev.title}`;
    case "source_uploading":
      return `Uploading PDF (${ev.index}/${ev.total}): ${ev.filename}`;
    case "source_uploaded":
      return `Uploaded PDF (${ev.index}/${ev.total})`;
    case "audio_generating":
      return `Generating ${ev.language} (${ev.length}) ${ev.format} podcast...`;
    case "audio_started":
      return withPodcast ? `Podcast generation started (${ev.length})` : "Upload complete";
    case "warning":
      return ev.message;
    case "audio_completed":
      return "Podcast downloaded";
    case "done":
      return ev.audio_requested ? "Uploaded & podcast started" : "Uploaded to NotebookLM";
    case "error":
      return ev.message;
    default:
      return null;
  }
}

export async function runUploadWorkflow(
  selectedItems: ZoteroItem[],
  options: { withPodcast: boolean },
): Promise<DoneEvent[]> {
  const prefs: PluginPrefs = readPrefs();
  const { targets, skippedTitles } = await collectPdfTargets(selectedItems);

  const win = Zotero.getMainWindow() ?? undefined;
  const pw = new Zotero.ProgressWindow({ closeOnClick: true, window: win });

  if (targets.length === 0) {
    pw.changeHeadline("NotebookLM — No PDF Found");
    const msg =
      skippedTitles.length > 0
        ? `No local PDF attachment found for: ${skippedTitles.join(", ")}`
        : "Select one or more papers with a PDF attachment.";
    const itemProg = new pw.ItemProgress("attachment-pdf", msg);
    itemProg.setError();
    pw.show();
    pw.startCloseTimer(5000);
    return [];
  }

  pw.changeHeadline(
    options.withPodcast
      ? "NotebookLM: Upload & Korean Podcast"
      : "NotebookLM: Upload PDF",
  );
  pw.show();

  const results: DoneEvent[] = [];

  for (const target of targets) {
    const notebookTitle = formatNotebookTitle({
      title: target.title,
      firstAuthor: target.firstAuthor,
      year: target.year,
    });
    const progressItem = new pw.ItemProgress(
      target.parentItem.getItemTypeIconName?.() || "attachment-pdf",
      `${target.title} — Starting...`,
    );
    progressItem.setProgress(10);

    try {
      const done = await uploadToNotebookLM(
        {
          pdfPaths: target.pdfPaths,
          title: notebookTitle,
          notebookId:
            prefs.notebookMode === "single" && prefs.defaultNotebookId
              ? prefs.defaultNotebookId
              : undefined,
          podcast: options.withPodcast,
          language: prefs.podcastLanguage,
          length: prefs.podcastLength,
          format: prefs.podcastFormat,
          instructions: prefs.podcastInstructions,
          wait: prefs.waitAndAttachAudio,
        },
        (ev) => {
          const text = describeEventStatus(ev, options.withPodcast);
          if (text) {
            progressItem.setText(`${target.title} — ${text}`);
          }
          if (ev.event === "notebook_ready") progressItem.setProgress(25);
          if (ev.event === "source_uploading") progressItem.setProgress(45);
          if (ev.event === "source_uploaded") progressItem.setProgress(70);
          if (ev.event === "audio_generating") progressItem.setProgress(85);
          if (ev.event === "audio_started" || ev.event === "done") progressItem.setProgress(100);
        },
      );

      await markItemUploaded(target.parentItem, {
        tagName: prefs.tagName,
        tagColor: prefs.tagColor,
        tagColorEnabled: prefs.tagColorEnabled,
      });

      if (prefs.attachNotebookLink) {
        await attachNotebookLinkIfNeeded(target.parentItem, done.notebook_url, done.title);
      }

      if (prefs.waitAndAttachAudio && done.audio_path) {
        await attachDownloadedAudioIfPresent(target.parentItem, done.audio_path, done.title);
      }

      if (prefs.openInBrowser && done.notebook_url) {
        Zotero.launchURL(done.notebook_url);
      }

      progressItem.setProgress(100);
      progressItem.setText(
        options.withPodcast
          ? `${target.title} — Uploaded + Podcast requested`
          : `${target.title} — Uploaded`,
      );
      results.push(done);
    } catch (err) {
      progressItem.setError();
      const message =
        err instanceof BridgeClientError && err.code === "AUTH_REQUIRED"
          ? "Sign in required: Open Zotero Settings -> NotebookLM -> Connect Account."
          : err instanceof Error
            ? err.message
            : String(err);
      progressItem.setText(`${target.title} — Error: ${message}`);
      logger.error(`Upload failed for "${target.title}"`, err);
    }
  }

  for (const skipped of skippedTitles) {
    const skipProg = new pw.ItemProgress("attachment-pdf", `${skipped} — Skipped (no local PDF)`);
    skipProg.setError();
  }

  pw.startCloseTimer(results.length > 0 ? 5000 : 8000);
  return results;
}

export function findLinkedNotebookUrl(selectedItems: ZoteroItem[]): string | null {
  for (const item of selectedItems) {
    const parent =
      item.isAttachment() && typeof item.parentItemID === "number"
        ? Zotero.Items.get(item.parentItemID)
        : item;
    if (!parent) continue;
    const url = extractNotebookUrlFromAttachments(getItemAttachmentsAsLinks(parent));
    if (url) return url;
  }
  return null;
}

export function openLinkedNotebook(selectedItems: ZoteroItem[]): boolean {
  const url = findLinkedNotebookUrl(selectedItems);
  if (!url) {
    return false;
  }
  Zotero.launchURL(url);
  return true;
}
