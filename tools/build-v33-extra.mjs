// Extra 3.3.0 changes on top of tools/build-v33.mjs:
//  1. import ЧМОргенштерн (qwe/Морген) with its top-down + round portrait token,
//  2. enable both S8 teleport behaviours in the Особняк scenes,
//  3. give Monokoleso the token that equals his Actor Portrait and drop the obertus ones,
//  4. replace the main top-down tokens of five (cuck)old actors,
//  5. give Кёрн Вискард фон Дарриер four switchable top-down tokens plus his round portrait.
//
// Idempotent: re-running rewrites the same documents from the sources. Packaging is
// done by tools/package-v33.mjs so this step never ships a half-built archive.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(import.meta.dir, '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const SNAPSHOT = path.join(ROOT, 'build/v32-snapshot');
const ASSETS = path.join(BUILD, 'assets/v33');
const ACTOR_PREFIX = 'worlds/goldwater-cuckold/assets/v33/';
const RENDERED = path.join(ROOT, 'audit/tmp/rendered');

const QWE = 'C:/Users/user1/Desktop/qwe/';
const MORGEN_DIR = QWE + 'Морген/';
const MORGEN_JSON = MORGEN_DIR + 'fvtt-Actor-chmorgenshtern-alisherow.i.t.c.h.-gfSJMRCZc15JDYxr.json';
const MORGEN_TOP = MORGEN_DIR + 'Токен морген top down.png';
const MORGEN_ROUND = MORGEN_DIR + 'Токен морген портрет.png';
const DATA_ASSETS = 'C:/Users/user1/AppData/Local/FoundryVTT/Data/assets/worldofdarkness/goldwater-cuckold/';
const MONOKOLESO = DATA_ASSETS + 'tokens-new-york/vtm_ny2000/Monokoleso.png';
const KERN_PORTRAIT = DATA_ASSETS + 'token logo2.png';

const FOLDER_IGROCHKI = 'Td8Lnd0EPbkHUqem';
const fail = (m) => { throw new Error(m); };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const shortId = (seed) => {
  let h = crypto.createHash('sha256').update(seed).digest('hex');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 16; i++) out += alphabet[parseInt(h.slice(i * 2, i * 2 + 2), 16) % alphabet.length];
  return out;
};

const withDb = async (dir, fn) => {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  try { return await fn(db); } finally { await db.close(); }
};

// ---------------------------------------------------------------- assets
const copied = [];
const copyAsset = (from, rel) => {
  if (!fs.existsSync(from)) fail(`source image missing: ${from}`);
  const to = path.join(ASSETS, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  const b = fs.readFileSync(to);
  copied.push({ rel, bytes: b.length, sha256: sha(b) });
  return `${ACTOR_PREFIX}${rel}`;
};

const A = {
  morgenTop: copyAsset(MORGEN_TOP, 'tokens/morgen_topdown.png'),
  morgenRound: copyAsset(MORGEN_ROUND, 'tokens/morgen_portrait_token.png'),
  monokoleso: copyAsset(MONOKOLESO, 'tokens/monokoleso.png'),
  kernPortrait: copyAsset(KERN_PORTRAIT, 'tokens/kern_portrait_token.png'),
  kernTop: copyAsset(RENDERED + '/cand_koern_darrier.png', 'tokens/kern_topdown_back.png'),
  kernOpen: copyAsset(RENDERED + '/cand_koern_darrier_open.png', 'tokens/kern_topdown_open.png'),
  kernKnife: copyAsset(RENDERED + '/cand_koern_darrier_knife.png', 'tokens/kern_topdown_knife.png'),
  kernPistol: copyAsset(RENDERED + '/cand_koern_darrier_pistol.png', 'tokens/kern_topdown_pistol.png'),
  artem: copyAsset(RENDERED + '/ctor_artem.png', 'tokens/artem-franc_topdown.png'),
  billy: copyAsset(RENDERED + '/ctor_billy_vest.png', 'tokens/billy-okannon_topdown.png'),
  gebel: copyAsset(RENDERED + '/ctor_gebel.png', 'tokens/gebel-stirlitz_topdown.png'),
  clair: copyAsset(RENDERED + '/ctor_clair.png', 'tokens/john-clair_topdown.png'),
  shawn: copyAsset(RENDERED + '/ctor_shawn_rags.png', 'tokens/shawn-dalles_topdown.png'),
};
console.log('assets:', copied.length, 'files');

// ---------------------------------------------------------------- helpers over actor docs
const variantsOf = (doc) => (doc.flags?.['token-variants']?.variants ?? []).map(v => ({ ...v }));
const setMainToken = (doc, src, label) => {
  doc.prototypeToken = doc.prototypeToken ?? {};
  doc.prototypeToken.texture = { ...(doc.prototypeToken.texture ?? {}), src };
  const variants = variantsOf(doc);
  doc.flags = doc.flags ?? {};
  doc.flags['token-variants'] = {
    ...(doc.flags['token-variants'] ?? {}),
    variants: [
      { imgSrc: src, names: [label ?? doc.prototypeToken.name ?? doc.name] },
      ...variants.filter(v => v.imgSrc !== src),
    ],
  };
};

const report = {
  morgen: null,
  teleports: [],
  monokoleso: null,
  five: [],
  kern: null,
  problems: [],
};

// ---------------------------------------------------------------- 1. Morgen
const morgenSrc = JSON.parse(fs.readFileSync(MORGEN_JSON, 'utf8'));
const MORGEN_ID = shortId('goldwater-v33-morgen');
const morgenItems = Array.isArray(morgenSrc.items) ? morgenSrc.items : [];
const morgenEffects = Array.isArray(morgenSrc.effects) ? morgenSrc.effects : [];

await withDb(path.join(BUILD, 'data/folders'), async (db) => {
  let found = false;
  for await (const [, v] of db.iterator()) {
    const f = JSON.parse(v.toString('utf8'));
    if (f._id === FOLDER_IGROCHKI && f.name === 'Игрочки') found = true;
  }
  if (!found) fail('target folder Игрочки not found');
});

await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  let existing = null;
  const names = new Set();
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8');
    if (!/^!actors![^.]+$/.test(key)) continue;
    const d = JSON.parse(v.toString('utf8'));
    names.add(d.name);
    if (d._id === MORGEN_ID) existing = d;
  }
  if (names.has(morgenSrc.name) && !existing) fail(`actor named ${morgenSrc.name} already exists`);

  const doc = structuredClone(morgenSrc);
  doc._id = MORGEN_ID;
  doc.folder = FOLDER_IGROCHKI;
  doc.img = A.morgenRound;
  doc.items = morgenItems.map(i => i._id);
  doc.effects = morgenEffects.map(e => e._id ?? fail('effect without _id'));
  doc.prototypeToken = doc.prototypeToken ?? {};
  doc.prototypeToken.texture = { ...(doc.prototypeToken.texture ?? {}), src: A.morgenTop };
  doc.flags = doc.flags ?? {};
  doc.flags['token-variants'] = {
    ...(doc.flags['token-variants'] ?? {}),
    variants: [
      { imgSrc: A.morgenTop, names: [doc.prototypeToken.name || doc.name] },
      { imgSrc: A.morgenRound, names: [`${doc.name} (портрет)`] },
    ],
  };

  const batch = db.batch();
  batch.put(Buffer.from(`!actors!${MORGEN_ID}`, 'utf8'), Buffer.from(JSON.stringify(doc), 'utf8'));
  for (const it of morgenItems) {
    if (!it._id) fail('item without _id');
    batch.put(Buffer.from(`!actors.items!${MORGEN_ID}.${it._id}`, 'utf8'), Buffer.from(JSON.stringify(it), 'utf8'));
  }
  for (const ef of morgenEffects) {
    batch.put(Buffer.from(`!actors.effects!${MORGEN_ID}.${ef._id}`, 'utf8'), Buffer.from(JSON.stringify(ef), 'utf8'));
  }
  await batch.write();

  // read back and compare the charlist with the source document
  let stored = null;
  for await (const [k, v] of db.iterator()) if (k.toString('utf8') === `!actors!${MORGEN_ID}`) stored = JSON.parse(v.toString('utf8'));
  if (!stored) fail('stored Morgen actor not readable');
  if (JSON.stringify(stored.system) !== JSON.stringify(morgenSrc.system)) fail('Morgen system data changed');
  if (JSON.stringify(stored.items) !== JSON.stringify(morgenSrc.items.map(i => i._id))) fail('Morgen item list changed');

  report.morgen = {
    name: stored.name, id: MORGEN_ID, folder: stored.folder,
    items: morgenItems.length, effects: morgenEffects.length,
    portrait: stored.img, mainToken: stored.prototypeToken.texture.src,
    variants: stored.flags['token-variants'].variants,
  };
});

// ---------------------------------------------------------------- 2. S8 teleports
const BEHAVIOURS = [
  ['22hOuhTHzJPzLTeb.RKzRRhd68aYRNGQf.fS4Zgc3hW71EALN4', 'Заброшенный особняк — 1 этаж', 'S8: Потайная лестница ▼ → Подвал'],
  ['LjGh960GZ2uafGI0.EpBu1wYyHnftzIfk.M49arzy9XfKDA9Tg', 'Заброшенный особняк — Подвал', 'S8: Потайная лестница ▲ → 1 этаж'],
];
await withDb(path.join(BUILD, 'data/scenes'), async (db) => {
  for (const [suffix, sceneName, label] of BEHAVIOURS) {
    const key = `!scenes.regions.behaviors!${suffix}`;
    let raw = null;
    for await (const [k, v] of db.iterator()) if (k.toString('utf8') === key) raw = v;
    if (!raw) fail(`behaviour missing: ${key}`);
    const b = JSON.parse(raw.toString('utf8'));
    if (b.type !== 'teleportToken') fail(`${label}: behaviour is not teleportToken`);
    if (b.disabled) {
      b.disabled = false;
      b._stats = { ...(b._stats ?? {}), modifiedTime: Date.now(), lastModifiedBy: 'izwP751YJ7ojbD50' };
      await db.put(Buffer.from(key, 'utf8'), Buffer.from(JSON.stringify(b), 'utf8'));
    }
    report.teleports.push({ scene: sceneName, region: label, behavior: b._id, destination: b.system?.destination, disabled: b.disabled });
  }
});

// ---------------------------------------------------------------- 3. Monokoleso
const MONOKOLESO_ID = 'mHxC8O8mSnn7betV';
await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  const key = `!actors!${MONOKOLESO_ID}`;
  let raw = null;
  for await (const [k, v] of db.iterator()) if (k.toString('utf8') === key) raw = v;
  if (!raw) fail('Monokoleso actor missing');
  const doc = JSON.parse(raw.toString('utf8'));
  const before = { img: doc.img, texture: doc.prototypeToken?.texture?.src };
  doc.prototypeToken = doc.prototypeToken ?? {};
  doc.prototypeToken.texture = { ...(doc.prototypeToken.texture ?? {}), src: A.monokoleso };
  doc.flags = doc.flags ?? {};
  doc.flags['token-variants'] = {
    ...(doc.flags['token-variants'] ?? {}),
    variants: [{ imgSrc: A.monokoleso, names: [doc.prototypeToken.name || doc.name] }],
  };
  await db.put(Buffer.from(key, 'utf8'), Buffer.from(JSON.stringify(doc), 'utf8'));
  report.monokoleso = {
    name: doc.name, id: doc._id, portrait: doc.img,
    oldMainToken: before.texture, mainToken: doc.prototypeToken.texture.src,
    variants: doc.flags['token-variants'].variants,
  };
});

// ---------------------------------------------------------------- 4. five (cuck)old actors
const FIVE = [
  ['Артём Франк', 'XrHMeZsS6MF3pFt3', A.artem],
  ["Билли О'Кэннон", 'abSzKYq6alOCajRc', A.billy],
  ['Гебель Фон Штирлиц', 'DyHj1nxjx1g3EHkG', A.gebel],
  ['Джон Клэр', 'f7bkwM2tpTJvvBuk', A.clair],
  ['Шон Даллес', 'zk9dHmFCbutoiBxk', A.shawn],
];
await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  for (const [name, id, src] of FIVE) {
    const key = `!actors!${id}`;
    let raw = null;
    for await (const [k, v] of db.iterator()) if (k.toString('utf8') === key) raw = v;
    if (!raw) fail(`actor missing: ${name}`);
    const doc = JSON.parse(raw.toString('utf8'));
    if (doc.name !== name) fail(`name mismatch for ${id}: ${doc.name}`);
    const old = doc.prototypeToken?.texture?.src;
    setMainToken(doc, src);
    await db.put(Buffer.from(key, 'utf8'), Buffer.from(JSON.stringify(doc), 'utf8'));
    report.five.push({ name, id, portrait: doc.img, oldMainToken: old, mainToken: src, variants: doc.flags['token-variants'].variants });
  }
});

// ---------------------------------------------------------------- 5. Кёрн
const KERN_ID = 'jiFtA34czRDA3tRU';
await withDb(path.join(BUILD, 'data/actors'), async (db) => {
  const key = `!actors!${KERN_ID}`;
  let raw = null;
  for await (const [k, v] of db.iterator()) if (k.toString('utf8') === key) raw = v;
  if (!raw) fail('Кёрн actor missing');
  const doc = JSON.parse(raw.toString('utf8'));
  const old = doc.prototypeToken?.texture?.src;
  doc.prototypeToken = doc.prototypeToken ?? {};
  doc.prototypeToken.texture = { ...(doc.prototypeToken.texture ?? {}), src: A.kernTop };
  doc.flags = doc.flags ?? {};
  doc.flags['token-variants'] = {
    ...(doc.flags['token-variants'] ?? {}),
    variants: [
      { imgSrc: A.kernTop, names: ['Кёрн Вискард фон Дарриер (руки за спиной)'] },
      { imgSrc: A.kernOpen, names: ['Кёрн Вискард фон Дарриер (без оружия)'] },
      { imgSrc: A.kernKnife, names: ['Кёрн Вискард фон Дарриер (кровавый клинок)'] },
      { imgSrc: A.kernPistol, names: ['Кёрн Вискард фон Дарриер (пистолет)'] },
      { imgSrc: A.kernPortrait, names: ['Кёрн Вискард фон Дарриер (портрет)'] },
    ],
  };
  await db.put(Buffer.from(key, 'utf8'), Buffer.from(JSON.stringify(doc), 'utf8'));
  report.kern = { name: doc.name, id: doc._id, portrait: doc.img, oldMainToken: old, mainToken: A.kernTop, variants: doc.flags['token-variants'].variants };
});

// ---------------------------------------------------------------- checks
const readAllActors = async (dir) => {
  const map = new Map();
  await withDb(dir, async (db) => {
    for await (const [k, v] of db.iterator()) {
      if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
      const d = JSON.parse(v.toString('utf8'));
      map.set(d._id, d);
    }
  });
  return map;
};
const snapshot = await readAllActors(path.join(SNAPSHOT, 'actors'));
const current = await readAllActors(path.join(BUILD, 'data/actors'));

const changedOnPurpose = new Set([
  ...FIVE.map(f => f[1]), MONOKOLESO_ID, KERN_ID,
  'trnSwjK3ABlMXiZT', 'b1YrAWHg06lPU62r', 'zeDeN6WJv4IqRpMV', 'l8sszqifAwLHxL53', '8NgVNzE0mfL65XR6', '5DSK76KJarktAreZ',
  'mUoa9Jx70R24uqFy', 'vN6HOIXY1f57h7g7', 't9cv7cFXez132Z9v', 'CVEYEF3DWImmWWU0',
]);
// the ten Madagastan transfers keep their source ids
const MADAGASTAN_IDS = ['4tRhY7NzS1wjSHUt', 'FGiYD2d9fj2cdsgK', 'VEJNkr0Mxo04YhAT', 'RDizcCcUF3xvnJ8O', 'jUuHJ6FpivTl4aw8', 'bpISrPljmT7eUGaA', 'nPeKlMFbhyhEkCur', 'RtwsczGz7uIqiRuN', 'ygPSI0vgX1pzLgsy', 'zCMa6qLm4ISV51gj'];
for (const id of MADAGASTAN_IDS) changedOnPurpose.add(id);

for (const [id, doc] of current) {
  if (id === MORGEN_ID) continue;
  if (MADAGASTAN_IDS.includes(id)) continue;   // new in 3.3.0, not part of the 3.2.0 snapshot
  const prev = snapshot.get(id);
  if (!prev) { report.problems.push(`actor ${doc.name} (${id}) is not from the 3.2.0 snapshot`); continue; }
  if (!changedOnPurpose.has(id) && JSON.stringify(doc) !== JSON.stringify(prev)) {
    report.problems.push(`untouched actor changed: ${doc.name}`);
  }
}
for (const id of snapshot.keys()) if (!current.has(id)) report.problems.push(`actor lost: ${snapshot.get(id).name}`);

// every image path of every changed actor must resolve inside the build
const checkPath = (p, what) => {
  if (!p || !p.startsWith('worlds/goldwater-cuckold/')) return;   // module/system paths are not in the world archive
  const rel = p.replace(/^worlds\/goldwater-cuckold\//, '');
  if (!fs.existsSync(path.join(BUILD, rel))) report.problems.push(`${what}: missing file ${p}`);
};
for (const id of [MORGEN_ID, MONOKOLESO_ID, KERN_ID, ...FIVE.map(f => f[1])]) {
  const d = current.get(id);
  if (!d) continue;
  checkPath(d.img, `${d.name} portrait`);
  checkPath(d.prototypeToken.texture.src, `${d.name} main token`);
  for (const v of d.flags?.['token-variants']?.variants ?? []) checkPath(v.imgSrc, `${d.name} variant`);
}

// no two characters share the same main token among the five + Кёрн
const mains = new Map();
for (const id of [KERN_ID, ...FIVE.map(f => f[1]), MONOKOLESO_ID]) {
  const s = current.get(id).prototypeToken.texture.src;
  if (mains.has(s)) report.problems.push(`duplicate main token: ${current.get(id).name} and ${mains.get(s)}`);
  mains.set(s, current.get(id).name);
}

// teleport audit across all three Особняк scenes
const docs = new Map();
await withDb(path.join(BUILD, 'data/scenes'), async (db) => {
  for await (const [k, v] of db.iterator()) docs.set(k.toString('utf8'), JSON.parse(v.toString('utf8')));
});
const scenesById = new Map();
for (const [k, d] of docs) if (/^!scenes![^.]+$/.test(k)) scenesById.set(d._id, d);
const regions = new Map();
for (const [k, d] of docs) {
  const m = /^!scenes\.regions!([^.]+)\.([^.]+)$/.exec(k);
  if (m) regions.set(`${m[1]}.${m[2]}`, d);
}
const behaviours = new Map();
for (const [k, d] of docs) {
  const m = /^!scenes\.regions\.behaviors!([^.]+)\.([^.]+)\.([^.]+)$/.exec(k);
  if (m) behaviours.set(`${m[1]}.${m[2]}.${m[3]}`, d);
}
const parseDest = (dest) => {
  const m = /^Scene\.([^.]+)(?:\.Region\.([^.]+))?$/.exec(dest ?? '');
  return m ? { scene: m[1], region: m[2] ?? null } : null;
};
const estateIds = new Set(['22hOuhTHzJPzLTeb', '776xRcjVfnnwb6FP', 'LjGh960GZ2uafGI0']);
const teleportFacts = [];
for (const [key, b] of behaviours) {
  // keys in the map are already stripped to <scene>.<region>.<behaviour>
  const km = /^([^.]+)\.([^.]+)\.([^.]+)$/.exec(key);
  if (!km) continue;
  const sceneId = km[1], regionId = km[2], behaviorId = km[3];
  if (!estateIds.has(sceneId)) continue;
  if (b.type !== 'teleportToken') continue;
  const p = parseDest(b.system?.destination);
  const dScene = p ? scenesById.get(p.scene) : null;
  const dRegion = p?.region ? regions.get(`${p.scene}.${p.region}`) : null;
  const srcScene = scenesById.get(sceneId);
  const srcRegion = regions.get(`${sceneId}.${regionId}`);
  const facts = {
    from: `${srcScene?.name} / ${srcRegion?.name}`,
    behaviorId, destination: b.system?.destination,
    to: dScene ? `${dScene.name} / ${dRegion?.name ?? '(вся сцена)'}` : 'НЕТ СЦЕНЫ',
    disabled: b.disabled,
    ok: true, notes: [],
  };
  if (b.disabled) { facts.ok = false; facts.notes.push('поведение отключено'); }
  if (!p) { facts.ok = false; facts.notes.push('не разбирается UUID назначения'); }
  if (p && !dScene) { facts.ok = false; facts.notes.push('целевая сцена отсутствует'); }
  if (p?.region && !dRegion) { facts.ok = false; facts.notes.push('целевой регион отсутствует'); }
  // destination region must sit inside its scene
  if (dScene && dRegion) {
    let inside = true;
    for (const sh of dRegion.shapes ?? []) {
      if (sh.type === 'rectangle') {
        if (sh.x < 0 || sh.y < 0 || sh.x + sh.width > dScene.width || sh.y + sh.height > dScene.height) inside = false;
      } else if (sh.type === 'circle') {
        if (sh.x - sh.radius < 0 || sh.y - sh.radius < 0 || sh.x + sh.radius > dScene.width || sh.y + sh.radius > dScene.height) inside = false;
      } else if (sh.type === 'polygon') {
        for (let i = 0; i < sh.points.length; i += 2) {
          if (sh.points[i] < 0 || sh.points[i + 1] < 0 || sh.points[i] > dScene.width || sh.points[i + 1] > dScene.height) inside = false;
        }
      }
    }
    if (!inside) { facts.ok = false; facts.notes.push('область назначения вне сцены'); }
    // the destination scene must offer a working route back to this scene
    const back = [...behaviours.entries()].filter(([k]) => k.startsWith(`${p.scene}.`));
    const returns = back.some(([, bb]) => {
      const bp = parseDest(bb.system?.destination);
      return bp && bp.scene === sceneId && !bb.disabled;
    });
    facts.reciprocal = returns;
    if (!returns) { facts.ok = false; facts.notes.push('нет обратного перехода'); }
  }
  if (!facts.ok) report.problems.push(`переход ${facts.from}: ${facts.notes.join(', ')}`);
  teleportFacts.push(facts);
}
report.teleportAudit = {
  estateTeleports: teleportFacts.length,
  allOk: teleportFacts.every(t => t.ok),
  details: teleportFacts,
};

if (report.problems.length) {
  console.log(JSON.stringify(report.problems, null, 1));
  fail(`${report.problems.length} problems`);
}
fs.writeFileSync(path.join(ROOT, 'audit/build-v33-extra.json'), JSON.stringify({ ...report, assets: copied }, null, 2));
console.log(JSON.stringify({
  morgen: report.morgen.name,
  teleports: report.teleports.length,
  teleportAudit: report.teleportAudit.estateTeleports,
  monokoleso: report.monokoleso.mainToken,
  five: report.five.map(f => f.name),
  kernVariants: report.kern.variants.length,
  assets: copied.length,
}, null, 2));
console.log('OK');
