// Build 3.8.0 from the published 3.7.0 build.
//
//   node tools/build-38.mjs [--actor=<exported actor.json>] [--apply]
//
// Changes:
//   * replaces the Пенислав Дристаярович actor (e6UZB7JBne9fncoQ) with a Foundry actor export,
//     writing its embedded items/effects back to their leveldb keys and the ID arrays in the actor;
//   * keeps only "City Sounds 1" and "City Sounds 2" in the City Sounds playlist, removing the
//     other sound documents and their IDs from the playlist;
//   * repoints chat messages whose author no longer exists in the world to the GM account, which is
//     what makes Chat Portrait log "Impossible to get message user" once per such message;
//   * sets world.json version to 3.8.0.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const APPLY = process.argv.includes('--apply');
const ACTOR_ARG = process.argv.find((a) => a.startsWith('--actor='));
const SOURCE = path.resolve('build/world-v37');
const OUT = path.resolve('build/world-v38');
const VERSION = '3.8.0';
const PEN_ID = 'e6UZB7JBne9fncoQ';
const KEEP_SOUNDS = new Set(['City Sounds 1', 'City Sounds 2']);

if (!fs.existsSync(SOURCE)) throw new Error('missing ' + SOURCE);
if (APPLY) {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(SOURCE, OUT, { recursive: true });
  for (const f of ['data/LOCK', 'data/LOG', 'data/LOG.old']) fs.rmSync(path.join(OUT, f), { force: true });
}

const BASE = APPLY ? OUT : SOURCE;
const report = { apply: APPLY, version: VERSION, actor: null, playlist: null, messages: null };

async function open(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  return db;
}

// ---- users / GM -------------------------------------------------------------------------------
const usersDir = path.join(BASE, 'data/users');
const userDb = await open(usersDir);
const users = [];
for await (const [k, v] of userDb.iterator()) {
  const key = k.toString('utf8');
  if (!/^!users![^.]+$/.test(key)) continue;
  const text = v.toString('utf8');
  if (!text || text === 'null') continue;
  users.push(JSON.parse(text));
}
await userDb.close();
const gm = users.filter((u) => u.role === 4).sort((a, b) => String(a._id).localeCompare(String(b._id)))[0];
if (!gm) throw new Error('no GM user found');
const userIds = new Set(users.map((u) => u._id));

// ---- chat messages ----------------------------------------------------------------------------
const msgDir = path.join(BASE, 'data/messages');
const msgDb = await open(msgDir);
const msgBatch = [];
const msgStats = { total: 0, orphaned: 0, alreadyValid: 0, noAuthor: 0, remapped: {} };
for await (const [k, v] of msgDb.iterator()) {
  const key = k.toString('utf8');
  if (!/^!messages![^.]+$/.test(key)) continue;
  const text = v.toString('utf8');
  if (!text || text === 'null') continue;
  const doc = JSON.parse(text);
  msgStats.total++;
  if (!doc.author) { msgStats.noAuthor++; }
  else if (userIds.has(doc.author)) { msgStats.alreadyValid++; }
  else {
    msgStats.orphaned++;
    msgStats.remapped[doc.author] = (msgStats.remapped[doc.author] || 0) + 1;
    doc.author = gm._id;
    if (APPLY) msgBatch.push({ type: 'put', key, value: JSON.stringify(doc) });
  }
}
if (APPLY) {
  for (let i = 0; i < msgBatch.length; i += 100) await msgDb.batch(msgBatch.slice(i, i + 100));
}
await msgDb.close();
report.messages = { ...msgStats, gm: { id: gm._id, name: gm.name } };

// ---- playlists --------------------------------------------------------------------------------
const plDir = path.join(BASE, 'data/playlists');
const plDb = await open(plDir);
const playlistDocs = [];
const soundDocs = [];
for await (const [k, v] of plDb.iterator()) {
  const key = k.toString('utf8');
  const text = v.toString('utf8');
  if (!text || text === 'null') continue;
  const doc = JSON.parse(text);
  if (/^!playlists![^.]+$/.test(key)) playlistDocs.push({ key, doc });
  else if (/^!playlists\.sounds!/.test(key)) {
    const m = key.match(/^!playlists\.sounds!([^.]+)\.(.+)$/);
    soundDocs.push({ key, parent: m?.[1], doc });
  }
}
const city = playlistDocs.find((p) => p.doc.name === 'City Sounds');
if (!city) throw new Error('City Sounds playlist not found');
const keptIds = new Set(city.doc.sounds ?? []);
const kept = [];
const removed = [];
for (const s of soundDocs) {
  if (s.parent !== city.doc._id) continue;
  if (KEEP_SOUNDS.has(s.doc.name)) kept.push(s);
  else removed.push(s);
}
const keptNames = kept.map((s) => s.doc.name).sort((a, b) => Number(a.split(' ').pop()) - Number(b.split(' ').pop()));
if (keptNames.join(',') !== 'City Sounds 1,City Sounds 2') throw new Error('kept sounds: ' + keptNames.join(','));
const newSoundIds = kept
  .slice()
  .sort((a, b) => Number(a.doc.name.split(' ').pop()) - Number(b.doc.name.split(' ').pop()))
  .map((s) => s.doc._id);
city.doc.sounds = newSoundIds;
if (APPLY) {
  await plDb.batch([{ type: 'put', key: city.key, value: JSON.stringify(city.doc) }]);
  for (const s of removed) await plDb.del(s.key);
}
await plDb.close();
report.playlist = {
  playlist: city.doc.name,
  before: keptIds.size,
  after: newSoundIds.length,
  kept: keptNames,
  removed: removed.map((s) => ({ id: s.doc._id, name: s.doc.name })).sort((a, b) => a.name.localeCompare(b.name)),
};

// ---- actor import -----------------------------------------------------------------------------
if (ACTOR_ARG) {
  const file = path.resolve(ACTOR_ARG.slice('--actor='.length));
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (raw.name !== 'Пенислав Дристаярович') throw new Error('unexpected actor: ' + raw.name);
  if (raw._id && raw._id !== PEN_ID) throw new Error('unexpected actor id: ' + raw._id);
  const actor = { ...raw, _id: PEN_ID };
  const embedded = new Map();
  for (const field of ['items', 'effects']) {
    const docs = Array.isArray(actor[field]) ? actor[field] : [];
    actor[field] = docs.map((d) => d._id);
    embedded.set(field, docs);
  }
  const actorDb = await open(path.join(BASE, 'data/actors'));
  const batch = [];
  // remove the old actor document and every embedded child it had
  let previous = null;
  for await (const [k, v] of actorDb.iterator()) {
    const key = k.toString('utf8');
    if (key === `!actors!${PEN_ID}`) {
      try { previous = JSON.parse(v.toString('utf8')); } catch {}
    }
    if (key === `!actors!${PEN_ID}` || key.startsWith(`!actors.items!${PEN_ID}.`) || key.startsWith(`!actors.effects!${PEN_ID}.`)) {
      batch.push({ type: 'del', key });
    }
  }
  // an export carries no ownership/sort; keep the ones the world already had
  if (previous) {
    for (const f of ['ownership', 'sort']) if (actor[f] === undefined && previous[f] !== undefined) actor[f] = previous[f];
  }
  batch.push({ type: 'put', key: `!actors!${PEN_ID}`, value: JSON.stringify(actor) });
  for (const [field, docs] of embedded) {
    const coll = field === 'items' ? 'items' : 'effects';
    for (const d of docs) {
      if (!d._id) throw new Error('embedded ' + coll + ' without _id');
      batch.push({ type: 'put', key: `!actors.${coll}!${PEN_ID}.${d._id}`, value: JSON.stringify(d) });
    }
  }
  if (APPLY) await actorDb.batch(batch);
  await actorDb.close();
  report.actor = {
    file,
    id: PEN_ID,
    name: actor.name,
    items: embedded.get('items').length,
    effects: embedded.get('effects').length,
    disciplines: embedded.get('items').filter((d) => (d.system?.type ?? '').startsWith('wod.types.discipline')).length,
    merits: embedded.get('items').filter((d) => /^wod\.types\.(merit|flaw)/.test(d.system?.type ?? '')).length,
    backgroundLen: String(actor.system?.background ?? '').length,
    nature: actor.system?.nature,
    concept: actor.system?.concept,
  };
}

// ---- world.json -------------------------------------------------------------------------------
const wj = path.join(BASE, 'world.json');
const desc = JSON.parse(fs.readFileSync(wj, 'utf8'));
desc.version = VERSION;
delete desc.lastPlayed;
delete desc.playtime;
if (APPLY) fs.writeFileSync(wj, JSON.stringify(desc, null, 2) + '\n');
report.world = { id: desc.id, version: desc.version };

fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync(path.resolve(`audit/build-38${APPLY ? '' : '-dryrun'}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
