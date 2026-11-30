import { logger } from "./logger";
import { findLinkedNotebookUrl, openLinkedNotebook, runUploadWorkflow } from "./workflow";

export const ITEM_MENU_ID = "zotero-to-notebooklm-item-menu";
const XUL_NS = "http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul";

function getSelectedItems(): ZoteroItem[] {
  const pane = Zotero.getActiveZoteroPane();
  return pane ? pane.getSelectedItems() : [];
}

function uploadSelected(withPodcast: boolean): void {
  void runUploadWorkflow(getSelectedItems(), { withPodcast });
}

/**
 * Zotero 8+: register via MenuManager. The primary action ("Upload to NotebookLM")
 * is a top-level item so it is a single click; secondary actions live in a submenu.
 * Returns false when MenuManager is unavailable (Zotero 7) so callers can fall back.
 */
export function registerContextMenus(pluginID: string, openPreferences: () => void): boolean {
  if (!Zotero.MenuManager) {
    return false;
  }

  const enabledWhenSelected = (_event: unknown, context: { setEnabled(v: boolean): void }) => {
    context.setEnabled(getSelectedItems().length > 0);
  };

  Zotero.MenuManager.registerMenu({
    menuID: ITEM_MENU_ID,
    pluginID,
    target: "main/library/item",
    menus: [
      {
        menuType: "menuitem",
        l10nID: "zotero-notebooklm-menu-upload-only",
        icon: "content/icons/icon.svg",
        darkIcon: "content/icons/icon.svg",
        onShowing: enabledWhenSelected,
        onCommand: () => uploadSelected(false),
      },
      {
        menuType: "submenu",
        l10nID: "zotero-notebooklm-menu-root",
        menus: [
          {
            menuType: "menuitem",
            l10nID: "zotero-notebooklm-menu-upload-podcast",
            onShowing: enabledWhenSelected,
            onCommand: () => uploadSelected(true),
          },
          {
            menuType: "menuitem",
            l10nID: "zotero-notebooklm-menu-open-notebook",
            onShowing: (_event, context) => {
              context.setEnabled(Boolean(findLinkedNotebookUrl(getSelectedItems())));
            },
            onCommand: () => {
              openLinkedNotebook(getSelectedItems());
            },
          },
          { menuType: "separator" },
          {
            menuType: "menuitem",
            l10nID: "zotero-notebooklm-menu-settings",
            onCommand: () => openPreferences(),
          },
        ],
      },
    ],
  });
  return true;
}

/**
 * Zotero 7 fallback: append plain menuitems to the item context menu of one window.
 * Returns the created elements so the caller can remove them on unload/shutdown.
 */
export function addLegacyContextMenu(win: Window): Element[] {
  const doc = win.document;
  const popup = doc.getElementById("zotero-itemmenu");
  if (!popup) {
    logger.warn("zotero-itemmenu not found; legacy context menu skipped.");
    return [];
  }
  if (doc.getElementById("nlm-upload-only")) {
    return [];
  }

  const make = (id: string, l10nID: string, onCommand: () => void): Element => {
    const el = doc.createElementNS(XUL_NS, "menuitem");
    el.id = id;
    el.setAttribute("data-l10n-id", l10nID);
    el.addEventListener("command", onCommand);
    return el;
  };

  const elements = [
    doc.createElementNS(XUL_NS, "menuseparator"),
    make("nlm-upload-only", "zotero-notebooklm-menu-upload-only", () => uploadSelected(false)),
    make("nlm-upload-podcast", "zotero-notebooklm-menu-upload-podcast", () => uploadSelected(true)),
  ];
  for (const el of elements) {
    popup.appendChild(el);
  }
  return elements;
}

export function unregisterContextMenus(): void {
  try {
    Zotero.MenuManager?.unregisterMenu(ITEM_MENU_ID);
  } catch (err) {
    logger.warn(`Failed to unregister menu: ${String(err)}`);
  }
}
