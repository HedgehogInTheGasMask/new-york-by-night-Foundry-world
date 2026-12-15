import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';
const LIVE = 'work/live-104';
const BUILD = 'build/world-v103';
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
async function rows(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open(); const out = new Map();
  for await (const [k, v] of db.iterator()) out.set(k, JSON.parse(v));
  await db.close(); return out;
}
const liveTop = readJSON(`${LIVE}/actors.json`);
const liveIds = new Set(liveTop.map(a => a._id));
const buildActors = await rows(path.join(BUILD, 'data/actors'));
const buildTop = new Map([...buildActors].filter(([k]) => /^!actors![^.]+$/.test(k)).map(([k, v]) => [v._id, v]));
console.log('LIVE actors', liveTop.length, 'BUILD', buildTop.size);
const onlyLive = liveTop.filter(a => !buildTop.has(a._id));
const onlyBuild = [...buildTop.values()].filter(a => !liveIds.has(a._id));
console.log('ONLY LIVE', onlyLive.length);
for (const a of onlyLive) console.log('  +', a._id, a.type, JSON.stringify(a.name), 'folder', a.folder, 'img', a.img, 'tok', a.prototypeToken?.texture?.src);
console.log('ONLY BUILD', onlyBuild.length);
for (const a of onlyBuild) console.log('  -', a._id, a.type, JSON.stringify(a.name));
let changed = 0;
for (const a of liveTop) {
  const b = buildTop.get(a._id); if (!b) continue;
  if (JSON.stringify(a) !== JSON.stringify(b)) changed++;
}
console.log('changed actors (raw):', changed);
// names changed
for (const a of liveTop) { const b = buildTop.get(a._id); if (b && a.name !== b.name) console.log('  rename', a._id, JSON.stringify(b.name), '->', JSON.stringify(a.name)); }

// folders
const liveFolders = readJSON(`${LIVE}/folders.json`);
const buildFolders = await rows(path.join(BUILD, 'data/folders'));
const bf = new Map([...buildFolders.values()].map(f => [f._id, f]));
console.log('\nLIVE folders', liveFolders.length, 'BUILD', bf.size);
for (const f of liveFolders) if (!bf.has(f._id)) console.log('  +folder', f._id, f.type, JSON.stringify(f.name), 'parent', f.folder);
for (const f of bf.values()) if (!liveFolders.some(x => x._id === f._id)) console.log('  -folder', f._id, f.type, JSON.stringify(f.name));

// journals
const liveJ = readJSON(`${LIVE}/journal.json`);
const buildJ = await rows(path.join(BUILD, 'data/journal'));
const bj = new Map([...buildJ].filter(([k]) => /^!journal![^.]+$/.test(k)).map(([k, v]) => [v._id, v]));
console.log('\nLIVE journals', liveJ.length, 'BUILD', bj.size);
for (const j of liveJ) if (!bj.has(j._id)) console.log('  +journal', j._id, JSON.stringify(j.name), 'folder', j.folder);
for (const j of bj.values()) if (!liveJ.some(x => x._id === j._id)) console.log('  -journal', j._id, JSON.stringify(j.name));

// scenes
const liveS = readJSON(`${LIVE}/scenes.json`);
const buildS = await rows(path.join(BUILD, 'data/scenes'));
const bs = new Map([...buildS].filter(([k]) => /^!scenes![^.]+$/.test(k)).map(([k, v]) => [v._id, v]));
console.log('\nLIVE scenes', liveS.length, 'BUILD', bs.size);
for (const s of liveS) {
  const tom = /tom-?cartos/i.test(s.background?.src || '') || /tom-?cartos/i.test(JSON.stringify(s.flags || {}));
  const b = bs.get(s._id);
  if (!b) console.log(tom ? '  +TOM' : '  +scene', s._id, JSON.stringify(s.name), '| bg', s.background?.src, '| tok', (s.tokens || []).length, 'notes', (s.notes || []).length);
  else if (JSON.stringify(s) !== JSON.stringify(b)) console.log('  ~scene', s._id, JSON.stringify(s.name), '| bg', s.background?.src, '| tok', (s.tokens||[]).length, 'was', (b.tokens||[]).length);
}
for (const s of bs.values()) if (!liveS.some(x => x._id === s._id)) console.log('  -scene', s._id, JSON.stringify(s.name));

// items
const liveI = readJSON(`${LIVE}/items.json`);
console.log('\nLIVE items', liveI.length, liveI.map(i => i.name));
// users
const liveU = readJSON(`${LIVE}/users.json`);
console.log('\nUSERS', liveU.map(u => [u._id, u.name, 'role', u.role, 'pw', u.password ? u.password.slice(0, 12) : u.password]));
// settings
const liveSet = readJSON(`${LIVE}/settings.json`);
console.log('\nSETTINGS', liveSet.length, liveSet.map(s => s._id || s.key).join(', '));
