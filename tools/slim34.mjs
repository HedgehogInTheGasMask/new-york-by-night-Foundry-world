// 3.4.0 slimming pass.
// 1. Parent documents keep a copy of their embedded collections (items/pages/sounds/tokens…) next to
//    the separate LevelDB keys — Foundry stores them separately, so the copy is pure bloat. Strip it.
// 2. Delete asset files whose name does not appear anywhere in the world database, in the packs or
//    in the manifests. The check is a literal basename search over every stored value (raw and
//    URL-encoded), so journal HTML, macros, playlist paths and module settings all count.
// Dry run by default; --apply deletes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const MODULE = path.join(ROOT, 'build/goldwater-assets');
const APPLY = process.argv.includes('--apply');

const withDb = async (dir, fn) => { const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' }); await db.open(); try { return await fn(db); } finally { await db.close(); } };

// ---------- 1. strip duplicated embedded copies
const EMBED = {
  actors: ['items', 'effects'],
  journal: ['pages'],
  playlists: ['sounds'],
  scenes: ['tokens', 'walls', 'lights', 'notes', 'tiles', 'sounds', 'drawings', 'regions', 'templates'],
  items: ['effects'],
  macros: [],
  messages: [],
  folders: [],
  settings: [],
  users: [],
};
let strippedBytes = 0;
const stripReport = [];
for (const [col, names] of Object.entries(EMBED)) {
  if (!names.length) continue;
  const dir = path.join(BUILD, 'data', col);
  await withDb(dir, async (db) => {
    const updates = [];
    for await (const [k, v] of db.iterator()) {
      const key = k.toString('utf8');
      if (key.split('!')[2]?.includes('.')) continue;      // embedded key
      const doc = JSON.parse(v.toString('utf8'));
      let touched = false;
      for (const n of names) {
        const val = doc[n];
        if (val === undefined) continue;
        // a leftover id string (older build wrote "items": "<id>") is always junk
        if (typeof val === 'string') {
          strippedBytes += JSON.stringify(val).length;
          stripReport.push(`${col}/${doc.name ?? doc._id}: ${n} = "${val}"`);
          delete doc[n]; touched = true; continue;
        }
        // an array of raw id strings is a leftover, not content
        if (Array.isArray(val) && val.length && val.every(x => typeof x === 'string')) {
          strippedBytes += JSON.stringify(val).length;
          stripReport.push(`${col}/${doc.name ?? doc._id}: ${n} = [${val.length} ids]`);
          delete doc[n]; touched = true; continue;
        }
        // an array of full documents would be a real copy; only drop arrays without ids
        if (Array.isArray(val) && val.length && val.every(x => x && typeof x === 'object' && !x._id)) {
          strippedBytes += JSON.stringify(val).length;
          stripReport.push(`${col}/${doc.name ?? doc._id}: ${n} x${val.length} (id-less copies)`);
          delete doc[n]; touched = true;
        }
      }
      if (touched) updates.push([key, doc]);
    }
    if (APPLY) for (const [k, d] of updates) await db.put(k, Buffer.from(JSON.stringify(d)));
    else if (updates.length) console.log(`would strip ${col}: ${updates.length} docs`);
  });
}
console.log(`embedded copies stripped: ${(strippedBytes / 1048576).toFixed(1)} MB across ${stripReport.length} documents`);
if (!APPLY) for (const r of stripReport.slice(0, 8)) console.log('   ', r);

// ---------- 2. unused files
const raw = [];
for (const col of fs.readdirSync(path.join(BUILD, 'data'))) {
  const dir = path.join(BUILD, 'data', col);
  if (!fs.statSync(dir).isDirectory()) continue;
  await withDb(dir, async (db) => { for await (const [, v] of db.iterator()) raw.push(v.toString('utf8')); });
}
for (const pack of fs.readdirSync(path.join(BUILD, 'packs'))) {
  await withDb(path.join(BUILD, 'packs', pack), async (db) => { for await (const [, v] of db.iterator()) raw.push(v.toString('utf8')); });
}
raw.push(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
const haystack = raw.join('\n').toLowerCase();
console.log(`reference haystack: ${(haystack.length / 1048576).toFixed(0)} MB`);

const walk = (dir, base, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
};

const KEEP = [/^data\//, /^packs\//, /^world\.json$/, /-thumb\.webp$/, /\.db$/, /^README/i];
const unused = [];
for (const [root, label] of [[BUILD, 'world'], [MODULE, 'module']]) {
  for (const f of walk(root, root)) {
    if (KEEP.some(re => re.test(f))) continue;
    const base = path.basename(f).toLowerCase();
    if (!base || base.startsWith('.')) continue;
    const enc = encodeURIComponent(path.basename(f)).toLowerCase();
    if (haystack.includes(base) || haystack.includes(enc)) continue;
    unused.push({ label, f, abs: path.join(root, f), bytes: fs.statSync(path.join(root, f)).size });
  }
}
const totalUnused = unused.reduce((s, u) => s + u.bytes, 0);
console.log(`unused files: ${unused.length}, ${(totalUnused / 1048576).toFixed(1)} MB`);
for (const u of unused.sort((a, b) => b.bytes - a.bytes).slice(0, 25)) console.log(`   ${(u.bytes / 1024).toFixed(0).padStart(7)}K ${u.label}/${u.f}`);

if (APPLY) {
  for (const u of unused) fs.rmSync(u.abs, { force: true });
  // remove now-empty directories
  const prune = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const p = path.join(dir, e.name);
      prune(p);
      if (!fs.readdirSync(p).length) fs.rmdirSync(p);
    }
  };
  for (const root of [BUILD, MODULE]) for (const d of ['assets']) { const p = path.join(root, d); if (fs.existsSync(p)) prune(p); }
  fs.writeFileSync(path.resolve(ROOT, '..', 'audit/slim34-deleted.json'), JSON.stringify(unused.map(({ label, f, bytes }) => ({ label, f, bytes })), null, 2));
  console.log('applied: files deleted, empty directories pruned');
}
