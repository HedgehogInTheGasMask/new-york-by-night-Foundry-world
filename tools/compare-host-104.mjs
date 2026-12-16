// Compare host file listing (work/fs-probe.json) with the 1.0.4 build.
import fs from 'node:fs';
import path from 'node:path';
const probe = JSON.parse(fs.readFileSync('work/fs-probe.json', 'utf8'));
const norm = (u) => decodeURIComponent(String(u).replace(/^https?:\/\/[^/]+\//, '')).replace(/\\/g, '/');
const hostFiles = new Map();
for (const [dir, v] of Object.entries(probe)) for (const f of v.files) {
  const p = norm(f);
  hostFiles.set(p, true);
}
console.log('host files listed', hostFiles.size);
const skip = /(^|\/)(data|packs)(\/|$)/; // LevelDB dirs are rebuilt from the dump
const missing = [];
let checked = 0, unmatched = [];
for (const p of [...hostFiles.keys()].sort()) {
  if (skip.test(p)) continue;
  if (p.startsWith('worlds/goldwater-cuckold/')) {
    const rel = p.slice('worlds/goldwater-cuckold/'.length);
    if (rel === 'world.json') continue;
    const local = path.join('build/world-v104', rel);
    if (!fs.existsSync(local)) unmatched.push(p); else checked++;
  } else if (p.startsWith('modules/goldwater-assets/')) {
    const rel = p.slice('modules/goldwater-assets/'.length);
    if (rel === 'module.json') continue;
    const local = path.join('build/goldwater-assets', rel);
    if (!fs.existsSync(local)) unmatched.push(p); else checked++;
  } else if (p.startsWith('modules/nyc-2001-streets-v2/')) {
    const rel = p.slice('modules/nyc-2001-streets-v2/'.length);
    const street = path.join('build/goldwater-assets/assets/streets', rel.replace(/^(maps|thumbs)\//, ''));
    if (fs.existsSync(street)) checked++; else unmatched.push(p);
  } else unmatched.push(p);
}
console.log('matched', checked, 'not in release', unmatched.length);
const byDir = new Map();
for (const u of unmatched) { const d = u.split('/').slice(0, 3).join('/'); byDir.set(d, (byDir.get(d) || 0) + 1); }
for (const [d, n] of byDir) console.log('  not-in-release', n, d);
// show non-module-world unmatched paths
for (const u of unmatched.filter(u => !/^worlds\/goldwater-cuckold\/assets\//.test(u)).slice(0, 80)) console.log('   ', u);
const wa = unmatched.filter(u => /^worlds\/goldwater-cuckold\/assets\//.test(u));
console.log('world asset files not in release:', wa.length);
for (const u of wa.slice(0, 60)) console.log('   WA', u);
// tom cartos check
console.log('host tom-cartos-like files:', [...hostFiles.keys()].filter(p => /tom-?cartos/i.test(p)).length);
