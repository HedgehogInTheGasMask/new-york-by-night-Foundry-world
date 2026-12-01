// Integrity checks for the 3.4.0 build. Usage: node tools/verify34.mjs [worldDir]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(process.argv[2] ?? path.join(ROOT, 'build/world-v3'));
const MODULE = path.join(ROOT, 'build/goldwater-assets');
const problems = [];
const WP = 'worlds/goldwater-cuckold/';
const MP = 'modules/goldwater-assets/';

const read = async (p) => {
  const out = [];
  const db = new ClassicLevel(p, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  return out;
};
const resolve = (src) => {
  if (!src) return true;
  if (/^(icons|systems|ui|fonts)\//.test(src)) return true;
  const s = decodeURIComponent(src);
  if (s.startsWith(WP)) return fs.existsSync(path.join(dir, s.slice(WP.length)));
  if (s.startsWith(MP)) return fs.existsSync(path.join(MODULE, s.slice(MP.length)));
  return fs.existsSync(path.join(dir, s));
};

const world = JSON.parse(fs.readFileSync(path.join(dir, 'world.json'), 'utf8'));
const actorsRaw = await read(path.join(dir, 'data/actors'));
const actors = actorsRaw.filter(([k]) => !k.includes('.')).map(([, v]) => v);
const itemKeys = actorsRaw.filter(([k]) => k.includes('.'));
const folders = (await read(path.join(dir, 'data/folders'))).map(([, v]) => v);
const scenesRaw = await read(path.join(dir, 'data/scenes'));
const scenes = scenesRaw.filter(([k]) => !k.includes('.')).map(([, v]) => v);
const settings = (await read(path.join(dir, 'data/settings'))).filter(([k]) => !k.includes('.')).map(([, v]) => v);
const journals = (await read(path.join(dir, 'data/journal'))).map(([, v]) => v);
const playlists = (await read(path.join(dir, 'data/playlists'))).map(([, v]) => v);
const macros = (await read(path.join(dir, 'data/macros'))).map(([, v]) => v);
const messages = (await read(path.join(dir, 'data/messages'))).map(([, v]) => v);
const users = (await read(path.join(dir, 'data/users'))).map(([, v]) => v);

if (world.version !== '3.4.0') problems.push(`version ${world.version}`);
if (world.id !== 'goldwater-cuckold') problems.push(`id ${world.id}`);
const rel = world.relationships ?? {};
if (!(rel.requires ?? []).some(r => r.id === 'goldwater-assets')) problems.push('goldwater-assets missing from requires');
if (!(rel.requires ?? []).some(r => r.id === 'token-variants')) problems.push('token-variants missing from requires');
if ((rel.requires ?? []).some(r => r.id === 'fxmaster')) problems.push('fxmaster became required');
if (!(rel.recommends ?? []).some(r => r.id === 'fxmaster')) problems.push('fxmaster not recommended');
if (actors.length !== 193) problems.push(`actor count ${actors.length} != 193`);
if (scenes.length !== 12) problems.push(`scene count ${scenes.length} != 12`);
if (folders.length !== 40) problems.push(`folder count ${folders.length} != 40`);

// actor image wiring
let withVariants = 0, variantEntries = 0;
const hashes = new Map();
const sha = (p) => { if (!hashes.has(p)) hashes.set(p, crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')); return hashes.get(p); };
const absOf = (src) => { const s = decodeURIComponent(src); if (s.startsWith(WP)) return path.join(dir, s.slice(WP.length)); if (s.startsWith(MP)) return path.join(MODULE, s.slice(MP.length)); return null; };
for (const a of actors) {
  if (!a.img) problems.push(`${a.name}: no portrait`);
  if (!a.prototypeToken?.texture?.src) problems.push(`${a.name}: no prototype token`);
  for (const r of [a.img, a.prototypeToken?.texture?.src]) if (!resolve(r)) problems.push(`${a.name}: missing file ${r}`);
  const v = a.flags?.['token-variants']?.variants ?? [];
  if (v.length) { withVariants++; variantEntries += v.length; }
  const seen = new Set(), seenHash = new Set();
  for (const e of v) {
    if (!e.imgSrc) { problems.push(`${a.name}: variant without imgSrc`); continue; }
    if (!resolve(e.imgSrc)) problems.push(`${a.name}: variant file missing ${e.imgSrc}`);
    const key = path.resolve(absOf(e.imgSrc) ?? e.imgSrc).toLowerCase();
    if (seen.has(key)) problems.push(`${a.name}: duplicate variant ${e.imgSrc}`);
    seen.add(key);
    const p = absOf(e.imgSrc);
    if (p && fs.existsSync(p)) {
      const h = sha(p);
      if (seenHash.has(h)) problems.push(`${a.name}: two variants with identical bytes`);
      seenHash.add(h);
    }
  }
}

// scenes
const placed = scenesRaw.filter(([k]) => /^!scenes\.tokens!/.test(k)).length;
for (const s of scenes) {
  if (!resolve(s.background?.src ?? s.background)) problems.push(`scene ${s.name}: background missing`);
  for (const t of s.tiles ?? []) if (!resolve(t.texture?.src)) problems.push(`scene ${s.name}: tile missing`);
  for (const n of s.notes ?? []) if (n.icon && !resolve(n.icon)) problems.push(`scene ${s.name}: note icon missing ${n.icon}`);
  for (const t of s.tokens ?? []) if (!resolve(t.texture?.src)) problems.push(`scene ${s.name}: token texture missing ${t.texture?.src}`);
}
// playlists / journals
for (const p of playlists) for (const s of p.sounds ?? []) if (s.path && !resolve(s.path)) problems.push(`playlist ${p.name}: sound missing ${s.path}`);
for (const j of journals) if (j.src && !resolve(j.src)) problems.push(`journal ${j.name}: src missing`);

// settings
const keys = new Set(settings.map(s => s.key));
for (const k of ['core.moduleConfiguration', 'token-variants.settings', 'core.compendiumConfiguration']) if (!keys.has(k)) problems.push(`setting ${k} missing`);
if (![...keys].some(k => k.startsWith('fxmaster.'))) problems.push('no fxmaster setting');
const tva = JSON.parse(settings.find(s => s.key === 'token-variants.settings').value);
if (!Array.isArray(tva.searchPaths)) problems.push('TVA searchPaths not an array');
if (tva.searchPaths.some(p => /^[A-Za-z]:\\/.test(p.text))) problems.push('TVA searchPaths contains an absolute local path');
const mc = JSON.parse(settings.find(s => s.key === 'core.moduleConfiguration').value);
for (const id of ['goldwater-assets', 'token-variants']) if (mc[id] !== true) problems.push(`module ${id} not enabled`);

// packs
const packCounts = {};
for (const pack of fs.readdirSync(path.join(dir, 'packs'))) {
  const rows = await read(path.join(dir, 'packs', pack));
  packCounts[pack] = rows.filter(([k]) => !k.includes('.')).length;
  if (!packCounts[pack]) problems.push(`pack ${pack} is empty`);
}

const result = {
  version: world.version,
  actors: actors.length,
  items: itemKeys.length,
  folders: folders.length,
  scenes: scenes.length,
  placedTokens: placed,
  journals: journals.length,
  playlists: playlists.length,
  macros: macros.length,
  messages: messages.length,
  users: users.length,
  settings: settings.length,
  withVariants,
  variantEntries,
  packs: packCounts,
  problems,
};
console.log(JSON.stringify(result, null, 2));
if (problems.length) { console.error(`${problems.length} problems`); process.exitCode = 1; }
