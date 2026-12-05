// Compare the live world dump (work/live) with build/world-v39 and report every
// document that differs, so the 4.0.0 build can start from an exact copy of live data.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const COLL = {
  actors: /^!actors![^.]+$/,
  scenes: /^!scenes![^.]+$/,
  folders: /^!folders![^.]+$/,
  journal: /^!journal![^.]+$/,
  items: /^!items![^.]+$/,
  playlists: /^!playlists![^.]+$/,
  messages: /^!messages![^.]+$/,
  users: /^!users![^.]+$/,
};

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = sortKeys(v[k]);
    return out;
  }
  return v;
}
const norm = (d) => { const x = { ...d }; delete x._stats; return JSON.stringify(sortKeys(x)); };

const report = {};
for (const [coll, re] of Object.entries(COLL)) {
  const file = path.join('work/live', coll === 'users' ? 'users.json' : coll === 'actors' ? 'actors-all.json' : `${coll}.json`);
  if (!fs.existsSync(file)) { console.log(`skip ${coll}`); continue; }
  const live = JSON.parse(fs.readFileSync(file, 'utf8'));
  const liveById = new Map(live.map((d) => [d._id, d]));

  const db = new ClassicLevel(path.join('build/world-v39/data', coll), { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  const buildById = new Map();
  for await (const [k, v] of db.iterator()) if (re.test(k)) buildById.set(k.split('!')[2], JSON.parse(v));
  await db.close();

  const added = [...liveById.keys()].filter((id) => !buildById.has(id));
  const removed = [...buildById.keys()].filter((id) => !liveById.has(id));
  const changed = [];
  for (const [id, b] of buildById) {
    const l = liveById.get(id);
    if (l && norm(b) !== norm(l)) changed.push({ id, name: b.name || b.label || '' });
  }
  report[coll] = { build: buildById.size, live: live.length, added, removed, changed };
  console.log(`${coll}: build ${buildById.size} live ${live.length} added ${added.length} removed ${removed.length} changed ${changed.length}`);
  if (added.length) console.log('  added:', added.join(' '));
  if (removed.length) console.log('  removed:', removed.join(' '));
  if (changed.length) console.log('  changed:', changed.map((c) => `${c.id}(${c.name})`).join(' '));
}
fs.writeFileSync('audit/live-diff.json', JSON.stringify(report, null, 2));
