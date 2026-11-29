// Data-level check of a world extracted from the 3.3.0 archive.
// Usage: verify-v33-data.mjs <world-dir> [<modules-dir>]
// Compares every transferred NPC against the Madagastan source document and
// checks the image wiring of the ten NPCs, six Brute Squad actors and four Fledglings.
import path from 'node:path';
import fs from 'node:fs';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(import.meta.dir, '..');
const dir = path.resolve(process.argv[2] ?? '');
const modulesDir = process.argv[3] ? path.resolve(process.argv[3]) : null;
const MAD = path.resolve(ROOT, '..', 'test-foundry/madagastan-snapshot');
const SNAP = path.join(ROOT, 'build/v32-snapshot');

const problems = [];
const read = async (root, name) => {
  const db = new ClassicLevel(path.join(root, name), { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const out = [];
  try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  return out;
};

const world = JSON.parse(fs.readFileSync(path.join(dir, 'world.json'), 'utf8'));
const actorsRaw = await read(dir, 'data/actors');
const actors = new Map(actorsRaw.filter(([k]) => /^!actors![^.]+$/.test(k)).map(([k, d]) => [d._id, d]));
const itemDocs = actorsRaw.filter(([k]) => /^!actors\.items!/.test(k));
const folders = (await read(dir, 'data/folders')).map(([, d]) => d);
const scenes = await read(dir, 'data/scenes');
const sceneDocs = scenes.filter(([k]) => /^!scenes![^.]+$/.test(k)).map(([, d]) => d);

const folderById = new Map(folders.map(f => [f._id, f]));
const chain = (id) => { const out = []; let f = folderById.get(id); while (f) { out.unshift(f.name); f = f.folder ? folderById.get(f.folder) : null; } return out.join(' > '); };
const target = folders.find(f => f.name === 'ШЛЯХТА/СОБАКИ' && f.type === 'Actor');
if (!target) problems.push('folder ШЛЯХТА/СОБАКИ not found');
else if (chain(target._id) !== 'NPC > Вампиры > Шабаш > ШЛЯХТА/СОБАКИ') problems.push(`folder chain is "${chain(target._id)}"`);

const resolve = (src) => {
  if (!src || src.startsWith('icons/') || src.startsWith('systems/')) return true;   // core/system assets
  const clean = decodeURIComponent(src.replace(/^(?:worlds\/goldwater-cuckold\/|modules\/goldwater-assets\/)/, ''));
  const cands = [path.join(dir, clean)];
  if (modulesDir) cands.push(path.join(modulesDir, 'goldwater-assets', clean));
  return cands.some(c => fs.existsSync(c));
};

// ---------- the ten transferred NPCs
const madActors = new Map((await read(path.join(MAD), 'actors')).filter(([k]) => /^!actors![^.]+$/.test(k)).map(([, d]) => [d._id, d]));
const madItems = new Map((await read(path.join(MAD), 'actors')).filter(([k]) => /^!actors\.items!/.test(k)));
const inTarget = [...actors.values()].filter(a => a.folder === target?._id);
if (inTarget.length !== 10) problems.push(`expected 10 actors in ШЛЯХТА/СОБАКИ, found ${inTarget.length}`);

const transfer = [];
for (const a of inTarget) {
  const src = madActors.get(a._id);
  if (!src) { problems.push(`${a.name}: no matching Madagastan actor with id ${a._id}`); continue; }
  if (src.name !== a.name) problems.push(`${a.name}: name differs from source (${src.name})`);
  if (JSON.stringify(a.system) !== JSON.stringify(src.system)) problems.push(`${a.name}: system/charlist differs from Madagastan`);
  if (JSON.stringify(a.items) !== JSON.stringify(src.items)) problems.push(`${a.name}: embedded item list differs`);
  if (JSON.stringify(a.effects ?? []) !== JSON.stringify(src.effects ?? [])) problems.push(`${a.name}: effects differ`);
  for (const k of Object.keys(src)) {
    if (['folder', 'img', 'prototypeToken', 'flags'].includes(k)) continue;
    if (JSON.stringify(a[k]) !== JSON.stringify(src[k])) problems.push(`${a.name}: field ${k} differs from source`);
  }
  for (const [k, v] of Object.entries(src.prototypeToken ?? {})) {
    if (k === 'texture') continue;
    if (JSON.stringify(a.prototypeToken?.[k]) !== JSON.stringify(v)) problems.push(`${a.name}: prototypeToken.${k} differs`);
  }
  const itemCount = (src.items ?? []).length;
  const copied = itemDocs.filter(([k]) => k.startsWith(`!actors.items!${a._id}.`));
  if (copied.length !== itemCount) problems.push(`${a.name}: ${copied.length} item documents copied, expected ${itemCount}`);
  for (const [k, v] of copied) {
    const original = madItems.get(k);
    if (!original) problems.push(`${a.name}: item ${k} has no Madagastan original`);
    else if (JSON.stringify(v) !== JSON.stringify(original)) problems.push(`${a.name}: item ${v.name} content differs from Madagastan`);
  }
  const variants = a.flags?.['token-variants']?.variants ?? [];
  const main = a.prototypeToken?.texture?.src ?? '';
  if (!main.includes('/assets/v33/tokens/') || !main.endsWith('_topdown.png')) problems.push(`${a.name}: main token is not the supplied top-down (${main})`);
  if (!a.img.includes('/assets/v33/portraits/')) problems.push(`${a.name}: portrait is not the supplied rectangle (${a.img})`);
  const round = variants.find(v => v.imgSrc.endsWith('_portrait_token.png'));
  if (!round) problems.push(`${a.name}: round portrait-token variant missing`);
  if (variants.some(v => v.imgSrc === a.img)) problems.push(`${a.name}: portrait reused as a token variant`);
  for (const v of [...variants.map(v => v.imgSrc), a.img, main]) if (!resolve(v)) problems.push(`${a.name}: missing file ${v}`);
  transfer.push({ name: a.name, id: a._id, items: itemCount, portrait: a.img, main, round: round?.imgSrc ?? null });
}

// ---------- Brute Squad / Fledglings against the 3.2.0 snapshot
const snapActors = new Map((await read(SNAP, 'actors')).filter(([k]) => /^!actors![^.]+$/.test(k)).map(([, d]) => [d._id, d]));
const BRUTE = ['Аиша Уайт', 'Эбан Бушар', 'Вольф', 'Мартин Ким', 'Валерия Мартинес', 'Джерри Смит'];
const FLED = ['Птенец Бруха', 'Птенец Гангрел', 'Птенец Ассамит', 'Птенец Тзимисце'];
const bruteReport = [], fledReport = [];
for (const name of BRUTE) {
  const a = [...actors.values()].find(x => x.name === name);
  const prev = a && snapActors.get(a._id);
  if (!a || !prev) { problems.push(`${name}: missing`); continue; }
  if (a.img !== prev.img) problems.push(`${name}: actor portrait changed`);
  if (a.prototypeToken?.texture?.src !== prev.prototypeToken?.texture?.src) problems.push(`${name}: main token changed`);
  if (JSON.stringify(a.system) !== JSON.stringify(prev.system)) problems.push(`${name}: charlist changed`);
  const before = (prev.flags?.['token-variants']?.variants ?? []).map(v => v.imgSrc);
  const after = (a.flags?.['token-variants']?.variants ?? []).map(v => v.imgSrc);
  for (const b of before) if (!after.includes(b)) problems.push(`${name}: lost existing variant ${b}`);
  const added = after.filter(s => !before.includes(s));
  if (added.length !== 1) problems.push(`${name}: expected one new variant, got ${added.length}`);
  for (const s of added) {
    if (!s.includes('/assets/v33/brute/') || !s.endsWith('_portrait_token.png')) problems.push(`${name}: new variant is not the supplied round portrait (${s})`);
    if (!resolve(s)) problems.push(`${name}: missing file ${s}`);
  }
  bruteReport.push({ name, added, main: a.prototypeToken?.texture?.src, portrait: a.img });
}
for (const name of FLED) {
  const a = [...actors.values()].find(x => x.name === name);
  const prev = a && snapActors.get(a._id);
  if (!a || !prev) { problems.push(`${name}: missing`); continue; }
  if (a.img !== prev.img) problems.push(`${name}: portrait changed`);
  if (JSON.stringify(a.system) !== JSON.stringify(prev.system)) problems.push(`${name}: charlist changed`);
  const main = a.prototypeToken?.texture?.src ?? '';
  if (!main.includes('/assets/v33/tokens/') || !main.endsWith('_topdown.png')) problems.push(`${name}: top-down token not applied (${main})`);
  if (!resolve(main)) problems.push(`${name}: missing file ${main}`);
  const variants = (a.flags?.['token-variants']?.variants ?? []).map(v => v.imgSrc);
  if (!variants.includes(main)) problems.push(`${name}: top-down missing from variants`);
  const round = variants.filter(s => s.includes('/assets/v33/') && s.endsWith('_portrait_token.png'));
  fledReport.push({ name, main, portrait: a.img, roundVariants: round });
}

// ---------- world-wide invariants
// duplicate names are pre-existing in the world (e.g. two "Босс Каллихан"); only a
// name introduced by this release would be a problem, and the new names are unique.
const newNames = [...actors.values()].filter(a => !snapActors.has(a._id)).map(a => a.name);
const oldNames = new Set([...snapActors.values()].map(a => a.name));
for (const n of newNames) if (oldNames.has(n)) problems.push(`new actor reuses an existing name: ${n}`);
if (actors.size !== 194) problems.push(`actor count ${actors.size} != 194`);
if (sceneDocs.length !== 12) problems.push(`scene count ${sceneDocs.length} != 12`);
if (scenes.filter(([k]) => /^!scenes\.tokens!/.test(k)).length !== 18) problems.push('placed token count changed');
if (world.version !== '3.3.0') problems.push(`version is ${world.version}`);
const rel = world.relationships ?? {};
if (!(rel.requires ?? []).some(r => r.id === 'goldwater-assets')) problems.push('goldwater-assets not required');
if (!(rel.requires ?? []).some(r => r.id === 'token-variants')) problems.push('token-variants not required');
if ((rel.requires ?? []).some(r => r.id === 'fxmaster')) problems.push('fxmaster became required');
if (!(rel.recommends ?? []).some(r => r.id === 'fxmaster')) problems.push('fxmaster is not recommended');
const ny = sceneDocs.find(s => s._id === 'Uicwxtf2pNEmjfaS');
const fx = ny?.flags?.fxmaster?.effects ?? {};
if (Object.keys(fx).length !== 1 || Object.values(fx)[0].type !== 'clouds') problems.push('New York effects changed');

// every image reference of every actor must resolve
for (const a of actors.values()) {
  const refs = new Set([a.img, a.prototypeToken?.texture?.src, ...(a.flags?.['token-variants']?.variants ?? []).map(v => v.imgSrc)]);
  for (const r of refs) if (!resolve(r)) problems.push(`${a.name}: broken image reference ${r}`);
}

const result = {
  version: world.version,
  actors: actors.size,
  folders: folders.length,
  scenes: sceneDocs.length,
  placedTokens: scenes.filter(([k]) => /^!scenes\.tokens!/.test(k)).length,
  folderChain: target ? chain(target._id) : null,
  transferred: transfer.length,
  transferredDetail: transfer,
  bruteSquad: bruteReport,
  fledglings: fledReport,
  effectsOnNewYork: Object.values(fx).map(e => e.type),
  problems,
};
console.log(JSON.stringify(result, null, 2));
if (problems.length) throw new Error(`${problems.length} problems`);
console.log('OK');
