// Asset audit for the 3.4.0 slimming pass.
//  - collect every path-looking string from the world data (all collections, docs + embedded),
//    the world manifest, and the four compendium packs;
//  - resolve it against build/world-v3 and build/goldwater-assets;
//  - report unreferenced files, duplicates by sha256, and totals.
// Usage: node tools/audit34-assets.mjs [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORLD = path.join(ROOT, 'build/world-v3');
const MODULE = path.join(ROOT, 'build/goldwater-assets');

const walkFiles = (dir, base = dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
};

const strings = (v, out = new Set()) => {
  if (typeof v === 'string') out.add(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out);
  return out;
};

const readCol = async (dir) => {
  const out = [];
  try {
    const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
    await db.open();
    try { for await (const [, v] of db.iterator()) out.push(JSON.parse(v.toString('utf8'))); } finally { await db.close(); }
  } catch { /* empty collection */ }
  return out;
};

const refs = new Set();
const addRef = (s) => {
  if (!s || typeof s !== 'string' || s.length < 3) return;
  let str = s;
  try { str = decodeURIComponent(s); } catch { /* keep raw */ }
  const re = /(?:worlds|modules|systems)\/[^\n"'<>|]+|assets\/[^\n"'<>|]+/gi;
  for (const m of str.match(re) ?? []) refs.add(m.trim().replace(/[.,;)\]]+$/, ''));
};

const dataDir = path.join(WORLD, 'data');
for (const name of fs.readdirSync(dataDir)) {
  if (!fs.statSync(path.join(dataDir, name)).isDirectory()) continue;
  for (const doc of await readCol(path.join(dataDir, name))) for (const s of strings(doc)) addRef(s);
}
for (const s of strings(JSON.parse(fs.readFileSync(path.join(WORLD, 'world.json'), 'utf8')))) addRef(s);

const packRefs = new Map();
for (const pack of fs.readdirSync(path.join(WORLD, 'packs'))) {
  const docs = await readCol(path.join(WORLD, 'packs', pack));
  let n = 0;
  for (const doc of docs) for (const s of strings(doc)) { const before = refs.size; addRef(s); if (refs.size !== before) n++; }
  packRefs.set(pack, { docs: docs.length, refHits: n });
}

// resolve: worlds/goldwater-cuckold/x -> WORLD/x ; modules/goldwater-assets/x -> MODULE/x
const resolved = new Map(); // absolute path -> refs
const unresolved = [];
for (const r of refs) {
  let cands = [];
  if (r.startsWith('worlds/goldwater-cuckold/')) cands = [path.join(WORLD, r.slice('worlds/goldwater-cuckold/'.length))];
  else if (r.startsWith('modules/goldwater-assets/')) cands = [path.join(MODULE, r.slice('modules/goldwater-assets/'.length))];
  else if (r.startsWith('modules/') || r.startsWith('systems/') || r.startsWith('icons/') || r.startsWith('ui/') || r.startsWith('fonts/')) continue;
  else if (r.startsWith('assets/')) cands = [path.join(WORLD, r), path.join(MODULE, r)];
  else continue;
  const hit = cands.find(c => { try { return fs.statSync(c).isFile(); } catch { return false; } });
  if (hit) resolved.set(hit, r); else unresolved.push(r);
}

const shaCache = new Map();
const sha = (p) => {
  if (shaCache.has(p)) return shaCache.get(p);
  const h = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  shaCache.set(p, h);
  return h;
};

const report = { refs: refs.size, unresolved: [...new Set(unresolved)].sort(), packs: Object.fromEntries(packRefs) };
for (const [label, root] of [['world', WORLD], ['module', MODULE]]) {
  const files = walkFiles(root).filter(f => !f.startsWith('data/') && !f.startsWith('packs/'));
  const groups = new Map();
  let total = 0, unusedBytes = 0, unusedCount = 0, dupWaste = 0;
  const unused = [], byHash = new Map();
  for (const f of files) {
    const abs = path.join(root, f);
    const size = fs.statSync(abs).size;
    total += size;
    const used = resolved.has(abs);
    if (!used) { unusedBytes += size; unusedCount++; unused.push({ file: f, bytes: size }); }
    const h = sha(abs);
    if (!byHash.has(h)) byHash.set(h, []);
    byHash.get(h).push({ file: f, bytes: size, used });
  }
  for (const [, list] of byHash) {
    if (list.length < 2) continue;
    // keep the largest (or a used one) and count the rest as waste
    const sorted = [...list].sort((a, b) => (b.used - a.used) || (b.bytes - a.bytes));
    for (const d of sorted.slice(1)) dupWaste += d.bytes;
    groups.set(list[0].file, list.map(x => `${x.file}${x.used ? ' [used]' : ''}`));
  }
  report[label] = {
    files: files.length,
    bytes: total,
    unusedCount,
    unusedBytes,
    dupWaste,
    unused: unused.sort((a, b) => b.bytes - a.bytes),
    duplicateGroups: [...groups.entries()].map(([k, v]) => ({ hash: sha(path.join(root, k)), files: v })),
  };
}
console.log(JSON.stringify({
  refs: report.refs,
  unresolved: report.unresolved.length,
  unresolvedSample: report.unresolved.slice(0, 40),
  packs: report.packs,
  world: { files: report.world.files, mb: +(report.world.bytes / 1048576).toFixed(1), unusedCount: report.world.unusedCount, unusedMB: +(report.world.unusedBytes / 1048576).toFixed(1), dupMB: +(report.world.dupWaste / 1048576).toFixed(1) },
  module: { files: report.module.files, mb: +(report.module.bytes / 1048576).toFixed(1), unusedCount: report.module.unusedCount, unusedMB: +(report.module.unusedBytes / 1048576).toFixed(1), dupMB: +(report.module.dupWaste / 1048576).toFixed(1) },
}, null, 2));
const outIdx = process.argv.indexOf('--json');
if (outIdx > 0) fs.writeFileSync(process.argv[outIdx + 1], JSON.stringify(report, null, 2));
