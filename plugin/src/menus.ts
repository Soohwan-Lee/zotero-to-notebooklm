import { logger } from "./logger";
import { findLinkedNotebookUrl, openLinkedNotebook, runUploadWorkflow } from "./workflow";

export const ITEM_MENU_ID = "zotero-to-notebooklm-item-menu";

function getSelectedItems(): ZoteroItem[] {
  const pane = Zotero.getActiveZoteroPane();
  return pane ? pane.getSelectedItems() : [];
}

export function registerContextMenus(
  pluginID: string,
  openPreferences: () => void,
): void {
  if (!Zotero.MenuManager) {
    logger.warn("Zotero.MenuManager unavailable; context menu registration skipped.");
    return;
  }

  Zotero.MenuManager.registerMenu({
    menuID: ITEM_MENU_ID,
    pluginID,
    target: "main/library/item",
    menus: [
      {
        menuType: "submenu",
        l10nID: "zotero-notebooklm-menu-root",
        icon: "content/icons/icon.svg",
        darkIcon: "content/icons/icon.svg",
        menus: [
          {
            menuType: "menuitem",
            l10nID: "zotero-notebooklm-menu-upload-podcast",
            onShowing: (_event, context) => {
              context.setEnabled(getSelectedItems().length > 0);
            },
            onCommand: () => {
              void runUploadWorkflow(getSelectedItems(), { withPodcast: true });
            },
          },
          {
            menuType: "menuitem",
            l10nID: "zotero-notebooklm-menu-upload-only",
            onShowing: (_event, context) => {
              context.setEnabled(getSelectedItems().length > 0);
            },
            onCommand: () => {
              void runUploadWorkflow(getSelectedItems(), { withPodcast: false });
            },
          },
          {
            menuType: "separator",
          },
          {
            menuType: "menuitem",
            l10nID: "zotero-notebooklm-menu-open-notebook",
            onShowing: (_event, context) => {
              const linked = findLinkedNotebookUrl(getSelectedItems());
              context.setEnabled(Boolean(linked));
            },
            onCommand: () => {
              openLinkedNotebook(getSelectedItems());
            },
          },
          {
            menuType: "menuitem",
            l10nID: "zotero-notebooklm-menu-settings",
            onCommand: () => {
              openPreferences();
            },
          },
        ],
      },
    ],
  });
}

export function unregisterContextMenus(): void {
  try {
    Zotero.MenuManager?.unregisterMenu(ITEM_MENU_ID);
  } catch (err) {
    logger.warn(`Failed to unregister menu: ${String(err)}`);
  }
}
