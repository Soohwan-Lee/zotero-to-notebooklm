import {
  checkBridgeHealth,
  listRemoteNotebooks,
  loginNotebookLM,
  logoutNotebookLM,
} from "./bridge";
import { logger } from "./logger";
import { registerContextMenus, unregisterContextMenus } from "./menus";
import { openLinkedNotebook, runUploadWorkflow } from "./workflow";

const FTL_FILE = "zotero-to-notebooklm.ftl";

export interface StartupContext {
  pluginID: string;
  rootURI: string;
  version: string;
}

export class ZoteroNotebookLMAddon {
  private pluginID = "";
  private rootURI = "";
  private paneID: string | undefined;
  private managedWindowElements = new Map<Window, Set<Element>>();

  async startup(ctx: StartupContext): Promise<void> {
    this.pluginID = ctx.pluginID;
    this.rootURI = ctx.rootURI;

    try {
      this.paneID = await Zotero.PreferencePanes.register({
        pluginID: ctx.pluginID,
        id: "zotero-to-notebooklm-prefpane",
        src: "content/prefs/preferences.xhtml",
        scripts: ["content/prefs/preferences.js"],
        stylesheets: ["content/style/preferences.css"],
        image: "content/icons/icon.svg",
        label: "NotebookLM",
        helpURL: "https://github.com/Soohwan-Lee/zotero-to-notebooklm#readme",
      });
    } catch (err) {
      logger.error("Failed to register NotebookLM preference pane", err);
    }

    registerContextMenus(ctx.pluginID, () => this.openPreferences());

    for (const win of Zotero.getMainWindows()) {
      this.onMainWindowLoad(win);
    }

    logger.info(`Started v${ctx.version}`);
  }

  onMainWindowLoad(win: Window): void {
    try {
      win.MozXULElement?.insertFTLIfNeeded(FTL_FILE);
      const l10nLink = win.document.querySelector(`link[href="${FTL_FILE}"]`);
      if (l10nLink) {
        this.trackWindowElement(win, l10nLink);
      }

      if (this.rootURI) {
        const doc = win.document;
        const styleId = "zotero-to-notebooklm-tag-badge-css";
        if (!doc.getElementById(styleId)) {
          const link = doc.createElementNS("http://www.w3.org/1999/xhtml", "link");
          link.setAttribute("id", styleId);
          link.setAttribute("rel", "stylesheet");
          link.setAttribute("href", `${this.rootURI}content/style/tag-badge.css`);
          doc.documentElement.appendChild(link);
          this.trackWindowElement(win, link);
        }
      }
    } catch (err) {
      logger.error("Error setting up main window", err);
    }
  }

  onMainWindowUnload(win: Window): void {
    const tracked = this.managedWindowElements.get(win);
    if (tracked) {
      for (const el of tracked) {
        el.remove();
      }
      this.managedWindowElements.delete(win);
    }
  }

  shutdown(): void {
    unregisterContextMenus();
    if (this.paneID) {
      try {
        Zotero.PreferencePanes.unregister(this.paneID);
      } catch (err) {
        logger.warn(`Failed to unregister preference pane: ${String(err)}`);
      }
      this.paneID = undefined;
    }

    for (const win of Array.from(this.managedWindowElements.keys())) {
      this.onMainWindowUnload(win);
    }

    logger.info("Shutdown complete");
  }

  openPreferences(): void {
    Zotero.Utilities.Internal.openPreferences(this.paneID);
  }

  // Public helpers exposed for preferences UI & debugging
  checkBridgeHealth = checkBridgeHealth;
  loginNotebookLM = loginNotebookLM;
  logoutNotebookLM = logoutNotebookLM;
  listRemoteNotebooks = listRemoteNotebooks;
  runUploadWorkflow = runUploadWorkflow;
  openLinkedNotebook = openLinkedNotebook;

  private trackWindowElement(win: Window, el: Element): void {
    let set = this.managedWindowElements.get(win);
    if (!set) {
      set = new Set();
      this.managedWindowElements.set(win, set);
    }
    set.add(el);
  }
}
