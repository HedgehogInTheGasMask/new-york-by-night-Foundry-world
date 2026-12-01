// Build Goldwater cuckold 3.6.0 data: base = 3.5.0 build, plus the two NPCs that
// only exist in the local world, plus the two image changes.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const ROOT = 'build';
const BASE = path.join(ROOT, 'world-v3');
const OUT = path.join(ROOT, 'world-v36');
const SRC = 'C:/Users/user1/AppData/Local/Temp/w36/src'; // intact local world (copy), read-only

fs.rmSync(OUT, { recursive: true, force: true });
for (const c of ['data', 'packs', 'assets']) fs.cpSync(path.join(BASE, c), path.join(OUT, c), { recursive: true });
fs.copyFileSync(path.join(BASE, 'world.json'), path.join(OUT, 'world.json'));

const stripLocks = (d) => {
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) stripLocks(p);
    else if (e.name === 'LOCK') fs.rmSync(p, { force: true });
  }
};
stripLocks(path.join(OUT, 'data'));

async function withDb(dir, fn, create = false) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: create });
  await db.open();
  try { return await fn(db); } finally { await db.close(); }
}

const readAll = async (dir) => {
  const top = new Map(), items = new Map();
  await withDb(dir, async (db) => {
    for await (const [k, v] of db.iterator()) {
      const key = k.toString('utf8');
      const text = v.toString('utf8');
      if (!text || text === 'null') continue;
      let doc; try { doc = JSON.parse(text); } catch { continue; }
      let m = key.match(/^!actors!([^.]+)$/);
      if (m) { top.set(m[1], doc); continue; }
      m = key.match(/^!actors\.items!([^.]+)\.(.+)$/);
      if (m) { if (!items.has(m[1])) items.set(m[1], new Map()); items.get(m[1]).set(m[2], doc); }
    }
  });
  return { top, items };
};

const src = await readAll(path.join(SRC, 'actors'));
const tgtDir = path.join(OUT, 'data/actors');
const tgt = await readAll(tgtDir);

// folders that exist in the target, so restored actors land in a real folder
const folderIds = new Set();
await withDb(path.join(OUT, 'data/folders'), async (db) => {
  for await (const [, v] of db.iterator()) {
    const d = JSON.parse(v.toString('utf8'));
    folderIds.add(d._id);
  }
});

const report = { restoredActors: [], restoredItems: 0, missingFolder: [], images: {} };
const norm = (s) => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const tgtNames = new Set([...tgt.top.values()].map((a) => norm(a.name)));

// 1. bring back actors that exist in the local world but were dropped from the build
const batch = [];
for (const [id, a] of src.top) {
  if (tgt.top.has(id) || tgtNames.has(norm(a.name))) continue;
  const doc = JSON.parse(JSON.stringify(a));
  if (doc.folder && !folderIds.has(doc.folder)) {
    report.missingFolder.push({ name: doc.name, folder: doc.folder });
    doc.folder = null;
  }
  batch.push([`!actors!${id}`, doc]);
  let n = 0;
  for (const [iid, it] of src.items.get(id) ?? new Map()) {
    batch.push([`!actors.items!${id}.${iid}`, it]);
    n++;
  }
  report.restoredItems += n;
  report.restoredActors.push({ id, name: doc.name, items: n, folder: doc.folder ?? null, folderMissing: !doc.folder });
}

await withDb(tgtDir, async (db) => {
  const b = db.batch();
  for (const [k, doc] of batch) b.put(Buffer.from(k, 'utf8'), Buffer.from(JSON.stringify(doc), 'utf8'));
  if (batch.length) await b.write();
}, true);

// 2. image changes
const IMG_DIR = path.join(OUT, 'assets/v36/portraits');
fs.mkdirSync(IMG_DIR, { recursive: true });
const KERN_SRC = 'C:/Users/user1/Desktop/Файлы с призывом к аллаху/млп ролёвка книги ниги/wod vtm/Кёрн Вискард фон Дарриер.png';
fs.copyFileSync(KERN_SRC, path.join(IMG_DIR, 'kern_viskard_portrait.png'));
const KERN_IMG = 'worlds/goldwater-cuckold/assets/v36/portraits/kern_viskard_portrait.png';
const JOHN_TOP = 'worlds/goldwater-cuckold/assets/v33/tokens/john-clair_topdown.png';

await withDb(tgtDir, async (db) => {
  const b = db.batch();
  for await (const [k, v] of db.iterator()) {
    if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
    const doc = JSON.parse(v.toString('utf8'));
    let changed = false;

    if (doc.name === 'Кёрн Вискард фон Дарриер') {
      doc.img = KERN_IMG; // Actor Portrait only: token and variants stay untouched
      changed = true;
      report.images.kern = { id: doc._id, img: doc.img, token: doc.prototypeToken?.texture?.src,
        variants: (doc.flags?.['token-variants']?.variants ?? []).map((x) => x.imgSrc) };
    }

    if (doc.name === 'Джон Клэр') {
      const variants = (doc.flags?.['token-variants']?.variants ?? []).filter((x) => x.imgSrc !== 'worlds/goldwater-cuckold/assets/tokens/vtm_ny2000/08_indep/giovanni.png');
      doc.prototypeToken.texture.src = JOHN_TOP;
      doc.flags = doc.flags ?? {};
      doc.flags['token-variants'] = doc.flags['token-variants'] ?? {};
      doc.flags['token-variants'].variants = variants;
      changed = true;
      report.images.john = { id: doc._id, img: doc.img, token: doc.prototypeToken.texture.src,
        variants: variants.map((x) => x.imgSrc) };
    }

    if (changed) b.put(k, Buffer.from(JSON.stringify(doc), 'utf8'));
  }
  await b.write();
});

// 3. version
const worldPath = path.join(OUT, 'world.json');
const w = JSON.parse(fs.readFileSync(worldPath, 'utf8'));
w.version = '3.6.0';
w.lastPlayed = 'Tue Dec 01 2026 12:36:18 GMT+0300 (Москва, стандартное время)';
fs.writeFileSync(worldPath, JSON.stringify(w, null, 2) + '\n');
report.version = w.version;
report.actors = tgt.top.size + report.restoredActors.length;

fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/build-36.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
