// Build Goldwater cuckold 1.0.1 from the 1.0.0 build:
//  * Slender Man: generation 4 so the sheet keeps its high trait values, every
//    discipline dot filled, new 6th-8th dot powers for Celerity/Fortitude/Potence
//    added to the Дисциплины compendium,
//  * Bogatyr rebuilt from Clanbook: Tzimisce Revised (p. 18) with the supplied art,
//  * ebaki folder tree with monster sheets, portraits, portrait tokens and
//    top-down tokens (token variants),
//  * snow weather on both New York scenes,
//  * world version 1.0.1 and blank passwords.
// Usage: node tools/build-101.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { ClassicLevel } from 'classic-level';
import { MONSTERS, MONSTER_FOLDERS } from './monsters-101.mjs';

const SRC = path.resolve('build/world-v100');
const DST = path.resolve('build/world-v101');
const ASSETS = path.resolve('build/goldwater-assets');
const GM = 'izwP751YJ7ojbD50';
const SLENDER = 'WMKwXAxOzqu8i4UV';
const BOGATYR = 'zyuxY7S9pTHBiYFZ';
const FOLDER_NPC = 'ov8k9bCSCZxkNeE6';
const FOLDER_OTHER = 'q2Qi1KoHg8CTetFg';
const VERSION = '1.0.1';

const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const id = () => { let o = ''; for (const b of crypto.randomBytes(16)) o += chars[b % chars.length]; return o; };
const html = (s) => `<p>${s}</p>`;
const PACK = JSON.parse(fs.readFileSync('work/live2/pack-discipliny.json', 'utf8'));

async function rows(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open(); const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, JSON.parse(v)]);
  await db.close(); return out;
}
async function writeRows(dir, entries) {
  if (!entries.length) return;
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open(); const batch = db.batch();
  for (const [k, v] of entries) batch.put(k, JSON.stringify(v));
  await batch.write(); await db.close();
}
async function deleteKeys(dir, pred) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open(); const keys = [];
  for await (const [k] of db.iterator()) if (pred(k)) keys.push(k);
  for (const k of keys) await db.del(k);
  await db.close(); return keys.length;
}

console.log('copy', SRC, '->', DST);
fs.rmSync(DST, { recursive: true, force: true });
fs.cpSync(SRC, DST, { recursive: true });

// ---------------------------------------------------------------- new powers
// 6th-8th dots of Стремительность / Стойкость / Мощь, plus the high dots the
// other Slender disciplines were missing.
const NEW_POWERS = [
  ['sEcgiZknFUJ51sYa', 'Стремительность', 6, 'Шквал', 'Персонаж может совершить дополнительное действие в ход, не тратя кровь. Все его атаки в этом ходу получают -1 к сложности.', [{ name: 'Бонус ловкости', settingtype: 'dexterity', type: 'attribute_buff', value: 6, isactive: false }]],
  ['sEcgiZknFUJ51sYa', 'Стремительность', 7, 'Размытие', 'Тело движется быстрее, чем глаз успевает его поймать: все атаки по персонажу получают +2 к сложности, а он может уклоняться от огнестрельного оружия.', [{ name: 'Бонус ловкости', settingtype: 'dexterity', type: 'attribute_buff', value: 7, isactive: false }]],
  ['sEcgiZknFUJ51sYa', 'Стремительность', 8, 'Разрыв времени', 'Раз за сцену персонаж действует вне очереди: одно полное действие до того, как кто-либо успевает среагировать.', [{ name: 'Бонус ловкости', settingtype: 'dexterity', type: 'attribute_buff', value: 8, isactive: false }]],
  ['ZlaAeYCkH0h5RUCI', 'Стойкость', 6, 'Закалённая плоть', 'Кожа твердеет как камень: +2 кубика к поглощению обычного урона, агрегированный урон поглощается как обычный.', [{ name: 'Бонус выносливости', settingtype: 'stamina', type: 'attribute_buff', value: 6, isactive: false }]],
  ['ZlaAeYCkH0h5RUCI', 'Стойкость', 7, 'Непробиваемость', 'Пули, ножи и клыки смертных не оставляют на персонаже ран: обычное оружие наносит не более одного уровня урона за атаку.', [{ name: 'Бонус выносливости', settingtype: 'stamina', type: 'attribute_buff', value: 7, isactive: false }]],
  ['ZlaAeYCkH0h5RUCI', 'Стойкость', 8, 'Несокрушимость', 'Плоть персонажа не поддаётся разрушению: весь получаемый урон, включая агрегированный, уменьшается вдвое (округляя вниз).', [{ name: 'Бонус выносливости', settingtype: 'stamina', type: 'attribute_buff', value: 8, isactive: false }]],
  ['Xt4g3qpyJamhIHal', 'Мощь', 6, 'Сокрушающий удар', 'Удар проламывает бетон и сталь: +3 кубика к урону в ближнем бою, конструкции получают двойной урон.', [{ name: 'Бонус силы', settingtype: 'strength', type: 'attribute_buff', value: 6, isactive: false }]],
  ['Xt4g3qpyJamhIHal', 'Мощь', 7, 'Титаническая сила', 'Персонаж поднимает и швыряет автомобили: проверки силы получают +3 автоматических успеха, дистанция броска — 30 метров.', [{ name: 'Бонус силы', settingtype: 'strength', type: 'attribute_buff', value: 7, isactive: false }]],
  ['Xt4g3qpyJamhIHal', 'Мощь', 8, 'Неодолимый натиск', 'Раз за сцену персонаж автоматически преодолевает любое физическое препятствие: стену, дверь, хватку или захват — без броска.', [{ name: 'Бонус силы', settingtype: 'strength', type: 'attribute_buff', value: 8, isactive: false }]],
  ['15SgNOysWLj6MEIH', 'Сокрытие', 6, 'Растворение в тени', 'Персонаж становится полностью невидимым, пока остаётся в тени. Атака из невидимости получает +2 кубика.', []],
  ['15SgNOysWLj6MEIH', 'Сокрытие', 7, 'Исчезновение', 'Персонаж пропадает из виду и из памяти: свидетели не могут вспомнить его лицо без проверки Интеллекта (сложность 8).', []],
  ['mMOZC6xWUJhxiXPR', 'Доминирование', 6, 'Послушание', 'Жертва исполняет один приказ буквально и до конца, даже если он ей отвратителен. Сопротивление возможно только при угрозе жизни.', []],
  ['mMOZC6xWUJhxiXPR', 'Доминирование', 7, 'Полное подчинение', 'Приказ исполняется без броска сопротивления, если он не противоречит инстинкту самосохранения цели. Действует до конца сцены.', []],
  ['S0fkEM25BX94eJph', 'Ясновидение', 6, 'Взгляд сквозь время', 'Персонаж видит вероятное будущее на несколько минут вперёд: +3 кубика к инициативе и проверкам уклонения на сцену.', []],
];

function powerItem(base, folder, name, level, desc, bonuslist) {
  return {
    name: `${'•'.repeat(level)} ${name}`,
    type: 'Power',
    img: 'systems/worldofdarkness/assets/img/items/power_vampire.svg',
    system: {
      iscreated: true, isactive: false, isvisible: true, isremovable: false, version: '4.2.12', parentid: base,
      worldanvil: '', reference: '', description: html(desc), details: '', property: [], bonuslist,
      type: 'wod.types.disciplinepower', level, value: 0, max: 5, category: '', dice1: '', dice2: '',
      secondaryabilityid: '', bonus: 0, difficulty: 0, isrollable: false, spendwillpower: false,
      spendrage: false, spendgnosis: false, spendblood: false, spendglamour: false, game: 'vampire',
      arttype: '', charmtype: '',
    },
    effects: [], folder, flags: {},
    _stats: { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: null, modifiedTime: null, lastModifiedBy: GM },
    _id: id(), sort: 100000 + level * 10000, ownership: { default: 0, [GM]: 3 },
  };
}

const packBases = new Map();
for (const p of PACK) if (Number(p.system?.level) === 0) packBases.set(p.folder, p);
const newPowersByFolder = new Map();
for (const [folder, disc, level, name, desc, bonus] of NEW_POWERS) {
  const base = packBases.get(folder);
  if (!base) throw new Error('no pack base for ' + disc);
  const item = powerItem(base._id, folder, name, level, desc, bonus);
  if (!newPowersByFolder.has(folder)) newPowersByFolder.set(folder, []);
  newPowersByFolder.get(folder).push(item);
}
// insert into the world's Дисциплины compendium
{
  const packDir = path.join(DST, 'packs/discipliny');
  const entries = [];
  for (const list of newPowersByFolder.values()) for (const it of list) entries.push([`!items!${it._id}`, it]);
  await writeRows(packDir, entries);
  console.log('compendium powers added:', entries.length);
}

// ---------------------------------------------------------------- disciplines helper
const powersByFolder = new Map();
for (const p of PACK) {
  if (!powersByFolder.has(p.folder)) powersByFolder.set(p.folder, []);
  powersByFolder.get(p.folder).push(p);
}
function makeDisciplines(specs) {
  const out = [];
  for (const s of specs) {
    const base = packBases.get(s.folder);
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
    const rowsPowers = [...(powersByFolder.get(s.folder) || []), ...(newPowersByFolder.get(s.folder) || [])]
      .filter((p) => Number(p.system?.level) >= 1 && Number(p.system?.level) <= s.rating);
    const seen = new Set();
    for (const p of rowsPowers) {
      const lv = Number(p.system.level);
      if (seen.has(lv)) continue;
      seen.add(lv);
      const pi = JSON.parse(JSON.stringify(p));
      pi._id = id();
      pi.system.parentid = baseId;
      pi.system.level = lv;
      pi.folder = s.folder;
      pi.sort = 100000 + lv * 10000;
      pi.ownership = { default: 0, [GM]: 3 };
      pi.flags = {};
      pi._stats.compendiumSource = `Compendium.world.discipliny.Item.${p._id}`;
      out.push(pi);
    }
  }
  return out;
}

// ---------------------------------------------------------------- weapons/features
const weapon = (name, acc, bonus, type, diff, minstr, desc, ability = 'melee', img = 'systems/worldofdarkness/assets/img/items/naturalweapons.svg') => ({
  name, type: 'Melee Weapon', img,
  system: {
    iscreated: true, isactive: false, isvisible: true, isremovable: false, version: '4.2.12', parentid: '',
    worldanvil: '', reference: '', description: html(desc), details: '', property: [], bonuslist: [],
    container: { value: 0, max: 0 }, isequipped: false, ismagical: true, isweapon: false, iscontainer: false,
    era: 'wod.era.darkages', attack: { attribute: 'dexterity', ability, secondaryabilityid: '', accuracy: acc, isrollable: true },
    damage: { attribute: 'strength', bonus, type, isrollable: true }, difficulty: String(diff), minstrength: minstr,
    piercing: 0, conceal: '', istwohanded: false, isnatural: true,
  },
  effects: [], folder: null, flags: {},
  _stats: { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: null, modifiedTime: null, lastModifiedBy: null },
});
const feature = (name, desc, value = 5, type = 'wod.types.background') => ({
  name, type: 'Feature', img: 'systems/worldofdarkness/assets/img/items/feature.svg',
  system: {
    iscreated: true, isactive: false, isvisible: true, isremovable: false, version: '4.2.12', parentid: '',
    worldanvil: '', reference: '', description: html(desc), details: '', property: [], bonuslist: [],
    type, level: value, value: 0, max: 5, isrollable: false,
  },
  effects: [], folder: null, flags: {},
  _stats: { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: null, modifiedTime: null, lastModifiedBy: null },
});

// ---------------------------------------------------------------- actors
const actorDir = path.join(DST, 'data/actors');
const actorEntries = await rows(actorDir);
const actors = new Map(actorEntries.filter(([k]) => k.startsWith('!actors!')).map(([k, v]) => [v._id, v]));
const actorTemplate = JSON.parse(JSON.stringify(actors.get(BOGATYR)));

function applySheet(a, d) {
  const s = a.system;
  s.nature = d.nature || 'Хищник';
  s.demeanor = d.demeanor || d.concept || 'Хищник';
  s.concept = d.concept || '';
  s.clan = d.clan || '';
  s.sect = '';
  s.bloodline = '';
  s.weakness = d.weakness || '';
  s.generation = d.generation ?? 12;
  s.generationmod = 0;
  s.appearance = html(d.appearance || '');
  s.background = html(d.background || '');
  s.notes = html(d.notes || '');
  s.roleplaytip = html(d.roleplaytip || '');
  s.gear = d.gear || '';
  s.money = { carried: 0, bank: 0 };
  s.conditions = { isignoringpain: false, isstunned: false, isfrenzy: false };
  const soak = d.soak || [3, 2, 0];
  s.soak = { bashing: soak[0], lethal: soak[1], aggravated: soak[2] };
  const sp = d.speed || [3, 6, 11];
  s.movement = { walk: sp[0], jog: sp[1], run: sp[2], fly: 0, vjump: 2, hjump: 3 };
  s.initiative = { base: 4, bonus: 0, total: 4 };
  const health = d.health || 7;
  s.traits = s.traits || {};
  s.traits.health = { totalhealthlevels: { value: health, max: health } };
  const levels = ['bruised', 'hurt', 'injured', 'wounded', 'mauled', 'crippled', 'incapacitated'];
  for (const l of levels) if (s.health[l]) s.health[l].total = 1;
  if (s.health.bruised) s.health.bruised.total = Math.max(1, health - 6);

  for (const [k, v] of Object.entries(s.attributes)) {
    v.value = d.attr[k] ?? 1;
    v.bonus = 0; v.total = v.value; v.max = 10;
  }
  for (const [k, v] of Object.entries(s.abilities || {})) {
    const val = d.abil[k] ?? 0;
    v.value = val;
    v.max = 9;
    v.isvisible = val > 0;
  }
  const adv = s.advantages;
  adv.willpower = { permanent: d.willpower ?? 5, temporary: d.willpower ?? 5, max: 10, roll: d.willpower ?? 5, label: 'wod.advantages.willpower' };
  adv.bloodpool = { temporary: 10, max: 50, perturn: 5 };
  adv.virtues.conscience = { permanent: 3, temporary: 0, max: 5, roll: 3, label: 'wod.advantages.virtue.conscience' };
  adv.virtues.selfcontrol = { permanent: 4, temporary: 0, max: 5, roll: 4, label: 'wod.advantages.virtue.selfcontrol' };
  adv.virtues.courage = { permanent: 4, temporary: 0, max: 5, roll: 4, label: 'wod.advantages.virtue.courage' };
  adv.path = { permanent: 7, value: 0, max: 10, roll: 7, bearing: 0, bearingtext: '', label: 'custom', custom: d.path || 'Путь Метаморфозы' };
}

function setTokenVariants(a, base, portraitToken) {
  a.prototypeToken = a.prototypeToken || {};
  a.prototypeToken.flags = { 'token-variants': { randomImgDefault: '', disableHUDButton: false } };
  a.flags = {
    'token-variants': {
      variants: [
        { imgSrc: base, names: [a.name] },
        { imgSrc: portraitToken, names: [a.name] },
      ],
    },
  };
}

// ---------------------------------------------------------------- Slender Man
{
  const a = actors.get(SLENDER);
  if (!a) throw new Error('Slender missing');
  await deleteKeys(actorDir, (k) => k.startsWith(`!actors.items!${SLENDER}.`));
  a.system.generation = 4;
  a.system.generationmod = 0;
  a.system.settings.abilities.defaultmaxvalue = 9;
  a.system.settings.powers.defaultmaxvalue = 9;
  for (const [k, v] of Object.entries(a.system.attributes)) v.max = 9;
  for (const [k, v] of Object.entries(a.system.abilities)) v.max = 9;
  const SPECS = [
    { name: 'Мощь', folder: 'Xt4g3qpyJamhIHal', rating: 8 },
    { name: 'Затмение', folder: 'KHEw76HaCTIedORW', rating: 7 },
    { name: 'Сокрытие', folder: '15SgNOysWLj6MEIH', rating: 7 },
    { name: 'Доминирование', folder: 'mMOZC6xWUJhxiXPR', rating: 7 },
    { name: 'Стремительность', folder: 'sEcgiZknFUJ51sYa', rating: 6 },
    { name: 'Стойкость', folder: 'ZlaAeYCkH0h5RUCI', rating: 6 },
    { name: 'Ясновидение', folder: 'S0fkEM25BX94eJph', rating: 6 },
  ];
  const items = makeDisciplines(SPECS);
  await writeRows(actorDir, items.map((it) => [`!actors.items!${SLENDER}.${it._id}`, it]));
  a.items = items.map((i) => i._id);
  await writeRows(actorDir, [[`!actors!${SLENDER}`, a]]);
  console.log('slender items:', items.length);
}

// ---------------------------------------------------------------- Bogatyr
const BOG_ART = path.resolve('work/bog101');
const BOG_PORTRAIT = path.join(DST, 'assets/bogatyr/portraits/bogatyr.jpg');
const BOG_PTOKEN = path.join(DST, 'assets/bogatyr/portraits-token/bogatyr.webp');
const BOG_TOKEN = path.join(DST, 'assets/bogatyr/tokens/bogatyr.webp');
fs.mkdirSync(path.dirname(BOG_PORTRAIT), { recursive: true });
fs.mkdirSync(path.dirname(BOG_PTOKEN), { recursive: true });
fs.mkdirSync(path.dirname(BOG_TOKEN), { recursive: true });
{
  const circle = Buffer.from('<svg width="512" height="512"><circle cx="256" cy="256" r="247" fill="#fff"/></svg>');
  const ring = Buffer.from(`<svg width="512" height="512">
    <circle cx="256" cy="256" r="244" fill="none" stroke="#191410" stroke-width="12"/>
    <circle cx="256" cy="256" r="236" fill="none" stroke="#8d7652" stroke-width="2" opacity="0.75"/>
    <circle cx="256" cy="256" r="251" fill="none" stroke="#000" stroke-width="2" opacity="0.55"/>
  </svg>`);
  await sharp(path.join(BOG_ART, 'portrait.webp')).resize(1024, 1024, { fit: 'cover' })
    .grayscale().modulate({ brightness: 1.04 }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toFile(BOG_PORTRAIT);
  const med = await sharp(BOG_PORTRAIT).resize(480, 480).extend({ top: 16, bottom: 16, left: 16, right: 16, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha().composite([{ input: circle, blend: 'dest-in' }, { input: ring }]).webp({ quality: 90, alphaQuality: 100 }).toBuffer();
  fs.writeFileSync(BOG_PTOKEN, med);
  await sharp(path.join(BOG_ART, 'topdown.webp')).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 92 }).toFile(BOG_TOKEN);
  console.log('bogatyr art written');
}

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
  a.folder = FOLDER_OTHER;
  setTokenVariants(a, 'worlds/goldwater-cuckold/assets/bogatyr/tokens/bogatyr.webp', 'worlds/goldwater-cuckold/assets/bogatyr/portraits-token/bogatyr.webp');
  s.nature = 'Защитник';
  s.demeanor = 'Непреклонный';
  s.concept = 'Святогор Святой Горы';
  s.clan = 'wod.bio.vampire.tzimisce';
  s.bloodline = 'Богатырь Меру';
  s.weakness = 'Не Сородич, не смертный и не Люпен. Металл отказывается резать его кожу, камень и дерево не оставляют синяков. Но богатырь связан словом, данным Старшему: он не может оставить проявление плоти Старшего без защиты и не может лгать о своей клятве.';
  s.generation = 4;
  s.generationmod = 0;
  s.appearance = html('Огромный, почти трёхметровый воин, сложенный как осадная башня. Кожа белая, как старый мел, без единого шрама; на голове — корона из загнутых костяных клинков, вокруг которой висит тёмный нимб. Лицо вытянутое, хищное, с длинными острыми зубами; вместо глаз — холодные светлые щели. Предплечья обнажены, из костей выдвигаются длинные лезвия, а язык выстреливает на несколько метров, как кинжал.');
  s.background = html('До ревенантов, шляхты, вождей и гулей были богатыри — семь личных стражей Старшего Цимисхов. Потоп выбросил их к Карпатам, и в обмен на кров и спасение они поклялись служить Старшему. Они не были ни смертными, ни Люпенами, ни Сородичами: они вели род от Меру, священной горы в Индии. Металл не резал их кожи, камень и дерево не оставляли синяков. Каждый носил кожаный мешок с плотью Старшего — и в бою мешок наползал им на лицо, давая облик Старшего. Когда Старший пал от руки Самиэля, богатыри разошлись по четырём ветрам искать его. Они не вернулись даже после вестей, что Дракон выносил Старшего. Ламбах считает, что они разделились и теперь стерегут разные проявления Старшего; одного из них он видел под туннелями Нью-Йорка. Этот богатырь пришёл в город по следу куска плоти Старшего — и остался сторожить его, пока город спит.');
  s.roleplaytip = html('Он не торопится и не повышает голос. Смертный для него — шум, Сородич — тень, а клятва — единственное, что имеет вес. Он говорит на древнем наречии и удивляется вещам, которых не видел тысячи лет.');
  s.gear = 'Кожаный мешок с плотью Старшего; костяные клинки в предплечьях; язык-кинжал; доспех из пластин и меха.';
  s.notes = html('Богатырь из лора Цимисхов (Clanbook: Tzimisce Revised, с. 18). Не является Сородичем, смертным или Люпеном; лист построен на вампирской схеме для удобства игры.');
  s.money = { carried: 0, bank: 0 };
  s.conditions = { isignoringpain: false, isstunned: false, isfrenzy: false };
  s.soak = { bashing: 10, lethal: 10, aggravated: 5 };
  s.initiative = { base: 14, bonus: 0, total: 14 };
  s.movement = { walk: 7, jog: 15, run: 30, fly: 0, vjump: 4, hjump: 6 };
  s.traits = { health: { totalhealthlevels: { value: 12, max: 12 } } };
  for (const l of ['bruised', 'hurt', 'injured', 'wounded', 'mauled', 'crippled', 'incapacitated']) if (s.health[l]) s.health[l].total = 1;
  s.health.bruised.total = 6;
  const attr = { strength: 9, dexterity: 6, stamina: 9, charisma: 3, manipulation: 4, appearance: 2, composure: 8, perception: 8, intelligence: 5, wits: 7, resolve: 9 };
  for (const [k, v] of Object.entries(s.attributes)) { v.value = attr[k] ?? 1; v.bonus = 0; v.total = v.value; v.max = 9; }
  const abil = {
    alertness: 6, athletics: 6, awareness: 5, brawl: 8, dodge: 5, empathy: 2, expression: 2, intimidation: 8,
    intuition: 5, leadership: 4, persuasion: 3, primalurge: 4, streetwise: 2, subterfuge: 2,
    animalken: 4, craft: 4, drive: 1, etiquette: 3, firearms: 0, larceny: 1, martialarts: 7, meditation: 6,
    melee: 8, performance: 2, stealth: 4, survival: 6, academics: 3, bureaucracy: 1, computer: 0,
    cosmology: 4, enigmas: 5, esoterica: 5, finance: 0, gremayre: 4, investigation: 3, law: 2,
    linguistics: 5, medicine: 3, occult: 6, politics: 2, religion: 5, research: 3, rituals: 4,
    science: 2, technology: 0,
  };
  for (const [k, v] of Object.entries(s.abilities || {})) { v.value = abil[k] ?? 0; v.max = 9; }
  const adv = s.advantages;
  adv.willpower = { permanent: 10, temporary: 10, max: 10, roll: 10, label: 'wod.advantages.willpower' };
  adv.bloodpool = { temporary: 0, max: 50, perturn: 5 };
  adv.virtues.conscience = { permanent: 5, temporary: 0, max: 5, roll: 5, label: 'wod.advantages.virtue.conviction' };
  adv.virtues.selfcontrol = { permanent: 4, temporary: 0, max: 5, roll: 4, label: 'wod.advantages.virtue.selfcontrol' };
  adv.virtues.courage = { permanent: 5, temporary: 0, max: 5, roll: 5, label: 'wod.advantages.virtue.courage' };
  adv.path = { permanent: 8, value: 0, max: 10, roll: 8, bearing: 0, bearingtext: '', label: 'custom', custom: 'Путь Метаморфозы' };

  await deleteKeys(actorDir, (k) => k.startsWith(`!actors.items!${BOGATYR}.`));
  const disciplines = makeDisciplines([
    { name: 'Мощь', folder: 'Xt4g3qpyJamhIHal', rating: 8 },
    { name: 'Стойкость', folder: 'ZlaAeYCkH0h5RUCI', rating: 8 },
    { name: 'Стремительность', folder: 'sEcgiZknFUJ51sYa', rating: 4 },
    { name: 'Ясновидение', folder: 'S0fkEM25BX94eJph', rating: 5 },
  ]);
  const extra = [
    weapon('Клинок из кости предплечья', 1, 4, 'lethal', 5, 6, 'Кость предплечья выдвигается и твердеет; удар режет, как хороший клинок.'),
    weapon('Язык-кинжал', 2, 2, 'aggravated', 5, 4, 'Язык выстреливает на несколько метров, как узкий стилет.'),
    weapon('Кулак богатыря', 0, 2, 'bashing', 5, 5, 'Удар, от которого лопается бетон.', 'brawl'),
    feature('Кожа Меру', 'Металл отказывается резать его кожу, камень и дерево не оставляют синяков. Богатырь поглощает обычный урон без штрафов; агрегированный урон всё ещё возможен.', 5),
    feature('Мешок с плотью Старшего', 'Кусок плоти Цимисхского Старшего в кожаном мешке. В бою мешок наползает на лицо богатыря и даёт ему облик Старшего: окружающие чувствуют древний ужас, а сам богатырь получает +2 к запугиванию.', 5),
    feature('Не Сородич и не смертный', 'Богатыря нельзя превратить в гуля, Сородича или Люпена. Дисциплины, действующие на разум Сородичей (Доминирование, Помешательство), работают на него с +2 к сложности.', 5),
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

// ---------------------------------------------------------------- ebaki tree
const folderDir = path.join(DST, 'data/folders');
const existingFolders = (await rows(folderDir)).filter(([k]) => k.startsWith('!folders!')).map(([, v]) => v);
const ebaki = {
  _id: id(), name: 'ebaki', type: 'Actor', folder: FOLDER_NPC, sorting: 'a',
  sort: 400000, color: null, flags: {}, _stats: { coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: null, modifiedTime: null, lastModifiedBy: GM },
};
const subFolders = new Map();
for (const [i, f] of MONSTER_FOLDERS.entries()) {
  subFolders.set(f.key, {
    _id: id(), name: f.name, type: 'Actor', folder: ebaki._id, sorting: 'a',
    sort: 100000 + i * 100000, color: null, flags: {}, _stats: { ...ebaki._stats },
  });
}
await writeRows(folderDir, [[`!folders!${ebaki._id}`, ebaki], ...[...subFolders.values()].map((f) => [`!folders!${f._id}`, f])]);
console.log('ebaki folders:', 1 + subFolders.size);

// the existing ШЛЯХТА/СОБАКИ folder moves under ebaki
{
  const dogs = existingFolders.find((f) => f.name === 'ШЛЯХТА/СОБАКИ');
  if (dogs) {
    dogs.folder = ebaki._id;
    dogs.sort = 50000;
    await writeRows(folderDir, [[`!folders!${dogs._id}`, dogs]]);
    console.log('ШЛЯХТА/СОБАКИ moved under ebaki');
  } else console.log('WARN: ШЛЯХТА/СОБАКИ folder not found');
}

// ---------------------------------------------------------------- monster actors
const extraAbil = { crafts: 'craft', craft: 'craft', animal_ken: 'animalken', animalism: 'animalken' };
const portraitDir = path.join(DST, 'assets/ebaki/portraits');
const pTokenDir = path.join(DST, 'assets/ebaki/portraits-token');
const tokenDir = path.join(DST, 'assets/ebaki/tokens');
fs.mkdirSync(portraitDir, { recursive: true });
fs.mkdirSync(pTokenDir, { recursive: true });
fs.mkdirSync(tokenDir, { recursive: true });
{
  const circle = Buffer.from('<svg width="512" height="512"><circle cx="256" cy="256" r="247" fill="#fff"/></svg>');
  const ring = Buffer.from(`<svg width="512" height="512">
    <circle cx="256" cy="256" r="244" fill="none" stroke="#191410" stroke-width="12"/>
    <circle cx="256" cy="256" r="236" fill="none" stroke="#8d7652" stroke-width="2" opacity="0.75"/>
    <circle cx="256" cy="256" r="251" fill="none" stroke="#000" stroke-width="2" opacity="0.55"/>
  </svg>`);
  for (const m of MONSTERS) {
    const src = path.resolve('work/mon', m.slug + '.jpg');
    if (!fs.existsSync(src)) { console.log('NO PORTRAIT', m.slug); continue; }
    const out = path.join(portraitDir, m.slug + '.jpg');
    await sharp(src).resize(1024, 1024, { fit: 'cover' }).grayscale().modulate({ brightness: 1.02 })
      .jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toFile(out);
    const med = await sharp(out).resize(480, 480).extend({ top: 16, bottom: 16, left: 16, right: 16, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha().composite([{ input: circle, blend: 'dest-in' }, { input: ring }]).webp({ quality: 90, alphaQuality: 100 }).toBuffer();
    fs.writeFileSync(path.join(pTokenDir, m.slug + '.webp'), med);
    const top = path.resolve('work/monster-tokens', 'vtm_ny2000_' + m.token + '.png');
    if (fs.existsSync(top)) {
      await sharp(top).resize(512, 512).webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(tokenDir, m.slug + '.webp'));
    } else console.log('NO TOKEN', m.slug, m.token);
  }
}

{
  const entries = [];
  for (const m of MONSTERS) {
    const a = JSON.parse(JSON.stringify(actorTemplate));
    a._id = id();
    a.name = m.name;
    a.type = 'Vampire';
    a.folder = subFolders.get(m.folder)._id;
    a.sort = 100000 + MONSTERS.indexOf(m) * 10000;
    a.img = `worlds/goldwater-cuckold/assets/ebaki/portraits/${m.slug}.jpg`;
    a.ownership = { default: 0, [GM]: 3 };
    a.items = [];
    a.effects = [];
    applySheet(a, {
      ...m,
      abil: Object.fromEntries(Object.entries(m.abil || {}).map(([k, v]) => [extraAbil[k] || k, v])),
    });
    setTokenVariants(a, `worlds/goldwater-cuckold/assets/ebaki/tokens/${m.slug}.webp`, `worlds/goldwater-cuckold/assets/ebaki/portraits-token/${m.slug}.webp`);
    a.prototypeToken.name = m.name;
    a.prototypeToken.width = 1;
    a.prototypeToken.height = 1;
    a.prototypeToken.texture = Object.assign({}, a.prototypeToken.texture, {
      src: `worlds/goldwater-cuckold/assets/ebaki/tokens/${m.slug}.webp`, fit: 'contain', scaleX: 1, scaleY: 1, anchorX: 0.5, anchorY: 0.5,
    });
    const items = [];
    for (const [n, desc, val] of m.features || []) items.push(feature(n, desc, val ?? 5));
    for (const [n, acc, bonus, type, ability, desc] of m.weapons || []) items.push(weapon(n, acc, bonus, type, 6, 3, desc, ability));
    for (const it of items) it._id = id();
    items.forEach((it, i) => { it.sort = 100000 + i * 10000; it.ownership = { default: 0, [GM]: 3 }; });
    a.items = items.map((i) => i._id);
    entries.push([`!actors!${a._id}`, a]);
    for (const it of items) entries.push([`!actors.items!${a._id}.${it._id}`, it]);
  }
  await writeRows(actorDir, entries);
  console.log('monsters created:', MONSTERS.length);
}

// ---------------------------------------------------------------- snow on New York scenes
{
  const sceneDir = path.join(DST, 'data/scenes');
  const scenes = (await rows(sceneDir)).filter(([k]) => k.startsWith('!scenes!'));
  const upd = [];
  for (const [k, s] of scenes) {
    if (s._id !== 'Uicwxtf2pNEmjfaS' && s._id !== 'rdsiFBtMSgEjXpKD') continue;
    s.flags = s.flags || {};
    s.flags.fxmaster = s.flags.fxmaster || {};
    s.flags.fxmaster.effects = s.flags.fxmaster.effects || {};
    s.flags.fxmaster.effects.core_snowstorm = {
      type: 'snowstorm',
      options: { scale: 0.3, direction: 90, speed: 0.5, lifetime: 5, density: 0.8, alpha: 1, tint: { apply: false, value: '#ffffff' } },
    };
    s.flags.fxmaster.effects.core_clouds = s.flags.fxmaster.effects.core_clouds || {
      type: 'clouds',
      options: { scale: 1.2, direction: 90, speed: 0.6, lifetime: 5, density: 0.086, alpha: 1, tint: { apply: false, value: '#ffffff' } },
    };
    upd.push([k, s]);
  }
  await writeRows(sceneDir, upd);
  console.log('snow scenes:', upd.length);
}

// ---------------------------------------------------------------- users + world.json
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
{
  const p = path.join(DST, 'world.json');
  const w = JSON.parse(fs.readFileSync(p, 'utf8'));
  w.version = VERSION;
  fs.writeFileSync(p, JSON.stringify(w, null, 2) + '\n');
  console.log('world version', w.version);
}
console.log('done');
