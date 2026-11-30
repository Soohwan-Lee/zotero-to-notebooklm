import { ZoteroNotebookLMAddon } from "./addon";

if (typeof Zotero !== "undefined") {
  Zotero.NotebookLMBridge = new ZoteroNotebookLMAddon();
}

export { ZoteroNotebookLMAddon };
