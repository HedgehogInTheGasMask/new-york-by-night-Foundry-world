// Verify the packaged 1.1.0 world build: collections, scenes, club v3, Rion, NPCs, journals, asset refs.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';
const W = 'build/world-v110';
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
if (scenes.length !== 18) fail('scene count ' + scenes.length);
if (scenes.some(s => /tom-?cartos/i.test(JSON.stringify({ name: s.name, bg: s.background?.src, fg: s.foreground?.src, thumb: s.thumb, flags: s.flags })))) fail('tom cartos scene left');
if (scenes.some(s => /nyc-2001-streets-v2/i.test(JSON.stringify({ name: s.name, bg: s.background?.src, fg: s.foreground?.src, thumb: s.thumb, flags: s.flags })))) fail('nyc module path left');
for (const s of scenes) {
  const bg = s.background?.src;
  if (!bg) continue;
  if (/^modules\/goldwater-assets\//.test(bg)) {
    const rel = decodeURIComponent(bg.slice('modules/goldwater-assets/'.length));
    if (!fs.existsSync(path.join(A, rel))) fail(`missing bg ${bg}`);
  } else if (/^worlds\/goldwater-cuckold\//.test(bg)) {
    const rel = decodeURIComponent(bg.slice('worlds/goldwater-cuckold/'.length));
    if (!fs.existsSync(path.join(W, rel))) fail(`missing bg ${bg}`);
  } else fail(`unexpected bg ${s.name}: ${bg}`);
  if (s.thumb && !/^(icons|modules|worlds|systems)\//.test(s.thumb)) fail(`odd thumb ${s.thumb}`);
}
const actors = top('actors');
console.log('actors', actors.length);
if (actors.length !== 485) fail('actors ' + actors.length);
for (const nm of ['Рион Штайнер', 'Мириам Восс', 'Грант Хеллер', 'Спортик']) {
  const a = actors.find(x => x.name === nm);
  console.log(nm + ':', a ? `${a._id} ${a.type} folder ${a.folder}` : 'MISSING');
  if (!a) fail(nm + ' missing');
  if (a && a.img && !fs.existsSync(path.join(W, a.img.replace('worlds/goldwater-cuckold/', ''))) && !fs.existsSync(path.join(A, a.img.replace('modules/goldwater-assets/', '')))) fail(nm + ' portrait missing ' + a.img);
}
// Rion token + club v3 scene
const emb = data.scenes;
const v3 = scenes.find(s => s._id === 'IM2ITDbJJoeCzABd');
if (!v3) fail('club v3 scene missing');
else console.log('club v3:', v3.name, 'bg', v3.background?.src);
const v3tokens = emb.filter(([k, v]) => k.startsWith('!scenes.tokens!IM2ITDbJJoeCzABd.')).map(([, v]) => v);
const v3notes = emb.filter(([k, v]) => k.startsWith('!scenes.notes!IM2ITDbJJoeCzABd.')).map(([, v]) => v);
console.log('club v3 tokens', v3tokens.length, 'notes', v3notes.length);
if (v3tokens.length !== 122) fail('v3 tokens ' + v3tokens.length);
if (v3notes.length !== 32) fail('v3 notes ' + v3notes.length);
const rt = v3tokens.find(t => t.actorId === 'QfNXmtiyEZguceE1');
if (!rt) fail('Rion token missing on v3');
else {
  console.log('Rion token:', rt.name, rt.x, rt.y, `${rt.width}x${rt.height}`, rt.texture?.src, 'disp', rt.disposition, 'hidden', rt.hidden, 'link', rt.actorLink);
  if (!fs.existsSync(path.join(W, rt.texture.src.replace('worlds/goldwater-cuckold/', '')))) fail('Rion token texture missing');
}
const v2 = scenes.find(s => s._id === '8wjzPcTAGZJb0fdB');
if (v2) {
  const n2 = emb.filter(([k]) => k.startsWith('!scenes.tokens!8wjzPcTAGZJb0fdB.')).length;
  const no2 = emb.filter(([k]) => k.startsWith('!scenes.notes!8wjzPcTAGZJb0fdB.')).length;
  console.log('club v2 tokens', n2, 'notes', no2);
  if (n2 !== 113 || no2 !== 20) fail('v2 changed');
}
// journals
const journals = top('journal');
console.log('journals', journals.length, 'folders', top('folders').length, 'users', top('users').length, 'macros', top('macros').length, 'settings', data.settings.length);
const rionFolder = top('folders').find(f => f.name === 'Спотик V3 — Рион');
if (!rionFolder) fail('Rion journal folder missing');
else {
  const rj = journals.filter(j => j.folder === rionFolder._id);
  console.log('Rion journals in folder:', rj.length);
  if (rj.length !== 12) fail('Rion journals count ' + rj.length);
}
const v3j = journals.filter(j => j.name.startsWith('23 — Колода') || j.name.startsWith('00 — Спотик'));
console.log('main journals present:', v3j.map(j => j.name).join(' | '));
console.log('packs:', fs.readdirSync(path.join(W, 'packs')));
for (const p of ['discipliny', 'fakty-biografii', 'oruzhiebronya', 'characters']) {
  const rows = await readColl(path.join(W, 'packs', p));
  const t = rows.filter(([k]) => /^!(items|actors|folders)![^.]+$/.test(k)).length;
  console.log('pack', p, 'rows', rows.length, 'top', t);
}
// asset refs scan
const bad = [];
function scan(v) {
  if (typeof v === 'string') {
    if (/^(modules|worlds|systems|assets|packs|icons)\//.test(v) && /\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav|mp4|webm|json|pdf|txt|md)$/i.test(v)) {
      if (/tom-?cartos/i.test(v)) bad.push(['tom', v]);
      else if (v.startsWith('modules/goldwater-assets/')) {
        if (!fs.existsSync(path.join(A, decodeURIComponent(v.slice('modules/goldwater-assets/'.length))))) bad.push(['assets', v]);
      } else if (v.startsWith('worlds/goldwater-cuckold/')) {
        const rel = decodeURIComponent(v.slice('worlds/goldwater-cuckold/'.length));
        if (!fs.existsSync(path.join(W, rel))) bad.push(['world', v]);
      } else if (v.startsWith('modules/nyc-2001')) bad.push(['nyc', v]);
    } else if (/^[^/:]+\.(webp|png|jpe?g|gif|svg)$/i.test(v)) bad.push(['bare', v]);
    return;
  }
  if (Array.isArray(v)) for (const x of v) scan(x);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) scan(x);
}
for (const coll of Object.keys(data)) scan(data[coll]);
for (const p of fs.readdirSync(path.join(W, 'packs'))) scan(await readColl(path.join(W, 'packs', p)));
console.log('bad refs', bad.length);
for (const b of bad.slice(0, 20)) console.log(' ', b.join(' | '));
// Two refs are broken in the live world itself (HTTP 404 on the host): the old portrait of "ЧМОргенштерн алишерW.I.T.C.H." and tiles/пол2.png. Report them, do not fail the release.
const KNOWN_BROKEN = [/assets\/portraits\/%D0%A7%D0%9C/, /assets\/tiles\/%D0%BF%D0%BE%D0%BB2\.png/];
const realBad = bad.filter(b => !KNOWN_BROKEN.some(re => re.test(b[1])));
console.log('known broken live refs (warnings)', bad.length - realBad.length);
if (realBad.length) errors++;
const w = JSON.parse(fs.readFileSync(path.join(W, 'world.json'), 'utf8'));
const md = JSON.parse(fs.readFileSync(path.join(A, 'module.json'), 'utf8'));
console.log('world version', w.version, 'module version', md.version, 'requires', (w.relationships.requires || []).map(r => r.id + ' ' + JSON.stringify(r.compatibility)).join('; '));
if (w.version !== '1.1.0' || md.version !== '1.4.0') fail('versions');
let nfiles = 0; function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : nfiles++; }
walk(path.join(W, 'assets'));
console.log('world asset files', nfiles);
console.log(errors ? `FAILED ${errors}` : 'ALL OK');
process.exit(errors ? 1 : 0);
