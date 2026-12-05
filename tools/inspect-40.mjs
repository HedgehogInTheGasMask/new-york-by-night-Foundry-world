// Read-only inspection of build/world-v39 for the 4.0.0 update.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const WORLD = path.resolve(process.argv[2] || 'build/world-v39');

async function read(coll) {
  const dir = path.join(WORLD, 'data', coll);
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  const rows = [];
  for await (const [k, v] of db.iterator()) rows.push([k, v]);
  await db.close();
  return rows;
}

const out = {};
const users = (await read('users')).map(([k, v]) => JSON.parse(v));
out.users = users.map((u) => ({ _id: u._id, name: u.name, role: u.role, character: u.character, color: u.color, avatar: u.avatar }));
out.usersRaw = users;

const folders = (await read('folders')).map(([k, v]) => JSON.parse(v));
out.folders = folders.map((f) => ({ _id: f._id, name: f.name, type: f.type, folder: f.folder, color: f.color, sorting: f.sorting }));

const actors = (await read('actors')).map(([k, v]) => JSON.parse(v));
out.actorCount = actors.length;
out.actors = actors.map((a) => ({
  _id: a._id,
  name: a.name,
  type: a.type,
  folder: a.folder,
  img: a.img,
  proto: a.prototypeToken ? { texture: a.prototypeToken.texture?.src, randomImg: a.prototypeToken.randomImg, name: a.prototypeToken.name } : null,
  owner: a.ownership,
  hasSheet: !!a.system,
  sheetKeys: a.system ? Object.keys(a.system) : [],
  descLen: (a.system?.description?.value || '').length,
  bioLen: (a.system?.bio?.value || a.system?.appearance?.value || '').length,
  items: (a.items || []).length,
  tokenVariants: Object.keys(a.flags || {}),
  flags: a.flags,
}));

const messages = (await read('messages')).map(([k, v]) => JSON.parse(v));
out.messageCount = messages.length;
out.messageStats = {};
for (const m of messages) {
  const key = `${m.type || '?'}|author=${m.author ? 'yes' : 'no'}|flags=${Object.keys(m.flags || {}).join(',')}`;
  out.messageStats[key] = (out.messageStats[key] || 0) + 1;
}
out.messages = messages.slice(0, 5);
out.messageAuthors = [...new Set(messages.map((m) => m.author))];
out.messagesWithoutAuthor = messages.filter((m) => !m.author).length;
out.messagesFlagged = messages.filter((m) => m.flags && Object.keys(m.flags).length).slice(0, 3);

const settings = (await read('settings')).map(([k, v]) => [k, JSON.parse(v)]);
out.settings = settings.map(([k, v]) => ({ key: k, id: v._id, core: v.core, module: v.module, hasValue: 'value' in v, keys: Object.keys(v) }));

const world = JSON.parse(fs.readFileSync(path.join(WORLD, 'world.json'), 'utf8'));
out.world = { id: world.id, title: world.title, version: world.version, system: world.system, modules: world.modules, users: world.users, flags: world.flags, join: world.join };

fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/inspect-40.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify({
  users: out.users,
  worldUsers: out.world.users,
  folders: out.folders,
  actorCount: out.actorCount,
  messageCount: out.messageCount,
  messageStats: out.messageStats,
  messagesWithoutAuthor: out.messagesWithoutAuthor,
  messageAuthors: out.messageAuthors,
  settings: out.settings.map((s) => ({ key: s.key, id: s.id, core: s.core, module: s.module })),
}, null, 2));
