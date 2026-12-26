// Verify the Chicago Goy 1.0.0 build: collections, scene maps, asset refs, self-hosted modules, manifest.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';
const W = 'build/chicago-goy';
const M = 'build/chicago-modules';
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
const top = (coll) => (data[coll] || []).filter(([k]) => /^![a-z]+![^.]+$/.test(k)).map(([, v]) => v);
const expect = { actors: 46, items: 338, journal: 25, scenes: 11, folders: 78, users: 6, playlists: 1, macros: 0, combats: 1, messages: 337 };
for (const [coll, n] of Object.entries(expect)) {
  const got = top(coll).length;
  if (got !== n) fail(`${coll} top ${got} != ${n}`);
}
const pages = (data.journal || []).filter(([k]) => k.startsWith('!journal.pages!')).length;
console.log('journal pages', pages);
if (pages !== 42) fail('journal pages ' + pages);
const comb = (data.combats || []).filter(([k]) => k.startsWith('!combats.combatants!')).length;
console.log('combatants', comb);
if (comb !== 4) fail('combatants ' + comb);

// refs: all world files exist; no bare Data-root paths are left
const bad = [];
const seen = new Set();
function scan(v) {
  if (typeof v === 'string') {
    if (/^(chicago|music)\//.test(v)) bad.push(['bare', v]);
    if (v.startsWith('worlds/chicago-goy/')) {
      const rel = decodeURIComponent(v.replace(/\?.*$/, '').slice('worlds/chicago-goy/'.length));
      if (!fs.existsSync(path.join(W, rel))) bad.push(['missing', v]);
      seen.add(rel);
    }
    if (/^modules\//.test(v) && !/^modules\/monks-enhanced-journal\//.test(v) && /\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav|mp4|webm|json|pdf)$/i.test(v)) bad.push(['module-ref', v]);
    return;
  }
  if (Array.isArray(v)) { for (const x of v) scan(x); return; }
  if (v && typeof v === 'object') for (const x of Object.values(v)) scan(x);
}
for (const coll of Object.keys(data)) scan(data[coll]);
console.log('world refs used', seen.size, 'bad refs', bad.length);
for (const b of bad.slice(0, 25)) console.log(' ', b.join(' | '));
if (bad.length) errors++;
// unreferenced files in the world assets (should be none except maybe none)
const allFiles = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : allFiles.push(path.relative(W, p).replace(/\\/g, '/')); } })(path.join(W, 'assets'));
const unused = allFiles.filter(f => !seen.has(f));
console.log('asset files', allFiles.length, 'unused', unused.length, unused.slice(0, 5).join(', '));
if (unused.length) fail('unused asset files ' + unused.length);

// scenes
const scenes = top('scenes');
for (const s of scenes) {
  if (!/^worlds\/chicago-goy\/assets\/chicago\/maps\//.test(s.background?.src || '')) fail(`scene bg ${s.name}: ${s.background?.src}`);
}
console.log('scene maps:', scenes.map(s => path.basename(s.background.src)).join(', '));

// self-hosted modules
const gm = JSON.parse(fs.readFileSync(path.join(M, 'gm-radio', 'module.json'), 'utf8'));
for (const f of [...(gm.esmodules || []), ...(gm.styles || [])]) if (!fs.existsSync(path.join(M, 'gm-radio', f))) fail('gm-radio file ' + f);
const ru = JSON.parse(fs.readFileSync(path.join(M, 'ru-ru', 'module.json'), 'utf8'));
for (const l of ru.languages || []) if (!fs.existsSync(path.join(M, 'ru-ru', l.path))) fail('ru-ru file ' + l.path);
const vl = JSON.parse(fs.readFileSync(path.join(M, 'vtm-v20-library', 'module.json'), 'utf8'));
for (const p of vl.packs || []) {
  const rows = await readColl(path.join(M, 'vtm-v20-library', p.path));
  console.log('pack', p.name, 'rows', rows.length);
  if (rows.length < 1) fail('empty pack ' + p.name);
}
for (const id of ['ru-ru', 'gm-radio', 'vtm-v20-library']) {
  const md = JSON.parse(fs.readFileSync(path.join(M, id, 'module.json'), 'utf8'));
  if (!/chicago-goy-Foundry-world\/releases\/latest\/download\/(ru-ru|gm-radio|vtm-v20-library)\.json$/.test(md.manifest || '')) fail('manifest URL ' + id);
}

// world manifest
const w = JSON.parse(fs.readFileSync(path.join(W, 'world.json'), 'utf8'));
if (w.version !== '1.0.0') fail('version ' + w.version);
if (w.id !== 'chicago-goy') fail('id ' + w.id);
const req = w.relationships?.requires || [];
if (req.length !== 12) fail('requires ' + req.length);
const selfHosted = new Set(['ru-ru', 'gm-radio', 'vtm-v20-library']);
for (const r of req) {
  if (!r.manifest) { fail('no manifest ' + r.id); continue; }
  if (selfHosted.has(r.id)) continue;
  try {
    const res = await fetch(r.manifest, { redirect: 'follow' });
    if (!res.ok) { fail(`manifest ${r.id} HTTP ${res.status}`); continue; }
    const m = await res.json();
    if (m.id !== r.id) fail(`manifest id mismatch ${r.id} -> ${m.id}`);
    console.log('manifest ok', r.id, m.version);
  } catch (e) { fail(`manifest ${r.id}: ${e.message}`); }
}
console.log(errors ? `FAILED ${errors}` : 'ALL OK');
process.exit(errors ? 1 : 0);
