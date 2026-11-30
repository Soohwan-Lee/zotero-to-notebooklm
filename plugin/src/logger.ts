const PREFIX = "[NotebookLM]";

export const logger = {
  info(message: string): void {
    if (typeof Zotero !== "undefined") {
      Zotero.debug(`${PREFIX} ${message}`);
    }
  },
  warn(message: string): void {
    if (typeof Zotero !== "undefined") {
      Zotero.log(`${PREFIX} ${message}`, "warning");
    }
  },
  error(message: string, err?: unknown): void {
    if (typeof Zotero !== "undefined") {
      Zotero.log(`${PREFIX} ${message}`, "error");
      if (err !== undefined) {
        Zotero.logError(err);
      }
    }
  },
};
