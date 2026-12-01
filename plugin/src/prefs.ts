export type NotebookMode = "per-paper" | "single";
export type PodcastLength = "short" | "default" | "long";
export type PodcastFormat = "deep-dive" | "brief" | "critique" | "debate";

export interface PluginPrefs {
  bridgePath: string;
  notebookMode: NotebookMode;
  defaultNotebookId: string;
  podcastLanguage: string;
  podcastLength: PodcastLength;
  podcastFormat: PodcastFormat;
  podcastInstructions: string;
  waitAndAttachAudio: boolean;
  tagName: string;
  tagColor: string;
  tagColorEnabled: boolean;
  attachNotebookLink: boolean;
  openInBrowser: boolean;
}

export const PREF_BRANCH = "extensions.zotero-to-notebooklm.";

export const DEFAULT_PREFS: PluginPrefs = {
  bridgePath: "",
  notebookMode: "per-paper",
  defaultNotebookId: "",
  podcastLanguage: "ko",
  podcastLength: "long",
  podcastFormat: "deep-dive",
  podcastInstructions:
    "Discuss this paper in depth: its core research question, methodology, key findings, limitations, and implications.",
  waitAndAttachAudio: false,
  tagName: "NotebookLM",
  tagColor: "#2EA8E5",
  tagColorEnabled: true,
  attachNotebookLink: true,
  openInBrowser: false,
};

function readRaw<K extends keyof PluginPrefs>(key: K): PluginPrefs[K] {
  if (typeof Zotero === "undefined") {
    return DEFAULT_PREFS[key];
  }
  try {
    const val = Zotero.Prefs.get(`${PREF_BRANCH}${key}`, true);
    if (val === undefined || val === null) {
      return DEFAULT_PREFS[key];
    }
    return val as PluginPrefs[K];
  } catch {
    return DEFAULT_PREFS[key];
  }
}

export function readPrefs(): PluginPrefs {
  const modeRaw = String(readRaw("notebookMode"));
  const lengthRaw = String(readRaw("podcastLength"));
  const formatRaw = String(readRaw("podcastFormat"));

  return {
    bridgePath: String(readRaw("bridgePath")).trim(),
    notebookMode: modeRaw === "single" ? "single" : "per-paper",
    defaultNotebookId: String(readRaw("defaultNotebookId")).trim(),
    podcastLanguage: String(readRaw("podcastLanguage")).trim() || DEFAULT_PREFS.podcastLanguage,
    podcastLength:
      lengthRaw === "short" || lengthRaw === "default" || lengthRaw === "long"
        ? lengthRaw
        : DEFAULT_PREFS.podcastLength,
    podcastFormat:
      formatRaw === "deep-dive" ||
      formatRaw === "brief" ||
      formatRaw === "critique" ||
      formatRaw === "debate"
        ? formatRaw
        : DEFAULT_PREFS.podcastFormat,
    podcastInstructions: String(readRaw("podcastInstructions")),
    waitAndAttachAudio: Boolean(readRaw("waitAndAttachAudio")),
    tagName: String(readRaw("tagName")).trim() || DEFAULT_PREFS.tagName,
    tagColor: String(readRaw("tagColor")).trim() || DEFAULT_PREFS.tagColor,
    tagColorEnabled: Boolean(readRaw("tagColorEnabled")),
    attachNotebookLink: Boolean(readRaw("attachNotebookLink")),
    openInBrowser: Boolean(readRaw("openInBrowser")),
  };
}

export function setPref<K extends keyof PluginPrefs>(key: K, value: PluginPrefs[K]): void {
  if (typeof Zotero === "undefined") {
    return;
  }
  Zotero.Prefs.set(`${PREF_BRANCH}${key}`, value, true);
}
