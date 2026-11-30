import { logger } from "./logger";
import {
  BridgeEvent,
  DoneEvent,
  HealthEvent,
  LoginSucceededEvent,
  LogoutSucceededEvent,
  NdjsonLineParser,
  NotebookSummary,
} from "./ndjson";
import { readPrefs } from "./prefs";

export class BridgeClientError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "BridgeClientError";
    this.code = code;
  }
}

export interface UploadRequestOptions {
  pdfPaths: string[];
  title: string;
  notebookId?: string;
  podcast: boolean;
  language: string;
  length: "short" | "default" | "long";
  format: "deep-dive" | "brief" | "critique" | "debate";
  instructions?: string;
  wait?: boolean;
  downloadDir?: string;
}

interface SubprocessPipe {
  readString(): Promise<string>;
}

interface SubprocessProcess {
  stdout: SubprocessPipe;
  stderr?: SubprocessPipe;
  wait(): Promise<{ exitCode: number }>;
}

interface SubprocessModule {
  Subprocess: {
    call(options: {
      command: string;
      arguments: string[];
      environmentAppend?: Record<string, string>;
      stderr?: "pipe" | "stdout" | "inherit";
    }): Promise<SubprocessProcess>;
    pathSearch(command: string, options?: { environment?: Record<string, string> }): Promise<string>;
  };
}

export function buildBridgeCandidates(
  homeDir: string,
  platform: "mac" | "win" | "linux",
  explicitPath?: string,
): string[] {
  const candidates: string[] = [];
  const trimmed = explicitPath?.trim();
  if (trimmed) {
    candidates.push(trimmed);
  }

  if (platform === "win") {
    if (homeDir) {
      candidates.push(
        `${homeDir}\\.local\\bin\\zotero-notebooklm-bridge.exe`,
        `${homeDir}\\AppData\\Local\\Programs\\zotero-notebooklm-bridge\\zotero-notebooklm-bridge.exe`,
      );
    }
    return [...new Set(candidates)];
  }

  if (homeDir) {
    candidates.push(
      `${homeDir}/.local/bin/zotero-notebooklm-bridge`,
      `${homeDir}/.cargo/bin/zotero-notebooklm-bridge`,
      `${homeDir}/bin/zotero-notebooklm-bridge`,
    );
  }

  if (platform === "mac") {
    candidates.push(
      "/opt/homebrew/bin/zotero-notebooklm-bridge",
      "/usr/local/bin/zotero-notebooklm-bridge",
    );
  } else {
    candidates.push(
      "/usr/local/bin/zotero-notebooklm-bridge",
      "/usr/bin/zotero-notebooklm-bridge",
    );
  }

  return [...new Set(candidates)];
}

export function buildAugmentedPath(
  existingPath: string,
  homeDir: string,
  platform: "mac" | "win" | "linux",
): string {
  const sep = platform === "win" ? ";" : ":";
  const extraDirs =
    platform === "win"
      ? homeDir
        ? [`${homeDir}\\.local\\bin`, `${homeDir}\\.cargo\\bin`]
        : []
      : [
          ...(homeDir ? [`${homeDir}/.local/bin`, `${homeDir}/.cargo/bin`] : []),
          "/opt/homebrew/bin",
          "/opt/homebrew/sbin",
          "/usr/local/bin",
          "/usr/bin",
          "/bin",
        ];

  const currentParts = existingPath ? existingPath.split(sep).filter(Boolean) : [];
  const merged = [...new Set([...extraDirs, ...currentParts])];
  return merged.join(sep);
}

function getPlatform(): "mac" | "win" | "linux" {
  if (typeof Zotero !== "undefined") {
    if (Zotero.isWin) return "win";
    if (Zotero.isMac) return "mac";
  }
  return "linux";
}

function getHomeDir(): string {
  try {
    if (typeof Services !== "undefined") {
      return Services.dirsvc.get("Home", Ci.nsIFile).path || "";
    }
  } catch {
    // Fallback to env below.
  }
  try {
    if (typeof Services !== "undefined" && Services.env.exists("HOME")) {
      return Services.env.get("HOME");
    }
  } catch {
    // Ignore.
  }
  return "";
}

function getSubprocess(): SubprocessModule["Subprocess"] {
  const mod = ChromeUtils.importESModule("resource://gre/modules/Subprocess.sys.mjs") as SubprocessModule;
  return mod.Subprocess;
}

function pathExists(filePath: string): boolean {
  try {
    const nsFile = (
      Zotero as unknown as { File: { pathToFile(p: string): { exists(): boolean; isExecutable?(): boolean } } }
    ).File.pathToFile(filePath);
    return nsFile.exists();
  } catch {
    return false;
  }
}

export async function resolveBridgeCommand(explicitPath?: string): Promise<{
  command: string;
  environmentAppend: Record<string, string>;
}> {
  const platform = getPlatform();
  const homeDir = getHomeDir();
  const existingPath = typeof Services !== "undefined" ? Services.env.get("PATH") || "" : "";
  const augmentedPath = buildAugmentedPath(existingPath, homeDir, platform);

  const candidates = buildBridgeCandidates(homeDir, platform, explicitPath);
  for (const candidate of candidates) {
    if (pathExists(candidate)) {
      return {
        command: candidate,
        environmentAppend: { PATH: augmentedPath },
      };
    }
  }

  const Subprocess = getSubprocess();
  try {
    const found = await Subprocess.pathSearch("zotero-notebooklm-bridge", {
      environment: { PATH: augmentedPath },
    });
    if (found) {
      return {
        command: found,
        environmentAppend: { PATH: augmentedPath },
      };
    }
  } catch {
    // Fall through to structured error below.
  }

  throw new BridgeClientError(
    "BRIDGE_NOT_FOUND",
    "zotero-notebooklm-bridge executable was not found. Run scripts/setup-bridge.sh or set the bridge path in NotebookLM preferences.",
  );
}

async function runBridgeCommand(
  args: string[],
  onEvent?: (event: BridgeEvent) => void,
): Promise<{ events: BridgeEvent[]; exitCode: number }> {
  const prefs = readPrefs();
  const { command, environmentAppend } = await resolveBridgeCommand(prefs.bridgePath);
  const Subprocess = getSubprocess();

  logger.info(`Executing bridge: ${command} ${args.join(" ")}`);

  const proc = await Subprocess.call({
    command,
    arguments: args,
    environmentAppend,
    stderr: "pipe",
  });

  const parser = new NdjsonLineParser();
  const events: BridgeEvent[] = [];

  const handleParsed = (parsed: ReturnType<NdjsonLineParser["push"]>) => {
    for (const malformed of parsed.malformedLines) {
      logger.warn(`Ignoring non-JSON bridge output: ${malformed}`);
    }
    for (const ev of parsed.events) {
      events.push(ev);
      onEvent?.(ev);
    }
  };

  let stderrText = "";
  const readStderrPromise = (async () => {
    if (!proc.stderr) return;
    let chunk: string;
    while ((chunk = await proc.stderr.readString())) {
      stderrText += chunk;
    }
  })();

  let chunk: string;
  while ((chunk = await proc.stdout.readString())) {
    handleParsed(parser.push(chunk));
  }
  handleParsed(parser.flush());

  await readStderrPromise;
  const { exitCode } = await proc.wait();

  if (stderrText.trim()) {
    logger.info(`Bridge stderr: ${stderrText.trim()}`);
  }

  const errorEvent = [...events].reverse().find((ev) => ev.event === "error");
  if (errorEvent && errorEvent.event === "error") {
    throw new BridgeClientError(errorEvent.code, errorEvent.message);
  }

  if (exitCode !== 0) {
    throw new BridgeClientError(
      "BRIDGE_ERROR",
      stderrText.trim() || `Bridge exited with status ${exitCode}`,
    );
  }

  return { events, exitCode };
}

export async function checkBridgeHealth(verify = false): Promise<HealthEvent> {
  const args = verify ? ["health", "--verify"] : ["health"];
  const { events } = await runBridgeCommand(args);
  const health = events.find((ev): ev is HealthEvent => ev.event === "health");
  if (!health) {
    throw new BridgeClientError("BRIDGE_ERROR", "Bridge did not return a health event.");
  }
  return health;
}

export async function loginNotebookLM(options?: {
  browser?: "chromium" | "chrome" | "msedge";
  fresh?: boolean;
}): Promise<LoginSucceededEvent> {
  const args = ["login"];
  if (options?.browser) {
    args.push("--browser", options.browser);
  }
  if (options?.fresh) {
    args.push("--fresh");
  }
  const { events } = await runBridgeCommand(args);
  const succeeded = events.find((ev): ev is LoginSucceededEvent => ev.event === "login_succeeded");
  if (!succeeded) {
    throw new BridgeClientError("AUTH_REQUIRED", "Login did not complete.");
  }
  return succeeded;
}

export async function logoutNotebookLM(): Promise<LogoutSucceededEvent> {
  const { events } = await runBridgeCommand(["logout"]);
  const succeeded = events.find((ev): ev is LogoutSucceededEvent => ev.event === "logout_succeeded");
  if (!succeeded) {
    throw new BridgeClientError("BRIDGE_ERROR", "Logout did not confirm completion.");
  }
  return succeeded;
}

export async function listRemoteNotebooks(): Promise<NotebookSummary[]> {
  const { events } = await runBridgeCommand(["list-notebooks"]);
  const nbEvent = events.find((ev) => ev.event === "notebooks");
  if (!nbEvent || nbEvent.event !== "notebooks") {
    throw new BridgeClientError("BRIDGE_ERROR", "Bridge did not return notebook list.");
  }
  return nbEvent.notebooks;
}

export async function uploadToNotebookLM(
  options: UploadRequestOptions,
  onEvent?: (event: BridgeEvent) => void,
): Promise<DoneEvent> {
  const args: string[] = ["upload"];
  for (const pdf of options.pdfPaths) {
    args.push("--pdf", pdf);
  }
  args.push("--title", options.title);

  if (options.notebookId) {
    args.push("--notebook-id", options.notebookId);
  }
  if (options.podcast) {
    args.push("--podcast");
    args.push("--language", options.language);
    args.push("--length", options.length);
    args.push("--format", options.format);
    if (options.instructions?.trim()) {
      args.push("--instructions", options.instructions.trim());
    }
    if (options.wait) {
      args.push("--wait");
      if (options.downloadDir) {
        args.push("--download-dir", options.downloadDir);
      }
    }
  }

  const { events } = await runBridgeCommand(args, onEvent);
  const done = events.find((ev): ev is DoneEvent => ev.event === "done");
  if (!done) {
    throw new BridgeClientError("BRIDGE_ERROR", "Bridge finished without emitting a done event.");
  }
  return done;
}
