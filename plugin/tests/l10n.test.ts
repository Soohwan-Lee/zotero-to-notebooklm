import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// XUL menuitem/button/checkbox show nothing unless their Fluent message has a `.label` attribute.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const xhtml = read("../content/prefs/preferences.xhtml");
const menus = read("../src/menus.ts");

const labelIds = new Set<string>([
  ...[...xhtml.matchAll(/<(?:menuitem|button|checkbox)\b[^>]*?data-l10n-id="([^"]+)"/gs)].map((m) => m[1]),
  ...[...menus.matchAll(/"(zotero-notebooklm-menu-[\w-]+)"/g)].map((m) => m[1]),
]);

describe.each(["en-US", "ko-KR"])("locale %s", (locale) => {
  const ftl = read(`../locale/${locale}/zotero-to-notebooklm.ftl`);
  it.each([...labelIds])("%s has a .label attribute", (id) => {
    expect(ftl).toMatch(new RegExp(`^${id} =\\n\\s+\\.label = \\S`, "m"));
  });
});
