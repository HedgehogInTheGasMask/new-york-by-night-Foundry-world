import fs from 'node:fs';
const pack = JSON.parse(fs.readFileSync('work/live2/pack-discipliny.json', 'utf8'));
const folders = JSON.parse(fs.readFileSync('work/live2/folders.json', 'utf8'));
const actors = JSON.parse(fs.readFileSync('work/live2/actors.json', 'utf8'));
const scenes = JSON.parse(fs.readFileSync('work/live2/scenes.json', 'utf8'));

const want = ['Стремительность', 'Стойкость', 'Мощь'];
const byFolder = new Map();
for (const p of pack) {
  if (!byFolder.has(p.folder)) byFolder.set(p.folder, []);
  byFolder.get(p.folder).push(p);
}
const names = new Map(folders.map(f => [f._id, f.name]));
console.log('=== discipline folders ===');
for (const [fid, list] of byFolder) console.log(JSON.stringify(names.get(fid) || fid), fid, 'items', list.length, 'levels', [...new Set(list.map(p => p.system?.level))].sort().join(','));

console.log('=== new 6-8 powers ===');
for (const p of pack) {
  const lv = Number(p.system?.level);
  const fn = names.get(p.folder);
  if (want.includes(fn) && lv >= 6) console.log(fn, lv, JSON.stringify(p.name), p._id, 'parentid', p.system?.parentid, 'sort', p.sort);
}

console.log('=== folders ===');
for (const f of folders.sort((a,b)=>String(a.name).localeCompare(String(b.name)))) console.log(f._id, JSON.stringify(f.name), 'type', f.type, 'parent', f.folder, 'sort', f.sort);

console.log('=== actors under ebaki / monsters ===');
const ebaki = folders.filter(f => /ebaki|эбаки/i.test(f.name));
console.log('ebaki folders', JSON.stringify(ebaki));
for (const a of actors) {
  const f = names.get(a.folder);
  if (ebaki.some(e => e._id === a.folder) || /зомби|демон|monster|собак|шляхт/i.test(names.get(a.folder) || '')) console.log(a._id, JSON.stringify(a.name), 'folder', JSON.stringify(f), a.type, 'img', a.img);
}

console.log('=== scenes with weather/snow ===');
for (const s of scenes) {
  const w = JSON.stringify(s.flags || {});
  if (/snow|weather|fxmaster|particle/i.test(w)) console.log(s._id, JSON.stringify(s.name), w.slice(0, 300));
}
console.log('=== scene count', scenes.length, '=== all scenes ===');
for (const s of scenes) console.log(s._id, JSON.stringify(s.name), 'folder', s.folder, s.width + 'x' + s.height, s.background?.src);
