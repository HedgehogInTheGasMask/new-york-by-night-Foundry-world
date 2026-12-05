// Build Goldwater cuckold 3.9.0 from build/world-v38.
//
// The 3.8.0 world embedded every pasted portrait and handout as a base64 data URI inside
// actor HTML fields (system.description / system.appearance / system.details) and inside the
// embedded item documents. That made the actor collection 174 MB, which is what a client has
// to fetch at login and what makes the hosted server drop the session. Here every data URI is
// extracted to a real file under the world's own assets folder and replaced with its path.
// The text of every sheet stays byte-identical; only the image sources change.
//
// Usage: node tools/build-39.mjs [--apply]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ClassicLevel } from 'classic-level';

const APPLY = process.argv.includes('--apply');
const SRC = path.resolve('build/world-v38');
const DST = path.resolve('build/world-v39');
const VERSION = '3.9.0';
const WORLD_ID = 'goldwater-cuckold';
const INLINE_DIR = path.join(DST, 'assets', 'inline');
const INLINE_URL = `worlds/${WORLD_ID}/assets/inline`;

const EXT = {
  png: '.png', jpeg: '.jpg', jpg: '.jpg', gif: '.gif', webp: '.webp',
  'svg+xml': '.svg', avif: '.avif', bmp: '.bmp',
};
const DATA_URI = /data:(image|audio|video)\/([a-z0-9.+-]+);base64,[A-Za-z0-9+/=]+/gi;

const stats = { images: 0, unique: 0, bytesWritten: 0, byCollection: {} };
const written = new Map(); // sha -> public path

function materialize(mimeSub, b64) {
  const hash = crypto.createHash('sha256').update(b64).digest('hex').slice(0, 16);
  const rel = `inline/${hash}${EXT[mimeSub.toLowerCase()] || '.bin'}`;
  const pub = `${INLINE_URL}/${hash}${EXT[mimeSub.toLowerCase()] || '.bin'}`;
  if (!written.has(hash)) {
    const buf = Buffer.from(b64, 'base64');
    if (APPLY) {
      const file = path.join(INLINE_DIR, `${hash}${EXT[mimeSub.toLowerCase()] || '.bin'}`);
      if (!fs.existsSync(file)) fs.writeFileSync(file, buf);
    }
    written.set(hash, { pub, bytes: buf.length, rel });
    stats.unique++;
    stats.bytesWritten += buf.length;
  }
  return written.get(hash).pub;
}

function replaceInString(str) {
  if (!str || str.length < 200 || !str.includes(';base64,')) return str;
  return str.replace(DATA_URI, (whole, kind, sub) => {
    const b64 = whole.slice(whole.indexOf('base64,') + 7);
    stats.images++;
    return materialize(sub, b64);
  });
}

let touched = 0;
function walk(node) {
  if (node == null) return node;
  if (typeof node === 'string') return replaceInString(node);
  if (Array.isArray(node)) {
    let changed = false;
    const out = node.map((v) => {
      const nv = walk(v);
      if (nv !== v) changed = true;
      return nv;
    });
    return changed ? out : node;
  }
  if (typeof node === 'object') {
    let changed = false;
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      const nv = walk(v);
      if (nv !== v) changed = true;
      out[k] = nv;
    }
    return changed ? out : node;
  }
  return node;
}

const dirSize = (p) => fs.readdirSync(p).reduce((s, f) => {
  const fp = path.join(p, f);
  const st = fs.statSync(fp);
  return s + (st.isFile() ? st.size : 0);
}, 0);

const plan = [];
if (APPLY) {
  console.log(`copying ${SRC} -> ${DST}`);
  fs.rmSync(DST, { recursive: true, force: true });
  fs.cpSync(SRC, DST, { recursive: true });
  fs.mkdirSync(INLINE_DIR, { recursive: true });
}
for (const coll of fs.readdirSync(path.join(SRC, 'data'))) {
  const dir = path.join(SRC, 'data', coll);
  if (!fs.statSync(dir).isDirectory()) continue;
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  const rows = [];
  for await (const [key, value] of db.iterator()) rows.push([key, value]);
  await db.close();
  let changed = 0;
  const updates = [];
  for (const [key, value] of rows) {
    if (!value || !value.startsWith('{')) continue;
    let doc;
    try { doc = JSON.parse(value); } catch { continue; }
    const next = walk(doc);
    if (next !== doc) {
      updates.push([key, JSON.stringify(next)]);
      changed++;
    }
  }
  plan.push({ coll, rows: rows.length, changed, updates, before: dirSize(dir) });
  console.log(`${coll.padEnd(10)} docs ${String(rows.length).padStart(4)}  rewritten ${String(changed).padStart(4)}  ${(dirSize(dir) / 1048576).toFixed(1)}M`);
}

console.log(`\nimage references: ${stats.images}, unique files: ${stats.unique}, extracted: ${(stats.bytesWritten / 1048576).toFixed(1)} MB`);
const totalChanged = plan.reduce((a, p) => a + p.changed, 0);
if (!APPLY) {
  console.log('dry run — pass --apply to write build/world-v39');
  process.exit(0);
}
if (!totalChanged) throw new Error('nothing to rewrite');

for (const p of plan) {
  if (!p.updates.length) continue;
  const db = new ClassicLevel(path.join(DST, 'data', p.coll), { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open();
  const batch = db.batch();
  for (const [key, value] of p.updates) batch.put(key, value);
  await batch.write();
  await db.close();
  touched += p.changed;
}

const worldFile = path.join(DST, 'world.json');
const world = JSON.parse(fs.readFileSync(worldFile, 'utf8'));
world.version = VERSION;
fs.writeFileSync(worldFile, JSON.stringify(world, null, 2) + '\n');

const report = {
  version: VERSION,
  actors: plan.find((p) => p.coll === 'actors')?.rows ?? 0,
  rewrittenDocs: touched,
  imageRefs: stats.images,
  uniqueImages: stats.unique,
  extractedBytes: stats.bytesWritten,
  before: Object.fromEntries(plan.map((p) => [p.coll, p.before])),
  after: Object.fromEntries(plan.map((p) => [p.coll, dirSize(path.join(DST, 'data', p.coll))])),
};
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/build-39.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
