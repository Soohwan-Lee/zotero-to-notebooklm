"use strict";

/* global Zotero, Services */

const LOG_PREFIX = "[NotebookLM] ";

function log(msg) {
  if (typeof Zotero !== "undefined") {
    Zotero.debug(`${LOG_PREFIX}${msg}`);
  }
}

function install({ version }) {
  log(`Installed v${version}`);
}

async function startup({ id, resourceURI, rootURI = resourceURI.spec, version }) {
  log(`Starting v${version}`);
  Services.scriptloader.loadSubScript(rootURI + "content/zotero-to-notebooklm.js");
  await Zotero.NotebookLMBridge?.startup({ pluginID: id, rootURI, version });
}

function onMainWindowLoad({ window }) {
  Zotero.NotebookLMBridge?.onMainWindowLoad(window);
}

function onMainWindowUnload({ window }) {
  Zotero.NotebookLMBridge?.onMainWindowUnload(window);
}

function shutdown({ version }) {
  log(`Shutting down v${version}`);
  Zotero.NotebookLMBridge?.shutdown();
  if (typeof Zotero !== "undefined") {
    delete Zotero.NotebookLMBridge;
  }
}

function uninstall({ version }) {
  log(`Uninstalled v${version}`);
}
