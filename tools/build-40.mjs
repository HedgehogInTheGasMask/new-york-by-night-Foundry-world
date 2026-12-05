// Build Goldwater cuckold 4.0.0.
//
// Starts from the released 3.9.0 world, synchronises it with the live world
// (6 users, 2 new chat messages, the 2 deleted empty actors, the deleted Vegas scene),
// then applies the 4.0.0 changes:
//   * keeps only Ejatina, Сисяндупала, абобус, ганс ланда, тяжелая мама and Бибиси,
//   * reassigns every message whose author no longer exists to Ejatina and cleans
//     whispers that point at deleted users (this is what spams "chat-portrait |
//     Impossible to get message user"),
//   * sets limited/owner access on the four player characters,
//   * moves old(cuck) actors into (cuck)old > игрочки,
//   * creates Random asspull > Население with 22 mortal crowd sheets and moves the
//     previous Random asspull actors into Random asspull > old.
//
// Usage: node tools/build-40.mjs [--apply]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ClassicLevel } from 'classic-level';
import { NPCS } from './npc-40.mjs';
import { SLENDER } from './slender-40.mjs';

const APPLY = process.argv.includes('--apply');
const SRC = path.resolve('build/world-v39');
const DST = path.resolve('build/world-v40');
const VERSION = '4.0.0';
const WORLD_ID = 'goldwater-cuckold';

const GM = 'izwP751YJ7ojbD50';
const USERS_KEEP = ['izwP751YJ7ojbD50', 'WNj5Mv29EjUwMEKH', 'mllSWt4OgtYF8BX7', 'iJp7VojQG8NAUt6d', 'A6ghSlD2uLcOlabc', 'FOgTMXH22ZrZgQZX'];
const OWNERS = {
  QYyugSvmUd8CZlYm: 'FOgTMXH22ZrZgQZX', // ЧМОргенштерн — Тяжёлая мама
  MRrVdSvsZHVQa9ks: 'mllSWt4OgtYF8BX7', // Вкид — абобус
  '8WfE5nI9wmpagzom': 'A6ghSlD2uLcOlabc', // вась — ганс ланда
  e6UZB7JBne9fncoQ: 'iJp7VojQG8NAUt6d', // Пенислав — Бибиси
};
const MOVE_OLD = ['gIaLFCdwRJAupSdv', 'Y41P9ickpMcJJPug', 'aHRyyHo9y1rjtV93', 'ho8YxtkRBSN1EB4q', 'jqlskebXSokDnWS1', 'ws2fCImqqjNpDVpG', '6mo6gQpM59uDZ14X'];
const DELETE_ACTORS = ['gfSJMRCZc15JDYxr', 'iKm3AxFYz6SKpxn5'];
const FOLDER_IGROCHKI = '6Ty6w0Ftf7RqNe2a'; // (cuck)old > игрочки
const FOLDER_OLD_CUCK = 'zHHYhkWEQ7aw4SfK'; // Игрочки > old(cuck)
const FOLDER_RANDOM = 'xSiSUzyakrVWThR8';
const FOLDER_RANDOM_OLD = 'randomOldFolder1';
const FOLDER_NASELENIE = 'naselenieFolder1';
const FOLDER_OTHER = 'q2Qi1KoHg8CTetFg'; // NPC > Other
const DELETE_SCENE = 'DM0FIMPv4RVkTL5b';

const now = Date.now();
const liveUsers = JSON.parse(fs.readFileSync('work/live/users.json', 'utf8'));
const liveMessages = JSON.parse(fs.readFileSync('work/live/messages.json', 'utf8'));

const open = (dir) => new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
async function rows(dir) {
  const db = open(dir); await db.open(); const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, v]);
  await db.close(); return out;
}
const rnd = (n) => crypto.randomBytes(n).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, n);

if (!APPLY) {
  console.log('dry run — pass --apply');
  process.exit(0);
}
console.log(`copying ${SRC} -> ${DST}`);
fs.rmSync(DST, { recursive: true, force: true });
fs.cpSync(SRC, DST, { recursive: true });
fs.cpSync(path.resolve('build/slender-assets'), path.join(DST, 'assets', 'slender'), { recursive: true });

// ---------------------------------------------------------------- users
{
  const dir = path.join(DST, 'data', 'users');
  const db = open(dir); await db.open();
  for await (const [k] of db.iterator()) await db.del(k);
  const keep = new Map(liveUsers.map((u) => [u._id, u]));
  const batch = db.batch();
  for (const id of USERS_KEEP) {
    const u = JSON.parse(JSON.stringify(keep.get(id)));
    if (!u) throw new Error('missing live user ' + id);
    if (id === 'iJp7VojQG8NAUt6d') u.name = 'Бибиси';
    if (id === 'WNj5Mv29EjUwMEKH') u.role = 4; // GM
    if (id === GM) u.role = 4;
    u._stats = { ...u._stats, modifiedTime: now, lastModifiedBy: GM };
    batch.put(`!users!${id}`, JSON.stringify(u));
  }
  await batch.write(); await db.close();
  console.log('users ->', USERS_KEEP.length);
}

// ---------------------------------------------------------------- messages
{
  const dir = path.join(DST, 'data', 'messages');
  const db = open(dir); await db.open();
  const valid = new Set(USERS_KEEP);
  let fixedAuthor = 0, fixedWhisper = 0, added = 0;
  const batch = db.batch();
  const seen = new Set();
  for await (const [k, v] of db.iterator()) {
    const m = JSON.parse(v); seen.add(m._id);
    let dirty = false;
    if (!valid.has(m.author)) {
      m.author = GM;
      m.speaker = m.speaker || {};
      fixedAuthor++; dirty = true;
    }
    if (Array.isArray(m.whisper) && m.whisper.length) {
      const cleaned = m.whisper.filter((id) => valid.has(id));
      if (cleaned.length !== m.whisper.length) {
        m.whisper = cleaned.length ? cleaned : [GM];
        fixedWhisper++; dirty = true;
      }
    }
    if (dirty) {
      m._stats = { ...m._stats, modifiedTime: now, lastModifiedBy: GM };
      batch.put(k, JSON.stringify(m));
    }
  }
  for (const m of liveMessages) {
    if (seen.has(m._id)) continue;
    batch.put(`!messages!${m._id}`, JSON.stringify(m));
    added++;
  }
  await batch.write(); await db.close();
  console.log(`messages: author fixed ${fixedAuthor}, whispers fixed ${fixedWhisper}, added ${added}`);
}

// ---------------------------------------------------------------- folders
function folderDoc(id, name, parent) {
  return {
    _id: id, name, type: 'Actor', folder: parent, sorting: 'a', sort: 300000,
    color: null, description: '', flags: {},
    _stats: { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: now, modifiedTime: now, lastModifiedBy: GM },
  };
}
{
  const dir = path.join(DST, 'data', 'folders');
  const db = open(dir); await db.open();
  await db.del(`!folders!${FOLDER_OLD_CUCK}`);
  await db.put(`!folders!${FOLDER_RANDOM_OLD}`, JSON.stringify(folderDoc(FOLDER_RANDOM_OLD, 'old', FOLDER_RANDOM)));
  await db.put(`!folders!${FOLDER_NASELENIE}`, JSON.stringify(folderDoc(FOLDER_NASELENIE, 'Население', FOLDER_RANDOM)));
  await db.close();
  console.log('folders: -old(cuck), +Random asspull/old, +Random asspull/Население');
}

// ---------------------------------------------------------------- scenes
{
  const dir = path.join(DST, 'data', 'scenes');
  const db = open(dir); await db.open();
  const keys = [];
  for await (const [k] of db.iterator()) if (k.includes(DELETE_SCENE)) keys.push(k);
  const batch = db.batch();
  for (const k of keys) batch.del(k);
  await batch.write(); await db.close();
  console.log(`scene ${DELETE_SCENE}: removed ${keys.length} keys`);
}

// ---------------------------------------------------------------- actors
{
  const dir = path.join(DST, 'data', 'actors');
  const db = open(dir); await db.open();
  const keys = []; const docs = new Map();
  for await (const [k, v] of db.iterator()) {
    keys.push(k);
    if (/^!actors![^.]+$/.test(k)) docs.set(k.slice('!actors!'.length), JSON.parse(v));
  }
  const batch = db.batch();

  for (const id of DELETE_ACTORS) {
    batch.del(`!actors!${id}`);
    for (const k of keys) if (k.startsWith(`!actors.items!${id}.`)) batch.del(k);
  }

  // old(cuck) -> (cuck)old > игрочки
  for (const id of MOVE_OLD) {
    const a = docs.get(id); if (!a) throw new Error('missing actor ' + id);
    a.folder = FOLDER_IGROCHKI;
    a._stats = { ...a._stats, modifiedTime: now, lastModifiedBy: GM };
    batch.put(`!actors!${id}`, JSON.stringify(a));
  }

  // John Claire portrait (the live world already had it set)
  {
    const a = docs.get('f7bkwM2tpTJvvBuk');
    if (!a) throw new Error('missing Джон Клэр');
    a.img = 'modules/goldwater-assets/assets/worldofdarkness/goldwater-cuckold/token_logo.png';
    a._stats = { ...a._stats, modifiedTime: now, lastModifiedBy: GM };
    batch.put('!actors!f7bkwM2tpTJvvBuk', JSON.stringify(a));
  }

  // ownership
  for (const [id, owner] of Object.entries(OWNERS)) {
    const a = docs.get(id); if (!a) throw new Error('missing actor ' + id);
    a.ownership = { default: 1, [owner]: 3, [GM]: 3 };
    a._stats = { ...a._stats, modifiedTime: now, lastModifiedBy: GM };
    batch.put(`!actors!${id}`, JSON.stringify(a));
  }

  // Random asspull -> Random asspull/old
  let moved = 0;
  for (const [id, a] of docs) {
    if (a.folder !== FOLDER_RANDOM) continue;
    a.folder = FOLDER_RANDOM_OLD;
    a._stats = { ...a._stats, modifiedTime: now, lastModifiedBy: GM };
    batch.put(`!actors!${id}`, JSON.stringify(a));
    moved++;
  }

  // population
  const base = docs.get('3JlL0fvI18Od2or8'); // Mortal template
  if (!base) throw new Error('missing mortal template');
  const created = [];
  NPCS.forEach((npc, i) => {
    const a = JSON.parse(JSON.stringify(base));
    a._id = rnd(16);
    a.name = npc.name;
    a.type = 'Mortal';
    a.folder = FOLDER_NASELENIE;
    a.sort = (i + 1) * 100000;
    a.img = `worlds/${WORLD_ID}/assets/naselenie/portraits/${npc.slug}.jpg`;
    a.items = [];
    a.effects = [];
    a.ownership = { default: 1, [GM]: 3 };
    a.flags = {
      'token-variants': {
        variants: [
          { imgSrc: `worlds/${WORLD_ID}/assets/naselenie/tokens/${npc.token}.png`, names: [npc.name] },
          { imgSrc: `worlds/${WORLD_ID}/assets/naselenie/portraits-token/${npc.slug}.png`, names: [npc.name] },
        ],
      },
    };
    a.prototypeToken = JSON.parse(JSON.stringify(base.prototypeToken));
    a.prototypeToken.name = npc.name;
    a.prototypeToken.texture.src = `worlds/${WORLD_ID}/assets/naselenie/tokens/${npc.token}.png`;
    a.prototypeToken.randomImg = false;
    a.prototypeToken.bar1 = { attribute: 'traits.health.totalhealthlevels' };
    a.prototypeToken.flags = { 'token-variants': { randomImgDefault: '', disableHUDButton: false } };
    a._stats = { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: now, modifiedTime: now, lastModifiedBy: GM };

    const sys = a.system;
    for (const [k, val] of Object.entries(npc.attrs)) {
      if (!sys.attributes[k]) throw new Error('unknown attribute ' + k);
      sys.attributes[k].value = val;
      sys.attributes[k].total = val;
      sys.attributes[k].bonus = 0;
      sys.attributes[k].max = 5;
    }
    for (const ab of Object.values(sys.abilities)) ab.value = 0;
    for (const [k, val] of Object.entries(npc.skills)) {
      if (!sys.abilities[k]) throw new Error('unknown ability ' + k);
      sys.abilities[k].value = val;
    }
    sys.advantages.willpower.permanent = npc.wp;
    sys.advantages.willpower.temporary = npc.wp;
    sys.advantages.willpower.max = 10;
    sys.advantages.willpower.roll = npc.wp;
    sys.health.damage = { bashing: 0, lethal: 0, aggravated: 0, woundlevel: '', woundpenalty: 0 };
    for (const lvl of ['bruised', 'hurt', 'injured', 'wounded', 'mauled', 'crippled', 'incapacitated']) {
      sys.health[lvl].value = 1; sys.health[lvl].total = 1;
    }
    sys.traits.health.totalhealthlevels = { value: 7, max: 7 };
    sys.soak = { bashing: npc.attrs.stamina, lethal: 0, aggravated: 0 };
    sys.initiative = { base: npc.attrs.dexterity + npc.attrs.wits, bonus: 0, total: npc.attrs.dexterity + npc.attrs.wits };
    sys.concept = npc.concept;
    sys.nature = npc.nature;
    sys.demeanor = npc.demeanor;
    sys.appearance = `<p>${npc.look}</p>`;
    sys.background = `<p>${npc.desc}</p>`;
    sys.notes = '';
    sys.gear = npc.gear || '';
    sys.money = { carried: npc.money[0], bank: npc.money[1] };
    sys.settings.haspath = false;
    sys.settings.hasbloodpool = false;
    sys.settings.hasvirtue = false;

    batch.put(`!actors!${a._id}`, JSON.stringify(a));
    created.push([a._id, npc.name]);
  });

  // Slender Man -> NPC > Other
  {
    const tpl = docs.get('zyuxY7S9pTHBiYFZ'); // Vampire template
    if (!tpl) throw new Error('missing vampire template');
    const a = JSON.parse(JSON.stringify(tpl));
    a._id = rnd(16);
    a.name = SLENDER.name;
    a.type = 'Vampire';
    a.folder = FOLDER_OTHER;
    a.sort = 500000;
    a.img = `worlds/${WORLD_ID}/assets/slender/portraits/slenderman.jpg`;
    a.effects = [];
    a.ownership = { default: 0, [GM]: 3 };
    a.items = [];
    a.flags = {
      'token-variants': {
        variants: [
          { imgSrc: `worlds/${WORLD_ID}/assets/slender/tokens/slenderman.png`, names: [SLENDER.name] },
          { imgSrc: `worlds/${WORLD_ID}/assets/slender/tokens/slenderman_plain.png`, names: [`${SLENDER.name} (без щупалец)`] },
          { imgSrc: `worlds/${WORLD_ID}/assets/slender/portraits-token/slenderman.png`, names: [SLENDER.name] },
        ],
      },
    };
    a.prototypeToken = JSON.parse(JSON.stringify(tpl.prototypeToken));
    a.prototypeToken.name = SLENDER.name;
    a.prototypeToken.texture.src = `worlds/${WORLD_ID}/assets/slender/tokens/slenderman.png`;
    a.prototypeToken.randomImg = false;
    a.prototypeToken.width = 1;
    a.prototypeToken.height = 2;
    a.prototypeToken.bar1 = { attribute: 'traits.health.totalhealthlevels' };
    a.prototypeToken.flags = { 'token-variants': { randomImgDefault: '', disableHUDButton: false } };
    a._stats = { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: now, modifiedTime: now, lastModifiedBy: GM };

    const sys = a.system;
    for (const [k, val] of Object.entries(SLENDER.attrs)) {
      if (!sys.attributes[k]) throw new Error('unknown attribute ' + k);
      sys.attributes[k].value = val;
      sys.attributes[k].total = val;
      sys.attributes[k].bonus = 0;
      sys.attributes[k].max = 10;
    }
    for (const ab of Object.values(sys.abilities)) { ab.value = 0; ab.max = 9; }
    for (const [k, val] of Object.entries(SLENDER.skills)) {
      if (!sys.abilities[k]) throw new Error('unknown ability ' + k);
      sys.abilities[k].value = val;
      sys.abilities[k].max = 9;
    }
    sys.settings.powers.hasdisciplines = true;
    sys.settings.powers.defaultmaxvalue = 10;
    sys.settings.haspath = false;
    sys.settings.hasbloodpool = false;
    sys.settings.hasvirtue = false;
    sys.settings.abilities.defaultmaxvalue = 9;
    sys.advantages.willpower.permanent = 10;
    sys.advantages.willpower.temporary = 10;
    sys.advantages.willpower.max = 10;
    sys.advantages.willpower.roll = 10;
    sys.health.damage = { bashing: 0, lethal: 0, aggravated: 0, woundlevel: '', woundpenalty: 0 };
    for (const lvl of ['bruised', 'hurt', 'injured', 'wounded', 'mauled', 'crippled', 'incapacitated']) {
      sys.health[lvl].value = 1; sys.health[lvl].total = 1;
    }
    sys.traits.health.totalhealthlevels = { value: 11, max: 11 };
    sys.soak = { bashing: 7, lethal: 5, aggravated: 3 };
    sys.initiative = { base: SLENDER.attrs.dexterity + SLENDER.attrs.wits, bonus: 0, total: SLENDER.attrs.dexterity + SLENDER.attrs.wits };
    sys.concept = SLENDER.concept;
    sys.nature = SLENDER.nature;
    sys.demeanor = SLENDER.demeanor;
    sys.appearance = `<p>${SLENDER.appearance}</p>`;
    sys.background = `<p>${SLENDER.background}</p>`;
    sys.notes = '';
    sys.gear = SLENDER.gear;
    sys.money = { carried: SLENDER.money[0], bank: SLENDER.money[1] };
    sys.clan = '';
    sys.sect = '';
    sys.bloodline = '';
    sys.generation = 0;
    sys.generationmod = 0;
    sys.sire = '';

    const mkPower = (name, type, level, parentid, img, extra = {}) => {
      const id = rnd(16);
      const doc = {
        name, type: 'Power', _id: id,
        img,
        system: {
          iscreated: true, isactive: type === 'wod.types.disciplinepower', isvisible: true, isremovable: false,
          version: '4.2.12', parentid, worldanvil: '', reference: '',
          description: extra.desc ? `<p>${extra.desc}</p>` : '', details: '',
          property: [], bonuslist: [], type,
          level: String(level), value: type === 'wod.types.discipline' ? level : 0, max: type === 'wod.types.discipline' ? 10 : 0,
          category: '', dice1: extra.dice1 || '', dice2: extra.dice2 || '', secondaryabilityid: '',
          bonus: 0, difficulty: extra.dice1 ? '7' : 0, isrollable: !!extra.dice1,
          spendwillpower: false, spendrage: false, spendgnosis: false, spendblood: false, spendglamour: false,
          game: 'vampire', arttype: '', charmtype: '',
        },
        effects: [], folder: null, sort: 0,
        ownership: { default: 0, [GM]: 3 }, flags: {},
        _stats: { compendiumSource: null, duplicateSource: null, coreVersion: '12.331', systemId: 'worldofdarkness', systemVersion: '4.2.12', createdTime: now, modifiedTime: now, lastModifiedBy: GM },
      };
      batch.put(`!actors.items!${a._id}.${id}`, JSON.stringify(doc));
      a.items.push(id);
      return id;
    };
    for (const d of SLENDER.disciplines) {
      const discId = mkPower(d.name, 'wod.types.discipline', d.level, '', 'systems/worldofdarkness/assets/img/items/mainpower_vampire.svg');
      for (const p of d.powers) {
        mkPower(p.name, 'wod.types.disciplinepower', p.level, discId, 'systems/worldofdarkness/assets/img/items/power_vampire.svg', p);
      }
    }
    batch.put(`!actors!${a._id}`, JSON.stringify(a));
    created.push([a._id, SLENDER.name]);
  }

  await batch.write(); await db.close();
  console.log(`actors: deleted ${DELETE_ACTORS.length}, moved old(cuck) ${MOVE_OLD.length}, moved random ${moved}, created population ${created.length}`);
}

// ---------------------------------------------------------------- world.json
{
  const f = path.join(DST, 'world.json');
  const w = JSON.parse(fs.readFileSync(f, 'utf8'));
  w.version = VERSION;
  fs.writeFileSync(f, JSON.stringify(w, null, 2) + '\n');
  console.log('world.json version', w.version);
}
console.log('done ->', DST);
