import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import JSZip from "jszip";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const buildDir = path.join(pluginRoot, "build");
const distDir = path.join(repoRoot, "dist");
const outXpi = path.join(distDir, "zotero-to-notebooklm.xpi");

function copyRecursive(src, dst) {
  if (!fs.existsSync(src)) {
    return;
  }
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dst, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function addDirectoryToZip(zip, rootDir, currentDir = rootDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(rootDir, fullPath).split(path.sep).join("/");
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, rootDir, fullPath);
    } else {
      zip.file(relPath, fs.readFileSync(fullPath));
    }
  }
}

async function main() {
  fs.rmSync(buildDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(buildDir, "content", "prefs"), { recursive: true });
  fs.mkdirSync(distDir, { recursive: true });

  // Copy static assets first; esbuild outputs write compiled bundles afterward.
  for (const file of ["manifest.json", "bootstrap.js", "prefs.js"]) {
    copyRecursive(path.join(pluginRoot, file), path.join(buildDir, file));
  }
  copyRecursive(path.join(pluginRoot, "content"), path.join(buildDir, "content"));
  copyRecursive(path.join(pluginRoot, "locale"), path.join(buildDir, "locale"));

  await build({
    entryPoints: [path.join(pluginRoot, "src", "index.ts")],
    bundle: true,
    platform: "browser",
    format: "iife",
    target: ["es2022"],
    outfile: path.join(buildDir, "content", "zotero-to-notebooklm.js"),
    logLevel: "info",
  });

  await build({
    entryPoints: [path.join(pluginRoot, "src", "preferences.ts")],
    bundle: true,
    platform: "browser",
    format: "iife",
    target: ["es2022"],
    outfile: path.join(buildDir, "content", "prefs", "preferences.js"),
    logLevel: "info",
  });

  const zip = new JSZip();
  addDirectoryToZip(zip, buildDir);
  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
  });
  fs.writeFileSync(outXpi, buffer);
  console.log(`Built ${outXpi} (${buffer.byteLength} bytes)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
