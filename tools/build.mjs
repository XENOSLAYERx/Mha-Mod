/**
 * Package the two packs into installable archives.
 *
 *   node tools/build.mjs
 *
 * Produces, in dist/:
 *   PlusUltra.mcaddon      both packs - the one to hand to players
 *   PlusUltra_BP.mcpack    behavior pack alone
 *   PlusUltra_RP.mcpack    resource pack alone
 */

import { readFileSync, mkdirSync, statSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join, dirname, resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { writeZip } from "./zip.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const PACKS = [
  { dir: join(ROOT, "packs", "PlusUltra_BP"), name: "PlusUltra_BP" },
  { dir: join(ROOT, "packs", "PlusUltra_RP"), name: "PlusUltra_RP" }
];

const IGNORE = new Set([".DS_Store", "Thumbs.db"]);

async function collect(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await collect(full)));
    else out.push(full);
  }
  return out;
}

function toEntries(files, baseDir, prefix = "") {
  return files.map((file) => ({
    name: prefix + relative(baseDir, file).split(sep).join("/"),
    data: readFileSync(file)
  }));
}

function human(bytes) {
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KiB`
    : `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

mkdirSync(DIST, { recursive: true });

const addonEntries = [];

for (const pack of PACKS) {
  const files = await collect(pack.dir);
  const mcpack = join(DIST, `${pack.name}.mcpack`);
  writeZip(mcpack, toEntries(files, pack.dir));
  console.log(`  ${pack.name}.mcpack   ${files.length} files, ${human(statSync(mcpack).size)}`);
  addonEntries.push(...toEntries(files, pack.dir, `${pack.name}/`));
}

const mcaddon = join(DIST, "PlusUltra.mcaddon");
writeZip(mcaddon, addonEntries);
console.log(
  `  PlusUltra.mcaddon    ${addonEntries.length} files, ${human(statSync(mcaddon).size)}`
);
console.log(`\nwrote ${relative(ROOT, DIST)}/`);
