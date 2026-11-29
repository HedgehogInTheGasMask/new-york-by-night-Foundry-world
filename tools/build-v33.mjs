// Build Goldwater cuckold 3.3.0 on top of the finished 3.2.0 world:
//  1. bring the ten NPCs of Madagastan > NPC > Цимисхи > Шляхта/Собаки into the
//     new folder NPC > Вампиры > Шабаш > ШЛЯХТА/СОБАКИ, actor documents and their
//     embedded items copied verbatim (only folder, portrait, main token and the
//     Token Variant Art flag are adapted),
//  2. add the supplied round portrait tokens to the six Brute Squad actors,
//  3. give the four Fledglings the supplied top-down tokens as their main token.
//
// Everything else in the world is untouched. build/v32-snapshot keeps the 3.2.0
// actors/folders/world.json so the step is reversible.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ClassicLevel } from 'classic-level';
import { makeZip } from './zip.mjs';

const ROOT = path.resolve(import.meta.dir, '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const SNAPSHOT = path.join(ROOT, 'build/v32-snapshot');
const MAD = path.resolve(ROOT, '..', 'test-foundry/madagastan-snapshot');
const OLD_DIST = path.join(ROOT, 'dist/v3.2.0');
const VERSION = '3.3.0';
const OUT = path.join(ROOT, 'dist', `v${VERSION}`);
const ASSETS = path.join(BUILD, 'assets/v33');

const D = 'C:/Users/user1/AppData/Local/FoundryVTT/Data/';
const MADAST = D + 'assets/worldofdarkness/madagastan/';
const QWE = 'C:/Users/user1/Desktop/qwe/';
const SHLYAHTA = QWE + 'Токены для шляхты и собак/';
const BRUTE = QWE + 'brute squad/';

const FOLDER_ID = 'Shly4htaS0baki07';
const SHABASH_ID = 'vqQr0T5qu1nyiolW';
const ACTOR_PREFIX = 'worlds/goldwater-cuckold/assets/v33/';
const WORLD_ID = 'goldwater-cuckold';

const fail = (m) => { throw new Error(m); };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---------------------------------------------------------------- plan
// id = the actor id in Madagastan; the ids are kept so any internal reference in
// the charlist (items, disciplines, macros) keeps pointing at the same actor.
const NPRC = [
  ['Аргус', '4tRhY7NzS1wjSHUt', 'argus', MADAST + 'jerx-marantz-screen-shot-2022-08-09-at-10-10-25-am.png', MADAST + 'Argus_Token.png', SHLYAHTA + 'Аргус.png'],
  ['Адская гончая', 'FGiYD2d9fj2cdsgK', 'hellhound', D + 'systems/worldofdarkness/assets/img/items/Слой123вц 2.png', D + 'assets/_unsorted/images/Hellhound_Token2.png', SHLYAHTA + 'Адская гончая.png'],
  ['Адская гончая (Alt)', 'VEJNkr0Mxo04YhAT', 'hellhound-alt', D + 'systems/worldofdarkness/assets/img/items/Сл123ой 0.png', D + 'systems/worldofdarkness/assets/img/items/Hellhound_Token.png', SHLYAHTA + 'Адская гончая (Alt).png'],
  ['Шляхта', 'RDizcCcUF3xvnJ8O', 'shlyahta', MADAST + 'shlyahta1.png', MADAST + 'Shlyahta_Token.png', SHLYAHTA + 'Шляхта.png'],
  ['Шляхта (Alt)', 'jUuHJ6FpivTl4aw8', 'shlyahta-alt', MADAST + 'shlyahta2.PNG', MADAST + 'Shlyahta_Token2.png', SHLYAHTA + 'Шляхта (Alt).png'],
  ['Шляхта (Alt 2)', 'bpISrPljmT7eUGaA', 'shlyahta-alt2', MADAST + '9ef56529f77b8829e9f574f6cbfb5d65.png', MADAST + 'Shlyahta_Token3.png', SHLYAHTA + 'Шляхта (Alt 2).png'],
  ['Вождь', 'nPeKlMFbhyhEkCur', 'vozhd', MADAST + 'VOZHD_COLORED_OBREZANO.png', MADAST + 'VOZHD_Token4.png', SHLYAHTA + 'Вождь.png'],
  ['Вождь (Alt)', 'RtwsczGz7uIqiRuN', 'vozhd-alt', MADAST + 'photo_2025-06-16_11-13-29.png', MADAST + 'VOZHD_ALT_Token.png', SHLYAHTA + 'Вождь (Alt).png'],
  ['Звероподобная шляхта', 'ygPSI0vgX1pzLgsy', 'zveroshlyahta', MADAST + 'zveroshlyahta1.jpg.png', MADAST + 'zveroshlyahta_token.png', SHLYAHTA + 'Звероподобная шляхта.png'],
  ['Звероподобная шляхта (Минибосс)', 'zCMa6qLm4ISV51gj', 'zveroshlyahta-boss', MADAST + 'jerx-marantz-screen-shot-2022-08-10-at-10-26-09-pm-copy.png', MADAST + 'zveroshlyahta_boss_token.png', SHLYAHTA + 'Звероподобная шляхта (Минибосс).png'],
].map(([name, id, slug, portrait, round, topdown]) => ({ name, id, slug, portrait, round, topdown }));

const BRUTE_PLAN = [
  ['Аиша Уайт', 'trnSwjK3ABlMXiZT', 'aisha-white', BRUTE + 'Aisha White Portrait Token.png'],
  ['Эбан Бушар', 'b1YrAWHg06lPU62r', 'eban-bouchard', BRUTE + 'Eban Bouchard Portrait Token.png'],
  ['Вольф', 'zeDeN6WJv4IqRpMV', 'wolf', BRUTE + 'Wolf Portrait Token.png'],
  ['Мартин Ким', 'l8sszqifAwLHxL53', 'martin-kim', BRUTE + 'Martin Kim Portrait Token.png'],
  ['Валерия Мартинес', '8NgVNzE0mfL65XR6', 'valeria-martinez', BRUTE + 'Valeria Martinez Portrait Token.png'],
  ['Джерри Смит', '5DSK76KJarktAreZ', 'jerry-smith', BRUTE + 'Jerry Smith Portrait Token.png'],
].map(([name, id, slug, portrait]) => ({ name, id, slug, portrait }));

const FLED_PLAN = [
  ['Птенец Бруха', 'mUoa9Jx70R24uqFy', 'fledgling-brujah', BRUTE + 'Fledgling_brujah Top Down Token.png'],
  ['Птенец Гангрел', 'vN6HOIXY1f57h7g7', 'fledgling-gangrel', BRUTE + 'Fledgling Gangrel Top Down Token.png'],
  ['Птенец Ассамит', 't9cv7cFXez132Z9v', 'fledgling-assamite', BRUTE + 'Fledgling Assamite Top Down Token.png'],
  ['Птенец Тзимисце', 'CVEYEF3DWImmWWU0', 'fledgling-tzimisce', BRUTE + 'Fledgling Tzimisce Top Down Token.png'],
].map(([name, id, slug, topdown]) => ({ name, id, slug, topdown }));

// ---------------------------------------------------------------- helpers
const withDb = async (dir, fn) => {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  try { return await fn(db); } finally { await db.close(); }
};
const readActor = async (dir, id) => {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  let doc = null;
  try {
    for await (const [k, v] of db.iterator()) {
      if (k.toString('utf8') === `!actors!${id}`) { doc = JSON.parse(v.toString('utf8')); break; }
    }
  } finally { await db.close(); }
  return doc;
};
const readActorItems = async (dir, actorId) => {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  const out = new Map();
  try {
    for await (const [k, v] of db.iterator()) {
      const key = k.toString('utf8');
      if (key.startsWith(`!actors.items!${actorId}.`)) out.set(key, JSON.parse(v.toString('utf8')));
    }
  } finally { await db.close(); }
  return out;
};

// ---------------------------------------------------------------- snapshot
if (!fs.existsSync(path.join(SNAPSHOT, 'actors'))) {
  fs.mkdirSync(SNAPSHOT, { recursive: true });
  for (const c of ['actors', 'folders']) {
    fs.cpSync(path.join(BUILD, 'data', c), path.join(SNAPSHOT, c), { recursive: true, filter: s => !/[\\/]LOCK$/.test(s) });
  }
  fs.copyFileSync(path.join(BUILD, 'world.json'), path.join(SNAPSHOT, 'world.json'));
  console.log('snapshot of 3.2.0 actors/folders ->', SNAPSHOT);
} else {
  console.log('snapshot already present ->', SNAPSHOT);
}

// ---------------------------------------------------------------- assets
const copyAsset = (from, to) => {
  if (!fs.existsSync(from)) fail(`source image missing: ${from}`);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  return fs.statSync(to).size;
};
const assetName = (slug, kind, src) => {
  const ext = path.extname(src).toLowerCase() === '.png' ? '.png' : path.extname(src).toLowerCase();
  return `${slug}_${kind}${ext}`;
};
const assetPaths = new Map();
let assetBytes = 0;
for (const p of NPRC) {
  const imgName = assetName(p.slug, 'portrait', p.portrait);
  const roundName = assetName(p.slug, 'portrait_token', p.round);
  const topName = assetName(p.slug, 'topdown', p.topdown);
  assetBytes += copyAsset(p.portrait, path.join(ASSETS, 'portraits', imgName));
  assetBytes += copyAsset(p.round, path.join(ASSETS, 'tokens', roundName));
  assetBytes += copyAsset(p.topdown, path.join(ASSETS, 'tokens', topName));
  assetPaths.set(p.slug, {
    img: `${ACTOR_PREFIX}portraits/${imgName}`,
    round: `${ACTOR_PREFIX}tokens/${roundName}`,
    top: `${ACTOR_PREFIX}tokens/${topName}`,
  });
}
for (const b of BRUTE_PLAN) {
  const n = assetName(b.slug, 'portrait_token', b.portrait);
  assetBytes += copyAsset(b.portrait, path.join(ASSETS, 'brute', n));
  assetPaths.set(b.slug, { round: `${ACTOR_PREFIX}brute/${n}` });
}
for (const f of FLED_PLAN) {
  const n = assetName(f.slug, 'topdown', f.topdown);
  assetBytes += copyAsset(f.topdown, path.join(ASSETS, 'tokens', n));
  assetPaths.set(f.slug, { top: `${ACTOR_PREFIX}tokens/${n}` });
}
console.log('assets copied', assetBytes, 'bytes into', path.relative(ROOT, ASSETS));

// ---------------------------------------------------------------- folders
await withDb(path.join(BUILD, 'data/folders'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    const d = JSON.parse(v.toString('utf8'));
    if (d._id === FOLDER_ID) fail('folder id already used');
    if (d.name === 'ШЛЯХТА/СОБАКИ' && d.folder === SHABASH_ID) fail('target folder already exists');
  }
  const folder = {
    name: 'ШЛЯХТА/СОБАКИ',
    sorting: 'm',
    folder: SHABASH_ID,
    type: 'Actor',
    _id: FOLDER_ID,
    description: '',
    sort: 0,
    color: null,
    flags: {},
    _stats: {
      compendiumSource: null,
      duplicateSource: null,
      coreVersion: '12.331',
      systemId: 'worldofdarkness',
      systemVersion: '4.2.12',
      createdTime: Date.now(),
      modifiedTime: Date.now(),
      lastModifiedBy: 'izwP751YJ7ojbD50',
    },
  };
  await db.put(Buffer.from(`!folders!${FOLDER_ID}`, 'utf8'), Buffer.from(JSON.stringify(folder), 'utf8'));
  console.log('folder created', FOLDER_ID);
});

// ---------------------------------------------------------------- actors
const sourceActors = new Map();
for (const p of NPRC) {
  const doc = await readActor(path.join(MAD, 'actors'), p.id);
  if (!doc) fail(`source actor not found in Madagastan: ${p.name} (${p.id})`);
  sourceActors.set(p.id, { doc, items: await readActorItems(path.join(MAD, 'actors'), p.id) });
}

const report = { version: VERSION, transferred: [], brute: [], fledglings: [], skipped: [] };
await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  const names = new Map();
  for await (const [k, v] of db.iterator()) {
    if (/^!actors![^.]+$/.test(k.toString('utf8'))) {
      const d = JSON.parse(v.toString('utf8'));
      names.set(d._id, d.name);
    }
  }
  for (const p of NPRC) {
    if (names.has(p.id)) fail(`actor id collision in target world: ${p.id} (${names.get(p.id)})`);
    if (names.size && [...names.values()].includes(p.name)) {
      report.skipped.push({ name: p.name, reason: 'в целевом мире уже есть актор с таким именем' });
      fail(`name already exists in target world: ${p.name}`);
    }
  }

  const batch = db.batch();
  for (const p of NPRC) {
    const { doc, items } = sourceActors.get(p.id);
    const paths = assetPaths.get(p.slug);
    const out = structuredClone(doc);
    out.folder = FOLDER_ID;
    out.img = paths.img;
    out.prototypeToken = out.prototypeToken ?? {};
    out.prototypeToken.texture = { ...(out.prototypeToken.texture ?? {}), src: paths.top };
    out.flags = out.flags ?? {};
    out.flags['token-variants'] = {
      ...(out.flags['token-variants'] ?? {}),
      variants: [
        { imgSrc: paths.top, names: [out.prototypeToken.name || out.name] },
        { imgSrc: paths.round, names: [`${out.name} (портрет)`] },
      ],
    };

    // fidelity guard: everything except the four intended fields must be identical
    const before = structuredClone(doc);
    const after = structuredClone(out);
    for (const x of [before, after]) {
      delete x.folder; delete x.img; delete x.flags;
      delete x.prototypeToken.texture; delete x.prototypeToken.__proto__;
    }
    if (JSON.stringify(before) !== JSON.stringify(after)) fail(`charlist differs after adaptation: ${p.name}`);

    const refIds = doc.items ?? [];
    if (refIds.length !== items.size) {
      report.skipped.push({ name: p.name, note: `items in actor ${refIds.length}, in db ${items.size}` });
    }
    for (const itemId of refIds) {
      const key = `!actors.items!${p.id}.${itemId}`;
      if (!items.has(key)) fail(`${p.name}: item ${itemId} referenced but not stored`);
    }

    batch.put(Buffer.from(`!actors!${p.id}`, 'utf8'), Buffer.from(JSON.stringify(out), 'utf8'));
    for (const itemId of refIds) {
      const key = `!actors.items!${p.id}.${itemId}`;
      batch.put(Buffer.from(key, 'utf8'), Buffer.from(JSON.stringify(items.get(key)), 'utf8'));
    }
    report.transferred.push({
      name: p.name, id: p.id, items: refIds.length,
      portrait: paths.img, round: paths.round, topdown: paths.top,
    });
  }

  // ---- Brute Squad: add the round portrait token as an extra variant
  for (const b of BRUTE_PLAN) {
    const key = `!actors!${b.id}`;
    let raw = null;
    for await (const [k, v] of db.iterator()) if (k.toString('utf8') === key) { raw = v; break; }
    if (!raw) fail(`Brute Squad actor missing: ${b.name}`);
    const doc = JSON.parse(raw.toString('utf8'));
    if (doc.name !== b.name) fail(`Brute Squad name mismatch: ${doc.name} != ${b.name}`);
    const src = assetPaths.get(b.slug).round;
    const variants = doc.flags?.['token-variants']?.variants ?? [];
    if (variants.some(v => v.imgSrc === src)) continue;
    doc.flags = doc.flags ?? {};
    doc.flags['token-variants'] = {
      ...(doc.flags['token-variants'] ?? {}),
      variants: [...variants.map(v => ({ ...v })), { imgSrc: src, names: [`${doc.name} (портрет)`] }],
    };
    batch.put(Buffer.from(key, 'utf8'), Buffer.from(JSON.stringify(doc), 'utf8'));
    report.brute.push({ name: doc.name, id: b.id, added: src, mainToken: doc.prototypeToken?.texture?.src, portrait: doc.img });
  }

  // ---- Fledglings: supplied top-down token becomes the main token
  for (const f of FLED_PLAN) {
    const key = `!actors!${f.id}`;
    let raw = null;
    for await (const [k, v] of db.iterator()) if (k.toString('utf8') === key) { raw = v; break; }
    if (!raw) fail(`Fledgling actor missing: ${f.name}`);
    const doc = JSON.parse(raw.toString('utf8'));
    if (doc.name !== f.name) fail(`Fledgling name mismatch: ${doc.name} != ${f.name}`);
    const src = assetPaths.get(f.slug).top;
    const variants = doc.flags?.['token-variants']?.variants ?? [];
    doc.prototypeToken = doc.prototypeToken ?? {};
    doc.prototypeToken.texture = { ...(doc.prototypeToken.texture ?? {}), src };
    doc.flags = doc.flags ?? {};
    doc.flags['token-variants'] = {
      ...(doc.flags['token-variants'] ?? {}),
      variants: [{ imgSrc: src, names: [doc.prototypeToken.name || doc.name] },
        ...variants.filter(v => v.imgSrc !== src).map(v => ({ ...v }))],
    };
    batch.put(Buffer.from(key, 'utf8'), Buffer.from(JSON.stringify(doc), 'utf8'));
    report.fledglings.push({ name: doc.name, id: f.id, mainToken: src, portrait: doc.img });
  }

  await batch.write();
});

// ---------------------------------------------------------------- world descriptor
const descPath = path.join(BUILD, 'world.json');
const desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
if (desc.id !== WORLD_ID) fail('unexpected world id');
if (desc.version !== '3.2.0') fail(`expected 3.2.0, found ${desc.version}`);
desc.version = VERSION;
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
const check = { actors: 0, newActors: 0, folders: 0, scenes: 0, tokens: 0, problems: [] };
const prevActors = new Map();
await withDb(path.join(SNAPSHOT, 'actors'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
    const d = JSON.parse(v.toString('utf8'));
    prevActors.set(d._id, d);
  }
});
await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
    const d = JSON.parse(v.toString('utf8'));
    check.actors++;
    if (!prevActors.has(d._id)) {
      check.newActors++;
      if (d.folder !== FOLDER_ID) check.problems.push(`${d.name}: wrong folder`);
      const src = sourceActors.get(d._id);
      if (!src) check.problems.push(`${d.name}: not from Madagastan`);
      else {
        const { doc } = src;
        if (JSON.stringify(d.system) !== JSON.stringify(doc.system)) check.problems.push(`${d.name}: system data changed`);
        if (JSON.stringify(d.items) !== JSON.stringify(doc.items)) check.problems.push(`${d.name}: item list changed`);
        if (neuroDiff(d, doc)) check.problems.push(`${d.name}: unexpected field changes (${neuroDiff(d, doc)})`);
      }
    } else {
      const prev = prevActors.get(d._id);
      const brute = BRUTE_PLAN.find(b => b.id === d._id);
      const fled = FLED_PLAN.find(f => f.id === d._id);
      if (brute) {
        if (d.img !== prev.img) check.problems.push(`${d.name}: portrait changed`);
        if (d.prototypeToken?.texture?.src !== prev.prototypeToken?.texture?.src) check.problems.push(`${d.name}: main token changed`);
        const added = (d.flags?.['token-variants']?.variants ?? []).length - (prev.flags?.['token-variants']?.variants ?? []).length;
        if (added !== 1) check.problems.push(`${d.name}: expected exactly one new variant, got ${added}`);
      } else if (fled) {
        if (d.img !== prev.img) check.problems.push(`${d.name}: portrait changed`);
      } else {
        if (JSON.stringify(d) !== JSON.stringify(prev)) check.problems.push(`${d.name}: untouched actor changed`);
      }
    }
  }
});
await withDb(path.join(BUILD, 'data/folders'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    if (!/^!folders![^.]+$/.test(k.toString('utf8'))) continue;
    check.folders++;
  }
});
await withDb(path.join(BUILD, 'data/scenes'), async (db) => {
  for await (const [k] of db.iterator()) {
    const key = k.toString('utf8');
    if (/^!scenes![^.]+$/.test(key)) check.scenes++;
    if (/^!scenes\.tokens!/.test(key)) check.tokens++;
  }
});

// explicit per-actor image assertions
const newActors = [];
await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  for await (const [k, v] of db.iterator()) {
    if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
    const d = JSON.parse(v.toString('utf8'));
    if (!sourceActors.has(d._id)) continue;
    const paths = assetPaths.get(NPRC.find(p => p.id === d._id).slug);
    if (d.img !== paths.img) check.problems.push(`${d.name}: portrait path wrong`);
    if (d.prototypeToken?.texture?.src !== paths.top) check.problems.push(`${d.name}: main token is not the top-down`);
    const v2 = d.flags?.['token-variants']?.variants ?? [];
    if (!v2.some(x => x.imgSrc === paths.top)) check.problems.push(`${d.name}: top-down missing from variants`);
    if (!v2.some(x => x.imgSrc === paths.round)) check.problems.push(`${d.name}: round portrait missing from variants`);
    newActors.push(d);
  }
});
for (const a of newActors) for (const v of a.flags?.['token-variants']?.variants ?? []) {
  const rel = v.imgSrc.replace(/^worlds\/goldwater-cuckold\//, '');
  if (!fs.existsSync(path.join(BUILD, rel))) check.problems.push(`${a.name}: missing file ${v.imgSrc}`);
}
for (const f of FLED_PLAN) {
  const d = await readActor(path.join(BUILD, 'data/actors'), f.id);
  const src = assetPaths.get(f.slug).top;
  if (d.prototypeToken?.texture?.src !== src) check.problems.push(`${f.name}: top-down token not applied`);
  if (!(d.flags?.['token-variants']?.variants ?? []).some(v => v.imgSrc === src)) check.problems.push(`${f.name}: top-down missing from variants`);
}
for (const b of BRUTE_PLAN) {
  const d = await readActor(path.join(BUILD, 'data/actors'), b.id);
  const src = assetPaths.get(b.slug).round;
  if (!(d.flags?.['token-variants']?.variants ?? []).some(v => v.imgSrc === src)) check.problems.push(`${b.name}: round portrait not added`);
}

if (check.actors !== 193) check.problems.push(`actor count ${check.actors} != 193`);
if (check.newActors !== 10) check.problems.push(`new actors ${check.newActors} != 10`);
if (check.folders !== 37) check.problems.push(`folder count ${check.folders} != 37`);
if (check.scenes !== 12) check.problems.push(`scene count ${check.scenes} != 12`);
if (check.tokens !== 18) check.problems.push(`placed tokens ${check.tokens} != 18`);
if (check.problems.length) {
  console.log(JSON.stringify(check.problems, null, 1));
  fail(`${check.problems.length} problems`);
}

fs.rmSync(path.join(OUT, 'world.zip'), { force: true });
const zip = makeZip(path.join(OUT, 'world.zip'), BUILD);

const out = {
  ...report,
  actors: check.actors,
  newActors: check.newActors,
  folders: check.folders,
  scenes: check.scenes,
  placedTokens: check.tokens,
  assetBytes,
  zip,
  sha256: {
    'world.json': sha(fs.readFileSync(path.join(OUT, 'world.json'))),
    'world.zip': sha(fs.readFileSync(path.join(OUT, 'world.zip'))),
  },
};
fs.writeFileSync(path.join(ROOT, 'audit/build-v33.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ ...out, transferred: out.transferred.length }, null, 2));
console.log('OK');

function neuroDiff(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const diff = [];
  for (const k of keys) {
    if (['folder', 'img', 'prototypeToken', 'flags'].includes(k)) continue;
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) diff.push(k);
  }
  const pa = a.prototypeToken ?? {}, pb = b.prototypeToken ?? {};
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    if (k === 'texture') continue;
    if (JSON.stringify(pa[k]) !== JSON.stringify(pb[k])) diff.push(`prototypeToken.${k}`);
  }
  const fa = { ...(a.flags ?? {}) }, fb = { ...(b.flags ?? {}) };
  delete fa['token-variants']; delete fb['token-variants'];
  if (JSON.stringify(fa) !== JSON.stringify(fb)) diff.push('flags(others)');
  return diff.join(',');
}
