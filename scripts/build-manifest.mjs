#!/usr/bin/env node
/**
 * Scans the builds/ folder and writes builds/index.json, the list of firmware
 * versions the web flasher shows to customers.
 *
 * You never need to edit index.json by hand. It is regenerated automatically by
 * the GitHub Pages workflow every time you push to main. To preview locally:
 *     npm run manifest
 *
 * Supported layouts inside builds/ (see builds/README.md for details):
 *
 *   builds/v6.05/                      <- one folder per version (recommended)
 *       vesc_express.bin               app            -> 0x20000
 *       bootloader.bin                 (optional)     -> 0x0
 *       partition-table.bin            (optional)     -> 0x8000
 *       ota_data_initial.bin           (optional)     -> 0xf000
 *       flasher_args.json              (optional) exact offsets from the ESP-IDF build
 *       info.json                      (optional) title / description / date / recommended
 *       notes.md                       (optional) release notes shown to customers
 *
 *   builds/vesc_express_v6.05.bin      <- a single loose .bin file also works
 *   builds/vesc_express_v6.05_merged.bin   names containing "merged" or "full"
 *                                          are treated as a complete image at 0x0
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, basename, extname, posix } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const buildsDir = process.argv[2] ? process.argv[2] : join(root, "builds");

// Default VESC Express (ESP32-C3) flash layout, from vesc_express partition_ota_*.csv:
// nvs 0x9000, otadata 0xf000, phy_init 0x11000, ota_0 0x20000
const DEFAULT_OFFSETS = {
  "bootloader.bin": 0x0,
  "partition-table.bin": 0x8000,
  "partition_table.bin": 0x8000,
  "partitions.bin": 0x8000,
  "ota_data_initial.bin": 0xf000,
};
const APP_OFFSET = 0x20000;
const OTADATA_OFFSET = 0xf000;
const OTADATA_SIZE = 0x2000;

const isMerged = (name) => /merged|full|factory/i.test(name);

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    console.warn(`  ! Could not parse ${path}: ${e.message}`);
    return null;
  }
}

/** Compare by the version number in the name (6.10 > 6.9), then by name. */
function versionOf(id) {
  const m = /(\d+(?:\.\d+)+)/.exec(id);
  return m ? m[1] : "0";
}
function compareVersions(a, b) {
  return (
    versionOf(a).localeCompare(versionOf(b), undefined, { numeric: true }) ||
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
  );
}
const isPrerelease = (s) => /alpha|beta|rc|test|dev|preview/i.test(s);

function prettyTitle(id) {
  return id
    .replace(/\.bin$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\bvesc express\b/i, "VESC Express")
    .trim();
}

/** Offsets from an ESP-IDF build/flasher_args.json, keyed by file basename. */
function offsetsFromFlasherArgs(path) {
  const args = readJson(path);
  if (!args || !args.flash_files) return {};
  const map = {};
  for (const [offset, file] of Object.entries(args.flash_files)) {
    map[basename(file)] = parseInt(offset, 16);
  }
  return map;
}

function fileEntry(relPath, absPath, offset) {
  return {
    name: basename(relPath),
    path: relPath,
    offset,
    offsetHex: "0x" + offset.toString(16),
    size: statSync(absPath).size,
    sha256: sha256(absPath),
  };
}

function finalize(entry) {
  const offsets = new Set(entry.files.map((f) => f.offset));
  const hasFullImage = offsets.has(0x0) && entry.files.some((f) => f.offset === 0 && isMerged(f.name));
  // When only the app is written, reset otadata so the device boots the new image
  // even if a previous over-the-air update left it running from ota_1.
  entry.resetOtaData = !hasFullImage && offsets.has(APP_OFFSET) && !offsets.has(OTADATA_OFFSET);
  entry.files.sort((a, b) => a.offset - b.offset);
  entry.totalSize = entry.files.reduce((n, f) => n + f.size, 0);
  return entry;
}

function scanFolder(dirName) {
  const abs = join(buildsDir, dirName);
  const names = readdirSync(abs);
  const info = existsSync(join(abs, "info.json")) ? readJson(join(abs, "info.json")) || {} : {};
  const argOffsets = existsSync(join(abs, "flasher_args.json"))
    ? offsetsFromFlasherArgs(join(abs, "flasher_args.json"))
    : {};
  const custom = info.offsets || {}; // info.json may also pin offsets: { "file.bin": "0x20000" }

  const bins = names.filter((n) => extname(n).toLowerCase() === ".bin");
  if (bins.length === 0) {
    console.warn(`  ! builds/${dirName}/ has no .bin files, skipping`);
    return null;
  }

  const files = [];
  for (const name of bins) {
    let offset;
    if (custom[name] !== undefined) offset = parseInt(custom[name]);
    else if (argOffsets[name] !== undefined) offset = argOffsets[name];
    else if (DEFAULT_OFFSETS[name.toLowerCase()] !== undefined) offset = DEFAULT_OFFSETS[name.toLowerCase()];
    else if (isMerged(name)) offset = 0x0;
    else offset = APP_OFFSET;
    files.push(fileEntry(posix.join(dirName, name), join(abs, name), offset));
  }

  // Guard against two files landing on the same address.
  const seen = new Map();
  for (const f of files) {
    if (seen.has(f.offset)) {
      console.error(`  ✗ builds/${dirName}/: ${f.name} and ${seen.get(f.offset)} both map to ${f.offsetHex}. Skipping this version.`);
      return null;
    }
    seen.set(f.offset, f.name);
  }

  let notes = info.notes || "";
  if (!notes && existsSync(join(abs, "notes.md"))) notes = readFileSync(join(abs, "notes.md"), "utf8").trim();

  return finalize({
    id: dirName,
    title: info.title || prettyTitle(dirName),
    description: info.description || "",
    notes,
    date: info.date || statSync(abs).mtime.toISOString().slice(0, 10),
    recommended: !!info.recommended,
    hidden: !!info.hidden,
    files,
  });
}

function scanLooseFile(name) {
  const abs = join(buildsDir, name);
  const offset = isMerged(name) ? 0x0 : APP_OFFSET;
  return finalize({
    id: name,
    title: prettyTitle(name),
    description: "",
    notes: "",
    date: statSync(abs).mtime.toISOString().slice(0, 10),
    recommended: false,
    hidden: false,
    files: [fileEntry(name, abs, offset)],
  });
}

if (!existsSync(buildsDir)) {
  console.error(`No builds folder at ${buildsDir}`);
  process.exit(1);
}

console.log(`Scanning ${buildsDir}`);
const firmwares = [];
for (const name of readdirSync(buildsDir)) {
  if (name.startsWith(".") || name.startsWith("_")) continue;
  const abs = join(buildsDir, name);
  const st = statSync(abs);
  let entry = null;
  if (st.isDirectory()) entry = scanFolder(name);
  else if (extname(name).toLowerCase() === ".bin") entry = scanLooseFile(name);
  if (entry && !entry.hidden) {
    firmwares.push(entry);
    console.log(`  ✓ ${entry.title}: ${entry.files.map((f) => `${f.name}@${f.offsetHex}`).join(", ")}${entry.resetOtaData ? " (+otadata reset)" : ""}`);
  }
}

// Newest first. If nothing is marked recommended, the newest stable (non-beta) version is.
firmwares.sort((a, b) => compareVersions(b.id, a.id));
if (firmwares.length && !firmwares.some((f) => f.recommended)) {
  (firmwares.find((f) => !isPrerelease(f.id + " " + f.title)) || firmwares[0]).recommended = true;
}

const out = { generated: new Date().toISOString(), chip: "ESP32-C3", firmwares };
writeFileSync(join(buildsDir, "index.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote builds/index.json with ${firmwares.length} firmware version(s).`);
