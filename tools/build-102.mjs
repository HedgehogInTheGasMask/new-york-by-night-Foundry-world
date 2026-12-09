// Build Goldwater cuckold 1.0.2 from the 1.0.1 build:
//  * every ebaki monster gets the correct WoD actor type / variant, sane maximums
//    (5 instead of 9/10) and all abilities visible,
//  * new New York by Night style portraits and round portrait tokens,
//  * Bogatyr: new top-down token, lore from Clanbook Tzimisce + Fingers of the Eldest,
//    new powers and disciplines,
//  * "Техника" folder with cars and motorbikes from the Tom Cartos asset packs,
//  * the "void" scene from the live host,
//  * world version 1.0.2.
// Usage: node tools/build-102.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { ClassicLevel } from 'classic-level';
import { MONSTERS, MONSTER_FOLDERS } from './monsters-101.mjs';

const SRC = path.resolve('build/world-v101');
const DST = path.resolve('build/world-v102');
const GM = 'izwP751YJ7ojbD50';
const BOGATYR = 'zyuxY7S9pTHBiYFZ';
const FOLDER_NPC = 'ov8k9bCSCZxkNeE6';
const VERSION = '1.0.2';
const WORLD = 'goldwater-cuckold';

const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const id = () => { let o = ''; for (const b of crypto.randomBytes(16)) o += chars[b % chars.length]; return o; };
const html = (s) => `<p>${s}</p>`;

async function rows(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open(); const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, JSON.parse(v)]);
  await db.close(); return out;
}
async function writeRows(dir, entries) {
  if (!entries.length) return;
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open();
  const batch = db.batch();
  for (const [k, v] of entries) batch.put(k, JSON.stringify(v));
  await batch.write(); await db.close();
}
async function deleteKeys(dir, pred) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open(); const keys = [];
  for await (const [k] of db.iterator()) if (pred(k)) keys.push(k);
  const batch = db.batch(); for (const k of keys) batch.del(k);
  await batch.write(); await db.close();
}

fs.rmSync(DST, { recursive: true, force: true });
fs.cpSync(SRC, DST, { recursive: true });
console.log('copied 1.0.1 -> 1.0.2');

// ---------------------------------------------------------------- disciplines helper
const PACK = JSON.parse(fs.readFileSync('work/live2/pack-discipliny.json', 'utf8'));
const packBases = new Map();
for (const it of PACK) if (it.type === 'Power' && Number(it.system.level) === 0) packBases.set(it.folder, it);
const powersByFolder = new Map();
for (const it of PACK) {
  if (it.type !== 'Power' || Number(it.system.level) === 0) continue;
  if (!powersByFolder.has(it.folder)) powersByFolder.set(it.folder, []);
  powersByFolder.get(it.folder).push(it);
}
function powerItem(base, folder, name, level, desc, bonuslist = '') {
  return {
    _id: id(), name: `${'•'.repeat(level)} ${name}`, type: 'Power', img: base.img,
    system: {
      ...JSON.parse(JSON.stringify(base.system)), level, value: level, description: html(desc),
      bonuslist, parentid: base._id, folder, isvisible: true, settings: { iscreated: false, isupdated: false, isrollable: true },
    },
    ownership: { default: 0, [GM]: 3 },
  };
}
function makeDisciplines(specs) {
  const out = [];
  for (const s of specs) {
    const base = packBases.get(s.folder);
    if (!base) { console.log('NO BASE for', s.name); continue; }
    out.push({ ...JSON.parse(JSON.stringify(base)), _id: id(), system: { ...JSON.parse(JSON.stringify(base.system)), value: s.rating, isvisible: true } });
    const powers = (powersByFolder.get(s.folder) || []).slice().sort((a, b) => a.system.level - b.system.level);
    for (const p of powers) {
      if (Number(p.system.level) > s.rating) continue;
      out.push({ ...JSON.parse(JSON.stringify(p)), _id: id(), system: { ...JSON.parse(JSON.stringify(p.system)), parentid: out[out.length - 1]._id } });
    }
  }
  return out;
}

const weapon = (name, acc, bonus, type, diff, minstr, desc, ability = 'melee', img = 'systems/worldofdarkness/assets/img/items/naturalweapons.svg') => ({
  _id: id(), name, type: 'Melee Weapon', img,
  system: {
    iscreated: true, isactive: false, isvisible: true, isremovable: false, version: '4.2.12',
    parentid: '', worldanvil: '', reference: '', description: html(desc), details: '', property: [], bonuslist: [],
    container: { value: 0, max: 0 }, isequipped: false, ismagical: false, isweapon: false, iscontainer: false,
    era: 'wod.era.modern',
    attack: { attribute: 'dexterity', ability, secondaryabilityid: '', accuracy: acc, isrollable: true },
    damage: { attribute: 'strength', bonus, type, isrollable: true },
    difficulty: String(diff), minstrength: minstr, piercing: 0, conceal: '', istwohanded: false, isnatural: true,
  },
});
const feature = (name, desc, value = 5, type = 'wod.types.background') => ({
  _id: id(), name, type: 'Power', img: 'systems/worldofdarkness/assets/img/items/power.svg',
  system: { description: html(desc), level: 0, value, type, isvisible: true, settings: { iscreated: false, isupdated: false, isrollable: false } },
});

// ---------------------------------------------------------------- monsters: type + sheet fix
const actorDir = path.join(DST, 'data/actors');
const actorEntries = await rows(actorDir);
const actors = new Map(actorEntries.filter(([k]) => k.startsWith('!actors!')).map(([k, v]) => [v._id, v]));

const KIND = {
  zombie: ['Creature', 'general'],
  zombie_servant: ['Creature', 'general'],
  skeleton: ['Creature', 'general'],
  mummy: ['Creature', 'general'],
  corpse_eater: ['Creature', 'general'],
  wraith_m: ['Wraith', ''],
  wraith_f: ['Wraith', ''],
  spectre: ['Wraith', ''],
  bane: ['Creature', 'spirit'],
  abyss_shade: ['Creature', 'spirit'],
  demon: ['Demon', ''],
  imp: ['Demon', ''],
  possessed: ['Mortal', 'general'],
  infernal_hound: ['Creature', 'general'],
  garou_crinos: ['Werewolf', ''],
  garou_hispo: ['Werewolf', ''],
  garou_lupus: ['Werewolf', ''],
  black_spiral: ['Werewolf', ''],
  ratkin: ['Changing Breed', 'Ratkin'],
  fomori: ['Mortal', 'general'],
  mokole: ['Changing Breed', 'Mokole'],
  sewer_alligator: ['Creature', 'general'],
  giant_rat: ['Creature', 'general'],
  rat_swarm: ['Creature', 'general'],
  doberman: ['Creature', 'general'],
  raven: ['Creature', 'general'],
  feral_ghoul: ['Mortal', 'ghoul'],
  ghoul_butler: ['Mortal', 'ghoul'],
  bratovich: ['Mortal', 'ghoul'],
  grimaldi: ['Mortal', 'ghoul'],
  zantosa: ['Mortal', 'ghoul'],
  obertus: ['Mortal', 'ghoul'],
  ghoul_spider: ['Mortal', 'ghoul'],
  zulo: ['Vampire', ''],
  zulo_bone: ['Vampire', ''],
  flesh_chair: ['Creature', 'general'],
};

const kept = [];
for (const m of MONSTERS) {
  const a = [...actors.values()].find((x) => (x.img || '').endsWith(`/ebaki/portraits/${m.slug}.jpg`));
  if (!a) { console.log('MISSING ACTOR', m.slug); continue; }
  const [type, variant] = KIND[m.slug] || ['Creature', 'general'];
  if (m.slug === 'infernal_hound') a.name = 'Гончая Преисподней';
  const s = a.system;
  a.type = type;
  s.settings = s.settings || {};
  s.settings.variant = variant;
  s.settings.variantsheet = variant === 'ghoul' ? 'Vampire' : '';
  s.settings.abilities = { ...(s.settings.abilities || {}), defaultmaxvalue: 5 };
  s.settings.powers = { ...(s.settings.powers || {}), defaultmaxvalue: 5 };
  s.settings.soak = s.settings.soak || { bashing: { bonus: 0, isrollable: true }, lethal: { bonus: 0, isrollable: true }, aggravated: { bonus: 0, isrollable: true } };
  s.settings.hasbloodpool = variant === 'ghoul';
  s.settings.haspath = variant === 'ghoul';
  s.settings.hasdisciplines = variant === 'ghoul';
  if (type === 'Wraith') { s.settings.haspathos = true; s.settings.hascorpus = true; s.settings.haswillpower = true; }
  if (type === 'Werewolf' || type === 'Changing Breed') { s.settings.hasrage = true; s.settings.hasgnosis = true; s.settings.haswillpower = true; }
  if (type === 'Demon') { s.settings.hastorment = true; s.settings.hasfaith = true; }
  if (type === 'Vampire') { s.generation = m.slug === 'zulo' || m.slug === 'zulo_bone' ? 8 : 10; }
  else { s.clan = ''; s.sect = ''; s.bloodline = ''; }
  if (variant === 'Ratkin') s.changingbreed = 'ratkin';
  if (variant === 'Mokole') s.changingbreed = 'mokole';

  for (const v of Object.values(s.attributes || {})) {
    const cur = Number(v.value) || 0;
    v.max = 5;
    v.value = Math.min(5, cur);
    v.bonus = Math.max(0, cur - 5);
    v.total = v.value + v.bonus;
  }
  for (const v of Object.values(s.abilities || {})) {
    const cur = Number(v.value) || 0;
    v.max = 5;
    v.value = Math.min(5, cur);
    v.bonus = 0;
    v.total = v.value;
    v.isvisible = true;
  }
  // 1.0.1 wrote weapon items with the invalid type "Weapon"; replace them
  await deleteKeys(actorDir, (k) => k.startsWith(`!actors.items!${a._id}.`));
  const newItems = [];
  for (const [n, desc, val] of m.features || []) newItems.push(feature(n, desc, val ?? 5));
  for (const [n, acc2, bonus2, wtype, ability2, desc2] of m.weapons || []) newItems.push(weapon(n, acc2, bonus2, wtype, 6, 3, desc2, ability2));
  newItems.forEach((it, i) => { it.sort = 100000 + i * 10000; it.ownership = { default: 0, [GM]: 3 }; });
  a.items = newItems.map((i) => i._id);
  await writeRows(actorDir, newItems.map((it) => [`!actors.items!${a._id}.${it._id}`, it]));
  if (s.advantages?.willpower) s.advantages.willpower.max = 10;
  if (variant === 'ghoul' && s.advantages) {
    s.advantages.bloodpool = { temporary: 10, max: 10, perturn: 1 };
  }
  kept.push([`!actors!${a._id}`, a]);
}
await writeRows(actorDir, kept);
console.log('monster sheets retyped:', kept.length);

// ---------------------------------------------------------------- portraits + portrait tokens
const portraitDir = path.join(DST, 'assets/ebaki/portraits');
const pTokenDir = path.join(DST, 'assets/ebaki/portraits-token');
fs.mkdirSync(portraitDir, { recursive: true });
fs.mkdirSync(pTokenDir, { recursive: true });
{
  const circle = Buffer.from('<svg width="512" height="512"><circle cx="256" cy="256" r="247" fill="#fff"/></svg>');
  const ring = Buffer.from(`<svg width="512" height="512">
    <circle cx="256" cy="256" r="244" fill="none" stroke="#191410" stroke-width="12"/>
    <circle cx="256" cy="256" r="236" fill="none" stroke="#8d7652" stroke-width="2" opacity="0.75"/>
    <circle cx="256" cy="256" r="251" fill="none" stroke="#000" stroke-width="2" opacity="0.55"/>
  </svg>`);
  let n = 0;
  for (const m of MONSTERS) {
    const src = path.resolve('work/mon102', m.slug + '.jpg');
    if (!fs.existsSync(src)) { console.log('NO PORTRAIT', m.slug); continue; }
    const out = path.join(portraitDir, m.slug + '.jpg');
    await sharp(src).resize(1024, 1024, { fit: 'cover', position: 'attention' })
      .grayscale().modulate({ brightness: 1.03 }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toFile(out);
    const med = await sharp(out).resize(480, 480).extend({ top: 16, bottom: 16, left: 16, right: 16, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha().composite([{ input: circle, blend: 'dest-in' }, { input: ring }]).webp({ quality: 90, alphaQuality: 100 }).toBuffer();
    fs.writeFileSync(path.join(pTokenDir, m.slug + '.webp'), med);
    n++;
  }
  console.log('portraits + portrait tokens:', n);
}

// ---------------------------------------------------------------- Bogatyr
{
  const src = 'C:/Users/user1/Desktop/ai slop/vtm_ny2000_bogatyr_v2.png';
  const tokenOut = path.join(DST, 'assets/bogatyr/tokens/bogatyr.webp');
  const pTokenOut = path.join(DST, 'assets/bogatyr/portraits-token/bogatyr.webp');
  if (!fs.existsSync(src)) throw new Error('bogatyr v2 token missing: ' + src);
  await sharp(src).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 92, alphaQuality: 100 }).toFile(tokenOut);
  await sharp(src).resize(512, 512, { fit: 'cover' }).webp({ quality: 92 }).toFile(pTokenOut);

  const a = actors.get(BOGATYR);
  const s = a.system;
  a.prototypeToken.texture = Object.assign({}, a.prototypeToken.texture, {
    src: `worlds/${WORLD}/assets/bogatyr/tokens/bogatyr.webp`, fit: 'contain',
  });
  a.flags = {
    'token-variants': {
      variants: [
        { imgSrc: `worlds/${WORLD}/assets/bogatyr/tokens/bogatyr.webp`, names: [a.name] },
        { imgSrc: `worlds/${WORLD}/assets/bogatyr/portraits-token/bogatyr.webp`, names: [a.name] },
      ],
    },
  };
  s.concept = 'Богатырь — рыцарь Старшего';
  s.weakness = 'Не Сородич и не смертный: его нельзя обратить, связать кровью или превратить в гуля. Металл не режет его кожу, камень и дерево не оставляют синяков. Убить его можно, только разбив или вырвав сердце; отрубленная голова лишь замедляет его. Симбиот боится солнечного света и уходит внутрь тела днём.';
  s.appearance = html('Ростом почти в три метра, сложен как осадная башня. Кожа мертвенно-бледная, почти белая, без шрамов; волосы и глаза постепенно теряют цвет. На спине, у почек, под кожей двигается кожаный мешок с плотью Старшего. Когда богатырь входит в боевую форму, мешок наползает ему на голову, как капюшон: черты лица исчезают, руки вытягиваются в клинки, язык расщепляется на два шипа, а тело становится бронёй.');
  s.background = html('Богатыри — не Сородичи, не смертные и не Люпены. Это «пальцы Старшего»: куски плоти Цимисхского Старшего, получившие собственную нежизнь. Симбиот входит в тело через горло, три ночи прокладывает путь к сердцу и подчиняет хозяина. С этого мига богатырь сам производит витэ, как ревенант, но должен съедать собственный вес плоти каждую неделю. Он не чувствует боли, залечивает любую рану за ход и не может быть связан кровью. Память о прошлой жизни почти стёрта; остаются только инстинкты, хитрость боя и воля Старшего. Днём симбиот прячется в теле, ночью выходит на охоту. Если тело разрушено, мешок плоти уползает и ищет нового хозяина — чаще всего того, кто убил прежнего.');
  s.notes = html('Источники: Clanbook: Tzimisce Revised (с. 18) и Fingers of the Eldest: The Bogatyri (V20, 2019), разделы «Crafting Bogatyri» и «Peculiar Traits». Максимум характеристик богатыря — 5 + 1 за каждое десятилетие жизни (до 8; 9 только после тысячи лет).');
  s.roleplaytip = html('Он не говорит. Он изучает, выбирает слабое место и бьёт. В нём нет злобы — только чужая воля, для которой люди и Сородичи одинаково малы.');
  s.gear = 'Кожаный мешок с плотью Старшего; костяные клинки, вырастающие из рук; язык-шипы; обрывки старой брони.';
  s.soak = { bashing: 10, lethal: 10, aggravated: 8 };

  await deleteKeys(actorDir, (k) => k.startsWith(`!actors.items!${BOGATYR}.`));
  const disciplines = makeDisciplines([
    { name: 'Мощь', folder: 'Xt4g3qpyJamhIHal', rating: 6 },
    { name: 'Стремительность', folder: 'sEcgiZknFUJ51sYa', rating: 5 },
    { name: 'Стойкость', folder: 'ZlaAeYCkH0h5RUCI', rating: 6 },
    { name: 'Преображение', folder: 'QNSUHynNLcrMQQYx', rating: 5 },
    { name: 'Ясновидение', folder: 'S0fkEM25BX94eJph', rating: 4 },
    { name: 'Анимализм', folder: 'U10dKsix3MearoKA', rating: 4 },
    { name: 'Сокрытие', folder: '15SgNOysWLj6MEIH', rating: 4 },
  ]);
  const vicBase = packBases.get('QNSUHynNLcrMQQYx');
  const extra = [
    powerItem(vicBase, 'QNSUHynNLcrMQQYx', 'Облик Минувшего', 2,
      'Богатырь меняет рост, телосложение, голос и черты лица. Он может принять облик любого человека, чью плоть съел за последний год, или вернуть свой прежний, смертный вид. Изменения косметические: он не может стать кем угодно, только тем, кого уже носил в себе. Стоимость — 1 пункт крови, без броска.'),
    powerItem(vicBase, 'QNSUHynNLcrMQQYx', 'Зубы Зверя', 1,
      'Жажда крови так сильна, что молодой богатырь сходит за Каитиффа. Проверка Силы воли (сложность 5) — и у него вырастают клыки, как у Сородича; кровь они пьют, но агрегированный урон не наносят. За 1 пункт крови пасть становится кошмарной: несколько рядов зубов, укус наносит Сила + 3 летального урона.'),
    feature('Симбиот Старшего', 'Кусок плоти Старшего живёт в теле богатыря. Он даёт хозяину силу, регенерацию и связь с волей Старшего. Симбиот нельзя изгнать, не разрезав тело.'),
    feature('Устойчивость к человеческому оружию', 'Металл не режет и не пробивает кожу богатыря: металлическое оружие наносит только дробящий урон и не даёт бонусных кубиков. Оружие из камня и дерева не оставляет синяков. Огонь и сверхъестественные источники наносят агрегированный урон.', 5, 'wod.types.merit'),
    feature('Благословение Старшего', 'В боевой форме руки наносят Сила + 3 летального урона, язык — Сила агрегированного. Поглощение агрегированного урона добавляет Стойкость, сложность поглощения снижается до 5.', 5, 'wod.types.merit'),
    feature('Регенерация', 'Нечестивая плоть лечит один уровень урона за ход, включая агрегированный, пока симбиот соединён с телом.', 5, 'wod.types.merit'),
    feature('Нет боли', 'Богатырь не получает штрафов за ранения, пока не дойдёт до состояния «Обездвижен».', 5, 'wod.types.merit'),
    weapon('Клинки из рук', 1, 3, 'lethal', 5, 5, 'В боевой форме предплечья вытягиваются в костяные клинки: Сила + 3 летального урона.'),
    weapon('Язык-шипы', 2, 0, 'aggravated', 5, 4, 'Язык расщепляется на два шипа и бьёт на несколько метров: Сила агрегированного урона.'),
    weapon('Кулак богатыря', 0, 2, 'bashing', 5, 5, 'Удар, от которого лопается бетон.', 'brawl'),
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

// ---------------------------------------------------------------- Техника (vehicles)
const folderDir = path.join(DST, 'data/folders');
const folders = (await rows(folderDir)).filter(([k]) => k.startsWith('!folders!')).map(([, v]) => v);
const tech = {
  _id: id(), name: 'Техника', type: 'Actor', folder: FOLDER_NPC, sorting: 'a', sort: 500000,
  color: null, flags: {}, _stats: { coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: null, modifiedTime: null, lastModifiedBy: GM },
};
await writeRows(folderDir, [[`!folders!${tech._id}`, tech]]);

const VEHICLES = [];
for (const f of fs.readdirSync('work/vehicles').sort()) {
  if (!f.endsWith('.png')) continue;
  const base = f.replace(/^TCM_/, '').replace(/_(\d)x(\d)\.png$/, '');
  const dims = f.match(/_(\d)x(\d)\.png$/);
  const w = dims ? Number(dims[1]) : 2;
  const h = dims ? Number(dims[2]) : 1;
  const car = /^Vehicle /.test(base);
  let label = base.replace(/^Vehicle /, '').replace(/^Motorbike /, '').replace(/ Car /, ' ');
  const slug = base.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  VEHICLES.push({ file: f, slug, name: (car ? 'Автомобиль: ' : 'Мотоцикл: ') + label, w, h, car });
}
{
  const tokDir = path.join(DST, 'assets/tekhnika/tokens');
  const porDir = path.join(DST, 'assets/tekhnika/portraits');
  fs.mkdirSync(tokDir, { recursive: true });
  fs.mkdirSync(porDir, { recursive: true });
  for (const v of VEHICLES) {
    const src = path.resolve('work/vehicles', v.file);
    await sharp(src).webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(tokDir, v.slug + '.webp'));
    await sharp(src).resize(1024, 1024, { fit: 'contain', background: { r: 12, g: 12, b: 12, alpha: 1 } })
      .grayscale().jpeg({ quality: 88 }).toFile(path.join(porDir, v.slug + '.jpg'));
  }
  console.log('vehicle art:', VEHICLES.length);
}
{
  const template = JSON.parse(JSON.stringify([...actors.values()].find((x) => x.type === 'Creature' && x.name === 'Байк') || actors.get(BOGATYR)));
  const entries = [];
  for (const [i, v] of VEHICLES.entries()) {
    const a = JSON.parse(JSON.stringify(template));
    a._id = id();
    a.name = v.name;
    a.type = 'Creature';
    a.folder = tech._id;
    a.sort = 100000 + i * 10000;
    a.img = `worlds/${WORLD}/assets/tekhnika/portraits/${v.slug}.jpg`;
    a.ownership = { default: 0, [GM]: 3 };
    a.items = [];
    a.effects = [];
    const s = a.system;
    s.settings = s.settings || {};
    s.settings.variant = 'general';
    s.settings.variantsheet = '';
    s.settings.abilities = { ...(s.settings.abilities || {}), defaultmaxvalue: 5 };
    s.settings.powers = { ...(s.settings.powers || {}), defaultmaxvalue: 5 };
    s.settings.haswillpower = false;
    s.concept = v.car ? 'Транспорт' : 'Транспорт';
    s.nature = 'Машина';
    s.demeanor = 'Машина';
    s.clan = ''; s.sect = ''; s.bloodline = ''; s.weakness = '';
    s.appearance = html(v.car
      ? 'Автомобиль в городском потоке Нью-Йорка. Краска помята, номера чужие, на стекле следы пальцев.'
      : 'Мотоцикл из городской банды. Хром, кожа, царапины и запах бензина.');
    s.background = html(v.car
      ? 'Машина из мастерской: её можно загнать в гараж, бросить у тротуара или переделать под нужды Камарильи. Владелец читается по мелочам — по наклейкам, по пятнам на сиденье, по тому, что лежит в бардачке.'
      : 'Байк городской банды или курьера. Быстрый, громкий и очень заметный. По нему можно найти владельца, а по владельцу — его дела.');
    s.notes = html('Техника: характеристики не заданы. Ведите её как предмет или укрытие; при необходимости используйте характеристики водителя.');
    s.roleplaytip = html('');
    s.gear = '';
    s.money = { carried: 0, bank: 0 };
    for (const at of Object.values(s.attributes || {})) { at.value = 0; at.max = 5; at.bonus = 0; at.total = 0; }
    for (const ab of Object.values(s.abilities || {})) { ab.value = 0; ab.max = 5; ab.bonus = 0; ab.total = 0; ab.isvisible = false; }
    a.prototypeToken = a.prototypeToken || {};
    a.prototypeToken.name = v.name;
    a.prototypeToken.width = v.w;
    a.prototypeToken.height = v.h;
    a.prototypeToken.texture = Object.assign({}, a.prototypeToken.texture, {
      src: `worlds/${WORLD}/assets/tekhnika/tokens/${v.slug}.webp`, fit: 'contain', scaleX: 1, scaleY: 1, anchorX: 0.5, anchorY: 0.5,
    });
    a.flags = {};
    entries.push([`!actors!${a._id}`, a]);
  }
  await writeRows(actorDir, entries);
  console.log('vehicles created:', entries.length);
}

// ---------------------------------------------------------------- void scene from the live host
{
  const sceneDir = path.join(DST, 'data/scenes');
  const scene = JSON.parse(fs.readFileSync('work/void-scene.json', 'utf8'));
  await writeRows(sceneDir, [[`!scenes!${scene._id}`, scene]]);
  console.log('void scene added');
}

// ---------------------------------------------------------------- version
{
  const p = path.join(DST, 'world.json');
  const w = JSON.parse(fs.readFileSync(p, 'utf8'));
  w.version = VERSION;
  fs.writeFileSync(p, JSON.stringify(w, null, 2) + '\n');
  console.log('world version', w.version);
}
console.log('done');
