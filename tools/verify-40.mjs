// Verify build/world-v40: users, ownership, folders, population, chat authors,
// whispers, asset references and that no base64 images came back.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const WORLD = path.resolve('build/world-v40');
const MODULE = path.resolve('build/goldwater-assets');
const report = {};
const fail = [];
const ok = (cond, msg) => { if (!cond) fail.push(msg); };

async function read(coll) {
  const db = new ClassicLevel(path.join(WORLD, 'data', coll), { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open(); const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, v]);
  await db.close(); return out;
}
const top = (rows, name) => rows.filter(([k]) => new RegExp(`^!${name}![^.]+$`).test(k)).map(([k, v]) => JSON.parse(v));

const users = top(await read('users'), 'users');
report.users = users.map((u) => `${u.name} (${u.role === 4 ? 'GM' : 'player'})`);
ok(users.length === 6, 'expected 6 users');
ok(users.some((u) => u.name === 'Бибиси'), 'missing Бибиси');
ok(users.find((u) => u.name === 'Сисяндупала')?.role === 4, 'Сисяндупала is not GM');
ok(users.some((u) => u.name === 'Ejatina' && u.role === 4), 'Ejatina is not GM');
for (const n of ['абобус', 'ганс ланда', 'тяжелая мама']) ok(users.some((u) => u.name === n), `missing user ${n}`);

const actorRows = await read('actors');
const actors = top(actorRows, 'actors');
const byId = new Map(actors.map((a) => [a._id, a]));
report.actorCount = actors.length;

const folders = top(await read('folders'), 'folders');
const fById = new Map(folders.map((f) => [f._id, f]));
const names = (ids) => ids.map((id) => fById.get(id)?.name || id);

const igrochki = actors.filter((a) => a.folder === 'Td8Lnd0EPbkHUqem');
const cuckold = actors.filter((a) => a.folder === '6Ty6w0Ftf7RqNe2a');
const randomOld = actors.filter((a) => a.folder === 'randomOldFolder1');
const naselenie = actors.filter((a) => a.folder === 'naselenieFolder1');
report.folders = {
  igrochki: igrochki.map((a) => a.name),
  cuckold: cuckold.map((a) => a.name),
  randomOld: randomOld.length,
  naselenie: naselenie.length,
  folderNames: folders.map((f) => f.name),
};
ok(!fById.has('zHHYhkWEQ7aw4SfK'), 'old(cuck) folder still exists');
ok(fById.get('randomOldFolder1')?.name === 'old', 'Random asspull/old missing');
ok(fById.get('naselenieFolder1')?.name === 'Население', 'Население folder missing');
ok(naselenie.length === 22, `expected 22 population actors, got ${naselenie.length}`);
ok(randomOld.length === 44, `expected 44 moved random actors, got ${randomOld.length}`);
ok(!byId.has('gfSJMRCZc15JDYxr') && !byId.has('iKm3AxFYz6SKpxn5'), 'empty actors still present');
ok(cuckold.some((a) => a.name === 'Джон Клэр'), 'Джон Клэр not in (cuck)old/игрочки');
ok(byId.get('f7bkwM2tpTJvvBuk')?.img?.endsWith('token_logo.png'), 'Джон Клэр portrait not set');

const owners = {
  QYyugSvmUd8CZlYm: 'FOgTMXH22ZrZgQZX',
  MRrVdSvsZHVQa9ks: 'mllSWt4OgtYF8BX7',
  '8WfE5nI9wmpagzom': 'A6ghSlD2uLcOlabc',
  e6UZB7JBne9fncoQ: 'iJp7VojQG8NAUt6d',
};
report.ownership = {};
for (const [id, owner] of Object.entries(owners)) {
  const a = byId.get(id);
  ok(a, `missing actor ${id}`);
  ok(a.ownership?.default === 1, `${a.name}: default is not LIMITED`);
  ok(a.ownership?.[owner] === 3, `${a.name}: ${owner} is not OWNER`);
  report.ownership[a.name] = a.ownership;
}

const missingFiles = [];
for (const a of naselenie) {
  for (const p of [a.img, a.prototypeToken?.texture?.src]) {
    if (!p) { missingFiles.push(`${a.name}: no image`); continue; }
    const rel = p.replace('worlds/goldwater-cuckold/', '');
    if (!fs.existsSync(path.join(WORLD, rel))) missingFiles.push(`${a.name}: ${p}`);
  }
  const variants = a.flags?.['token-variants']?.variants || [];
  ok(variants.length === 2, `${a.name}: expected 2 token variants`);
  ok(variants[0]?.imgSrc?.includes('/tokens/'), `${a.name}: first variant is not the top-down token`);
  ok(variants[1]?.imgSrc?.includes('/portraits-token/'), `${a.name}: second variant is not the round portrait`);
  ok(a.type === 'Mortal', `${a.name}: type is ${a.type}`);
  ok(a.system?.background?.length > 30, `${a.name}: no description`);
  const skills = Object.values(a.system?.abilities || {}).filter((s) => s.value > 0).length;
  ok(skills >= 6, `${a.name}: only ${skills} skills set`);
}
report.populationFiles = missingFiles;

const messages = top(await read('messages'), 'messages');
const userIds = new Set(users.map((u) => u._id));
const orphans = messages.filter((m) => !userIds.has(m.author));
const badWhispers = messages.filter((m) => (m.whisper || []).some((id) => !userIds.has(id)));
report.messages = { total: messages.length, orphanAuthors: orphans.length, badWhispers: badWhispers.length };
ok(orphans.length === 0, `orphan message authors: ${orphans.length}`);
ok(badWhispers.length === 0, `messages whispering to missing users: ${badWhispers.length}`);

const scenes = top(await read('scenes'), 'scenes');
report.scenes = scenes.length;
ok(!scenes.some((s) => s._id === 'DM0FIMPv4RVkTL5b'), 'Vegas scene still present');

// collect every referenced asset path and check it exists
const refs = new Set();
const isAssetKey = (k) => /^(img|src|thumb|background|foreground|path|audio|video|texture)$/i.test(k);
function walk(node, key) {
  if (node == null) return;
  if (typeof node === 'string') {
    if (key && isAssetKey(key) && /^(worlds|modules|systems)\//.test(node)) refs.add(decodeURI(node));
    return;
  }
  if (Array.isArray(node)) { for (const v of node) walk(v, key); return; }
  if (typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, k);
}
for (const coll of fs.readdirSync(path.join(WORLD, 'data'))) {
  for (const [, v] of await read(coll)) {
    if (!v || !v.startsWith('{')) continue;
    let d; try { d = JSON.parse(v); } catch { continue; }
    walk(d, '');
  }
}
const missing = [];
for (const p of refs) {
  let full = null;
  if (p.startsWith('worlds/goldwater-cuckold/')) full = path.join(WORLD, p.slice('worlds/goldwater-cuckold/'.length));
  else if (p.startsWith('modules/goldwater-assets/')) full = path.join(MODULE, p.slice('modules/goldwater-assets/'.length));
  if (full && !fs.existsSync(full)) missing.push(p);
}
report.assets = { referenced: refs.size, missing: missing.slice(0, 20), missingCount: missing.length };
ok(missing.length === 0, `missing assets: ${missing.length}`);

let base64 = 0;
for (const coll of fs.readdirSync(path.join(WORLD, 'data'))) {
  for (const [, v] of await read(coll)) if (v && v.includes('data:image')) base64++;
}
report.base64Docs = base64;
ok(base64 === 0, `base64 images found in ${base64} docs`);

const world = JSON.parse(fs.readFileSync(path.join(WORLD, 'world.json'), 'utf8'));
report.version = world.version;
ok(world.version === '4.0.0', 'world version is ' + world.version);

const slender = actors.find((a) => a.name === 'Слендермен');
report.slender = slender ? { folder: fById.get(slender.folder)?.name, type: slender.type, items: slender.items.length, variants: slender.flags?.['token-variants']?.variants?.length } : null;
ok(slender?.folder === 'q2Qi1KoHg8CTetFg', 'Слендермен is not in Other');
ok(slender?.system?.settings?.powers?.hasdisciplines === true, 'Слендермен has no disciplines tab');
ok(slender?.flags?.['token-variants']?.variants?.length === 3, 'Слендермен needs 3 token variants');
const slenderItems = actorRows.filter(([k]) => slender && k.startsWith(`!actors.items!${slender._id}.`)).map(([, v]) => JSON.parse(v));
const discCount = slenderItems.filter((i) => i.system?.type === 'wod.types.discipline').length;
const powerCount = slenderItems.filter((i) => i.system?.type === 'wod.types.disciplinepower').length;
report.slenderItems = { disciplines: discCount, powers: powerCount };
ok(discCount === 7, `Слендермен has ${discCount} disciplines`);
ok(powerCount >= 14, `Слендермен has ${powerCount} discipline powers`);
for (const v of slender?.flags?.['token-variants']?.variants || []) {
  const rel = v.imgSrc.replace('worlds/goldwater-cuckold/', '');
  ok(fs.existsSync(path.join(WORLD, rel)), `Слендермен variant missing: ${v.imgSrc}`);
}
ok(/assets\/slender\/tokens\/slenderman\.png$/.test(slender?.prototypeToken?.texture?.src || ''), 'Слендермен default token is not the top-down one');
report.actorCount = actors.length;

report.failures = fail;
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/verify-40.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (fail.length) { console.error('FAILED', fail.length); process.exit(1); }
