import {
  BridgeClientError,
  checkBridgeHealth,
  listRemoteNotebooks,
  loginNotebookLM,
  logoutNotebookLM,
} from "./bridge";
import { logger } from "./logger";
import { NotebookSummary } from "./ndjson";
import {
  NotebookMode,
  PodcastFormat,
  PodcastLength,
  readPrefs,
  setPref,
} from "./prefs";

type XulMenuList = HTMLElement & {
  value: string;
  disabled: boolean;
  removeAllItems?: () => void;
  appendItem?: (label: string, value: string) => Element;
  selectedIndex: number;
};

type XulCheckbox = HTMLElement & {
  checked: boolean;
  disabled: boolean;
};

class PreferencesController {
  private initialized = false;

  init(): void {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    this.populateFromPrefs();
    this.bindEvents();
    void this.refreshStatus(false);
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T | null {
    return document.getElementById(id) as T | null;
  }

  private populateFromPrefs(): void {
    const prefs = readPrefs();

    const modeList = this.el<XulMenuList>("nlm-notebookMode");
    if (modeList) modeList.value = prefs.notebookMode;

    const langList = this.el<XulMenuList>("nlm-podcastLanguage");
    if (langList) langList.value = prefs.podcastLanguage;

    const lengthList = this.el<XulMenuList>("nlm-podcastLength");
    if (lengthList) lengthList.value = prefs.podcastLength;

    const formatList = this.el<XulMenuList>("nlm-podcastFormat");
    if (formatList) formatList.value = prefs.podcastFormat;

    const instructionsEl = this.el<HTMLTextAreaElement>("nlm-podcastInstructions");
    if (instructionsEl) instructionsEl.value = prefs.podcastInstructions;

    const waitAudioEl = this.el<XulCheckbox>("nlm-waitAndAttachAudio");
    if (waitAudioEl) waitAudioEl.checked = prefs.waitAndAttachAudio;

    const attachLinkEl = this.el<XulCheckbox>("nlm-attachNotebookLink");
    if (attachLinkEl) attachLinkEl.checked = prefs.attachNotebookLink;

    const openBrowserEl = this.el<XulCheckbox>("nlm-openInBrowser");
    if (openBrowserEl) openBrowserEl.checked = prefs.openInBrowser;

    const tagNameEl = this.el<HTMLInputElement>("nlm-tagName");
    if (tagNameEl) tagNameEl.value = prefs.tagName;

    const tagColorEnabledEl = this.el<XulCheckbox>("nlm-tagColorEnabled");
    if (tagColorEnabledEl) tagColorEnabledEl.checked = prefs.tagColorEnabled;

    const tagColorEl = this.el<XulMenuList>("nlm-tagColor");
    if (tagColorEl) tagColorEl.value = prefs.tagColor;

    const bridgePathEl = this.el<HTMLInputElement>("nlm-bridgePath");
    if (bridgePathEl) bridgePathEl.value = prefs.bridgePath;

    this.syncSingleNotebookControls();
    this.updateTagPreview();
  }

  private bindEvents(): void {
    this.el("nlm-connectButton")?.addEventListener("command", () => void this.handleConnect());
    this.el("nlm-verifyButton")?.addEventListener("command", () => void this.refreshStatus(true));
    this.el("nlm-disconnectButton")?.addEventListener("command", () => void this.handleDisconnect());
    this.el("nlm-refreshNotebooksButton")?.addEventListener(
      "command",
      () => void this.refreshNotebooks(),
    );
    this.el("nlm-testBridgeButton")?.addEventListener("command", () => void this.handleTestBridge());

    this.el("nlm-notebookMode")?.addEventListener("command", (e) => {
      const val = (e.target as XulMenuList).value === "single" ? "single" : "per-paper";
      setPref("notebookMode", val as NotebookMode);
      this.syncSingleNotebookControls();
      if (val === "single") {
        void this.refreshNotebooks();
      }
    });

    this.el("nlm-defaultNotebook")?.addEventListener("command", (e) => {
      setPref("defaultNotebookId", (e.target as XulMenuList).value || "");
    });

    this.el("nlm-podcastLanguage")?.addEventListener("command", (e) => {
      setPref("podcastLanguage", (e.target as XulMenuList).value || "ko");
    });

    this.el("nlm-podcastLength")?.addEventListener("command", (e) => {
      setPref("podcastLength", ((e.target as XulMenuList).value || "long") as PodcastLength);
    });

    this.el("nlm-podcastFormat")?.addEventListener("command", (e) => {
      setPref("podcastFormat", ((e.target as XulMenuList).value || "deep-dive") as PodcastFormat);
    });

    this.el("nlm-podcastInstructions")?.addEventListener("input", (e) => {
      setPref("podcastInstructions", (e.target as HTMLTextAreaElement).value);
    });

    this.el("nlm-waitAndAttachAudio")?.addEventListener("command", (e) => {
      setPref("waitAndAttachAudio", Boolean((e.target as XulCheckbox).checked));
    });

    this.el("nlm-attachNotebookLink")?.addEventListener("command", (e) => {
      setPref("attachNotebookLink", Boolean((e.target as XulCheckbox).checked));
    });

    this.el("nlm-openInBrowser")?.addEventListener("command", (e) => {
      setPref("openInBrowser", Boolean((e.target as XulCheckbox).checked));
    });

    this.el("nlm-tagName")?.addEventListener("input", (e) => {
      setPref("tagName", (e.target as HTMLInputElement).value);
      this.updateTagPreview();
    });

    this.el("nlm-tagColorEnabled")?.addEventListener("command", (e) => {
      setPref("tagColorEnabled", Boolean((e.target as XulCheckbox).checked));
      this.updateTagPreview();
    });

    this.el("nlm-tagColor")?.addEventListener("command", (e) => {
      setPref("tagColor", (e.target as XulMenuList).value || "#2EA8E5");
      this.updateTagPreview();
    });

    this.el("nlm-bridgePath")?.addEventListener("input", (e) => {
      setPref("bridgePath", (e.target as HTMLInputElement).value.trim());
    });
  }

  private syncSingleNotebookControls(): void {
    const mode = readPrefs().notebookMode;
    const isSingle = mode === "single";
    const nbMenu = this.el<XulMenuList>("nlm-defaultNotebook");
    const refreshBtn = this.el<HTMLButtonElement>("nlm-refreshNotebooksButton");
    if (nbMenu) nbMenu.disabled = !isSingle;
    if (refreshBtn) refreshBtn.disabled = !isSingle;
  }

  private updateTagPreview(): void {
    const prefs = readPrefs();
    const dot = this.el("nlm-tagPreviewDot");
    const text = this.el("nlm-tagPreviewName");
    if (dot) {
      dot.style.backgroundColor = prefs.tagColorEnabled ? prefs.tagColor : "transparent";
      dot.style.borderColor = prefs.tagColorEnabled ? prefs.tagColor : "#999999";
    }
    if (text) {
      text.textContent = prefs.tagName || "NotebookLM";
    }
  }

  private setStatusBanner(
    state: "connected" | "disconnected" | "busy" | "error",
    message: string,
  ): void {
    const badge = this.el("nlm-accountStatus");
    if (!badge) return;
    badge.className = `nlm-status-badge nlm-status-${state}`;
    badge.textContent = message;
  }

  private setBridgeMessage(message: string, isError = false): void {
    const el = this.el("nlm-bridgeStatus");
    if (!el) return;
    el.textContent = message;
    el.className = isError ? "nlm-hint nlm-error-text" : "nlm-hint";
  }

  private setActionBusy(busy: boolean): void {
    for (const id of ["nlm-connectButton", "nlm-verifyButton", "nlm-disconnectButton"]) {
      const btn = this.el<HTMLButtonElement>(id);
      if (btn) btn.disabled = busy;
    }
  }

  async refreshStatus(verifyRemote: boolean): Promise<void> {
    this.setStatusBanner("busy", verifyRemote ? "Verifying NotebookLM session..." : "Checking...");
    try {
      const health = await checkBridgeHealth(verifyRemote);
      const pwState = health.playwright_installed ? "Chromium OK" : "Chromium missing";
      this.setBridgeMessage(`Bridge v${health.version} (Python ${health.python_version}, ${pwState})`);

      if (health.authenticated) {
        const who = health.account_email ? ` (${health.account_email})` : "";
        const suffix = health.verified ? " — Verified" : "";
        this.setStatusBanner("connected", `Connected${who}${suffix}`);
        if (readPrefs().notebookMode === "single") {
          void this.refreshNotebooks();
        }
      } else {
        this.setStatusBanner("disconnected", "Not connected — click Connect Account");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setStatusBanner("error", "Bridge unavailable");
      this.setBridgeMessage(msg, true);
    }
  }

  async handleConnect(): Promise<void> {
    const browserList = this.el<XulMenuList>("nlm-loginBrowser");
    const browser = (browserList?.value || "chromium") as "chromium" | "chrome" | "msedge";
    this.setActionBusy(true);
    this.setStatusBanner("busy", "Browser opened — sign in to Google to complete connection...");
    try {
      const res = await loginNotebookLM({ browser });
      const who = res.account_email ? ` (${res.account_email})` : "";
      this.setStatusBanner("connected", `Connected${who}`);
      if (readPrefs().notebookMode === "single") {
        void this.refreshNotebooks();
      }
    } catch (err) {
      const msg =
        err instanceof BridgeClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err);
      this.setStatusBanner("error", msg);
      logger.error("NotebookLM login failed", err);
    } finally {
      this.setActionBusy(false);
    }
  }

  async handleDisconnect(): Promise<void> {
    this.setActionBusy(true);
    try {
      await logoutNotebookLM();
      this.setStatusBanner("disconnected", "Disconnected");
    } catch (err) {
      this.setStatusBanner("error", err instanceof Error ? err.message : String(err));
    } finally {
      this.setActionBusy(false);
    }
  }

  async refreshNotebooks(): Promise<void> {
    const menu = this.el<XulMenuList>("nlm-defaultNotebook");
    if (!menu) return;
    const savedId = readPrefs().defaultNotebookId;
    menu.disabled = true;

    try {
      const notebooks: NotebookSummary[] = await listRemoteNotebooks();
      menu.removeAllItems?.();
      menu.appendItem?.("-- Select Notebook --", "");
      for (const nb of notebooks) {
        menu.appendItem?.(nb.title || nb.id, nb.id);
      }
      menu.value = savedId;
      menu.disabled = readPrefs().notebookMode !== "single";
    } catch (err) {
      logger.warn(`Could not load notebooks: ${String(err)}`);
    }
  }

  async handleTestBridge(): Promise<void> {
    this.setBridgeMessage("Testing bridge...");
    await this.refreshStatus(true);
  }
}

window.Zotero_NotebookLM_Preferences = new PreferencesController();
