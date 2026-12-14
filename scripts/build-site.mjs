#!/usr/bin/env node
/**
 * Builds the customer flasher page into dist/:
 *   dist/index.html, app.js, config.js, style.css   (from site/)
 *   dist/esptool.js                                  (the bundled flashing library)
 *   dist/builds/...                                  (your firmware + generated index.json)
 *
 * Run `npm run site` (it builds the library first).
 */
import { cpSync, rmSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const dist = join(root, "dist");

if (!existsSync(join(root, "bundle.js"))) {
  console.error("bundle.js is missing. Run `npm run build` first (or just `npm run site`).");
  process.exit(1);
}

execFileSync(process.execPath, [join(root, "scripts/build-manifest.mjs")], { stdio: "inherit" });

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(root, "site"), dist, { recursive: true });
cpSync(join(root, "bundle.js"), join(dist, "esptool.js"));
cpSync(join(root, "builds"), join(dist, "builds"), {
  recursive: true,
  filter: (src) => !src.endsWith("README.md"),
});
writeFileSync(join(dist, ".nojekyll"), "");
console.log("Site written to dist/");
