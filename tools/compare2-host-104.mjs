// Compare full host listing (work/fs-probe-full.json) with the 1.0.4 build.
import fs from 'node:fs';
import path from 'node:path';
const probe = JSON.parse(fs.readFileSync('work/fs-probe-full.json', 'utf8'));
const norm = (u) => decodeURIComponent(String(u).replace(/^https?:\/\/[^/]+\//, '')).replace(/\\/g, '/');
const hostFiles = new Set();
const rootCount = {};
for (const [dir, v] of Object.entries(probe)) {
  for (const f of (v.files || [])) {
    const p = norm(f); hostFiles.add(p);
    const r = p.split('/')[0]; rootCount[r] = (rootCount[r] || 0) + 1;
  }
}
console.log('host files', hostFiles.size, JSON.stringify(rootCount));
const missing = { world: [], module: [], nyc: [], other: [] };
let matched = 0;
for (const p of [...hostFiles].sort()) {
  if (/^worlds\/goldwater-cuckold\/(data|packs)\//.test(p)) continue;
  if (p === 'worlds/goldwater-cuckold/world.json') continue;
  if (p.startsWith('worlds/goldwater-cuckold/')) {
    const rel = p.slice('worlds/goldwater-cuckold/'.length);
    if (fs.existsSync(path.join('build/world-v104', rel))) matched++; else missing.world.push(p);
  } else if (p.startsWith('modules/goldwater-assets/')) {
    const rel = p.slice('modules/goldwater-assets/'.length);
    if (rel === 'module.json') continue;
    if (fs.existsSync(path.join('build/goldwater-assets', rel))) matched++; else missing.module.push(p);
  } else if (p.startsWith('modules/nyc-2001-streets-v2/')) {
    const rel = p.slice('modules/nyc-2001-streets-v2/'.length);
    if (/^(module\.json|README\.md)$/.test(rel)) continue;
    if (fs.existsSync(path.join('build/goldwater-assets/assets/streets', rel.replace(/^(maps|thumbs|packs)\//, '')))) matched++; else missing.nyc.push(p);
  } else missing.other.push(p);
}
console.log('matched', matched);
for (const [k, v] of Object.entries(missing)) {
  console.log(k, 'missing', v.length);
  const dirs = {};
  for (const p of v) { const d = p.split('/').slice(0, 5).join('/'); dirs[d] = (dirs[d] || 0) + 1; }
  for (const [d, n] of Object.entries(dirs).slice(0, 40)) console.log('   ', n, d);
  for (const p of v.slice(0, 8)) console.log('   ex', p);
}
// reverse: files in release not on host
const relW = [], relM = [];
function walkAll(dir, base, out) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walkAll(p, base, out); else out.push(path.relative(base, p).replace(/\\/g, '/')); } }
walkAll('build/world-v104/assets', 'build/world-v104', relW);
walkAll('build/goldwater-assets/assets', 'build/goldwater-assets', relM);
const extraW = relW.filter(r => !hostFiles.has('worlds/goldwater-cuckold/' + r));
const extraM = relM.filter(r => !hostFiles.has('modules/goldwater-assets/' + r));
console.log('release world assets not on host', extraW.length, extraW.slice(0, 10));
console.log('release module assets not on host', extraM.length, extraM.slice(0, 10));
fs.writeFileSync('work/host-missing-104.json', JSON.stringify(missing, null, 1));
