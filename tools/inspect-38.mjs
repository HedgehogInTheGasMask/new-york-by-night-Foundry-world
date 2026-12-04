// 3.8.0 inspection: Пенислав in world builds, chat author orphans, City Sounds playlist.
import path from 'node:path';
import fs from 'node:fs';
import { ClassicLevel } from 'classic-level';

async function readDb(dir, prefix) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const rows = [];
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8');
    if (prefix && !key.startsWith(prefix)) continue;
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    try { rows.push({ key, doc: JSON.parse(text) }); } catch {}
  }
  await db.close();
  return rows;
}

const WORLDS = {
  v37: 'build/world-v37',
  live: 'C:/Users/user1/AppData/Local/FoundryVTT/Data/worlds/goldwater-cuckold',
};
const users = new Map();
const out = {};
for (const [label, dir] of Object.entries(WORLDS)) {
  if (!fs.existsSync(dir)) { out[label] = 'missing'; continue; }
  const us = (await readDb(path.join(dir, 'data/users'), '!users!')).map((r) => r.doc);
  const actorsDb = await readDb(path.join(dir, 'data/actors'));
  const actors = actorsDb.filter((r) => /^!actors![^.]+$/.test(r.key)).map((r) => r.doc);
  const items = actorsDb.filter((r) => /^!actors\.items!/.test(r.key)).map((r) => ({ key: r.key, doc: r.doc }));
  const pen = actors.filter((a) => a.name.includes('Пенислав'));
  const penItems = [];
  for (const p of pen) {
    for (const it of items) if (it.key.startsWith(`!actors.items!${p._id}.`)) penItems.push(it.doc);
  }
  const folders = (await readDb(path.join(dir, 'data/folders'), '!folders!')).map((r) => r.doc);
  const playlists = (await readDb(path.join(dir, 'data/playlists'))).filter((r) => /^!playlists![^.]+$/.test(r.key)).map((r) => r.doc);
  const sounds = (await readDb(path.join(dir, 'data/playlists'))).filter((r) => /^!playlists\.sounds!/.test(r.key)).map((r) => r.doc);
  out[label] = {
    users: us.length,
    userList: us.map((u) => ({ id: u._id, name: u.name, role: u.role })),
    actors: actors.length,
    pen: pen.map((p) => ({
      id: p._id, name: p.name, type: p.type, img: p.img, folder: p.folder,
      folderName: folders.find((f) => f._id === p.folder)?.name,
      itemsInline: Array.isArray(p.items) ? p.items.length : p.items,
      systemKeys: Object.keys(p.system || {}),
      disciplines: penItems.filter((i) => (i.system?.type || '').startsWith('wod.types.discipline')).map((i) => ({ name: i.name, type: i.system?.type, level: i.system?.level, value: i.system?.value })),
      allItems: penItems.length,
      merits: penItems.filter((i) => (i.system?.type || '').startsWith('wod.types.merit') || (i.system?.type || '').startsWith('wod.types.flaw')).map((i) => i.name),
      itemNames: penItems.map((i) => `${i.name} [${i.system?.type || i.type}]`),
      biographyLen: String(p.system?.background ?? '').length,
    })),
    playlists: playlists.map((p) => ({
      id: p._id, name: p.name, mode: p.mode, sort: p.sort,
      soundsInline: Array.isArray(p.sounds) ? p.sounds.length : p.sounds,
      sounds: sounds.filter((s) => s.playlistId === p._id || (Array.isArray(p.sounds) && p.sounds.includes(s._id))).map((s) => ({ id: s._id, name: s.name, path: s.path, sort: s.sort, playing: s.playing })),
    })).filter((p) => p.name.toLowerCase().includes('city')),
  };
}
fs.writeFileSync('audit/inspect-38.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
