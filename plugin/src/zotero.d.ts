export {};

declare global {
  interface ZoteroTagEntry {
    tag: string;
    type: number;
  }

  interface ZoteroCreator {
    firstName?: string;
    lastName?: string;
    name?: string;
    creatorType?: string;
  }

  interface ZoteroItem {
    id: number;
    libraryID: number;
    libraryKey: string;
    itemType: string;
    parentItemID: number | false;
    parentItem?: ZoteroItem | null;
    isRegularItem(): boolean;
    isAttachment(): boolean;
    isPDFAttachment(): boolean;
    isNote(): boolean;
    getField(field: string, unformatted?: boolean, includeBaseMapped?: boolean): string;
    getCreators(): ZoteroCreator[];
    getTags(): ZoteroTagEntry[];
    addTag(name: string, type?: number): boolean;
    getAttachments(includeTrashed?: boolean): number[];
    getBestAttachment(): Promise<ZoteroItem | null>;
    getFilePathAsync(): Promise<string | false>;
    getItemTypeIconName(): string;
    saveTx(options?: Record<string, unknown>): Promise<number>;
  }

  interface ZoteroTagColorInfo {
    color: string;
    position: number;
  }

  interface ZoteroProgressItem {
    setText(text: string): void;
    setProgress(percent: number): void;
    setError(): void;
    setItemTypeAndIcon(itemType: string, cssIcon?: string): void;
  }

  class ZoteroProgressWindow {
    constructor(options?: { closeOnClick?: boolean; window?: Window });
    ItemProgress: new (
      itemType: string | string[],
      text: string | string[],
      parentItemProgress?: ZoteroProgressItem,
    ) => ZoteroProgressItem;
    changeHeadline(text: string, cssIconKey?: string, postText?: string): void;
    show(): void;
    startCloseTimer(ms?: number, requireMouseOver?: boolean): void;
  }

  interface ZoteroMenuData {
    menuType: "menuitem" | "separator" | "submenu";
    l10nID?: string;
    label?: string;
    icon?: string;
    darkIcon?: string;
    enableForTabTypes?: string[];
    onShowing?: (event: Event, context: ZoteroMenuContext) => void;
    onCommand?: (event: Event, context: ZoteroMenuContext) => void;
    menus?: ZoteroMenuData[];
  }

  interface ZoteroMenuContext {
    menuElem?: Element;
    setVisible(visible: boolean): void;
    setEnabled(enabled: boolean): void;
    setL10nArgs?(l10nArgs: string): void;
    setIcon?(icon: string, darkIcon?: string): void;
  }

  interface ZoteroPane {
    getSelectedItems(onlyIDs?: boolean): ZoteroItem[];
    getSelectedCollection(): { id: number; libraryID: number } | null;
  }

  interface ZoteroNamespace {
    debug(msg: string, level?: number): void;
    log(msg: string, type?: string): void;
    logError(err: unknown): void;
    isMac: boolean;
    isWin: boolean;
    isLinux: boolean;
    ProgressWindow: typeof ZoteroProgressWindow;
    Prefs: {
      get(pref: string, global?: boolean): unknown;
      set(pref: string, value: unknown, global?: boolean): void;
      clear(pref: string, global?: boolean): void;
    };
    Tags: {
      MAX_COLORED_TAGS?: number;
      getColor(libraryID: number, name: string): ZoteroTagColorInfo | false;
      getColors(libraryID: number): Map<string, ZoteroTagColorInfo>;
      setColor(
        libraryID: number,
        name: string,
        color: string | false,
        position?: number,
      ): Promise<void>;
    };
    Items: {
      get(id: number): ZoteroItem;
      get(ids: number[]): ZoteroItem[];
      getAsync?(ids: number[]): Promise<ZoteroItem[]>;
    };
    Attachments: {
      LINK_MODE_LINKED_URL: number;
      linkFromURL(options: {
        url: string;
        parentItemID?: number;
        title?: string;
        contentType?: string;
        saveOptions?: Record<string, unknown>;
      }): Promise<ZoteroItem>;
      importFromFile(options: {
        file: string;
        parentItemID?: number;
        title?: string;
        contentType?: string;
      }): Promise<ZoteroItem>;
    };
    MenuManager?: {
      registerMenu(options: {
        menuID: string;
        pluginID: string;
        target: string;
        menus: ZoteroMenuData[];
      }): void;
      unregisterMenu(menuID: string): void;
    };
    PreferencePanes: {
      register(options: {
        pluginID: string;
        id?: string;
        src: string;
        label?: string;
        image?: string;
        scripts?: string[];
        stylesheets?: string[];
        helpURL?: string;
      }): Promise<string>;
      unregister(paneID: string): void;
    };
    Utilities: {
      Internal: {
        openPreferences(paneID?: string): void;
      };
    };
    getMainWindow(): Window | null;
    getMainWindows(): Window[];
    getActiveZoteroPane(): ZoteroPane | null;
    launchURL(url: string): void;
    NotebookLMBridge?: unknown;
  }

  const Zotero: ZoteroNamespace;

  const Services: {
    env: {
      get(name: string): string;
      exists(name: string): boolean;
    };
    dirsvc: {
      get(prop: string, iface: unknown): { path: string };
    };
    wm: {
      getMostRecentWindow(type: string): Window | null;
    };
    scriptloader: {
      loadSubScript(url: string, target?: object): void;
    };
  };

  const Ci: {
    nsIFile: unknown;
  };

  const ChromeUtils: {
    importESModule<T = unknown>(uri: string): T;
  };

  const MozXULElement:
    | {
        insertFTLIfNeeded(file: string): void;
      }
    | undefined;

  interface Window {
    MozXULElement?: {
      insertFTLIfNeeded(file: string): void;
    };
    ZoteroPane?: ZoteroPane;
    Zotero_NotebookLM_Preferences?: {
      init(): void;
    };
  }
}
