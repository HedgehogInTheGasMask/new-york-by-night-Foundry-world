// Build Goldwater cuckold 1.0.0 from the 4.0.0 build:
//  * painted population portraits / portrait tokens (if generated),
//  * real Дисциплины compendium powers for Слендермен,
//  * full Bogatyr sheet, assets and token variants,
//  * high-resolution purple New York map in the release module,
//  * blank passwords for every account.
// Usage: node tools/update-world-100.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { ClassicLevel } from 'classic-level';

const SRC = path.resolve('build/world-v40');
const DST = path.resolve('build/world-v100');
const ASSETS = path.resolve('build/goldwater-assets');
const PACK = JSON.parse(fs.readFileSync('work/live/disciplines-pack.json', 'utf8'));
const GM = 'izwP751YJ7ojbD50';
const SLENDER = 'WMKwXAxOzqu8i4UV';
const BOGATYR = 'zyuxY7S9pTHBiYFZ';
const randId = () => crypto.randomBytes(8).toString('hex').replace(/[^a-z0-9]/g, '').slice(0, 16);
const id = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (const b of crypto.randomBytes(16)) out += chars[b % chars.length];
  return out;
};
const html = (s) => `<p>${s}</p>`;

async function rows(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open(); const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, JSON.parse(v)]);
  await db.close(); return out;
}
async function writeRows(dir, entries) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open();
  const batch = db.batch();
  for (const [k, v] of entries) batch.put(k, JSON.stringify(v));
  await batch.write(); await db.close();
}
async function deleteKeys(dir, predicate) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open();
  const keys = [];
  for await (const [k] of db.iterator()) if (predicate(k)) keys.push(k);
  for (const k of keys) await db.del(k);
  await db.close();
  return keys.length;
}

console.log('copy', SRC, '->', DST);
fs.rmSync(DST, { recursive: true, force: true });
fs.cpSync(SRC, DST, { recursive: true });

// ---------------------------------------------------------------- portraits
const painted = path.resolve('work/final-portraits');
if (fs.existsSync(painted)) {
  const out = path.join(DST, 'assets/naselenie/portraits');
  fs.mkdirSync(out, { recursive: true });
  let n = 0;
  for (const f of fs.readdirSync(painted).filter((x) => /\.jpg$/i.test(x) && x !== 'bogatyr.jpg')) { fs.copyFileSync(path.join(painted, f), path.join(out, f)); n++; }
  console.log('population portraits copied:', n);
} else console.log('population portraits: work/final-portraits missing');
const paintedToken = path.resolve('work/final-portrait-tokens');
if (fs.existsSync(paintedToken)) {
  const out = path.join(DST, 'assets/naselenie/portraits-token');
  fs.mkdirSync(out, { recursive: true });
  let n = 0;
  for (const f of fs.readdirSync(paintedToken).filter((x) => /\.webp$/i.test(x) && x !== 'bogatyr.webp')) { fs.copyFileSync(path.join(paintedToken, f), path.join(out, f)); n++; }
  console.log('portrait tokens copied:', n);
} else console.log('portrait tokens: work/final-portrait-tokens missing');

// ---------------------------------------------------------------- Bogatyr art
const bog = path.resolve('work/bogatyr-assets');
if (fs.existsSync(bog)) {
  for (const sub of ['portraits', 'portraits-token', 'tokens']) {
    if (!fs.existsSync(path.join(bog, sub))) continue;
    const out = path.join(DST, 'assets/bogatyr', sub);
    fs.mkdirSync(out, { recursive: true });
    for (const f of fs.readdirSync(path.join(bog, sub))) fs.copyFileSync(path.join(bog, sub, f), path.join(out, f));
  }
  console.log('bogatyr assets copied');
}

// ---------------------------------------------------------------- map
const MAP_SRC = 'C:/Users/user1/AppData/Local/FoundryVTT/Data/assets/worldofdarkness/goldwater-cuckold/new-york/карта Нью-Йорк.png';
const MAP_WEBP = path.join(ASSETS, 'assets/_unsorted/images/new-york/new-york-purple.webp');
for (const old of ['карта Нью-Йорк (сжатая).webp', 'карта Нью-Йорк.webp']) fs.rmSync(path.join(ASSETS, 'assets/_unsorted/images/new-york', old), { force: true });
if (fs.existsSync(MAP_SRC)) {
  await sharp(MAP_SRC).webp({ quality: 72, effort: 6, smartSubsample: true }).toFile(MAP_WEBP);
  console.log('map ->', MAP_WEBP, fs.statSync(MAP_WEBP).size);
}
const thumbs = [
  ['Uicwxtf2pNEmjfaS', 'modules/goldwater-assets/world/assets/scenes/Uicwxtf2pNEmjfaS-thumb.webp'],
  ['rdsiFBtMSgEjXpKD', 'modules/goldwater-assets/world/assets/scenes/rdsiFBtMSgEjXpKD-thumb.webp'],
];
for (const [, rel] of thumbs) {
  const p = path.join(ASSETS, rel.replace('modules/goldwater-assets/', ''));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  await sharp(MAP_WEBP).resize(500, 500, { fit: 'cover' }).webp({ quality: 80 }).toFile(p);
}

// ---------------------------------------------------------------- disciplines
const powers = PACK.filter((x) => x.type === 'Power');
const bases = powers.filter((x) => String(x.system?.level) === '0');
const byFolder = new Map();
for (const p of powers) {
  if (!byFolder.has(p.folder)) byFolder.set(p.folder, []);
  byFolder.get(p.folder).push(p);
}
function makeDisciplines(specs) {
  const out = [];
  for (const s of specs) {
    const base = bases.find((b) => b.folder === s.folder);
    if (!base) throw new Error('no base discipline for ' + s.name);
    const baseId = id();
    const item = JSON.parse(JSON.stringify(base));
    item._id = baseId;
    item.system.value = s.rating;
    item.system.max = 10;
    item.system.level = '0';
    item.sort = 100000 + out.length * 10000;
    item.ownership = { default: 0, [GM]: 3 };
    item.flags = {};
    item._stats.compendiumSource = `Compendium.world.discipliny.Item.${base._id}`;
    out.push(item);
    const list = (byFolder.get(s.folder) || []).filter((p) => String(p.system?.level) !== '0' && s.levels.includes(Number(p.system?.level)));
    for (const p of list) {
      const pi = JSON.parse(JSON.stringify(p));
      pi._id = id();
      pi.system.parentid = baseId;
      pi.system.level = Number(p.system.level);
      pi.folder = s.folder;
      pi.sort = 100000 + Number(p.system.level) * 10000;
      pi.ownership = { default: 0, [GM]: 3 };
      pi.flags = {};
      pi._stats.compendiumSource = `Compendium.world.discipliny.Item.${p._id}`;
      out.push(pi);
    }
  }
  return out;
}
const SLENDER_SPECS = [
  { name: 'Мощь', folder: 'Xt4g3qpyJamhIHal', rating: 8, levels: [1, 3, 5] },
  { name: 'Затмение', folder: 'KHEw76HaCTIedORW', rating: 7, levels: [1, 2, 3, 5, 7] },
  { name: 'Сокрытие', folder: '15SgNOysWLj6MEIH', rating: 7, levels: [1, 2, 4, 5] },
  { name: 'Доминирование', folder: 'mMOZC6xWUJhxiXPR', rating: 7, levels: [1, 2, 3, 4, 6] },
  { name: 'Стремительность', folder: 'sEcgiZknFUJ51sYa', rating: 6, levels: [1, 3, 5] },
  { name: 'Стойкость', folder: 'ZlaAeYCkH0h5RUCI', rating: 6, levels: [1, 3, 5] },
  { name: 'Ясновидение', folder: 'S0fkEM25BX94eJph', rating: 6, levels: [1, 2, 3, 4, 5] },
];
const BOGATYR_SPECS = [
  { name: 'Мощь', folder: 'Xt4g3qpyJamhIHal', rating: 9, levels: [1, 3, 5] },
  { name: 'Стойкость', folder: 'ZlaAeYCkH0h5RUCI', rating: 9, levels: [1, 3, 5] },
  { name: 'Преображение', folder: 'QNSUHynNLcrMQQYx', rating: 8, levels: [1, 2, 3, 4, 5] },
  { name: 'Доминирование', folder: 'mMOZC6xWUJhxiXPR', rating: 7, levels: [1, 2, 3, 5, 6] },
  { name: 'Анимализм', folder: 'U10dKsix3MearoKA', rating: 6, levels: [1, 2, 3, 5] },
  { name: 'Ясновидение', folder: 'S0fkEM25BX94eJph', rating: 8, levels: [1, 2, 3, 4, 5] },
  { name: 'Стремительность', folder: 'sEcgiZknFUJ51sYa', rating: 5, levels: [1, 3, 5] },
];

const weapon = (name, acc, bonus, type, diff, minstr, desc, ability = 'melee') => ({
  name, type: 'Melee Weapon', img: 'systems/worldofdarkness/assets/img/items/naturalweapons.svg',
  system: {
    iscreated: true, isactive: false, isvisible: true, isremovable: false, version: '4.2.12', parentid: '',
    worldanvil: '', reference: '', description: html(desc), details: '', property: [], bonuslist: [],
    container: { value: 0, max: 0 }, isequipped: false, ismagical: true, isweapon: false, iscontainer: false,
    era: 'wod.era.darkages', attack: { attribute: 'dexterity', ability, secondaryabilityid: '', accuracy: acc, isrollable: true },
    damage: { attribute: 'strength', bonus, type, isrollable: true }, difficulty: String(diff), minstrength: minstr,
    piercing: 0, conceal: '', istwohanded: false, isnatural: true,
  },
  effects: [], folder: null, flags: {}, _stats: { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: null, modifiedTime: null, lastModifiedBy: null },
});
const feature = (name, desc, value = 5) => ({
  name, type: 'Feature', img: 'systems/worldofdarkness/assets/img/items/feature.svg',
  system: {
    iscreated: true, isactive: false, isvisible: true, isremovable: false, version: '4.2.12', parentid: '',
    worldanvil: '', reference: '', description: html(desc), details: '', property: [], bonuslist: [],
    type: 'wod.types.background', level: value, value: 0, max: 5, isrollable: false,
  },
  effects: [], folder: null, flags: {}, _stats: { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: null, modifiedTime: null, lastModifiedBy: null },
});

// ---------------------------------------------------------------- actors
const actorDir = path.join(DST, 'data/actors');
const actorEntries = await rows(actorDir);
const actors = new Map(actorEntries.filter(([k]) => k.startsWith('!actors!')).map(([k, v]) => [v._id, v]));
const itemEntries = new Map();
for (const [k, v] of actorEntries) {
  const m = k.match(/^!actors\.items!([^.]+)\./);
  if (m) itemEntries.set(k, v);
}

// Slender
{
  const a = actors.get(SLENDER);
  if (!a) throw new Error('Slender missing');
  await deleteKeys(actorDir, (k) => k.startsWith(`!actors.items!${SLENDER}.`));
  const items = makeDisciplines(SLENDER_SPECS);
  const entries = items.map((it) => [`!actors.items!${SLENDER}.${it._id}`, it]);
  await writeRows(actorDir, entries);
  a.items = items.map((i) => i._id);
  await writeRows(actorDir, [[`!actors!${SLENDER}`, a]]);
  console.log('slender items:', items.length);
}

// Bogatyr
{
  const a = actors.get(BOGATYR);
  if (!a) throw new Error('Bogatyr missing');
  const s = a.system;
  a.name = 'Bogatyr';
  a.img = 'worlds/goldwater-cuckold/assets/bogatyr/portraits/bogatyr.jpg';
  a.prototypeToken = a.prototypeToken || {};
  a.prototypeToken.name = 'Bogatyr';
  a.prototypeToken.width = 2;
  a.prototypeToken.height = 2;
  a.prototypeToken.texture = Object.assign({}, a.prototypeToken.texture, {
    src: 'worlds/goldwater-cuckold/assets/bogatyr/tokens/bogatyr.webp', fit: 'contain', scaleX: 1, scaleY: 1, anchorX: 0.5, anchorY: 0.5,
  });
  a.prototypeToken.flags = { 'token-variants': { randomImgDefault: '', disableHUDButton: false } };
  a.flags = {
    'token-variants': {
      variants: [
        { imgSrc: 'worlds/goldwater-cuckold/assets/bogatyr/tokens/bogatyr.webp', names: ['Bogatyr'] },
        { imgSrc: 'worlds/goldwater-cuckold/assets/bogatyr/portraits-token/bogatyr.webp', names: ['Bogatyr'] },
      ],
    },
  };
  a.folder = 'q2Qi1KoHg8CTetFg';
  s.nature = 'Защитник';
  s.demeanor = 'Непреклонный';
  s.concept = 'Святогор Святой Горы';
  s.clan = 'wod.bio.vampire.tzimisce';
  s.sect = '';
  s.bloodline = 'Богатырь Меру';
  s.weakness = 'Не Сородич, не смертный и не Люпен. Металл не режет его кожу, камень и дерево не оставляют синяков; но он связан словом, данным Старшему, и не может отказаться от защиты его проявлений.';
  s.generation = 4;
  s.generationmod = 0;
  s.appearance = html('Огромный, почти трёхметровый воин, сложенный как осадная башня: широкие плечи, тяжёлые руки, кожа цвета старого мела без единого шрама. Длинная чёрная борода заплетена в косы, из-под мехового шлема смотрят светлые холодные глаза. На нём пластинчатый доспех, покрытый резьбой, а предплечья обнажены — из костей выдвигаются длинные клинки. Когда он гневается, изо рта выскальзывает язык, острый, как кинжал.');
  s.background = html('Один из семи богатырей — личных стражей Старшего Цимисхов. Они пришли из Меру, священной горы в Индии, и Деллюж выбросил их к Карпатам; в обмен на кров и спасение они поклялись служить Старшему. Их не брал металл, не били камень и дерево, а в бою они носили на лице мешок с плотью Старшего и становились похожи на него. Когда Старший пал от руки Самиэля, богатыри разошлись по четырём ветрам искать его проявления. Этот пришёл в Нью-Йорк по следу одной из таких плотей — и остался сторожить её, пока город спит.');
  s.roleplaytip = 'Он не торопится и не повышает голос. Смертный для него — шум, Сородич — тень, а клятва — единственное, что имеет вес.';
  s.gear = 'Кожаный мешок с плотью Старшего; костяные клинки в предплечьях; язык-кинжал; пластинчатый доспех и меховой шлем.';
  s.notes = 'Богатырь из лора Цимисхов (Clanbook: Tzimisce Revised, с. 18). Не является Сородичем, смертным или Люпеном; лист построен на вампирской схеме для удобства игры.';
  s.money = { carried: 0, bank: 0 };
  s.conditions = { isignoringpain: false, isstunned: false, isfrenzy: false };
  s.soak = { bashing: 10, lethal: 10, aggravated: 5 };
  s.initiative = { base: 15, bonus: 0, total: 15 };
  s.movement = { walk: 7, jog: 17, run: 33, fly: 0, vjump: 4, hjump: 6 };
  s.traits = { health: { totalhealthlevels: { value: 11, max: 11 } } };
  s.health.bruised.total = 5;
  s.attributes = s.attributes || {};
  const attr = { strength: 9, dexterity: 7, stamina: 9, charisma: 3, manipulation: 4, appearance: 2, composure: 8, perception: 8, intelligence: 6, wits: 8, resolve: 9 };
  for (const [k, v] of Object.entries(s.attributes)) {
    v.value = attr[k] ?? v.value ?? 1;
    v.bonus = 0;
    v.total = v.value;
    v.max = 10;
  }
  const abil = {
    alertness: 5, athletics: 6, awareness: 4, brawl: 9, dodge: 6, empathy: 1, expression: 2, intimidation: 8,
    intuition: 5, leadership: 5, persuasion: 3, primalurge: 4, streetwise: 2, subterfuge: 3,
    animalken: 5, craft: 4, drive: 1, etiquette: 3, firearms: 0, larceny: 1, martialarts: 7, meditation: 5,
    melee: 9, performance: 2, stealth: 5, survival: 7, academics: 3, bureaucracy: 1, computer: 0,
    cosmology: 4, enigmas: 5, esoterica: 5, finance: 0, gremayre: 4, investigation: 4, law: 2,
    linguistics: 5, medicine: 3, occult: 7, politics: 2, religion: 4, research: 4, rituals: 4,
    science: 2, technology: 1,
  };
  for (const [k, v] of Object.entries(s.abilities || {})) {
    v.value = abil[k] ?? 0;
    v.max = 9;
  }
  const adv = s.advantages;
  adv.willpower = { permanent: 9, temporary: 9, max: 10, roll: 9, label: 'wod.advantages.willpower' };
  adv.bloodpool = { temporary: 50, max: 50, perturn: 5 };
  adv.virtues.conscience = { permanent: 5, temporary: 0, max: 5, roll: 5, label: 'wod.advantages.virtue.conviction' };
  adv.virtues.selfcontrol = { permanent: 4, temporary: 0, max: 5, roll: 4, label: 'wod.advantages.virtue.selfcontrol' };
  adv.virtues.courage = { permanent: 5, temporary: 0, max: 5, roll: 5, label: 'wod.advantages.virtue.courage' };
  adv.path = { permanent: 8, value: 0, max: 10, roll: 8, bearing: 0, bearingtext: '', label: 'custom', custom: 'Путь Метаморфозы' };

  await deleteKeys(actorDir, (k) => k.startsWith(`!actors.items!${BOGATYR}.`));
  const disciplines = makeDisciplines(BOGATYR_SPECS);
  const extra = [
    weapon('Клинок из кости предплечья', 1, 3, 'lethal', 6, 6, 'Кость предплечья выдвигается и твердеет; удар режет, как хороший клинок.'),
    weapon('Язык-кинжал', 2, 1, 'aggravated', 6, 4, 'Язык выстреливает на несколько метров, как узкий стилет.'),
    weapon('Кулак богатыря', 0, 2, 'bashing', 5, 5, 'Удар, от которого лопается бетон.', 'brawl'),
    feature('Кожа Меру', 'Металл отказывается резать его кожу, камень и дерево не оставляют синяков. Снижает урон от обычного оружия; агрегированный урон всё ещё возможен.', 5),
    feature('Мешок с плотью Старшего', 'Кусок плоти Цимисхского Старшего в кожаном мешке. В бою мешок наползает на лицо богатыря и даёт ему облик Старшего: окружающие чувствуют древний ужас, а сам богатырь получает +2 к запугиванию.', 5),
  ];
  const allItems = [...disciplines, ...extra].map((it, i) => {
    it._id = it._id || id();
    it.sort = 100000 + i * 10000;
    it.ownership = { default: 0, [GM]: 3 };
    return it;
  });
  await writeRows(actorDir, allItems.map((it) => [`!actors.items!${BOGATYR}.${it._id}`, it]));
  a.items = allItems.map((i) => i._id);
  await writeRows(actorDir, [[`!actors!${BOGATYR}`, a]]);
  console.log('bogatyr items:', allItems.length);
}

// ---------------------------------------------------------------- scenes: purple map
{
  const sceneDir = path.join(DST, 'data/scenes');
  const scenes = (await rows(sceneDir)).filter(([k]) => k.startsWith('!scenes!'));
  const upd = [];
  for (const [k, s] of scenes) {
    if (s._id === 'Uicwxtf2pNEmjfaS' || s._id === 'rdsiFBtMSgEjXpKD') {
      s.background = s.background || {};
      s.background.src = 'modules/goldwater-assets/assets/_unsorted/images/new-york/new-york-purple.webp';
      s.width = 4934;
      s.height = 5278;
      s.thumb = `modules/goldwater-assets/world/assets/scenes/${s._id}-thumb.webp`;
      upd.push([k, s]);
      console.log('scene map:', s.name, s._id);
    }
  }
  await writeRows(sceneDir, upd);
}

// remove the duplicate low-res purple map now that both scenes use the compressed high-res one
const dup = path.join(ASSETS, 'assets/worldofdarkness/goldwater-cuckold/new-york/карта Нью-Йорк.webp');
if (fs.existsSync(dup)) { fs.rmSync(dup); console.log('removed duplicate map'); }

// ---------------------------------------------------------------- users: blank passwords
const DEFAULT_SALT = '17c4f39053ac5a50d5797c665ad1f4e6';
const hashPassword = (pw, salt) => crypto.pbkdf2Sync(pw, salt, 1000, 64, 'sha512').toString('hex');
{
  const userDir = path.join(DST, 'data/users');
  const db = new ClassicLevel(userDir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  const patches = [];
  for await (const [k, v] of db.iterator()) {
    if (!k.toString('utf8').startsWith('!users!')) continue;
    const u = JSON.parse(v.toString('utf8'));
    const salt = u.passwordSalt || DEFAULT_SALT;
    u.password = hashPassword('', salt);
    u.passwordSalt = salt;
    patches.push([k, Buffer.from(JSON.stringify(u), 'utf8')]);
  }
  for (const [k, v] of patches) await db.put(k, v);
  await db.close();
  console.log('blank-password users:', patches.length);
}

// ---------------------------------------------------------------- world.json
{
  const p = path.join(DST, 'world.json');
  const w = JSON.parse(fs.readFileSync(p, 'utf8'));
  w.version = '1.0.0';
  fs.writeFileSync(p, JSON.stringify(w, null, 2) + '\n');
  console.log('world version', w.version);
}

console.log('done');
