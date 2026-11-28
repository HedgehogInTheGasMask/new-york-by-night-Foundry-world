// Data-level check of a world extracted from the published 3.1.0 archive.
// Usage: verify-v31-data.mjs <world-dir>
import path from 'node:path';
import fs from 'node:fs';
import { ClassicLevel } from 'classic-level';

const dir = path.resolve(process.argv[2] ?? '');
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
const scenes = (await read('scenes'));

const sceneDocs = scenes.filter(([k]) => /^!scenes![^.]+$/.test(k)).map(([, d]) => d);
const usedFolders = new Set(sceneDocs.map(s => s.folder).filter(Boolean));
const sceneFolders = folders.filter(f => f.type === 'Scene');
const empty = sceneFolders.filter(f => !usedFolders.has(f._id) && !folders.some(o => o.parent === f._id));

const TOPDOWN = '/assets/tokens/vtm_ny2000/';
let withVariants = 0, withPortrait = 0, variantRefs = 0;
const noPortrait = [];
const badMain = [];
for (const a of actors) {
  const vars = a.flags?.['token-variants']?.variants ?? [];
  if (!vars.length) continue;
  withVariants++;
  variantRefs += vars.length;
  const main = a.prototypeToken?.texture?.src ?? '';
  if (!main.includes(TOPDOWN)) badMain.push(`${a.name}: ${main}`);
  const portrait = vars.find(v => !v.imgSrc.includes(TOPDOWN));
  if (portrait) withPortrait++;
  else noPortrait.push(a.name);
}
const snow = sceneDocs.filter(s => JSON.stringify(s.flags?.fxmaster ?? {}).match(/snow|blizzard/i));

console.log(JSON.stringify({
  version: world.version,
  scenes: sceneDocs.length,
  placedTokens: scenes.filter(([k]) => /^!scenes\.tokens!/.test(k)).length,
  actors: actors.length,
  withVariants,
  withPortraitVariant: withPortrait,
  variantRefs,
  noPortrait: noPortrait.length,
  sceneFolders: sceneFolders.map(f => `${f.name}:${sceneDocs.filter(s => s.folder === f._id).length}`),
  emptySceneFolders: empty.map(f => f.name),
  snowEffects: snow.length,
  badMain: badMain.length,
}, null, 2));
if (world.version !== '3.1.0') throw new Error('version');
if (empty.length) throw new Error('empty scene folders');
if (badMain.length) throw new Error('main token is not a top-down');
if (snow.length) throw new Error('snow returned');
console.log('OK');
