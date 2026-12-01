import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Zotero rejects the .xpi ("could not be installed ... incompatible") if any of these are missing.
describe("manifest.json", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  const zotero = manifest.applications?.zotero ?? {};

  it("declares the fields Zotero requires for installation", () => {
    expect(zotero.id).toBeTruthy();
    expect(zotero.update_url).toMatch(/^https:\/\//);
    expect(zotero.strict_max_version).toBeTruthy();
  });

  it("is listed in updates.json at the same version", () => {
    const updates = JSON.parse(readFileSync(new URL("../../updates.json", import.meta.url), "utf8"));
    const versions = updates.addons[zotero.id].updates.map((u: { version: string }) => u.version);
    expect(versions).toContain(manifest.version);
  });
});
