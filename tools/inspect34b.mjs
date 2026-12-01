import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = path.resolve(ROOT, '..', 'audit/live34');
const DATA = path.join(ROOT, 'build/world-v3/data');
const diff = JSON.parse(fs.readFileSync(path.resolve(ROOT, '..', 'audit/diff34.json'), 'utf8'));

const readCol = async (dir) => {
  const out = [];
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  return out;
};

const liveActors = new Map(JSON.parse(fs.readFileSync(path.join(LIVE, 'Actor.json'), 'utf8')).docs.map(d => [d._id, d]));
const rawActors = await readCol(path.join(DATA, 'actors'));
const buildActors = new Map(rawActors.filter(([k]) => !k.includes('.')).map(([, v]) => [v._id, v]));

const get = (o, p) => p.replace(/\[(\d+)\]/g, '.$1').split('.').reduce((a, k) => (a == null ? a : a[k]), o);

console.log('=== actor field values that differ (non-folder) ===');
for (const a of diff.actors.changed) {
  const keys = a.keys.filter(k => !/^(folder|sort)$/.test(k));
  if (!keys.length) continue;
  const l = liveActors.get(a.id), b = buildActors.get(a.id);
  console.log(`\n${a.name} [${a.id}]`);
  for (const k of keys.slice(0, 6)) console.log('   ', k, '| build=', JSON.stringify(get(b, k)), '| live=', JSON.stringify(get(l, k)));
}

// ---- scenes
const liveScenes = new Map(JSON.parse(fs.readFileSync(path.join(LIVE, 'Scene.json'), 'utf8')).docs.map(d => [d._id, d]));
const rawScenes = await readCol(path.join(DATA, 'scenes'));
const buildScenes = new Map();
const sceneEmb = new Map();
for (const [k, v] of rawScenes) {
  const m = /^!([a-zA-Z]+)(?:\.([a-zA-Z]+))?!([^.]+)/.exec(k);
  if (!m) continue;
  if (!m[2]) buildScenes.set(v._id, v);
  else { const key = m[3]; if (!sceneEmb.has(key)) sceneEmb.set(key, {}); (sceneEmb.get(key)[m[2]] ??= []).push(v); }
}
for (const [id, e] of sceneEmb) { const s = buildScenes.get(id); if (s) for (const [n, list] of Object.entries(e)) s[n] = list.sort((a, b) => String(a._id).localeCompare(String(b._id))); }

console.log('\n=== scene diffs ===');
for (const s of diff.scenes.changed) {
  const l = liveScenes.get(s.id), b = buildScenes.get(s.id);
  console.log(`\n${l.name} [${s.id}] ${s.keys.length} diffs:`, s.keys.slice(0, 25).join(' '));
  for (const k of s.keys.filter(k => /flags|effects|background|width|height|grid/.test(k)).slice(0, 8)) {
    console.log('   ', k, '| build=', JSON.stringify(get(b, k)).slice(0, 200), '| live=', JSON.stringify(get(l, k)).slice(0, 200));
  }
}

// ---- settings
const liveSettings = new Map(JSON.parse(fs.readFileSync(path.join(LIVE, 'Setting.json'), 'utf8')).docs.map(d => [d._id, d]));
const liveWorldSettings = new Map(JSON.parse(fs.readFileSync(path.join(LIVE, 'settings-world.json'), 'utf8')).docs.map(d => [d._id ?? d.key, d]));
const buildSettings = new Map((await readCol(path.join(DATA, 'settings'))).filter(([k]) => !k.includes('.')).map(([, v]) => [v._id, v]));
console.log('\n=== settings diffs (world scope) ===');
const allIds = new Set([...liveSettings.keys(), ...liveWorldSettings.keys()]);
for (const id of allIds) {
  const l = liveWorldSettings.get(id) ?? liveSettings.get(id);
  const b = buildSettings.get(id);
  const key = l?.key ?? b?.key;
  if (!b) { console.log('NEW   ', key, '=', JSON.stringify(l.value ?? l).slice(0, 200)); continue; }
  if (!l) { console.log('BUILD-ONLY', key); continue; }
  if (JSON.stringify(l.value) !== JSON.stringify(b.value)) console.log('CHG   ', key, '| build=', JSON.stringify(b.value).slice(0, 300), '| live=', JSON.stringify(l.value).slice(0, 300));
}
console.log('\n=== module settings present on live (token-variants / chat-portraits / fxmaster / monks) ===');
for (const [id, s] of liveSettings) if (/token-variants|chat-portraits|fxmaster|monks|lib-wrapper/.test(s.key)) console.log(s.key, '=', JSON.stringify(s.value).slice(0, 400));
