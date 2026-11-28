// Build Goldwater cuckold 3.2.0 on top of the finished 3.1.0 world:
//  - the 3.1.0 build used each actor's `img` as a token variant; for actors
//    whose `img` is a square portrait that put the square photo where the round
//    portrait-token belongs. Every such square variant is replaced by the real
//    round portrait-token file that ships next to it,
//  - Вкид and вась get the portrait-token images supplied for this release,
//  - Алан Персон gets both portrait-token variants (helmet / no helmet),
//  - FXMaster becomes an optional (recommended) module instead of a required one,
//  - nothing else (scenes, tokens, effects, game data) is touched.
//
// build/world-v3 is updated in place; data/actors, data/folders and world.json
// are copied to build/v31-snapshot first so the change is reversible.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ClassicLevel } from 'classic-level';
import { makeZip } from './zip.mjs';

const ROOT = path.resolve(import.meta.dir, '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const SNAPSHOT = path.join(ROOT, 'build/v31-snapshot');
const ASSETS = path.join(ROOT, 'build/goldwater-assets');
const OLD_DIST = path.join(ROOT, 'dist/v3.1.0');
const ATTACH = path.resolve(ROOT, '..', '.cloud-attachments');
const VERSION = '3.2.0';
const WORLD_ID = 'goldwater-cuckold';
const OUT = path.join(ROOT, 'dist', `v${VERSION}`);

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const fail = (m) => { throw new Error(m); };

const images = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit/v32-images.json'), 'utf8'));
const kindOf = (rel) => {
  if (!rel) return 'UNKNOWN';
  const m = images[rel.replace(/\\/g, '/')];
  if (!m || m.error) return 'UNKNOWN';
  return m.transparentCorners >= 3 ? 'ROUND' : 'SQUARE';
};
const assetRel = (src) => (src ?? '')
  .replace(/^(?:worlds\/goldwater-cuckold\/|modules\/goldwater-assets\/)/, '');

// ---------------------------------------------------------------- snapshot
if (!fs.existsSync(path.join(SNAPSHOT, 'actors'))) {
  fs.mkdirSync(SNAPSHOT, { recursive: true });
  for (const c of ['actors', 'folders']) {
    fs.cpSync(path.join(BUILD, 'data', c), path.join(SNAPSHOT, c), {
      recursive: true,
      filter: (s) => !/[\\/]LOCK$/.test(s),
    });
  }
  fs.copyFileSync(path.join(BUILD, 'world.json'), path.join(SNAPSHOT, 'world.json'));
  console.log('snapshot of the 3.1.0 actors/folders ->', SNAPSHOT);
} else {
  console.log('snapshot already present ->', SNAPSHOT);
}

// ---------------------------------------------------------------- new portrait images
// The two images supplied for this release live in the world archive, so the
// 1.12 GB assets module keeps its published bytes.
const NEW_PORTRAITS = [
  {
    actor: 'Вкид',
    id: 'MRrVdSvsZHVQa9ks',
    from: path.join(ATTACH, '77e149256f12e972fdf94134a0f603ac27867362dc96e42ac0fc1328f46240d1.webp'),
    to: path.join(BUILD, 'assets/portraits/vkid_portrait_token.webp'),
    src: 'worlds/goldwater-cuckold/assets/portraits/vkid_portrait_token.webp',
  },
  {
    actor: 'вась',
    id: '8WfE5nI9wmpagzom',
    from: path.join(ATTACH, '8faad44d1fac60c235ada1717d11354c984f7e15159ac1a3a38a391c58d7636f.webp'),
    to: path.join(BUILD, 'assets/portraits/vas_portrait_token.webp'),
    src: 'worlds/goldwater-cuckold/assets/portraits/vas_portrait_token.webp',
  },
];
for (const p of NEW_PORTRAITS) {
  if (!fs.existsSync(p.from)) fail(`attachment missing: ${p.from}`);
  fs.mkdirSync(path.dirname(p.to), { recursive: true });
  fs.copyFileSync(p.from, p.to);
  console.log('new portrait', p.actor, '->', path.relative(ROOT, p.to), fs.statSync(p.to).size, 'bytes');
}

// ---------------------------------------------------------------- variant plan
// Actors whose round portrait-token file does not share the portrait's stem.
const ROUND_FILE_OVERRIDE = {
  'Элизабет Хорсманден «Марлена»': 'assets/worldofdarkness/goldwater-cuckold/eliz_token.png',
  'Эшлинг Стёрбридж': 'assets/worldofdarkness/goldwater-cuckold/AISLING STURBRIDGE, HIGH REGENT OF CHANTRY OF THE FIVE BOROUGHS_token.png',
  "Билли О'Кэннон": 'assets/worldofdarkness/goldwater-cuckold/billytoken.png',
  'Кривозубич': 'assets/worldofdarkness/goldwater-cuckold/cb556494-4b49-478f-985d-c96f808eca25.png',
};
// Actors with a square portrait and no round portrait-token art in the module.
const NO_ROUND_PORTRAIT = new Set(['Гебель Фон Штирлиц', 'Бэн 10', 'Шон Даллес']);
// Actors that get extra portrait-token variants from picture files.
const EXTRA_PORTRAITS = {
  'Алан Персон': [
    { rel: 'assets/worldofdarkness/goldwater-cuckold/tokens-new-york/hohlodin1.png', label: 'в шлеме' },
    { rel: 'assets/_unsorted/images/tokens-new-york/hohlodin.png', label: 'без шлема' },
  ],
};

const norm = (s) => s.toLowerCase().replace(/[«»"'’“”]/g, '').replace(/\s+/g, ' ').trim();
const stem = (rel) => norm(path.basename(rel).replace(/\.(png|jpe?g|webp|gif)$/i, '')
  .replace(/[ _-]?токен$/i, '').replace(/[_ ]?token$/i, '').trim());
const roundByStem = new Map();
for (const rel of Object.keys(images)) {
  if (kindOf(rel) !== 'ROUND') continue;
  const s = stem(rel);
  if (!roundByStem.has(s)) roundByStem.set(s, []);
  roundByStem.get(s).push(rel);
}

async function withDb(dir, fn) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  try { return await fn(db); } finally { await db.close(); }
}

const changes = [];
const missingRound = [];
let removedSquares = 0, addedRounds = 0, addedExtras = 0;

await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  const batch = db.batch();
  for await (const [k, v] of db.iterator()) {
    if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
    const doc = JSON.parse(v.toString('utf8'));
    const original = (doc.flags?.['token-variants']?.variants ?? []).map(x => ({ ...x }));
    let variants = original.map(x => ({ ...x }));
    const imgKind = kindOf(assetRel(doc.img));
    const entry = { id: doc._id, actor: doc.name, imgKind, removed: [], added: [], before: variants.length };

    // 1. drop the square portrait that 3.1.0 registered as a token variant
    if (imgKind === 'SQUARE') {
      const before = variants.length;
      variants = variants.filter(x => x.imgSrc !== doc.img);
      if (variants.length !== before) {
        entry.removed.push(doc.img);
        removedSquares++;
      }
    }

    // 2. add the real round portrait-token
    if (imgKind === 'SQUARE') {
      const np = NEW_PORTRAITS.find(p => p.id === doc._id);
      if (np) {
        if (!variants.some(x => x.imgSrc === np.src)) {
          variants.push({ imgSrc: np.src, names: [doc.prototypeToken?.name || doc.name] });
          entry.added.push(np.src);
          addedRounds++;
        }
      } else if (NO_ROUND_PORTRAIT.has(doc.name)) {
        if (original.length) missingRound.push({ id: doc._id, actor: doc.name, img: doc.img });
      } else {
        const override = ROUND_FILE_OVERRIDE[doc.name];
        const cands = override ? [override] : (roundByStem.get(stem(assetRel(doc.img))) ?? []);
        const pick = cands.find(c => kindOf(c) === 'ROUND' && !variants.some(x => assetRel(x.imgSrc) === c));
        if (!pick) {
          if (original.length && !missingRound.some(m => m.id === doc._id)) {
            missingRound.push({ id: doc._id, actor: doc.name, img: doc.img, candidates: cands });
          }
        } else {
          const src = `modules/goldwater-assets/${pick}`;
          variants.push({ imgSrc: src, names: [doc.prototypeToken?.name || doc.name] });
          entry.added.push(src);
          addedRounds++;
        }
      }
    }

    // 3. extra portrait-token variants (Алан Персон: helmet / no helmet)
    const extra = EXTRA_PORTRAITS[doc.name];
    if (extra) {
      for (const e of extra) {
        const src = `modules/goldwater-assets/${e.rel}`;
        if (variants.some(x => x.imgSrc === src)) continue;
        variants.push({ imgSrc: src, names: [`${doc.name} (${e.label})`] });
        entry.added.push(src);
        addedExtras++;
      }
    }

    if (entry.added.length || entry.removed.length) {
      doc.flags = doc.flags ?? {};
      doc.flags['token-variants'] = { ...(doc.flags['token-variants'] ?? {}), variants };
      batch.put(k, Buffer.from(JSON.stringify(doc), 'utf8'));
      changes.push(entry);
    }
  }
  await batch.write();
});

console.log('square variants removed', removedSquares);
console.log('round variants added', addedRounds, '| extra portraits', addedExtras);
console.log('actors without round portrait', missingRound.length, missingRound.map(m => m.actor).join(', '));

// ---------------------------------------------------------------- world descriptor
const descPath = path.join(BUILD, 'world.json');
const desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
if (desc.id !== WORLD_ID) fail('unexpected world id');
if (desc.version !== '3.1.0') fail(`expected 3.1.0, found ${desc.version}`);
desc.version = VERSION;

// FXMaster: optional instead of required, so it can be turned off in Manage Modules.
const rels = desc.relationships ?? {};
rels.requires = (rels.requires ?? []).filter(r => r.id !== 'fxmaster');
rels.recommends = rels.recommends ?? [];
if (!rels.recommends.some(r => r.id === 'fxmaster')) {
  rels.recommends.unshift({
    id: 'fxmaster',
    type: 'module',
    manifest: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/fxmaster.json',
    compatibility: { minimum: '5.0.1', maximum: '5.0.1' },
    reason: 'Снег и облака на сценах мира. Модуль необязателен: его можно отключить в Manage Modules.',
  });
}
desc.relationships = rels;
fs.writeFileSync(descPath, JSON.stringify(desc, null, 2) + '\n');

const releaseManifest = { ...desc };
delete releaseManifest.lastPlayed;
delete releaseManifest.playtime;
releaseManifest.type = 'world';
releaseManifest.manifest = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json';
releaseManifest.download = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.zip';

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(releaseManifest, null, 2) + '\n');
for (const f of ['module.json', 'fxmaster.json', 'fxmaster-5.0.1.zip']) {
  fs.copyFileSync(path.join(OLD_DIST, f), path.join(OUT, f));
}

// ---------------------------------------------------------------- invariants
const check = { scenes: 0, tokens: 0, actors: 0, withVariants: 0, variantRefs: 0, badMain: 0, squarePortraitVariants: 0, missingFiles: 0 };
const before = new Map();
await withDb(path.join(SNAPSHOT, 'actors'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
    const doc = JSON.parse(v.toString('utf8'));
    before.set(doc._id, {
      main: doc.prototypeToken?.texture?.src ?? null,
      img: doc.img ?? null,
      variants: (doc.flags?.['token-variants']?.variants ?? []).map(x => x.imgSrc),
    });
  }
});
await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
    const doc = JSON.parse(v.toString('utf8'));
    check.actors++;
    const was = before.get(doc._id);
    if (!was) fail(`actor ${doc.name} is not in the 3.1.0 snapshot`);
    if ((doc.prototypeToken?.texture?.src ?? null) !== was.main) check.badMain++;
    if ((doc.img ?? null) !== was.img) fail(`portrait field changed for ${doc.name}`);
    const variants = doc.flags?.['token-variants']?.variants ?? [];
    if (variants.length) check.withVariants++;
    check.variantRefs += variants.length;
    const imgKind = kindOf(assetRel(doc.img));
    for (const va of variants) {
      const f = path.join(ASSETS, assetRel(va.imgSrc));
      const inWorld = path.join(BUILD, assetRel(va.imgSrc));
      if (!fs.existsSync(f) && !fs.existsSync(inWorld)) check.missingFiles++;
      if (imgKind === 'SQUARE' && va.imgSrc === doc.img) check.squarePortraitVariants++;
    }
    // existing top-down variants must survive untouched
    for (const old of was.variants) {
      if (old === was.img) continue;                       // the square we replaced
      if (!variants.some(x => x.imgSrc === old)) fail(`${doc.name}: existing variant lost (${old})`);
    }
  }
});
await withDb(path.join(BUILD, 'data/scenes'), async (db) => {
  for await (const [k] of db.iterator()) {
    const key = k.toString('utf8');
    if (/^!scenes![^.]+$/.test(key)) check.scenes++;
    if (/^!scenes\.tokens!/.test(key)) check.tokens++;
  }
});

if (check.scenes !== 12) fail(`scene count changed: ${check.scenes}`);
if (check.actors !== 183) fail(`actor count changed: ${check.actors}`);
if (check.tokens !== 18) fail(`placed token count changed: ${check.tokens}`);
if (check.badMain !== 0) fail(`main tokens changed: ${check.badMain}`);
if (check.missingFiles !== 0) fail(`variant files missing: ${check.missingFiles}`);
if (check.squarePortraitVariants !== 0) fail(`square portraits still used as variants: ${check.squarePortraitVariants}`);
if ((desc.relationships.requires ?? []).some(r => r.id === 'fxmaster')) fail('fxmaster still required');

fs.rmSync(path.join(OUT, 'world.zip'), { force: true });
const zip = makeZip(path.join(OUT, 'world.zip'), BUILD);

const report = {
  version: VERSION,
  actors: check.actors,
  actorsWithVariants: check.withVariants,
  variantRefs: check.variantRefs,
  squarePortraitsRemoved: removedSquares,
  roundPortraitsAdded: addedRounds,
  extraPortraitsAdded: addedExtras,
  actorsWithoutRoundPortrait: missingRound.length,
  scenes: check.scenes,
  placedTokens: check.tokens,
  zip,
  sha256: {
    'world.json': sha(fs.readFileSync(path.join(OUT, 'world.json'))),
    'world.zip': sha(fs.readFileSync(path.join(OUT, 'world.zip'))),
  },
};
fs.writeFileSync(path.join(ROOT, 'audit/build-v32.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(ROOT, 'audit/v32-changes.json'), JSON.stringify({ changes, missingRound }, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log('OK');
