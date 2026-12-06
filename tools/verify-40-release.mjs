// End-to-end check of dist/v4.0.0: unpack both archives and verify the login fix, the new content,
// every asset reference, the module version and that the shipped images decode.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';
import sharp from 'sharp';
import { unzip } from './unzip-utf8.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist/v4.0.0');
const TMP = path.join(ROOT, 'build/verify40');
const WORLD = path.join(TMP, 'world');
const MODULE = path.join(TMP, 'module');
const WORLD_PREFIX = 'worlds/goldwater-cuckold/';
const MODULE_PREFIX = 'modules/goldwater-assets/';
const decode = (p) => { try { return decodeURI(p); } catch { return p; } };
const DEFAULT_SALT = '17c4f39053ac5a50d5797c665ad1f4e6';
const testPassword = (pw, hash, salt) => {
  try {
    const n = crypto.pbkdf2Sync(pw, salt, 1000, 64, 'sha512');
    const e = Buffer.from(hash, 'hex');
    return n.length === e.length && crypto.timingSafeEqual(n, e);
  } catch { return false; }
};

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(WORLD, { recursive: true });
fs.mkdirSync(MODULE, { recursive: true });
console.log('unpacking world.zip:', unzip(path.join(DIST, 'world.zip'), WORLD));
console.log('unpacking goldwater-assets.zip:', unzip(path.join(DIST, 'goldwater-assets.zip'), MODULE));
fs.renameSync(path.join(MODULE, 'goldwater-assets'), path.join(TMP, 'module-real'));
fs.rmSync(MODULE, { recursive: true, force: true });
fs.renameSync(path.join(TMP, 'module-real'), MODULE);

const problems = [];
const read = async (dir) => {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  const rows = [];
  for await (const [k, v] of db.iterator()) rows.push([k, v]);
  await db.close();
  return rows;
};

// ---- users
const users = await read(path.join(WORLD, 'data/users'));
const accounts = [];
for (const [k, v] of users) {
  if (!k.startsWith('!users!') || k.includes('.')) continue;
  const u = JSON.parse(v);
  const blank = testPassword('', u.password, u.passwordSalt);
  const wrong = testPassword('nope', u.password, u.passwordSalt);
  accounts.push({ name: u.name, role: u.role, blank, wrong });
  if (!blank || wrong) problems.push(`password: ${u.name} blank=${blank} wrong=${wrong}`);
}

// ---- actors / folders
const actors = (await read(path.join(WORLD, 'data/actors'))).filter(([k]) => !k.includes('.')).map(([, v]) => JSON.parse(v));
const folders = (await read(path.join(WORLD, 'data/folders'))).filter(([k]) => !k.includes('.')).map(([, v]) => JSON.parse(v));
const population = actors.filter((a) => a.folder === 'naselenieFolder1');
if (population.length !== 22) problems.push(`population is ${population.length}, expected 22`);
const slender = actors.find((a) => a._id === 'WMKwXAxOzqu8i4UV');
const slenderItems = slender ? (slender.items || []).length : 0;
if (!slender) problems.push('slender actor missing');
if (slender && slender.folder !== 'q2Qi1KoHg8CTetFg') problems.push('slender is not in NPC > Other');
if (slender && slenderItems < 22) problems.push(`slender has ${slenderItems} items, expected 22`);
if (actors.length !== 216) problems.push(`actors ${actors.length}, expected 216`);

// ---- manifests
const world = JSON.parse(fs.readFileSync(path.join(WORLD, 'world.json'), 'utf8'));
const moduleDesc = JSON.parse(fs.readFileSync(path.join(MODULE, 'module.json'), 'utf8'));
if (world.version !== '4.0.0') problems.push('world.json version ' + world.version);
if (moduleDesc.version !== '1.1.0') problems.push('module.json version ' + moduleDesc.version);
const req = (world.relationships?.requires || []).find((r) => r.id === 'goldwater-assets');
if (!req || req.compatibility?.minimum !== '1.1.0') problems.push('world does not require assets 1.1.0');

// ---- every reference resolves
const refs = new Set();
const scan = (node) => {
  if (node == null) return;
  if (typeof node === 'string') { if (/^(worlds|modules)\//.test(node)) refs.add(node); return; }
  if (Array.isArray(node)) return node.forEach(scan);
  if (typeof node === 'object') return Object.values(node).forEach(scan);
};
for (const base of ['data', 'packs']) {
  for (const name of fs.readdirSync(path.join(WORLD, base))) {
    const dir = path.join(WORLD, base, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const [, v] of await read(dir)) { if (v.startsWith('{') || v.startsWith('[')) { try { scan(JSON.parse(v)); } catch { /* ignore */ } } }
  }
}
scan(world);
const missing = [];
for (const p of refs) {
  const clean = decode(p);
  const file = clean.startsWith(WORLD_PREFIX) ? path.join(WORLD, clean.slice(WORLD_PREFIX.length))
    : clean.startsWith(MODULE_PREFIX) ? path.join(MODULE, clean.slice(MODULE_PREFIX.length)) : null;
  if (file && !fs.existsSync(file)) missing.push(clean);
}
if (missing.length) problems.push(`${missing.length} missing asset references`);

// ---- shipped images decode
const images = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (/\.webp$/i.test(e.name)) images.push(p);
  }
};
walk(path.join(WORLD, 'assets'));
walk(path.join(MODULE, 'assets'));
let decoded = 0;
for (const f of images.slice(0, 25)) {
  try { const m = await sharp(f).metadata(); if (m.format !== 'webp' || !m.width) problems.push('bad image ' + f); else decoded++; }
  catch (e) { problems.push('undecodable ' + f + ': ' + e.message); }
}

const summary = {
  world: { version: world.version, actors: actors.length, population: population.length, slenderItems, assets: fs.readdirSync(path.join(WORLD, 'assets')).length },
  module: { version: moduleDesc.version },
  accounts,
  references: refs.size,
  missing,
  images: { webp: images.length, sampled: decoded },
  archives: {
    worldZip: fs.statSync(path.join(DIST, 'world.zip')).size,
    assetsZip: fs.statSync(path.join(DIST, 'goldwater-assets.zip')).size,
  },
  problems,
};
fs.mkdirSync(path.join(ROOT, 'audit'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'audit/verify-40-release.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (problems.length) process.exitCode = 1;
