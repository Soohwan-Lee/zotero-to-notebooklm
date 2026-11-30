export interface HealthEvent {
  event: "health";
  version: string;
  python_version: string;
  playwright_installed: boolean;
  authenticated: boolean;
  verified: boolean;
  account_email: string | null;
  storage_path: string;
}

export interface LoginStartedEvent {
  event: "login_started";
  storage_path: string;
  browser: string;
}

export interface LoginSucceededEvent {
  event: "login_succeeded";
  authenticated: boolean;
  storage_path: string;
  account_email: string | null;
}

export interface LogoutSucceededEvent {
  event: "logout_succeeded";
  authenticated: boolean;
  removed: boolean;
  storage_path: string;
}

export interface NotebookSummary {
  id: string;
  title: string;
  url: string;
}

export interface NotebooksEvent {
  event: "notebooks";
  notebooks: NotebookSummary[];
}

export interface StartEvent {
  event: "start";
  title: string;
  total_files: number;
  podcast: boolean;
}

export interface NotebookReadyEvent {
  event: "notebook_ready";
  notebook_id: string;
  notebook_url: string;
  title: string;
  created: boolean;
}

export interface SourceUploadingEvent {
  event: "source_uploading";
  index: number;
  total: number;
  path: string;
  filename: string;
}

export interface SourceUploadedEvent {
  event: "source_uploaded";
  index: number;
  total: number;
  path: string;
  filename: string;
  source_id: string;
}

export interface AudioGeneratingEvent {
  event: "audio_generating";
  notebook_id: string;
  language: string;
  length: string;
  format: string;
}

export interface AudioStartedEvent {
  event: "audio_started";
  notebook_id: string;
  task_id: string;
  language: string;
  length: string;
  format: string;
}

export interface AudioCompletedEvent {
  event: "audio_completed";
  notebook_id: string;
  task_id: string;
  audio_path: string;
}

export interface WarningEvent {
  event: "warning";
  code: string;
  message: string;
}

export interface DoneEvent {
  event: "done";
  notebook_id: string;
  notebook_url: string;
  title: string;
  uploaded_sources: Array<{ id: string; title: string; path: string }>;
  audio_requested: boolean;
  audio_task_id: string | null;
  audio_path: string | null;
  language: string | null;
  length: string | null;
  format: string | null;
}

export interface ErrorEvent {
  event: "error";
  code: string;
  message: string;
}

export type BridgeEvent =
  | HealthEvent
  | LoginStartedEvent
  | LoginSucceededEvent
  | LogoutSucceededEvent
  | NotebooksEvent
  | StartEvent
  | NotebookReadyEvent
  | SourceUploadingEvent
  | SourceUploadedEvent
  | AudioGeneratingEvent
  | AudioStartedEvent
  | AudioCompletedEvent
  | WarningEvent
  | DoneEvent
  | ErrorEvent;

export interface ParsedLineResult {
  events: BridgeEvent[];
  malformedLines: string[];
}

/**
 * Stateful incremental NDJSON line-buffer parser for streaming subprocess stdout.
 */
export class NdjsonLineParser {
  private buffer = "";

  push(chunk: string): ParsedLineResult {
    this.buffer += chunk;
    const events: BridgeEvent[] = [];
    const malformedLines: string[] = [];

    let newlineIndex = this.buffer.indexOf("\n");
    while (newlineIndex !== -1) {
      const line = this.buffer.slice(0, newlineIndex).trim();
      this.buffer = this.buffer.slice(newlineIndex + 1);
      if (line.length > 0) {
        this.parseLine(line, events, malformedLines);
      }
      newlineIndex = this.buffer.indexOf("\n");
    }

    return { events, malformedLines };
  }

  flush(): ParsedLineResult {
    const events: BridgeEvent[] = [];
    const malformedLines: string[] = [];
    const tail = this.buffer.trim();
    this.buffer = "";
    if (tail.length > 0) {
      this.parseLine(tail, events, malformedLines);
    }
    return { events, malformedLines };
  }

  private parseLine(line: string, events: BridgeEvent[], malformedLines: string[]): void {
    try {
      const parsed = JSON.parse(line) as Partial<BridgeEvent>;
      if (parsed && typeof parsed === "object" && typeof parsed.event === "string") {
        events.push(parsed as BridgeEvent);
      } else {
        malformedLines.push(line);
      }
    } catch {
      malformedLines.push(line);
    }
  }
}
