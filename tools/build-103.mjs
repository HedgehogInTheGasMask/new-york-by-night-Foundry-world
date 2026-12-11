// Build Goldwater cuckold 1.0.3 from 1.0.2:
//  * manor region behaviours stored as ids so Foundry loads them,
//  * every scene: no padding, invisible grid, night lighting,
//  * token-site characters regrouped under Random asspull/<category>,
//    old ebaki folders merged and removed,
//  * sheets, portraits and switchable token variants for every unused token,
//  * every car/bus/emergency asset as a "Техника" creature sheet.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ClassicLevel } from 'classic-level';
import sharp from 'sharp';
import { CATS, blurb } from './npc-103.mjs';

const SRC = path.resolve('build/world-v102b');
const DST = path.resolve('build/world-v103');
const GROUPS = JSON.parse(fs.readFileSync('work/tokens3/groups.json', 'utf8'));
const VERSION = '1.0.3';
const MODULE_PATH = 'modules/goldwater-assets/assets/random-asspull';
const GM = 'izwP751YJ7ojbD50';
const RANDOM = 'xSiSUzyakrVWThR8';
const NPC_ROOT = 'ov8k9bCSCZxkNeE6';
const TEKHNIKA = 'eG5mLpzNhJuoQWdJ';
const EBAKI = 'LWUYDqQGXlB7MPuU';
const MORTAL_TEMPLATE = '3JlL0fvI18Od2or8';
const VAMPIRE_TEMPLATE = 'gIaLFCdwRJAupSdv';
const CREATURE_TEMPLATE = 'zyuxY7S9pTHBiYFZ';
const WRAITH_TEMPLATE = 'a6QPNueV9OGvTW9x';
const WEREWOLF_TEMPLATE = 'FDTuzGYCvDs01yn7';
const DEMON_TEMPLATE = '9kRicxfG81Lgv7rA';

const now = Date.now();
const rnd = (n) => crypto.randomBytes(n).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, n);
const open = (dir) => new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
async function rows(dir) {
  const db = open(dir); await db.open(); const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, JSON.parse(v)]);
  await db.close(); return out;
}
async function write(dir, entries) {
  if (!entries.length) return;
  const db = open(dir); await db.open(); const batch = db.batch();
  for (const [k, v] of entries) batch.put(k, JSON.stringify(v));
  await batch.write(); await db.close();
}
const stat = (o = {}) => ({ compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: now, modifiedTime: now, lastModifiedBy: GM, ...o });

fs.rmSync(DST, { recursive: true, force: true });
fs.mkdirSync(DST, { recursive: true });
fs.cpSync(SRC, DST, { recursive: true });
console.log('building on', DST);

// ---------------------------------------------------------------- 1. region behaviours as ids
for (const [k, r] of await rows(path.join(DST, 'data/scenes'))) {
  if (!k.startsWith('!scenes.regions!')) continue;
  if (Array.isArray(r.behaviors) && r.behaviors.some((b) => b && typeof b === 'object')) {
    r.behaviors = r.behaviors.map((b) => (typeof b === 'string' ? b : b._id));
    await write(path.join(DST, 'data/scenes'), [[k, r]]);
  }
}
console.log('region behaviour ids fixed');

// ---------------------------------------------------------------- 2. scenes: padding 0, transparent grid, night
{
  const dir = path.join(DST, 'data/scenes');
  const out = [];
  for (const [k, s] of await rows(dir)) {
    if (!/^!scenes![^.]+$/.test(k)) continue;
    s.padding = 0;
    s.grid = s.grid || {};
    s.grid.alpha = 0;
    s.grid.color = '#000000';
    s.environment = s.environment || {};
    s.environment.darknessLevel = 0.9;
    s.environment.globalLight = { ...(s.environment.globalLight || {}), enabled: false, darkness: { min: 0, max: 0.9 }, alpha: 0.5 };
    s.environment.darknessColor = s.environment.darknessColor || '#0a0c18';
    s.tokenVision = true;
    s.globalLight = false;
    s._stats = stat(s._stats);
    out.push([k, s]);
  }
  await write(dir, out);
  console.log('scenes normalised:', out.length);
}

// ---------------------------------------------------------------- load actors/items/folders
const actorDir = path.join(DST, 'data/actors');
const all = await rows(actorDir);
const actors = new Map();
const itemsByActor = new Map();
const itemDocs = new Map();
for (const [k, v] of all) {
  if (/^!actors![^.]+$/.test(k)) actors.set(v._id, v);
  else if (k.startsWith('!actors.items!')) {
    const aid = k.slice('!actors.items!'.length).split('.')[0];
    if (!itemsByActor.has(aid)) itemsByActor.set(aid, []);
    itemsByActor.get(aid).push(v);
    itemDocs.set(v._id, v);
  }
}
const folderRows = await rows(path.join(DST, 'data/folders'));
const folders = new Map(folderRows.map(([, f]) => [f._id, f]));

const norm = (s) => String(s).replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[«»"']/g, '').trim().toLowerCase();
const byName = new Map();
for (const a of actors.values()) if (!byName.has(norm(a.name))) byName.set(norm(a.name), a);

// resolve which groups already have a sheet, by token or by name
for (const g of GROUPS) {
  if (g.existingActor) continue;
  const a = byName.get(norm(g.name));
  if (a && g.key !== 'wraith_man') g.existingActor = { id: a._id, name: a.name };
  if (a && g.key === 'szlachta_blades') g.existingActor = { id: a.id, name: a.name };
}
// blade variants and other named variants join the existing family sheet
for (const key of ['szlachta_blades', 'szl_a', 'vozhd_a', 'hound_a', 'zulo', 'grimaldi', 'obertus', 'ratkin']) {
  const g = GROUPS.find((x) => x.key === key);
  const match = byName.get(norm(g.name));
  if (g && !g.existingActor && match) g.existingActor = { id: match._id, name: match.name };
}

// ---------------------------------------------------------------- 3. folders
const catFolder = {};
{
  const dir = path.join(DST, 'data/folders');
  const batch = [];
  const usedNames = new Map();
  for (const f of folders.values()) if (f.type === 'Actor' && f.folder === RANDOM) usedNames.set(f.name, f);
  for (const [cat, meta] of Object.entries(CATS)) {
    let f = usedNames.get(meta.folder);
    if (!f) {
      f = { _id: rnd(16), name: meta.folder, type: 'Actor', folder: RANDOM, sorting: 'a', sort: 200000 + Object.keys(catFolder).length * 1000, color: null, description: '', flags: {}, _stats: stat() };
      batch.push([`!folders!${f._id}`, f]);
      folders.set(f._id, f);
    }
    catFolder[cat] = f._id;
  }
  await write(dir, batch);

  // remove ebaki children and ebaki itself
  const del = [];
  for (const f of [...folders.values()]) {
    if (f.type !== 'Actor') continue;
    if (f.folder === EBAKI) { del.push(f._id); folders.delete(f._id); }
  }
  if (folders.has(EBAKI)) { del.push(EBAKI); folders.delete(EBAKI); }
  const db = open(dir); await db.open();
  for (const id of del) await db.del(`!folders!${id}`);
  await db.close();
  console.log('category folders:', Object.keys(catFolder).length, 'old ebaki folders deleted:', del.length);
}

// ---------------------------------------------------------------- 4. move token-site and ebaki actors
const CAT_BY_DIR = { '04_kine': 'kine', '05_crime': 'crime', '06_club': 'club', '07_cam': 'cam', '08_indep': 'indep', '09_sabbat': 'sabbat', '10_blood': 'blood', '11_ghoul': 'ghoul', '12_demon': 'demon', '13_flesh': 'flesh', '14_undead': 'undead', '15_spirit': 'spirit', '16_were': 'were', '17_beast': 'beast', '18_hunter': 'hunter', '19_east': 'east', '20_obj': 'obj' };
const OLD_FOLDER_CAT = { 'Гули и ревенанты': 'ghoul', 'Демоны': 'demon', 'Звери': 'beast', 'Нежить и трупы': 'undead', 'Оборотни и Фера': 'were', 'Призраки и духи': 'spirit', 'Твари из плоти': 'flesh', 'ШЛЯХТА/СОБАКИ': 'flesh' };
const updates = [];
let moved = 0;
for (const a of actors.values()) {
  let cat = null;
  const m = /\/vtm_ny2000\/([^/]+)\//.exec(a.prototypeToken?.texture?.src || '');
  if (m) cat = CAT_BY_DIR[m[1]] || null;
  if (!cat) {
    const oldName = folders.get(a.folder)?.name;
    if (a.folder === EBAKI || oldName && folders.get(a.folder)?.folder === EBAKI) cat = OLD_FOLDER_CAT[oldName] || null;
  }
  if (!cat) continue;
  const target = catFolder[cat];
  if (a.folder === target) continue;
  a.folder = target;
  a._stats = stat(a._stats);
  updates.push([`!actors!${a._id}`, a]);
  moved++;
}
await write(actorDir, updates);
console.log('actors moved into category folders:', moved);

// ---------------------------------------------------------------- 5. item templates
const ITEM_TEMPLATES = {
  knife: itemDocs.get('egOY4SNavs5FoU7h'),
  gun: itemDocs.get('l8JtbZ4LIl9lXnBY'),
  bat: itemDocs.get('lVr9Sm8WfH32EpRb'),
  armor: itemDocs.get('3YNjWjMBdHvT4X0P'),
  gear: itemDocs.get('LjcT2Ms5Qt8YaMXp'),
};
if (!ITEM_TEMPLATES.knife || !ITEM_TEMPLATES.gun || !ITEM_TEMPLATES.gear) throw new Error('item template missing');

// ---------------------------------------------------------------- 6. new sheets
const baseFor = (type) => ({
  Mortal: actors.get(MORTAL_TEMPLATE),
  Vampire: actors.get(VAMPIRE_TEMPLATE),
  Creature: actors.get(CREATURE_TEMPLATE),
  Wraith: actors.get(WRAITH_TEMPLATE),
  Werewolf: actors.get(WEREWOLF_TEMPLATE),
  Demon: actors.get(DEMON_TEMPLATE),
}[type] || actors.get(MORTAL_TEMPLATE));

const tokenPath = (g, id) => {
  if (g.needRender.includes(id)) return `${MODULE_PATH}/tokens/${id}.webp`;
  return g.files[id] || `${MODULE_PATH}/tokens/${id}.webp`;
};
const newItems = [];
const newActors = [];
let created = 0, variantsAdded = 0;
for (const g of GROUPS) {
  const meta = CATS[g.cat];
  const existing = g.existingActor ? actors.get(g.existingActor.id) : null;
  const img = `${MODULE_PATH}/portraits/${g.key}.jpg`;
  const round = `${MODULE_PATH}/portraits-token/${g.key}.webp`;
  const vars = g.members.map((id) => ({ imgSrc: tokenPath(g, id), names: [g.name] }));

  if (existing) {
    existing.flags = existing.flags || {};
    const tv = existing.flags['token-variants'] = existing.flags['token-variants'] || {};
    tv.variants = tv.variants || [];
    for (const v of vars) if (!tv.variants.some((x) => x.imgSrc === v.imgSrc)) { tv.variants.push(v); variantsAdded++; }
    if (!tv.variants.some((x) => x.imgSrc === round)) { tv.variants.push({ imgSrc: round, names: [g.name] }); variantsAdded++; }
    existing._stats = stat(existing._stats);
    updates.push([`!actors!${existing._id}`, existing]);
    continue;
  }

  const base = baseFor(meta.type);
  if (!base) throw new Error('template missing for ' + meta.type);
  const a = JSON.parse(JSON.stringify(base));
  a._id = rnd(16);
  a.name = g.name;
  a.type = meta.type;
  a.folder = catFolder[g.cat];
  a.sort = 100000 + created;
  a.img = img;
  a.items = [];
  a.effects = [];
  a.ownership = { default: 0, [GM]: 3 };
  a.flags = { 'token-variants': { variants: [...vars, { imgSrc: round, names: [g.name] }] } };
  a.prototypeToken = JSON.parse(JSON.stringify(base.prototypeToken || {}));
  a.prototypeToken.name = g.name;
  a.prototypeToken.texture = { src: tokenPath(g, g.primary), anchorX: 0.5, anchorY: 0.5, fit: 'contain', scaleX: 1, scaleY: 1, rotation: 0, tint: null, alphaThreshold: 0.5 };
  a.prototypeToken.randomImg = false;
  a.prototypeToken.width = 1; a.prototypeToken.height = 1;
  a.prototypeToken.bar1 = { attribute: 'traits.health.totalhealthlevels' };
  a.prototypeToken.flags = { 'token-variants': { randomImgDefault: '', disableHUDButton: false } };
  a._stats = stat({ createdTime: now, modifiedTime: now });

  const sys = a.system;
  for (const ab of Object.values(sys.attributes || {})) { ab.value = 1; ab.total = 1; ab.bonus = 0; ab.max = 5; ab.isvisible = true; }
  for (const [k, v] of Object.entries(meta.attrs)) if (sys.attributes[k]) { sys.attributes[k].value = v; sys.attributes[k].total = v; }
  for (const ab of Object.values(sys.abilities || {})) { ab.value = 0; ab.max = 5; ab.total = 0; ab.isvisible = true; }
  for (const [k, v] of Object.entries(meta.skills)) if (sys.abilities[k]) { sys.abilities[k].value = v; sys.abilities[k].total = v; }
  sys.settings = sys.settings || {};
  sys.settings.abilities = { ...(sys.settings.abilities || {}), defaultmaxvalue: 5 };
  sys.settings.powers = { ...(sys.settings.powers || {}), defaultmaxvalue: 5 };
  sys.settings.haspath = false;
  sys.settings.hasvirtue = false;
  sys.settings.hasbloodpool = meta.type === 'Vampire';
  sys.advantages = sys.advantages || {};
  sys.advantages.willpower = { permanent: meta.wp, temporary: meta.wp, max: 10, roll: meta.wp };
  sys.health = sys.health || { damage: { bashing: 0, lethal: 0, aggravated: 0, woundlevel: '', woundpenalty: 0 } };
  sys.health.damage = { bashing: 0, lethal: 0, aggravated: 0, woundlevel: '', woundpenalty: 0 };
  for (const lvl of ['bruised', 'hurt', 'injured', 'wounded', 'mauled', 'crippled', 'incapacitated']) {
    if (sys.health[lvl]) { sys.health[lvl].value = 1; sys.health[lvl].total = 1; }
  }
  sys.traits = sys.traits || {};
  sys.traits.health = { totalhealthlevels: { value: 7, max: 7 } };
  sys.soak = { bashing: meta.attrs.stamina, lethal: 0, aggravated: 0 };
  sys.initiative = { base: meta.attrs.dexterity + meta.attrs.wits, bonus: 0, total: meta.attrs.dexterity + meta.attrs.wits };
  sys.concept = sys.concept || meta.label;
  sys.nature = sys.nature || 'Выживание';
  sys.demeanor = sys.demeanor || 'Сдержанный';
  sys.appearance = `<p>${blurb(g)}</p>`;
  sys.background = `<p>${blurb(g)}</p><p>Ночной Нью-Йорк, 2000 год. ${g.name} держится в тени и знает своё место в городе — пока место не понадобилось кому-то другому.</p>`;
  sys.notes = '';
  sys.gear = g.cat === 'obj' ? 'Неподвижный объект на сцене.' : 'Одежда по сезону, бумажник, ключи, телефон.';
  sys.money = { carried: 20 + Math.floor(Math.random() * 180), bank: 0 };
  if (meta.type === 'Vampire') {
    sys.bloodpool = { value: 10, max: 10 };
    sys.generation = 10;
    sys.generationmod = 0;
    sys.clan = '';
    sys.sect = g.cat === 'sabbat' ? 'Шабаш' : g.cat === 'cam' ? 'Камарилья' : '';
  }

  const addItem = (tpl, name, desc) => {
    if (!tpl) return;
    const it = JSON.parse(JSON.stringify(tpl));
    it._id = rnd(16);
    it.name = name;
    it.system = { ...it.system, description: `<p>${desc}</p>` };
    it._stats = stat({ createdTime: now, modifiedTime: now });
    newItems.push([`!actors.items!${a._id}.${it._id}`, it]);
    a.items.push(it._id);
  };
  const armed = ['crime', 'hunter', 'sabbat', 'flesh', 'were', 'cam', 'blood', 'east'].includes(g.cat);
  if (g.cat === 'obj') { /* objects carry no gear */ }
  else {
    if (armed && g.cat !== 'flesh') addItem(ITEM_TEMPLATES.knife, 'Нож', 'Складной нож, рукоять потёрта ладонью.');
    if (['crime', 'hunter', 'sabbat'].includes(g.cat)) addItem(ITEM_TEMPLATES.gun, 'Глок 17', 'Пистолет с потёртой рукоятью. Номер спилен.');
    if (['flesh', 'were', 'beast'].includes(g.cat)) addItem(ITEM_TEMPLATES.knife, 'Когти и клыки', 'Природное оружие существа.');
    if (['kine', 'club', 'ghoul', 'undead', 'spirit'].includes(g.cat)) addItem(ITEM_TEMPLATES.gear, 'Личные вещи', 'Бумажник, телефон, ключи — всё, что обычно лежит в кармане.');
    if (['cam', 'indep', 'sabbat', 'mortal'].includes(g.cat)) addItem(ITEM_TEMPLATES.armor, 'Кожаная куртка', 'Плотная куртка, которая иногда спасает от ножа.');
  }

  newActors.push([`!actors!${a._id}`, a]);
  created++;
}
await write(actorDir, [...updates, ...newActors, ...newItems]);
console.log('new sheets:', created, 'existing sheets with new variants:', updates.length, 'variants added:', variantsAdded, 'items:', newItems.length);

// ---------------------------------------------------------------- 7. vehicles
{
  const SRC_ROOTS = [
    'C:/Users/user1/Desktop/ai slop/assets for vtm/Cars 01 Asset Pack',
    'C:/Users/user1/Desktop/ai slop/assets for vtm/Bus and Coach Asset Pack',
    'C:/Users/user1/Desktop/ai slop/assets for vtm/Emergency Vehicles 01 Asset Pack',
  ];
  const OUT = path.resolve('build/goldwater-assets/assets/tekhnika-cars');
  fs.mkdirSync(OUT, { recursive: true });
  const existingNames = new Set([...actors.values()].map((a) => norm(a.name)));
  const db = open(actorDir); await db.open(); const batch = db.batch();
  let n = 0;
  for (const root of SRC_ROOTS) {
    for (const file of fs.readdirSync(root).filter((f) => /\.png$/i.test(f) && !f.startsWith('_')).sort()) {
      const kind = /Emergency/.test(root) ? 'Спецтранспорт' : /Bus/.test(root) ? 'Автобус' : 'Автомобиль';
      const label = file.replace(/^TCM_/, '').replace(/_\d+x\d+\.png$/i, '').replace(/_/g, ' ').trim();
      const name = `${kind}: ${label}`;
      if (existingNames.has(norm(name))) continue;
      const dim = /_(\d+)x(\d+)\.png$/i.exec(file);
      const w = dim ? Number(dim[1]) : 1, h = dim ? Number(dim[2]) : 2;
      const dest = path.join(OUT, file.replace(/ /g, '_').replace(/\.png$/i, '.webp'));
      if (!fs.existsSync(dest)) await sharp(path.join(root, file)).webp({ quality: 88 }).toFile(dest);
      const src = `modules/goldwater-assets/assets/tekhnika-cars/${file.replace(/ /g, '_').replace(/\.png$/i, '.webp')}`;
      const a = JSON.parse(JSON.stringify(actors.get(CREATURE_TEMPLATE)));
      a._id = rnd(16); a.name = name; a.type = 'Creature'; a.folder = TEKHNIKA; a.sort = 500000 + n;
      a.img = src; a.items = []; a.effects = []; a.ownership = { default: 0, [GM]: 3 };
      a.flags = { 'token-variants': { variants: [{ imgSrc: src, names: [name] }] } };
      a.prototypeToken = JSON.parse(JSON.stringify(actors.get(CREATURE_TEMPLATE).prototypeToken));
      a.prototypeToken.name = name; a.prototypeToken.texture = { src, anchorX: 0.5, anchorY: 0.5, fit: 'contain', scaleX: 1, scaleY: 1, rotation: 0, tint: null, alphaThreshold: 0.5 };
      a.prototypeToken.width = w; a.prototypeToken.height = h; a.prototypeToken.randomImg = false;
      a.prototypeToken.bar1 = { attribute: 'traits.health.totalhealthlevels' };
      a.system.settings = { ...(a.system.settings || {}), variant: 'general', abilities: { defaultmaxvalue: 5 }, powers: { defaultmaxvalue: 5 }, haspath: false, hasbloodpool: false, hasvirtue: false };
      for (const ab of Object.values(a.system.attributes || {})) { ab.value = 1; ab.total = 1; ab.max = 5; ab.bonus = 0; ab.isvisible = true; }
      for (const ab of Object.values(a.system.abilities || {})) { ab.value = 0; ab.total = 0; ab.max = 5; ab.isvisible = false; }
      a.system.attributes.strength.value = 4; a.system.attributes.stamina.value = 4;
      a.system.concept = 'Транспорт'; a.system.appearance = '<p>Транспортное средство на ночных улицах.</p>';
      a.system.background = `<p>${label}. Машина, припаркованная или брошенная в Нью-Йорке. Может стать укрытием, уликой или средством побега.</p>`;
      a.system.gear = ''; a.system.money = { carried: 0, bank: 0 };
      a._stats = stat({ createdTime: now, modifiedTime: now });
      batch.put(`!actors!${a._id}`, JSON.stringify(a));
      n++;
    }
  }
  await batch.write(); await db.close();
  console.log('vehicle sheets:', n);
}

// ---------------------------------------------------------------- 8. world.json
{
  const f = path.join(DST, 'world.json');
  const w = JSON.parse(fs.readFileSync(f, 'utf8'));
  w.version = VERSION;
  fs.writeFileSync(f, JSON.stringify(w, null, 2) + '\n');
  console.log('world.json', w.version);
}
console.log('done');
