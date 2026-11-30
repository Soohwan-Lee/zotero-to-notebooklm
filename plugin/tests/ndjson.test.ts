import { describe, expect, it } from "vitest";
import { NdjsonLineParser } from "../src/ndjson";

describe("NdjsonLineParser", () => {
  it("parses chunked NDJSON streams with Korean UTF-8 characters", () => {
    const parser = new NdjsonLineParser();

    const first = parser.push('{"event":"start","title":"한국어 ');
    expect(first.events).toEqual([]);
    expect(first.malformedLines).toEqual([]);

    const second = parser.push('논문 요약","total_files":1,"podcast":true}\n{"event":"done"');
    expect(second.events).toEqual([
      {
        event: "start",
        title: "한국어 논문 요약",
        total_files: 1,
        podcast: true,
      },
    ]);

    const third = parser.push(',"notebook_id":"nb-1","notebook_url":"https://notebooklm.google.com/notebook/nb-1","title":"T","uploaded_sources":[],"audio_requested":true,"audio_task_id":"t-1","audio_path":null,"language":"ko","length":"long","format":"deep-dive"}\n');
    expect(third.events).toHaveLength(1);
    expect(third.events[0].event).toBe("done");
  });

  it("records malformed lines without breaking subsequent valid lines", () => {
    const parser = new NdjsonLineParser();
    const res = parser.push(
      'not-json-warning\n{"not_an_event":1}\n{"event":"health","version":"0.1.0","python_version":"3.13","playwright_installed":true,"authenticated":false,"verified":false,"account_email":null,"storage_path":"/tmp/s.json"}\n',
    );
    expect(res.malformedLines).toEqual(["not-json-warning", '{"not_an_event":1}']);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].event).toBe("health");
  });

  it("flushes trailing line without final newline", () => {
    const parser = new NdjsonLineParser();
    expect(parser.push('{"event":"error","code":"AUTH_REQUIRED","message":"Sign in"}').events).toEqual([]);
    const tail = parser.flush();
    expect(tail.events).toEqual([
      { event: "error", code: "AUTH_REQUIRED", message: "Sign in" },
    ]);
  });
});
