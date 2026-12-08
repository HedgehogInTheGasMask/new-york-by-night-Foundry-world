import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const BUILD = 'build/world-v100';
async function docMap(coll) {
  const db = new ClassicLevel(path.join(BUILD, 'data', coll), { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open();
  const map = new Map();
  for await (const [k, v] of db.iterator()) if (/^![a-z]+![^.]+$/.test(k)) map.set(JSON.parse(v)._id, JSON.parse(v));
  await db.close();
  return map;
}
const norm = (v) => {
  const s = (x) => Array.isArray(x) ? x.map(s) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, s(x[k])])) : x;
  const c = { ...v }; delete c._stats; return JSON.stringify(s(c));
};
for (const coll of ['actors', 'folders', 'scenes']) {
  const live = JSON.parse(fs.readFileSync(`work/live2/${coll}.json`, 'utf8'));
  const build = await docMap(coll);
  const liveById = new Map(live.map(d => [d._id, d]));
  const added = [...liveById.keys()].filter(id => !build.has(id));
  const removed = [...build.keys()].filter(id => !liveById.has(id));
  const changed = [...liveById.keys()].filter(id => build.has(id) && norm(build.get(id)) !== norm(liveById.get(id)));
  console.log(`\n${coll}: build ${build.size} live ${live.length} added ${added.length} removed ${removed.length} changed ${changed.length}`);
  for (const id of added) console.log('  + ', id, JSON.stringify(liveById.get(id).name), liveById.get(id).type || '');
  for (const id of removed) console.log('  - ', id, JSON.stringify(build.get(id).name));
  for (const id of changed) {
    const a = build.get(id), b = liveById.get(id);
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => k !== '_stats' && norm(a[k] ?? null) !== norm(b[k] ?? null));
    console.log('  ~ ', id, JSON.stringify(b.name), 'fields:', keys.join(','), a.folder !== b.folder ? `folder ${a.folder} -> ${b.folder}` : '');
  }
}
