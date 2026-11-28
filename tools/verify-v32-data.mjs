// Data-level check of a world extracted from the published 3.2.0 archive.
// Usage: verify-v32-data.mjs <world-dir> [<modules-dir>]
import path from 'node:path';
import fs from 'node:fs';
import { ClassicLevel } from 'classic-level';

const dir = path.resolve(process.argv[2] ?? '');
const modulesDir = process.argv[3] ? path.resolve(process.argv[3]) : null;

const read = async (name) => {
  const db = new ClassicLevel(path.join(dir, 'data', name), { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const out = [];
  try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  return out;
};

const world = JSON.parse(fs.readFileSync(path.join(dir, 'world.json'), 'utf8'));
const actors = (await read('actors')).filter(([k]) => /^!actors![^.]+$/.test(k)).map(([, d]) => d);
const folders = (await read('folders')).map(([, d]) => d);
const scenes = await read('scenes');
const sceneDocs = scenes.filter(([k]) => /^!scenes![^.]+$/.test(k)).map(([, d]) => d);

const usedFolders = new Set(sceneDocs.map(s => s.folder).filter(Boolean));
const sceneFolders = folders.filter(f => f.type === 'Scene');
const empty = sceneFolders.filter(f => !usedFolders.has(f._id) && !folders.some(o => o.parent === f._id));

const resolve = (src) => {
  if (!src) return null;
  const clean = src.replace(/^(?:worlds\/goldwater-cuckold\/|modules\/goldwater-assets\/)/, '');
  const cands = [path.join(dir, clean)];
  if (modulesDir) {
    cands.push(path.join(modulesDir, 'goldwater-assets', clean));
    cands.push(path.join(modulesDir, 'fxmaster', clean.replace(/^fxmaster\//, '')));
  }
  return cands.find(c => fs.existsSync(decodeURIComponent(c))) ?? null;
};

// Image classification produced by tools/analyze-images-32.mjs: round portrait
// tokens have transparent corners, square portraits do not.
const imgMapPath = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'audit/v32-images.json');
const imgMap = fs.existsSync(imgMapPath) ? JSON.parse(fs.readFileSync(imgMapPath, 'utf8')) : {};
const isRoundImage = (src) => {
  const rel = (src ?? '').replace(/^(?:worlds\/goldwater-cuckold\/|modules\/goldwater-assets\/)/, '');
  const m = imgMap[rel];
  if (!m || m.error) return null;          // unknown: do not accuse the actor
  return m.transparentCorners >= 3;
};

const num = (o) => (o && typeof o === 'object' ? o.value : o);
const TOPDOWN = '/assets/tokens/vtm_ny2000/';
let withVariants = 0, variantRefs = 0, portraitVariants = 0, multiPortrait = 0;
const problems = [];
const noPortrait = [];
const byName = new Map();

for (const a of actors) {
  const vars = a.flags?.['token-variants']?.variants ?? [];
  byName.set(a.name, a);
  if (!vars.length) continue;
  withVariants++;
  variantRefs += vars.length;
  const main = a.prototypeToken?.texture?.src ?? '';
  if (!main.includes(TOPDOWN)) problems.push(`${a.name}: main token is not top-down (${main})`);
  const portraits = vars.filter(v => !v.imgSrc.includes(TOPDOWN));
  if (!portraits.length) noPortrait.push(a.name);
  portraitVariants += portraits.length;
  if (portraits.length > 1) multiPortrait++;
  for (const v of vars) {
    if (!resolve(v.imgSrc)) problems.push(`${a.name}: missing variant file ${v.imgSrc}`);
    // A square actor portrait must never be registered as a token variant; a round
    // portrait-token as the actor portrait is exactly the intended arrangement.
    if (v.imgSrc === a.img && isRoundImage(a.img) === false) {
      problems.push(`${a.name}: square portrait reused as a token variant`);
    }
  }
  const seen = new Set();
  for (const v of vars) {
    if (seen.has(v.imgSrc)) problems.push(`${a.name}: duplicate variant ${v.imgSrc}`);
    seen.add(v.imgSrc);
  }
}

// named checks for this release
const vkid = byName.get('Вкид');
const vas = byName.get('вась');
const alan = byName.get('Алан Персон');
for (const [label, a, needle] of [
  ['Вкид', vkid, 'assets/portraits/vkid_portrait_token.webp'],
  ['вась', vas, 'assets/portraits/vas_portrait_token.webp'],
]) {
  const ok = a?.flags?.['token-variants']?.variants?.some(v => v.imgSrc.endsWith(needle));
  if (!ok) problems.push(`${label}: supplied portrait variant is missing`);
}
const alanVariants = (alan?.flags?.['token-variants']?.variants ?? []).map(v => v.imgSrc);
if (!alanVariants.some(s => s.endsWith('hohlodin1.png'))) problems.push('Алан Персон: helmet portrait missing');
if (!alanVariants.some(s => s.endsWith('hohlodin.png'))) problems.push('Алан Персон: no-helmet portrait missing');

const rel = world.relationships ?? {};
if ((rel.requires ?? []).some(r => r.id === 'fxmaster')) problems.push('fxmaster is still a required module');
if (!(rel.recommends ?? []).some(r => r.id === 'fxmaster')) problems.push('fxmaster is not listed as recommended');

// The 3.x reference state of the New York scene is clouds only (3.0.0 removed the
// snowstorm layer); the parameters below are the ones verified in 3.1.0.
const ny = sceneDocs.find(s => s._id === 'Uicwxtf2pNEmjfaS');
const effects = ny?.flags?.fxmaster?.effects ?? {};
const clouds = Object.values(effects).find(e => e.type === 'clouds');
if (!clouds) problems.push('reference cloud effect missing on New York');
if (Object.keys(effects).length !== 1) problems.push(`unexpected effect layers on New York: ${Object.keys(effects).join(',')}`);
if (clouds && (num(clouds.options.scale) !== 1.2 || num(clouds.options.density) !== 0.099 || num(clouds.options.speed) !== 0.6)) problems.push('cloud parameters changed');

const result = {
  version: world.version,
  scenes: sceneDocs.length,
  placedTokens: scenes.filter(([k]) => /^!scenes\.tokens!/.test(k)).length,
  actors: actors.length,
  withVariants,
  variantRefs,
  portraitVariants,
  actorsWithMultiplePortraitVariants: multiPortrait,
  withoutPortraitVariant: noPortrait.length,
  emptySceneFolders: empty.map(f => f.name),
  newYorkEffects: Object.values(effects).map(e => e.type),
  fxmasterRequired: (rel.requires ?? []).some(r => r.id === 'fxmaster'),
  fxmasterRecommended: (rel.recommends ?? []).some(r => r.id === 'fxmaster'),
  problems,
};
console.log(JSON.stringify(result, null, 2));

if (world.version !== '3.2.0') throw new Error('version');
if (empty.length) throw new Error('empty scene folders');
if (problems.length) throw new Error(`${problems.length} problems`);
console.log('OK');
