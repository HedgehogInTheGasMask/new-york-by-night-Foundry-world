// List users and classify actors: a Player Character grants a non-GM player OWNER.
import fs from 'node:fs';
import { ClassicLevel } from 'classic-level';

const WORLD = process.argv[2] || 'C:/Users/user1/AppData/Local/FoundryVTT/Data/worlds/goldwater-cuckold';

async function readAll(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const rows = [];
  for await (const [k, v] of db.iterator()) {
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    try { rows.push({ key: k.toString('utf8'), doc: JSON.parse(text) }); } catch {}
  }
  await db.close();
  return rows;
}

const users = (await readAll(`${WORLD}/data/users`)).map((r) => ({ id: r.doc._id, name: r.doc.name, role: r.doc.role }));
console.log('users', JSON.stringify(users));
const gmIds = new Set(users.filter((u) => u.role >= 3 || u.role === 4).map((u) => u.id));

const db = new ClassicLevel(`${WORLD}/data/actors`, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
await db.open();
const actors = [];
for await (const [k, v] of db.iterator()) {
  const key = k.toString('utf8');
  if (!/^!actors![^.]+$/.test(key)) continue;
  const a = JSON.parse(v.toString('utf8'));
  const own = a.ownership || {};
  const playerOwners = Object.entries(own).filter(([uid, lvl]) => uid !== 'default' && lvl >= 3 && !gmIds.has(uid));
  actors.push({ id: a._id, name: a.name, type: a.type, folder: a.folder ?? null, players: playerOwners.map(([u]) => u), own });
}
await db.close();

const pc = actors.filter((a) => a.players.length);
console.log('actors', actors.length, 'player-owned', pc.length);
console.log('pc sample', JSON.stringify(pc.slice(0, 10).map((a) => ({ name: a.name, id: a.id, players: a.players }))));
const foldersSeen = {};
for (const a of actors) foldersSeen[a.folder || 'none'] = (foldersSeen[a.folder || 'none'] || 0) + 1;
console.log('folders', JSON.stringify(foldersSeen));
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/classify-37.json', JSON.stringify({ users, actors }, null, 2));
