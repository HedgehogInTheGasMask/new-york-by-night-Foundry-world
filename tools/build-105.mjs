// Build Goldwater cuckold 1.0.5 from the live dump (work/live-105) without Tom Cartos scenes.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const LIVE = 'work/live-105';
const DST = 'build/world-v105';
const VERSION = '1.0.5';
const MODULE_VERSION = '1.4.0';
const read = (f) => JSON.parse(fs.readFileSync(path.join(LIVE, f), 'utf8'));
const open = (dir) => new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
async function writeColl(dir, entries) {
  fs.mkdirSync(dir, { recursive: true });
  const db = open(dir); await db.open();
  const batch = db.batch();
  for (const [k, v] of entries) batch.put(k, JSON.stringify(v));
  if (entries.length) await batch.write();
  await db.close();
}

// keep downloaded assets dir, reset data/packs/world.json
for (const sub of ['data', 'packs']) fs.rmSync(path.join(DST, sub), { recursive: true, force: true });
fs.mkdirSync(path.join(DST, 'data'), { recursive: true });
fs.mkdirSync(path.join(DST, 'packs'), { recursive: true });

const isTom = (s) => /tom-?cartos/i.test(JSON.stringify({ bg: s.background?.src, fg: s.foreground?.src, thumb: s.thumb, flags: s.flags }));
const scenes = read('scenes.json');
const removedScenes = new Set(scenes.filter(isTom).map(s => s._id));
const keptScenes = scenes.filter(s => !removedScenes.has(s._id));
console.log('scenes live', scenes.length, 'tom removed', removedScenes.size, 'kept', keptScenes.length);

// rewrite map paths for the four street scenes into goldwater-assets
const rewrites = [
  [/^modules\/nyc-2001-streets-v2\/maps\/(scene[123]\.webp)$/, 'modules/goldwater-assets/assets/streets/$1'],
  [/^modules\/nyc-2001-streets-v2\/thumbs\/(scene[123]\.jpg)$/, 'modules/goldwater-assets/assets/streets/$1'],
  [/^S10_commercial_ave_v3\.webp$/, 'modules/goldwater-assets/assets/streets/S10_commercial_ave_v3.webp'],
  [/^spotik_v2_10560x7920.webp$/, 'worlds/goldwater-cuckold/assets/scenes/spotik_v2_10560x7920.webp'],
];
const rw = (s) => { if (typeof s !== 'string') return s; for (const [re, to] of rewrites) if (re.test(s)) return s.replace(re, to); return s; };
for (const s of keptScenes) {
  if (s.background?.src) s.background.src = rw(s.background.src);
  if (s.foreground?.src) s.foreground.src = rw(s.foreground.src);
  s.thumb = rw(s.thumb);
  if (s.flags && s.flags['nyc-2001-streets-v2']) delete s.flags['nyc-2001-streets-v2'];
}

// folders: drop scene folders that belonged only to removed Tom Cartos scenes
const liveFolders = read('folders.json');
const sceneFoldersUsed = new Set(keptScenes.map(s => s.folder).filter(Boolean));
const removedFolders = new Set();
for (const f of liveFolders) {
  if (f.type !== 'Scene') continue;
  if (!sceneFoldersUsed.has(f._id)) removedFolders.add(f._id);
}
const folders = liveFolders.filter(f => !removedFolders.has(f._id));
console.log('folders live', liveFolders.length, 'removed', liveFolders.length - folders.length);

// generic collections
const remap = (coll, key) => {
  const m = /^!([a-z]+)!([^.]+)(?:\.(.+))?$/.exec(key);
  if (!m) return key;
  const [, kind, id, sub] = m;
  if (coll === 'actors') return `!actors.${kind}!${id}.${sub}`;
  if (coll === 'journal') return `!journal.${kind}!${id}.${sub}`;
  if (coll === 'scenes') return `!scenes.${kind}!${id}.${sub}`;
  if (coll === 'playlists') return `!playlists.${kind}!${id}.${sub}`;
  return key;
};
const embedCollOf = (coll, key) => {
  const m = /^!([a-z]+)!([^.]+)(?:\.(.+))?$/.exec(key);
  if (!m) return null;
  return [m[1], m[2]];
};

const colls = ['actors', 'items', 'journal', 'scenes', 'folders', 'users', 'playlists', 'macros', 'tables', 'cards', 'combats', 'messages'];
for (const coll of colls) {
  let tops = read(`${coll}.json`);
  let emb = read(`${coll}-embedded.json`);
  if (coll === 'scenes') {
    tops = keptScenes;
    emb = emb.filter(([k]) => { const p = embedCollOf('scenes', k); return p && !removedScenes.has(p[1]); });
  }
  if (coll === 'folders') tops = folders;
  const entries = [];
  for (const d of tops) entries.push([`!${coll}!${d._id}`, d]);
  for (const [k, d] of emb) {
    if (coll === 'actors' || coll === 'journal' || coll === 'scenes' || coll === 'playlists') {
      const m = /^!([a-z]+)!([^.]+)\.(.+)$/.exec(k);
      if (!m) { console.log('WARN odd embedded key', coll, k); continue; }
      const [, kind, id, sub] = m;
      const prefix = coll === 'actors' ? 'actors.' + kind : coll === 'journal' ? 'journal.' + kind : coll === 'scenes' ? 'scenes.' + kind : 'playlists.' + kind;
      entries.push([`!${prefix}!${id}.${sub}`, d]);
    } else entries.push([k, d]);
  }
  await writeColl(path.join(DST, 'data', coll), entries);
  console.log('data', coll, 'livedb rows', entries.length);
}
// fog: empty collection (client exploration data is not part of the release)
await writeColl(path.join(DST, 'data', 'fog'), []);

// settings (key !settings!<doc _id>)
const settings = read('settings.json');
await writeColl(path.join(DST, 'data', 'settings'), settings.map(d => [`!settings!${d._id}`, d]));
console.log('settings', settings.length);

// packs
const packMap = {
  'pack-world_discipliny': { name: 'discipliny', docType: 'items' },
  'pack-world_fakty-biografii': { name: 'fakty-biografii', docType: 'items' },
  'pack-world_oruzhiebronya': { name: 'oruzhiebronya', docType: 'items' },
  'pack-world_characters': { name: 'characters', docType: 'actors' },
};
for (const [tag, info] of Object.entries(packMap)) {
  const docs = read(`${tag}.json`);
  const emb = read(`${tag}-embedded.json`);
  const pfolders = read(`${tag}-folders.json`);
  const entries = [];
  for (const d of docs) entries.push([`!${info.docType}!${d._id}`, d]);
  for (const [k, d] of emb) {
    const m = /^!([a-z]+)!([^.]+)\.(.+)$/.exec(k);
    if (!m) continue;
    const [, kind, id, sub] = m;
    entries.push([`!actors.${kind}!${id}.${sub}`, d]);
  }
  for (const f of pfolders) entries.push([`!folders!${f._id}`, f]);
  await writeColl(path.join(DST, 'packs', info.name), entries);
  console.log('pack', info.name, 'docs', docs.length, 'embedded', emb.length, 'folders', pfolders.length);
}

// world.json from live, version and requirement bump
const w = JSON.parse(fs.readFileSync(path.join(LIVE, 'world.json'), 'utf8'));
w.version = VERSION;
for (const req of w.relationships?.requires || []) {
  if (req.id === 'goldwater-assets') req.compatibility = { minimum: MODULE_VERSION, verified: MODULE_VERSION };
}
fs.writeFileSync(path.join(DST, 'world.json'), JSON.stringify(w, null, 2) + '\n');
console.log('world.json', w.version);

// goldwater-assets module version bump
const mf = path.join('build/goldwater-assets', 'module.json');
const md = JSON.parse(fs.readFileSync(mf, 'utf8'));
md.version = MODULE_VERSION;
fs.writeFileSync(mf, JSON.stringify(md, null, 2) + '\n');
console.log('module.json', md.version);
console.log('DONE');
