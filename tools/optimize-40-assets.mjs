// 4.0.0 speed pass.
// 1. Every PNG/JPEG in the world and in the goldwater-assets module is re-encoded to WebP, with a
//    size cap that fits its role (token 512, portrait 1024, journal image 1600, map 3840).
// 2. Byte-identical images are deduplicated.
// 3. Every path in the world database, its compendium packs, world.json and the module manifests is
//    rewritten to the new name (raw and URI-encoded forms).
// 4. LevelDB collections are compacted.
// Documents are verified to be otherwise untouched: every stored value is compared with the
// pre-optimization snapshot after replacing asset paths with the hash of their bytes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORLD = path.join(ROOT, 'build/world-v40');
const MODULE = path.join(ROOT, 'build/goldwater-assets');
const WORLD_PREFIX = 'worlds/goldwater-cuckold/';
const MODULE_PREFIX = 'modules/goldwater-assets/';
const IMG = /\.(png|jpe?g)$/i;
const MIN_SIZE = 30 * 1024;
const MB = (n) => n / 1048576;
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const decode = (p) => { try { return decodeURI(p); } catch { return p; } };
// Windows keeps a file locked for a moment after sharp reads it
const rmRetry = (abs) => {
  for (let i = 0; i < 10; i++) {
    try { fs.rmSync(abs); return; } catch (e) { if (i === 9) throw e; }
    const until = Date.now() + 150; while (Date.now() < until) { /* wait */ }
  }
};

const withDb = async (dir, fn) => {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  try { return await fn(db); } finally { await db.close(); }
};

const walk = (dir, base, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else if (e.isFile()) out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
};

const capFor = (rel) => {
  const lower = rel.toLowerCase();
  if (/\/assets\/scenes\//.test(lower)) return 3840;
  if (/map|карта/.test(lower)) return 3840;
  if (/token/.test(lower)) return 512;
  if (/portrait/.test(lower)) return 1024;
  if (/\/(pages|inline)\//.test(lower)) return 1600;
  if (/\/naselenie\//.test(lower)) return 1024;
  return 2048;
};
const qualityFor = (rel) => {
  const lower = rel.toLowerCase();
  if (/token|portrait|naselenie/.test(lower)) return 90;
  if (/\/(pages|inline)\//.test(lower)) return 84;
  return 86;
};

// ---------- snapshot of every stored document, for the final integrity check
const collections = [];
for (const base of ['data', 'packs']) {
  const dir = path.join(WORLD, base);
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) collections.push({ label: `${base}/${name}`, dir: full });
  }
}
const snapshot = new Map();
for (const c of collections) {
  const docs = new Map();
  await withDb(c.dir, async (db) => { for await (const [k, v] of db.iterator()) docs.set(k, v); });
  snapshot.set(c.label, docs);
}
console.log(`snapshot: ${collections.length} collections, ${[...snapshot.values()].reduce((a, m) => a + m.size, 0)} documents`);

// ---------- phase 1: re-encode
const src = []; // { base, prefix, rel, abs, size, digest }
const stats = { converted: 0, deduped: 0, kept: 0, skipped: 0, before: 0, after: 0 };
for (const [base, prefix] of [[WORLD, WORLD_PREFIX], [MODULE, MODULE_PREFIX]]) {
  for (const rel of walk(base, base).filter((r) => IMG.test(r) && !r.startsWith('data/') && !r.startsWith('packs/'))) {
    const abs = path.join(base, rel);
    let st; try { st = fs.lstatSync(abs); } catch { continue; }
    if (!st.isFile()) continue;
    src.push({ base, prefix, rel, abs, size: st.size, digest: sha(fs.readFileSync(abs)) });
  }
}
console.log(`images found: ${src.length}`);

const renames = new Map(); // old URL -> new URL
const identity = new Map(); // URL -> content hash
const outPathOf = new Map(); // old URL -> final absolute path
for (const [i, f] of src.entries()) {
  const url = f.prefix + f.rel;
  identity.set(url, f.digest);
  stats.before += f.size;
  if (f.size < MIN_SIZE) { stats.skipped++; stats.after += f.size; outPathOf.set(url, f.abs); continue; }
      let out;
  try {
    out = await sharp(fs.readFileSync(f.abs))
      .resize({ width: capFor(f.rel), height: capFor(f.rel), fit: 'inside', withoutEnlargement: true })
      .webp({ quality: qualityFor(f.rel), alphaQuality: 90, effort: 5, smartSubsample: true })
      .toBuffer();
  } catch (e) {
    console.log('  skip', f.rel, e.message);
    stats.skipped++; stats.after += f.size; outPathOf.set(url, f.abs); continue;
  }
  if (out.length >= f.size * 0.9) { stats.kept++; stats.after += f.size; outPathOf.set(url, f.abs); continue; }
  let newRel = f.rel.replace(IMG, '.webp');
  if (fs.existsSync(path.join(f.base, newRel))) newRel = f.rel.replace(IMG, '-opt.webp');
  const newAbs = path.join(f.base, newRel);
  fs.writeFileSync(newAbs, out);
  rmRetry(f.abs);
  renames.set(url, f.prefix + newRel);
  identity.set(f.prefix + newRel, f.digest);
  outPathOf.set(url, newAbs);
  stats.converted++;
  stats.after += out.length;
  if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${src.length} processed`);
}
console.log(`converted ${stats.converted}, kept ${stats.kept}, skipped ${stats.skipped} (small or no gain)`);
console.log(`images ${MB(stats.before).toFixed(1)} MB -> ${MB(stats.after).toFixed(1)} MB before dedupe`);

// ---------- phase 2: dedupe identical files
const dupes = new Map(); // final URL -> survivor URL
for (const [base, prefix] of [[WORLD, WORLD_PREFIX], [MODULE, MODULE_PREFIX]]) {
  const groups = new Map();
  for (const f of src) {
    if (f.base !== base || f.size < MIN_SIZE) continue;
    const finalUrl = (renames.get(prefix + f.rel) || prefix + f.rel);
    const finalAbs = outPathOf.get(prefix + f.rel);
    if (!finalAbs || !fs.existsSync(finalAbs)) continue;
    const list = groups.get(f.digest) || [];
    list.push({ finalUrl, finalAbs, size: fs.statSync(finalAbs).size });
    groups.set(f.digest, list);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => b.size - a.size); // keep the largest (best quality)
    const keeper = list[0];
    for (const dup of list.slice(1)) {
      dupes.set(dup.finalUrl, keeper.finalUrl);
      identity.set(dup.finalUrl, identity.get(dup.finalUrl));
      const keeperAbs = outPathOf.get(dup.finalUrl);
      if (fs.existsSync(dup.finalAbs)) rmRetry(dup.finalAbs);
      stats.after -= dup.size;
      stats.deduped++;
    }
  }
}
// a file that kept its name but lost a duplicate copy needs its own entry too
for (const [from, to] of dupes) renames.set(from, to);
// resolve chains: old path -> converted path -> deduplicated keeper
for (const [from, to] of [...renames]) {
  let target = to;
  for (let i = 0; i < 8 && dupes.has(target); i++) target = dupes.get(target);
  renames.set(from, target);
}
console.log(`deduplicated ${stats.deduped} files, images now ${MB(stats.after).toFixed(1)} MB`);

// ---------- phase 3: rewrite references
const pairs = [];
for (const [from, to] of renames) {
  pairs.push([from, to]);
  try { pairs.push([encodeURI(from), encodeURI(to)]); } catch { /* ignore */ }
}
const rewrite = (text) => {
  let changed = false;
  let result = text;
  for (const [from, to] of pairs) {
    if (from === to) continue;
    if (result.includes(from)) { result = result.split(from).join(to); changed = true; }
  }
  return { result, changed };
};

let docsChanged = 0;
for (const c of collections) {
  const updates = [];
  await withDb(c.dir, async (db) => {
    for await (const [k, v] of db.iterator()) {
      const { result, changed } = rewrite(v);
      if (changed) updates.push([k, result]);
    }
  });
  if (!updates.length) continue;
  const db = new ClassicLevel(c.dir, { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  try { for (const [k, v] of updates) await db.put(k, v); } finally { await db.close(); }
  docsChanged += updates.length;
  console.log(`  ${c.label}: ${updates.length} documents updated`);
}

const worldJsonPath = path.join(WORLD, 'world.json');
fs.writeFileSync(worldJsonPath, rewrite(fs.readFileSync(worldJsonPath, 'utf8')).result);
let textFiles = 0;
for (const base of [WORLD, MODULE]) {
  for (const rel of walk(base, base)) {
    if (!/\.(json|js|mjs|cjs|css|html|hbs|md|txt|yml|yaml)$/i.test(rel)) continue;
    if (rel.startsWith('data/') || rel.startsWith('packs/')) continue;
    const abs = path.join(base, rel);
    const before = fs.readFileSync(abs, 'utf8');
    const { result, changed } = rewrite(before);
    if (changed) { fs.writeFileSync(abs, result); textFiles++; }
  }
}
console.log(`documents rewritten: ${docsChanged}, text files rewritten: ${textFiles}`);

// ---------- phase 4: compaction
for (const c of collections) {
  const db = new ClassicLevel(c.dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open();
  await db.compactRange('', '\uffff');
  await db.close();
}

// ---------- verify: only asset paths changed, and only between files with the same bytes
const normalizers = [];
for (const [url, digest] of identity) {
  const placeholder = `\u0000asset:${digest}`;
  normalizers.push([url, placeholder]);
  try { normalizers.push([encodeURI(url), placeholder]); } catch { /* ignore */ }
}
normalizers.sort((a, b) => b[0].length - a[0].length);
const normalize = (text) => {
  let result = text;
  for (const [url, placeholder] of normalizers) if (result.includes(url)) result = result.split(url).join(placeholder);
  return result;
};
let mismatch = 0, verified = 0;
for (const c of collections) {
  const before = snapshot.get(c.label);
  await withDb(c.dir, async (db) => {
    let count = 0;
    for await (const [k, v] of db.iterator()) {
      if (!before.has(k)) { console.log('NEW KEY', c.label, k); mismatch++; continue; }
      count++;
      verified++;
      if (normalize(v) !== normalize(before.get(k))) { mismatch++; if (mismatch < 6) console.log('CHANGED', c.label, k); }
    }
    if (count !== before.size) { console.log('KEY COUNT', c.label, before.size, count); mismatch++; }
  });
}
console.log(`verified ${verified} documents, mismatches: ${mismatch}`);

// ---------- reference audit + report
const refs = new Set();
const scanStrings = (node) => {
  if (node == null) return;
  if (typeof node === 'string') { if (/^(worlds|modules)\//.test(node)) refs.add(node); return; }
  if (Array.isArray(node)) { for (const v of node) scanStrings(v); return; }
  if (typeof node === 'object') for (const v of Object.values(node)) scanStrings(v);
};
for (const c of collections) {
  await withDb(c.dir, async (db) => {
    for await (const [, v] of db.iterator()) {
      if (!v.startsWith('{') && !v.startsWith('[')) continue;
      let doc; try { doc = JSON.parse(v); } catch { continue; }
      scanStrings(doc);
    }
  });
}
const missing = [];
for (const p of refs) {
  const clean = decode(p);
  let file = null;
  if (clean.startsWith(WORLD_PREFIX)) file = path.join(WORLD, clean.slice(WORLD_PREFIX.length));
  else if (clean.startsWith(MODULE_PREFIX)) file = path.join(MODULE, clean.slice(MODULE_PREFIX.length));
  if (file && !fs.existsSync(file)) missing.push(clean);
}
console.log(`references: ${refs.size}, missing: ${missing.length}`);
for (const m of missing.slice(0, 10)) console.log('  MISSING', m);

fs.mkdirSync(path.join(ROOT, 'audit'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'audit/optimize-40.json'), JSON.stringify({
  converted: stats.converted,
  deduped: stats.deduped,
  kept: stats.kept,
  skipped: stats.skipped,
  imageBytesBefore: stats.before,
  imageBytesAfter: stats.after,
  documentsRewritten: docsChanged,
  verified,
  mismatch,
  references: refs.size,
  missing,
  renames: [...renames],
}, null, 2));
if (mismatch || missing.length) process.exitCode = 1;
