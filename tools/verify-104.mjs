import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';
const W = 'build/world-v104';
const A = 'build/goldwater-assets';
async function readColl(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open(); const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, JSON.parse(v)]);
  await db.close(); return out;
}
let errors = 0;
const fail = (m) => { console.log('FAIL', m); errors++; };
const data = {};
for (const coll of fs.readdirSync(path.join(W, 'data'))) {
  const rows = await readColl(path.join(W, 'data', coll));
  data[coll] = rows;
  const tops = rows.filter(([k]) => /^![a-z]+![^.]+$/.test(k)).length;
  console.log('data', coll, 'rows', rows.length, 'top', tops);
}
const top = (coll) => data[coll].filter(([k]) => /^![a-z]+![^.]+$/.test(k)).map(([, v]) => v);
const scenes = top('scenes');
console.log('scenes', scenes.length);
if (scenes.length !== 16) fail('scene count ' + scenes.length);
if (scenes.some(s => /tom-?cartos/i.test(JSON.stringify(s)))) fail('tom cartos scene left');
if (scenes.some(s => /nyc-2001-streets-v2/i.test(JSON.stringify({ name: s.name, bg: s.background?.src, fg: s.foreground?.src, thumb: s.thumb, flags: s.flags })))) fail('nyc module path left');
for (const s of scenes) {
  const bg = s.background?.src;
  if (!bg) continue;
  if (/^modules\/goldwater-assets\//.test(bg)) {
    const rel = bg.slice('modules/goldwater-assets/'.length);
    if (!fs.existsSync(path.join(A, rel))) fail(`missing bg ${bg}`);
  } else if (/^worlds\/goldwater-cuckold\//.test(bg)) {
    const rel = bg.slice('worlds/goldwater-cuckold/'.length);
    if (!fs.existsSync(path.join(W, rel))) fail(`missing bg ${bg}`);
  } else if (!/^(modules\/goldwater-assets|modules\/goldwater-scenes)\//.test(bg)) fail(`unexpected bg ${bg}`);
  if (s.thumb && !/^(icons|modules|worlds|systems)\//.test(s.thumb)) fail(`odd thumb ${s.thumb}`);
}
const actors = top('actors');
console.log('actors', actors.length);
if (actors.length !== 458) fail('actors ' + actors.length);
const rion = actors.find(a => a.name === 'Рион Штайнер');
console.log('Рион Штайнер:', rion ? `${rion._id} ${rion.type} folder ${rion.folder} items ${rion.items.length}` : 'MISSING');
if (!rion) fail('Rion missing');
if (!fs.existsSync(path.join(W, rion.img.replace('worlds/goldwater-cuckold/', '')))) fail('Rion portrait missing');
console.log('journals', top('journal').length, 'folders', top('folders').length, 'users', top('users').length, 'settings', data.settings.length);
console.log('packs:', fs.readdirSync(path.join(W, 'packs')));
for (const p of ['discipliny', 'fakty-biografii', 'oruzhiebronya', 'characters']) {
  const rows = await readColl(path.join(W, 'packs', p));
  const t = rows.filter(([k]) => /^!(items|actors|folders)![^.]+$/.test(k)).length;
  console.log('pack', p, 'rows', rows.length, 'top', t);
}
if (fs.readdirSync(path.join(W, 'packs')).includes('characters')) {
  const rows = await readColl(path.join(W, 'packs/characters'));
  if (rows.some(([k]) => k.startsWith('!items!'))) fail('characters pack embedded namespace wrong');
}
// scan all asset refs in built world
const bad = [];
function scan(v) {
  if (typeof v === 'string') {
    if (/^(modules|worlds|systems|assets|packs|icons)\//.test(v) && /\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav|mp4|webm|json|pdf|txt|md)$/i.test(v)) {
      if (/tom-?cartos/i.test(v)) bad.push(['tom', v]);
      else if (v.startsWith('modules/goldwater-assets/')) {
        if (!fs.existsSync(path.join(A, v.slice('modules/goldwater-assets/'.length)))) bad.push(['assets', v]);
      } else if (v.startsWith('worlds/goldwater-cuckold/')) {
        const rel = decodeURIComponent(v.slice('worlds/goldwater-cuckold/'.length));
        if (!fs.existsSync(path.join(W, rel))) bad.push(['world', v]);
      } else if (v.startsWith('modules/nyc-2001')) bad.push(['nyc', v]);
    }
    return;
  }
  if (Array.isArray(v)) for (const x of v) scan(x);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) scan(x);
}
for (const coll of Object.keys(data)) scan(data[coll]);
for (const p of fs.readdirSync(path.join(W, 'packs'))) scan(await readColl(path.join(W, 'packs', p)));
console.log('bad refs', bad.length);
for (const b of bad.slice(0, 20)) console.log(' ', b.join(' | '));
if (bad.length) errors++;
const w = JSON.parse(fs.readFileSync(path.join(W, 'world.json'), 'utf8'));
const md = JSON.parse(fs.readFileSync(path.join(A, 'module.json'), 'utf8'));
console.log('world version', w.version, 'module version', md.version, 'requires', (w.relationships.requires || []).map(r => r.id + ' ' + JSON.stringify(r.compatibility)).join('; '));
if (w.version !== '1.0.4' || md.version !== '1.4.0') fail('versions');
// world assets not referenced check
let nfiles = 0; function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : nfiles++; }
walk(path.join(W, 'assets'));
console.log('world asset files', nfiles);
console.log(errors ? `FAILED ${errors}` : 'ALL OK');
process.exit(errors ? 1 : 0);
