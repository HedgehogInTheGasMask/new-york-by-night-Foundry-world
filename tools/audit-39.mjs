// Audit 3.9.0: every asset path referenced by the world must resolve to a shipped file, and the
// document counts must match 3.8.0. Catches broken links after the base64 extraction.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const WORLD = path.resolve('build/world-v39');
const MODULE = path.resolve('build/goldwater-assets');
const refs = new Map(); // path -> occurrences

const isAssetKey = (k) => /^(img|src|thumb|background|foreground|path|audio|video|texture)$/i.test(k) ||
  /\.(png|jpe?g|gif|webp|svg|avif|mp3|ogg|wav|m4a|webm|mp4|pdf|mpd)$/i.test(String(k));

function walk(node, key, out) {
  if (node == null) return;
  if (typeof node === 'string') {
    if (key && isAssetKey(key) && /^(worlds|modules|systems|assets)\//.test(node)) out.push(node);
    return;
  }
  if (Array.isArray(node)) { for (const v of node) walk(v, key, out); return; }
  if (typeof node === 'object') { for (const [k, v] of Object.entries(node)) walk(v, k, out); }
}

async function read(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  const rows = [];
  for await (const [k, v] of db.iterator()) rows.push([k, v]);
  await db.close();
  return rows;
}

const counts = {};
for (const coll of fs.readdirSync(path.join(WORLD, 'data'))) {
  const rows = await read(path.join(WORLD, 'data', coll));
  counts[coll] = rows.length;
  for (const [k, v] of rows) {
    if (!v || !v.startsWith('{')) continue;
    let doc; try { doc = JSON.parse(v); } catch { continue; }
    const out = [];
    walk(doc, '', out);
    for (const p of out) refs.set(decodeURI(p), (refs.get(decodeURI(p)) || 0) + 1);
    if (coll === 'actors' && /^!actors![^.]+$/.test(k)) counts.__actorsTop = (counts.__actorsTop || 0) + 1;
  }
}
const world = JSON.parse(fs.readFileSync(path.join(WORLD, 'world.json'), 'utf8'));
if (world.background) refs.set(decodeURI(world.background), 1);

const missing = [];
for (const [p, n] of [...refs].sort()) {
  let full = null;
  if (p.startsWith('worlds/goldwater-cuckold/')) full = path.join(WORLD, p.slice('worlds/goldwater-cuckold/'.length));
  else if (p.startsWith('modules/goldwater-assets/')) full = path.join(MODULE, p.slice('modules/goldwater-assets/'.length));
  if (!full) continue;
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) missing.push({ p, n });
}
const packs = (world.packs || []).map((p) => ({ name: p.name, ok: fs.existsSync(path.join(WORLD, p.path)) }));
const result = {
  version: world.version,
  counts,
  referencedAssets: refs.size,
  missing,
  packs,
  worldAssets: fs.readdirSync(path.join(WORLD, 'assets')),
  inlineFiles: fs.readdirSync(path.join(WORLD, 'assets', 'inline')).length,
};
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/audit-39.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ...result, missing: missing.slice(0, 20), missingCount: missing.length }, null, 2));
