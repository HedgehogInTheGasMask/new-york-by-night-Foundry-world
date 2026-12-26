// Build the Chicago Goy 1.0.0 world directory and the self-hosted modules from the live dump (work/live-cg).
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const LIVE = 'work/live-cg';
const DST = 'build/chicago-goy';
const MODS = 'build/chicago-modules';
const VERSION = '1.0.0';
const REPO = 'https://github.com/HedgehogInTheGasMask/chicago-goy-Foundry-world/releases/latest/download';
const read = (f) => JSON.parse(fs.readFileSync(path.join(LIVE, f), 'utf8'));
const open = (dir) => new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
async function writeColl(dir, entries) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const db = open(dir); await db.open();
  const batch = db.batch();
  for (const [k, v] of entries) batch.put(k, JSON.stringify(v));
  if (entries.length) await batch.write();
  await db.close();
}

// keep the downloaded assets dir; reset data and world.json
for (const sub of ['data', 'packs']) fs.rmSync(path.join(DST, sub), { recursive: true, force: true });
fs.mkdirSync(path.join(DST, 'data'), { recursive: true });
fs.mkdirSync(path.join(DST, 'packs'), { recursive: true });

// paths: Data/chicago/... and Data/music/... move into the world folder, scene thumbnails lose the cache-busting query
const fixStr = (s) => {
  if (typeof s !== 'string') return s;
  if (s.startsWith('chicago/') || s.startsWith('music/')) s = 'worlds/chicago-goy/assets/' + s;
  if (s.startsWith('worlds/chicago-goy/')) s = s.replace(/\?.*$/, '');
  return s;
};
const fixDeep = (v) => {
  if (typeof v === 'string') return fixStr(v);
  if (Array.isArray(v)) return v.map(fixDeep);
  if (v && typeof v === 'object') { const o = {}; for (const [k, val] of Object.entries(v)) o[k] = fixDeep(val); return o; }
  return v;
};

const colls = ['actors', 'items', 'journal', 'scenes', 'folders', 'users', 'playlists', 'macros', 'tables', 'cards', 'combats', 'messages'];
const embPrefix = { actors: 'actors.items', journal: 'journal.pages', scenes: 'scenes.tokens', playlists: 'playlists.sounds', combats: 'combats.combatants' };
const embSub = { actors: 'actors', journal: 'journal', scenes: 'scenes', playlists: 'playlists', combats: 'combats' };
for (const coll of colls) {
  const tops = fixDeep(read(`${coll}.json`));
  const emb = fixDeep(read(`${coll}-embedded.json`));
  const entries = [];
  for (const d of tops) entries.push([`!${coll}!${d._id}`, d]);
  for (const [k, d] of emb) {
    if (embPrefix[coll]) {
      const m = /^!([a-z]+)!([^.]+)\.(.+)$/.exec(k);
      if (!m) { console.log('WARN odd embedded key', coll, k); continue; }
      const [, kind, id, sub] = m;
      entries.push([`!${embSub[coll]}.${kind}!${id}.${sub}`, d]);
    } else entries.push([k, d]);
  }
  await writeColl(path.join(DST, 'data', coll), entries);
  console.log('data', coll, 'rows', entries.length);
}
await writeColl(path.join(DST, 'data', 'fog'), []);
const settings = fixDeep(read('settings.json'));
await writeColl(path.join(DST, 'data', 'settings'), settings.map(d => [`!settings!${d._id}`, d]));
console.log('settings', settings.length);

// world manifest
const liveWorld = read('world-live.json');
const modules = read('modules.json');
const active = modules.filter(m => m.active);
const PINNED = {
  'chat-images': 'https://github.com/bmarian/chat-images/releases/download/3.3/module.json',
  'chat-portrait': 'https://github.com/p4535992/foundryvtt-chat-portrait/releases/download/1.0.1/module.json',
  'dice-so-nice': 'https://gitlab.com/riccisi/foundryvtt-dice-so-nice/-/raw/5.1.8/module/module.json',
  'foundryvtt-simple-calendar': 'https://github.com/vigoren/foundryvtt-simple-calendar/releases/download/v2.4.18/module.json',
  'monks-enhanced-journal': 'https://github.com/ironmonk88/monks-enhanced-journal/releases/download/12.02/module.json',
  'roll-from-compendium': 'https://github.com/shemetz/roll-from-compendium/releases/download/1.8.1/module.json',
  'show-token-art': 'https://github.com/veilza/show-token-art/releases/download/1.1.1/module.json',
  'holosuite-core': 'https://raw.githubusercontent.com/Thuurvdv/HoloSuite/holosuite-core-v1.2.0/holosuite-core/module.json',
  'security-cameras': 'https://raw.githubusercontent.com/Thuurvdv/HoloSuite/security-cameras-v2.0.1/security-cameras/module.json',
  'ru-ru': `${REPO}/ru-ru.json`,
  'gm-radio': `${REPO}/gm-radio.json`,
  'vtm-v20-library': `${REPO}/vtm-v20-library.json`,
};
const requires = active.map(m => {
  const manifest = PINNED[m.id];
  if (!manifest) throw new Error('no manifest URL for active module ' + m.id);
  return { id: m.id, type: 'module', manifest, compatibility: { minimum: m.version, verified: m.version } };
});
const world = {
  id: 'chicago-goy', title: 'Chicago Goy', system: 'worldofdarkness',
  coreVersion: '12.331', compatibility: { minimum: '12', verified: '12.331' },
  systemVersion: '4.2.12', version: VERSION,
  background: liveWorld.background || '', description: liveWorld.description || '',
  relationships: { systems: [{ id: 'worldofdarkness', type: 'system', compatibility: { minimum: '4.2.12', verified: '4.2.12' } }], requires },
};
fs.writeFileSync(path.join(DST, 'world.json'), JSON.stringify(world, null, 2) + '\n');
console.log('world.json', world.version, 'requires', requires.map(r => r.id).join(', '));

// self-hosted modules: fix manifest/download links in their module.json and rebuild compendium packs from the dump
for (const id of ['ru-ru', 'gm-radio', 'vtm-v20-library']) {
  const mf = path.join(MODS, id, 'module.json');
  const md = JSON.parse(fs.readFileSync(mf, 'utf8'));
  md.manifest = `${REPO}/${id}.json`;
  md.download = `${REPO}/${id}.zip`;
  fs.writeFileSync(mf, JSON.stringify(md, null, 2) + '\n');
  console.log('module', id, md.version);
}
fs.rmSync(path.join(MODS, 'vtm-v20-library', 'packs'), { recursive: true, force: true });
const vtml = JSON.parse(fs.readFileSync(path.join(MODS, 'vtm-v20-library', 'module.json'), 'utf8'));
for (const p of vtml.packs || []) {
  const tag = `vtm-v20-library.${p.name}`.replace(/[^a-z0-9_-]/gi, '_');
  const docs = fixDeep(read(`pack-${tag}.json`));
  const emb = fixDeep(read(`pack-${tag}-embedded.json`));
  const folders = read(`pack-${tag}-folders.json`);
  const collName = p.type === 'Macro' ? 'macros' : 'items';
  const entries = [];
  for (const d of docs) entries.push([`!${collName}!${d._id}`, d]);
  for (const [k, d] of emb) {
    const m = /^!([a-z]+)!([^.]+)\.(.+)$/.exec(k);
    if (!m) continue;
    entries.push([`!${collName}.${m[1]}!${m[2]}.${m[3]}`, d]);
  }
  for (const f of folders) entries.push([`!folders!${f._id}`, f]);
  await writeColl(path.join(MODS, 'vtm-v20-library', p.path), entries);
  console.log('pack', p.name, 'docs', docs.length, 'folders', folders.length);
}
console.log('DONE');
