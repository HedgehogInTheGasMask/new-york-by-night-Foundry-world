// Read-only inventory for the 3.2.0 work: every actor with its portrait field,
// main token, existing Token Variant Art variants, and the asset files that
// plausibly belong to it. Prints JSON to audit/v32-inventory.json.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(import.meta.dir, '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const ASSETS = path.join(ROOT, 'build/goldwater-assets');

const listDirs = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);

const resolveAsset = (src) => {
  if (typeof src !== 'string' || !src) return null;
  let clean = src;
  clean = clean.replace(/^worlds\/goldwater-cuckold\//, '');
  clean = clean.replace(/^modules\/goldwater-assets\//, '');
  clean = clean.replace(/^assets\//, 'assets/');
  const candidates = [
    path.join(ASSETS, clean),
    path.join(BUILD, clean),
    path.join(ASSETS, decodeURIComponent(clean)),
    path.join(BUILD, decodeURIComponent(clean)),
  ];
  return candidates.find(c => fs.existsSync(c)) ?? null;
};

async function withDb(dir, fn) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  try { return await fn(db); } finally { await db.close(); }
}

const folders = new Map();
await withDb(path.join(BUILD, 'data/folders'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    const doc = JSON.parse(v.toString('utf8'));
    folders.set(doc._id, doc);
  }
});

const actors = [];
await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
    const doc = JSON.parse(v.toString('utf8'));
    const variants = doc.flags?.['token-variants']?.variants ?? [];
    actors.push({
      id: doc._id,
      name: doc.name,
      type: doc.type,
      folder: doc.folder ? (folders.get(doc.folder)?.name ?? doc.folder) : null,
      img: doc.img ?? null,
      imgExists: !!resolveAsset(doc.img),
      imgFile: resolveAsset(doc.img) ? path.relative(ASSETS, resolveAsset(doc.img)).replace(/\\/g, '/') : null,
      main: doc.prototypeToken?.texture?.src ?? null,
      mainExists: !!resolveAsset(doc.prototypeToken?.texture?.src),
      variants: variants.map(x => ({ imgSrc: x.imgSrc, names: x.names, exists: !!resolveAsset(x.imgSrc) })),
    });
  }
});

// Every file in the world-of-darkness asset root, grouped by base name.
const portraitDir = path.join(ASSETS, 'assets/worldofdarkness/goldwater-cuckold');
const files = fs.existsSync(portraitDir) ? fs.readdirSync(portraitDir) : [];
const byBase = new Map();
for (const f of files) {
  const m = /^(.+?)(_token)?\.(png|PNG|jpe?g|webp|gif)$/.exec(f);
  if (!m) continue;
  const base = m[1].toLowerCase();
  if (!byBase.has(base)) byBase.set(base, []);
  byBase.get(base).push(f);
}

// Attach the candidate files whose base name matches the actor name (normalised).
const norm = (s) => s.toLowerCase().replace(/[«»"'’“”]/g, '').replace(/\s+/g, ' ').trim();
for (const a of actors) {
  const key = norm(a.name);
  a.candidateFiles = (byBase.get(key) ?? []).sort();
}

const out = {
  counts: {
    actors: actors.length,
    withVariants: actors.filter(a => a.variants.length).length,
    variantRefs: actors.reduce((n, a) => n + a.variants.length, 0),
    actorsWithNameMatchedPortraitFiles: actors.filter(a => a.candidateFiles.length).length,
  },
  filesInPortraitDir: files.length,
  actors,
};
fs.mkdirSync(path.join(ROOT, 'audit'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'audit/v32-inventory.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out.counts));
for (const a of actors) {
  console.log(
    [a.name.padEnd(40), (a.folder ?? '-').padEnd(28), (a.img ?? '-').slice(-46).padEnd(46),
      String(a.variants.length).padStart(2), a.candidateFiles.join(' | ')].join(' ~ '),
  );
}
