/**
 * Pre-flight checks for the add-on.
 *
 * Catches the failure modes that are silent in-game (an item pointing at a
 * texture key that does not exist just renders as a purple square, a broken
 * import kills the entire script module with one line in the content log):
 *
 *   - every JSON file parses
 *   - manifests cross-reference each other's UUIDs, and all UUIDs are unique
 *   - every item's icon key exists in item_texture.json
 *   - every texture path in item_texture.json resolves to a real PNG
 *   - every attachable texture resolves
 *   - every relative import in the scripts resolves to a real file
 *   - every script file is syntactically valid ESM
 *
 *   node tools/validate.mjs
 */

import { readFileSync, existsSync, mkdtempSync, copyFileSync, rmSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join, dirname, resolve, relative, extname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BP = join(ROOT, "packs", "PlusUltra_BP");
const RP = join(ROOT, "packs", "PlusUltra_RP");

const problems = [];
const notes = [];

function fail(message) {
  problems.push(message);
}

async function walk(dir) {
  const out = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    fail(`${relative(ROOT, path)}: invalid JSON — ${err.message}`);
    return undefined;
  }
}

// ------------------------------------------------------------------- checks

async function checkJsonParses(files) {
  const jsonFiles = files.filter((f) => extname(f) === ".json");
  for (const file of jsonFiles) readJson(file);
  notes.push(`${jsonFiles.length} JSON files parsed`);
}

function checkManifests() {
  const bp = readJson(join(BP, "manifest.json"));
  const rp = readJson(join(RP, "manifest.json"));
  if (!bp || !rp) return;

  const bpUuid = bp.header.uuid;
  const rpUuid = rp.header.uuid;

  const bpDeps = (bp.dependencies ?? []).map((d) => d.uuid).filter(Boolean);
  const rpDeps = (rp.dependencies ?? []).map((d) => d.uuid).filter(Boolean);
  if (!bpDeps.includes(rpUuid)) fail("BP manifest does not depend on the RP uuid");
  if (!rpDeps.includes(bpUuid)) fail("RP manifest does not depend on the BP uuid");

  const all = [
    bp.header.uuid,
    ...bp.modules.map((m) => m.uuid),
    rp.header.uuid,
    ...rp.modules.map((m) => m.uuid)
  ];
  if (new Set(all).size !== all.length) fail("duplicate UUID across manifests/modules");

  const script = bp.modules.find((m) => m.type === "script");
  if (!script) fail("BP manifest has no script module");
  else if (!existsSync(join(BP, script.entry))) {
    fail(`script entry missing: ${script.entry}`);
  }

  const serverDep = (bp.dependencies ?? []).find((d) => d.module_name === "@minecraft/server");
  if (!serverDep) fail("BP manifest does not depend on @minecraft/server");
  else notes.push(`@minecraft/server ${serverDep.version}`);
}

async function checkItemTextures(files) {
  const atlasPath = join(RP, "textures", "item_texture.json");
  const atlas = readJson(atlasPath);
  if (!atlas) return;
  const keys = new Set(Object.keys(atlas.texture_data ?? {}));

  for (const [key, entry] of Object.entries(atlas.texture_data ?? {})) {
    const texturePath = join(RP, `${entry.textures}.png`);
    if (!existsSync(texturePath)) fail(`item_texture "${key}" → missing ${entry.textures}.png`);
  }

  const itemFiles = files.filter((f) => f.startsWith(join(BP, "items")) && f.endsWith(".json"));
  for (const file of itemFiles) {
    const data = readJson(file);
    const components = data?.["minecraft:item"]?.components ?? {};
    const icon = components["minecraft:icon"];
    const key = typeof icon === "string" ? icon : icon?.texture;
    if (!key) {
      fail(`${relative(ROOT, file)}: no minecraft:icon`);
      continue;
    }
    if (!keys.has(key)) fail(`${relative(ROOT, file)}: icon "${key}" not in item_texture.json`);
  }
  notes.push(`${itemFiles.length} items, ${keys.size} texture keys`);
}

async function checkAttachables(files) {
  const attachables = files.filter(
    (f) => f.startsWith(join(RP, "attachables")) && f.endsWith(".json")
  );
  for (const file of attachables) {
    const data = readJson(file);
    const textures = data?.["minecraft:attachable"]?.description?.textures ?? {};
    const path = textures.default;
    if (path && !path.startsWith("textures/misc") && !existsSync(join(RP, `${path}.png`))) {
      fail(`${relative(ROOT, file)}: missing ${path}.png`);
    }
  }
  notes.push(`${attachables.length} attachables`);
}

function checkImports(scriptFiles) {
  const importPattern = /(?:^|\n)\s*(?:import|export)[^'"\n]*from\s+["']([^"']+)["']|(?:^|\n)\s*import\s+["']([^"']+)["']/g;
  let count = 0;
  for (const file of scriptFiles) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1] ?? match[2];
      if (!specifier.startsWith(".")) continue; // @minecraft/* is engine-provided
      count += 1;
      const target = resolve(dirname(file), specifier);
      if (!existsSync(target)) {
        fail(`${relative(ROOT, file)}: import "${specifier}" does not resolve`);
      }
    }
  }
  notes.push(`${count} relative imports resolved`);
}

function checkSyntax(scriptFiles) {
  // `node --check` treats .mjs as ESM, so copy each file with that extension.
  const dir = mkdtempSync(join(tmpdir(), "plusultra-"));
  try {
    for (const file of scriptFiles) {
      const target = join(dir, `${Buffer.from(relative(ROOT, file)).toString("hex")}.mjs`);
      copyFileSync(file, target);
      const result = spawnSync(process.execPath, ["--check", target], { encoding: "utf8" });
      if (result.status !== 0) {
        fail(`${relative(ROOT, file)}: syntax error\n${(result.stderr ?? "").trim()}`);
      }
    }
    notes.push(`${scriptFiles.length} script files pass --check`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function checkQuirkManifest(scriptFiles) {
  const indexPath = join(BP, "scripts", "quirks", "index.js");
  const index = readFileSync(indexPath, "utf8");
  const quirkFiles = scriptFiles.filter(
    (f) => f.startsWith(join(BP, "scripts", "quirks")) && !f.endsWith("index.js")
  );
  for (const file of quirkFiles) {
    const name = file.split(/[\\/]/).pop();
    if (!index.includes(`./${name}`)) {
      fail(`quirks/index.js does not import ${name} — the quirk will never register`);
    }
  }
  notes.push(`${quirkFiles.length} quirks listed in the manifest`);
}

// -------------------------------------------------------------------- driver

const files = [...(await walk(BP)), ...(await walk(RP))];
const scriptFiles = files.filter((f) => f.endsWith(".js"));

await checkJsonParses(files);
checkManifests();
await checkItemTextures(files);
await checkAttachables(files);
checkImports(scriptFiles);
checkSyntax(scriptFiles);
checkQuirkManifest(scriptFiles);

for (const note of notes) console.log(`  ✓ ${note}`);

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  ✗ ${problem}`);
  process.exit(1);
}
console.log("\nvalidation passed");
