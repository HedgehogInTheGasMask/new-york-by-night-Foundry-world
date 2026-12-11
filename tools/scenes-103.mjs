// Build the "Ночные улицы" module: four night street maps with walls, lights,
// automatic edge transitions, crowds, cars and encounter notes + journals,
// plus the three mansion scenes moved out of the world.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { ClassicLevel } from 'classic-level';
import { detect } from './detect-walls-103.mjs';

const WORLD = path.resolve('build/world-v103');
const MOD = path.resolve('build/goldwater-scenes');
const MAP_SRC = 'C:/Users/user1/Desktop/ai slop/assets for vtm';
const GM = 'izwP751YJ7ojbD50';
const rnd = (n) => crypto.randomBytes(n).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, n);
const now = Date.now();
const stat = (o = {}) => ({ compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: now, modifiedTime: now, lastModifiedBy: GM, ...o });
const open = (dir) => new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
async function rows(dir) {
  const db = open(dir); await db.open(); const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, JSON.parse(v)]);
  await db.close(); return out;
}
const maps = {
  street1: { file: 'street 1.webp', name: 'Ночная улица I', subtitle: 'Верхний Ист-Сайд' },
  street2: { file: 'street 2.webp', name: 'Ночная улица II', subtitle: 'Гринвич-Виллидж' },
  street3: { file: 'street 3.webp', name: 'Ночная улица III', subtitle: 'Нижний Ист-Сайд' },
  ave: { file: 'S10_commercial_ave_v3.webp', name: 'Коммерческая авеню', subtitle: 'Мидтаун' },
};

fs.rmSync(MOD, { recursive: true, force: true });
fs.mkdirSync(path.join(MOD, 'assets/maps'), { recursive: true });
fs.mkdirSync(path.join(MOD, 'packs/scenes'), { recursive: true });
fs.mkdirSync(path.join(MOD, 'packs/journals'), { recursive: true });

// ---------------------------------------------------------------- world data for actors
const actorRows = await rows(path.join(WORLD, 'data/actors'));
const actorDocs = new Map(), actorItems = new Map(), folderDocs = new Map();
for (const [k, v] of actorRows) {
  if (/^!actors![^.]+$/.test(k)) actorDocs.set(v._id, v);
  else if (k.startsWith('!actors.items!')) {
    const aid = k.slice('!actors.items!'.length).split('.')[0];
    if (!actorItems.has(aid)) actorItems.set(aid, []);
    actorItems.get(aid).push(v);
  }
}
for (const [, f] of await rows(path.join(WORLD, 'data/folders'))) folderDocs.set(f._id, f);
const folderOf = (a) => folderDocs.get(a.folder)?.name || '';
const pool = [...actorDocs.values()];
const mortalPool = pool.filter((a) => /Горожане|Криминал|Клубы|Охотники|Гули/.test(folderOf(a)));
const vampirePool = pool.filter((a) => /Кланы|Независимые|Шабаш|Линии крови|Сородичи/.test(folderOf(a)));
const creaturePool = pool.filter((a) => /Звери|Трупы|Призраки|Демоны|Оборотни|Цимисхи/.test(folderOf(a)));
const vehiclePool = pool.filter((a) => folderOf(a) === 'Техника');

// token document template from the mansion
const sceneRows = await rows(path.join(WORLD, 'data/scenes'));
const tokenTpl = sceneRows.find(([k]) => /^!scenes\.tokens!/.test(k))?.[1]
  || { name: '', displayName: 20, actorLink: false, width: 1, height: 1, texture: { src: '', anchorX: 0.5, anchorY: 0.5, fit: 'contain', scaleX: 1, scaleY: 1, rotation: 0, tint: null, alphaThreshold: 0.5 }, elevation: 0, locked: false, hidden: false, vision: true, bars: {}, flags: {}, _stats: stat() };
const lightTpl = sceneRows.find(([k]) => /^!scenes\.lights!/.test(k))?.[1]
  || { x: 0, y: 0, rotation: 0, walls: true, vision: false, config: { angle: 360, color: '#ffcf8a', alpha: 0.35, dim: 600, bright: 260, attenuation: 0.5, contrast: 0, saturation: 0, shadows: true, luminosity: 0.5, gradual: true, negative: false, priority: 1 }, hidden: false, flags: {}, _stats: stat() };
const noteTpl = sceneRows.find(([k]) => /^!scenes\.notes!/.test(k))?.[1]
  || { entryId: null, pageId: null, x: 0, y: 0, iconSize: 40, iconTint: '#ffffff', texture: { src: 'icons/svg/book.svg' }, fontFamily: 'Signika', fontSize: 36, textColor: '#ffffff', textAnchor: 1, textAlpha: 1, global: true, flags: {}, _stats: stat() };
const wallTpl = sceneRows.find(([k]) => /^!scenes\.walls!/.test(k))?.[1]
  || { move: 20, sense: 20, sound: 20, dir: 0, door: 0, ds: 0, light: 20, sight: 20, flags: {}, _stats: stat() };

const scenePack = [], journalPack = [];
const sceneFolder = { _id: rnd(16), name: 'Ночные улицы', type: 'Scene', folder: null, sorting: 'a', sort: 100000, color: null, description: '', flags: {}, _stats: stat() };
scenePack.push([`!folders!${sceneFolder._id}`, sceneFolder]);

function wall(x, y, x2, y2) {
  return { ...JSON.parse(JSON.stringify(wallTpl)), _id: rnd(16), c: [x, y, x2, y2], move: 20, sense: 20, sound: 20, door: 0, ds: 0, dir: 0, _stats: stat() };
}
function light(x, y, radius = 620) {
  const l = JSON.parse(JSON.stringify(lightTpl));
  l._id = rnd(16); l.x = x; l.y = y;
  l.config = { ...l.config, dim: radius, bright: Math.round(radius * 0.35), color: '#ffc98c', alpha: 0.28, luminosity: 0.45 };
  l._stats = stat(); return l;
}
function region(sceneId, name, x, y, w, h, dest) {
  const id = rnd(16);
  const r = { _id: id, name, color: '#c09a52', shapes: [{ type: 'rectangle', x, y, width: w, height: h, rotation: 0, hole: false }], elevation: { bottom: null, top: null }, behaviors: [], visibility: 0, locked: false, flags: {}, _stats: stat() };
  if (dest) {
    const bid = rnd(16);
    r.behaviors = [bid];
    scenePack.push([`!scenes.regions.behaviors!${sceneId}.${id}.${bid}`, { name: 'Переход', type: 'teleportToken', disabled: false, system: { destination: dest, choice: false }, _id: bid, flags: {}, _stats: stat() }]);
  }
  return r;
}
function placeToken(actor, x, y, w = 1, h = 1) {
  const t = JSON.parse(JSON.stringify(tokenTpl));
  t._id = rnd(16); t.name = actor.name; t.actorId = actor._id; t.actorLink = false;
  t.width = w; t.height = h; t.x = Math.round(x); t.y = Math.round(y);
  t.texture = { ...t.texture, src: actor.prototypeToken?.texture?.src || actor.img, fit: 'contain' };
  t.elevation = 0; t.locked = false; t.hidden = false; t.vision = true;
  t.bars = { bar1: { attribute: 'traits.health.totalhealthlevels' }, bar2: { attribute: null } };
  t.flags = {}; t._stats = stat();
  return t;
}

// ---------------------------------------------------------------- street scenes
const sceneIds = {};
const streetInfo = {};
for (const [key, m] of Object.entries(maps)) {
  const meta = await sharp(path.join(MAP_SRC, m.file)).metadata();
  const origW = meta.width, origH = meta.height;
  const mapName = key + '.webp';
  const fit = Math.min(1, 8192 / meta.width);
  meta.width = Math.round(meta.width * fit); meta.height = Math.round(meta.height * fit);
  await sharp(path.join(MAP_SRC, m.file)).resize(meta.width, meta.height).webp({ quality: 88 }).toFile(path.join(MOD, 'assets/maps', mapName));
  const id = rnd(16); sceneIds[key] = id;
  const boxes0 = await detect(key === 'ave' ? 's10' : key === 'street1' ? 's1' : key === 'street2' ? 's2' : 's3', 'work/scene-' + key);
  const boxes = boxes0.map((b) => ({ x: Math.round(b.x * meta.width / origW), y: Math.round(b.y * meta.height / origH), w: Math.round(b.w * meta.width / origW), h: Math.round(b.h * meta.height / origH) }));
  streetInfo[key] = { width: meta.width, height: meta.height, boxes };
  const scene = {
    _id: id, name: m.name, navName: m.name, active: false, navigation: false, navOrder: 0,
    background: { src: `modules/goldwater-scenes/assets/maps/${mapName}`, color: '#101014', tint: '#9aa0b8', alphaThreshold: 0.5 },
    foreground: null, foregroundElevation: null, thumb: null, width: meta.width, height: meta.height,
    padding: 0, initial: { x: Math.round(meta.width / 2), y: Math.round(meta.height / 2), scale: 0.12 },
    grid: { type: 1, size: 100, style: 'solidLines', thickness: 1, color: '#000000', alpha: 0, distance: 5, units: 'ft' },
    tokenVision: true, fog: { exploration: false, reset: false, overlay: null, colors: { explored: null, unexplored: null } },
    environment: { darknessLevel: 0.92, darknessLock: false, globalLight: { enabled: false, darkness: { min: 0, max: 0.95 }, alpha: 0.5 }, darknessColor: '#0a0c18', globalLightThreshold: null, hue: 0, saturation: -0.15, lightness: -0.05, canvasTint: null, cycle: true, base: { hue: 0, saturation: 0, lightness: 0, intensity: 0, luminosity: 0.2, shadows: 0 }, dark: { hue: 0.6, saturation: 0.4, lightness: -0.3, intensity: 0.5, luminosity: 0.1, shadows: 0.4 } },
    globalLight: false, drawings: [], tokens: [], lights: [], notes: [], sounds: [], templates: [], tiles: [], walls: [], regions: [],
    playlist: null, playlistSound: null, journal: null, weather: '', folder: sceneFolder._id, sort: 100000 + Object.keys(sceneIds).length * 1000, ownership: { default: 0, [GM]: 3 }, flags: {}, _stats: stat(),
  };

  // walls around each detected block + map border
  const addWall = (w) => { scene.walls.push(w._id); scenePack.push([`!scenes.walls!${id}.${w._id}`, w]); };
  for (const b of boxes) {
    const x1 = b.x, y1 = b.y, x2 = b.x + b.w, y2 = b.y + b.h;
    addWall(wall(x1, y1, x2, y1)); addWall(wall(x2, y1, x2, y2)); addWall(wall(x2, y2, x1, y2)); addWall(wall(x1, y2, x1, y1));
  }
  const t = 20;
  addWall(wall(0, 0, meta.width, 0)); addWall(wall(meta.width, 0, meta.width, meta.height));
  addWall(wall(meta.width, meta.height, 0, meta.height)); addWall(wall(0, meta.height, 0, 0));

  // street light sample points
  const W = 1600, H = Math.round(1600 * meta.height / meta.width);
  const { data } = await sharp(path.join(MAP_SRC, m.file)).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = 0.299 * data[i * 3] + 0.587 * data[i * 3 + 1] + 0.114 * data[i * 3 + 2];
  const inBox = (x, y) => boxes.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  const k = meta.width / W;
  const lightPts = [], crowdPts = [];
  for (let gy = 60; gy < H - 40; gy += 90) for (let gx = 60; gx < W - 40; gx += 90) {
    const x = Math.round(gx + (Math.random() - 0.5) * 50), y = Math.round(gy + (Math.random() - 0.5) * 50);
    const i = Math.min(H - 1, y) * W + Math.min(W - 1, x);
    if (lum[i] < 96) continue;
    const fx = x * k, fy = y * k;
    if (inBox(fx, fy)) continue;
    if (lightPts.length < 26 && Math.random() < 0.5) lightPts.push([fx, fy]);
    else if (crowdPts.length < 70) crowdPts.push([fx, fy]);
  }
  for (const [x, y] of lightPts) { const l = light(x, y, 650); scene.lights.push(l._id); scenePack.push([`!scenes.lights!${id}.${l._id}`, l]); }

  // population: locals, vampires, creatures; vehicles on the road
  const pick = (arr, n) => { const out = []; for (let i = 0; i < n && arr.length; i++) out.push(arr[Math.floor(Math.random() * arr.length)]); return out; };
  const crowd = [...pick(mortalPool, 22), ...pick(vampirePool, 7), ...pick(creaturePool, 2)];
  const used = new Set();
  let ci = 0;
  for (const a of crowd) {
    if (!a || used.has(a._id)) continue;
    used.add(a._id);
    const p = crowdPts[(ci++ * 3) % Math.max(1, crowdPts.length)];
    if (!p) break;
    const w = Math.max(1, Math.min(2, a.prototypeToken?.width || 1));
    const h = Math.max(1, Math.min(2, a.prototypeToken?.height || 1));
    const tok = placeToken(a, p[0] - (w * 100) / 2, p[1] - (h * 100) / 2, w, h);
    scene.tokens.push(tok._id); scenePack.push([`!scenes.tokens!${id}.${tok._id}`, tok]);
  }
  for (let i = 0; i < 8; i++) {
    const a = vehiclePool[(i + Object.keys(sceneIds).length * 3) % Math.max(1, vehiclePool.length)];
    const p = crowdPts[(i * 9 + 5) % Math.max(1, crowdPts.length)];
    if (!a || !p) continue;
    const w = a.prototypeToken?.width || 2, h = a.prototypeToken?.height || 3;
    const tok = placeToken(a, p[0] - (w * 100) / 2, p[1] - (h * 100) / 2, w, h);
    scene.tokens.push(tok._id); scenePack.push([`!scenes.tokens!${id}.${tok._id}`, tok]);
  }

  // encounter notes + journal
  const encounters = [
    { title: 'Переулок: ограбление', text: 'Двое в капюшонах прижали прохожего к стене. Один держит нож, второй шарит по карманам. За углом стоит машина без номеров.' },
    { title: 'Патруль у перекрёстка', text: 'Полицейская машина медленно катится вдоль тротуара. Офицер смотрит не на дорогу, а на крыши.' },
    { title: 'Крысы у мусорных баков', text: 'Из подвала тянет гнилью. Крысы не разбегаются от шагов — они ждут. Кто-то в темноте шепчет по-русски.' },
    { title: 'Ночной клуб закрывается', text: 'Из дверей клуба выходят последние гости. Вышибала провожает взглядом девушку в красном — и набирает номер.' },
  ];
  const entryId = rnd(16), entry = { _id: entryId, name: `Случайные встречи — ${m.name}`, folder: null, sorting: 'm', sort: 100000, color: null, ownership: { default: 0, [GM]: 3 }, flags: {}, pages: [], _stats: stat() };
  encounters.forEach((e, idx) => {
    const pid = rnd(16);
    entry.pages.push(pid);
    journalPack.push([`!journal.pages!${entryId}.${pid}`, { _id: pid, name: e.title, type: 'text', title: { show: true, level: 1 }, text: { content: `<p>${e.text}</p>`, format: 1 }, src: null, system: {}, sort: 100000 + idx * 1000, ownership: { default: 0, [GM]: 3 }, flags: {}, _stats: stat() }]);
    const p = crowdPts[(idx * 13 + 11) % Math.max(1, crowdPts.length)];
    if (!p) return;
    const n = { ...JSON.parse(JSON.stringify(noteTpl)), _id: rnd(16), entryId, pageId: pid, x: p[0], y: p[1], iconSize: 48, text: e.title, texture: { src: 'icons/svg/book.svg' }, _stats: stat() };
    scene.notes.push(n._id); scenePack.push([`!scenes.notes!${id}.${n._id}`, n]);
  });
  journalPack.push([`!journal!${entryId}`, entry]);

  scenePack.push([`!scenes!${id}`, scene]);
  console.log(m.name, 'walls', scene.walls.length, 'lights', scene.lights.length, 'tokens', scene.tokens.length, 'notes', scene.notes.length);
}

// ---------------------------------------------------------------- edge transitions (after all ids known)
function addTransition(fromKey, toKey, edge, targetEdge) {
  const from = sceneIds[fromKey], to = sceneIds[toKey];
  const fi = streetInfo[fromKey], ti = streetInfo[toKey];
  const band = 500;
  const fromRect = edge === 'east' ? [fi.width - band, fi.height * 0.3, band, fi.height * 0.4]
    : edge === 'west' ? [0, fi.height * 0.3, band, fi.height * 0.4]
      : [fi.width * 0.35, 0, fi.width * 0.3, band];
  const toRect = targetEdge === 'east' ? [ti.width - band * 2, ti.height * 0.35, band, ti.height * 0.3]
    : targetEdge === 'west' ? [band, ti.height * 0.35, band, ti.height * 0.3]
      : [ti.width * 0.4, band, ti.width * 0.2, band];
  const destRegion = region(to, 'Прибытие', ...toRect, null);
  scenePack.push([`!scenes.regions!${to}.${destRegion._id}`, destRegion]);
  const srcRegion = region(from, 'Переход', ...fromRect, `Scene.${to}.Region.${destRegion._id}`);
  scenePack.push([`!scenes.regions!${from}.${srcRegion._id}`, srcRegion]);
  const s = scenePack.find(([k]) => k === `!scenes!${from}`)[1];
  s.regions.push(srcRegion._id);
  const t = scenePack.find(([k]) => k === `!scenes!${to}`)[1];
  t.regions.push(destRegion._id);
}
addTransition('street1', 'street2', 'east', 'west');
addTransition('street2', 'street1', 'west', 'east');
addTransition('street2', 'street3', 'east', 'west');
addTransition('street3', 'street2', 'west', 'east');
addTransition('street3', 'ave', 'north', 'south');
addTransition('ave', 'street3', 'south', 'north');

// ---------------------------------------------------------------- mansion scenes into the pack
const mansionIds = ['22hOuhTHzJPzLTeb', '776xRcjVfnnwb6FP', 'LjGh960GZ2uafGI0'];
const sceneDb = await rows(path.resolve('build/world-v102b/data/scenes'));
const mansionFolderId = 'hvXQMzYKNxpmZzxk';
for (const [k, v] of sceneDb) {
  let coll = null, sid = null;
  if (k.startsWith('!scenes!')) sid = k.slice('!scenes!'.length);
  else {
    const m = /^!scenes\.([a-z.]+)!([^.]+)(?:\.(.+))?$/.exec(k);
    if (!m) continue;
    coll = m[1]; sid = m[2];
  }
  if (!mansionIds.includes(sid)) continue;
  if (coll) {
    if (coll === 'regions' && Array.isArray(v.behaviors) && v.behaviors.some(b => b && typeof b === 'object')) v.behaviors = v.behaviors.map(b => typeof b === 'string' ? b : b._id);
    scenePack.push([k, v]); continue;
  }
  v.folder = null;
  v.padding = 0;
  v.grid = { ...(v.grid || {}), alpha: 0 };
  v.environment = { ...(v.environment || {}), darknessLevel: 0.9, globalLight: { ...((v.environment || {}).globalLight || {}), enabled: false } };
  scenePack.push([k, v]);
}

// ---------------------------------------------------------------- write module + packs
const module = {
  id: 'goldwater-scenes', title: 'Goldwater Scenes — Ночные улицы и особняк',
  description: 'Четыре ночные улицы Нью-Йорка и три этажа заброшенного особняка: стены, свет, переходы, население и случайные встречи.',
  version: '1.0.0', compatibility: { minimum: '12', verified: '12.331' },
  authors: [{ name: 'Goldwater cuckold' }],
  esmodules: [], scripts: [], styles: [], languages: [], packs: [
    { name: 'scenes', label: 'Ночные улицы и особняк', type: 'Scene', path: 'packs/scenes', system: 'worldofdarkness' },
    { name: 'journals', label: 'Случайные встречи', type: 'JournalEntry', path: 'packs/journals', system: 'worldofdarkness' },
  ],
  relationships: { systems: [{ id: 'worldofdarkness', type: 'system', compatibility: { minimum: '4.2.12', verified: '4.2.12' } }], requires: [{ id: 'goldwater-assets', type: 'module', compatibility: { minimum: '1.3.0', verified: '1.3.0' } }] },
  manifest: 'https://github.com/HedgehogInTheGasMask/goldwater-scenes/releases/latest/download/module.json',
  download: 'https://github.com/HedgehogInTheGasMask/goldwater-scenes/releases/latest/download/goldwater-scenes.zip',
  flags: {},
  socket: false,
};
fs.writeFileSync(path.join(MOD, 'module.json'), JSON.stringify(module, null, 2) + '\n');
fs.writeFileSync(path.join(MOD, 'README.md'), `# Goldwater Scenes\n\nНочные улицы Нью-Йорка и заброшенный особняк для мира **Goldwater cuckold**.\n\n## Установка\n\nFoundry → Add-on Modules → Install Module → Manifest URL:\n\n\`\`\`\nhttps://github.com/HedgehogInTheGasMask/goldwater-scenes/releases/latest/download/module.json\n\`\`\`\n\nПосле установки откройте компендиум **Сцены → Ночные улицы и особняк** и импортируйте нужные сцены.\n`);

async function writePack(dir, entries) {
  const db = open(dir); await db.open(); const batch = db.batch();
  for (const [k, v] of entries) batch.put(k, JSON.stringify(v));
  await batch.write(); await db.close();
}
await writePack(path.join(MOD, 'packs/scenes'), scenePack);
await writePack(path.join(MOD, 'packs/journals'), journalPack);
console.log('module written', MOD, 'scene keys', scenePack.length, 'journal keys', journalPack.length);
