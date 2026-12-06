// Package build/world-v40 and build/goldwater-assets into dist/v4.0.0.
// The world keeps version 4.0.0; the assets module moves to 1.1.0 because its images are now WebP.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const BUILD = path.resolve('build/world-v40');
const MODULE_BUILD = path.resolve('build/goldwater-assets');
const DIST = path.resolve('dist');
const OUT = path.join(DIST, 'v4.0.0');
const PREV = path.join(DIST, 'v3.9.0');
const VERSION = '4.0.0';
const MODULE_VERSION = '1.1.0';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
if (desc.id !== 'goldwater-cuckold') throw new Error('unexpected world id: ' + desc.id);
if (desc.version !== VERSION) throw new Error('world.json version is ' + desc.version);

const moduleDesc = JSON.parse(fs.readFileSync(path.join(MODULE_BUILD, 'module.json'), 'utf8'));
if (moduleDesc.id !== 'goldwater-assets') throw new Error('unexpected module id: ' + moduleDesc.id);
if (moduleDesc.version !== MODULE_VERSION) throw new Error('module.json version is ' + moduleDesc.version);
moduleDesc.manifest = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/module.json';
moduleDesc.download = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/goldwater-assets.zip';
fs.writeFileSync(path.join(MODULE_BUILD, 'module.json'), JSON.stringify(moduleDesc, null, 2) + '\n');

for (const req of desc.relationships?.requires || []) {
  if (req.id === 'goldwater-assets') {
    req.compatibility = { minimum: MODULE_VERSION, verified: MODULE_VERSION };
  }
}
fs.writeFileSync(path.join(BUILD, 'world.json'), JSON.stringify(desc, null, 2) + '\n');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const manifest = {
  ...desc,
  type: 'world',
  manifest: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json',
  download: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.zip',
};
delete manifest.lastPlayed;
delete manifest.playtime;
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.copyFileSync(path.join(MODULE_BUILD, 'module.json'), path.join(OUT, 'module.json'));

const worldZip = makeZip(path.join(OUT, 'world.zip'), BUILD);
const assetsZip = makeZip(path.join(OUT, 'goldwater-assets.zip'), MODULE_BUILD, { prefix: 'goldwater-assets' });
for (const f of ['fxmaster.json', 'fxmaster-5.0.1.zip']) {
  fs.copyFileSync(path.join(PREV, f), path.join(OUT, f));
}
fs.copyFileSync(path.resolve('docs/RELEASE-NOTES-1.0.0.md'), path.join(OUT, 'RELEASE-NOTES.md'));

const worldSha = sha(path.join(OUT, 'world.zip'));
const mb = (f) => (fs.statSync(path.join(OUT, f)).size / 1048576).toFixed(1);
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${worldSha}  world.zip\n`);

const order = ['world.zip', 'world.json', 'module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip', 'RELEASE-NOTES.md'];
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), order.map((f) => `${sha(path.join(OUT, f))}  ${f}`).join('\n') + '\n');

const files = fs.readdirSync(OUT).sort().map((f) => ({ f, bytes: fs.statSync(path.join(OUT, f)).size, sha256: sha(path.join(OUT, f)) }));
const result = { version: VERSION, moduleVersion: MODULE_VERSION, out: OUT, worldZip, assetsZip, worldSha, files };
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/package-40.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify({ version: VERSION, moduleVersion: MODULE_VERSION, worldZip, assetsZip, worldSha, mb: Object.fromEntries(order.map((f) => [f, mb(f)])) }, null, 2));
