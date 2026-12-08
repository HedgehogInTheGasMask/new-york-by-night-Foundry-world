// Package build/world-v101 and build/goldwater-assets as the 1.0.1 release.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const VERSION = '1.0.1';
const MODULE_VERSION = '1.2.0';
const BUILD = path.resolve('build/world-v101');
const MODULE_BUILD = path.resolve('build/goldwater-assets');
const OUT = path.resolve('dist/v1.0.1');
const FX_SRC = path.resolve('dist/v1.0.0');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
if (desc.id !== 'goldwater-cuckold') throw new Error('unexpected world id: ' + desc.id);
if (desc.version !== VERSION) throw new Error('world.json version is ' + desc.version);

const moduleDesc = JSON.parse(fs.readFileSync(path.join(MODULE_BUILD, 'module.json'), 'utf8'));
if (moduleDesc.id !== 'goldwater-assets') throw new Error('unexpected module id: ' + moduleDesc.id);
moduleDesc.version = MODULE_VERSION;
moduleDesc.manifest = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/module.json';
moduleDesc.download = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/goldwater-assets.zip';
fs.writeFileSync(path.join(MODULE_BUILD, 'module.json'), JSON.stringify(moduleDesc, null, 2) + '\n');

for (const req of desc.relationships?.requires || []) {
  if (req.id === 'goldwater-assets') req.compatibility = { minimum: MODULE_VERSION, verified: MODULE_VERSION };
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
for (const f of ['fxmaster.json', 'fxmaster-5.0.1.zip']) fs.copyFileSync(path.join(FX_SRC, f), path.join(OUT, f));
fs.copyFileSync(path.resolve('docs/RELEASE-NOTES-1.0.1.md'), path.join(OUT, 'RELEASE-NOTES.md'));

const worldZip = path.join(OUT, 'world.zip');
const assetsZip = path.join(OUT, 'goldwater-assets.zip');
makeZip(worldZip, BUILD);
makeZip(assetsZip, MODULE_BUILD, { prefix: 'goldwater-assets' });

const worldSha = sha(worldZip);
const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(1);
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${worldSha}  world.zip\n`);

const order = ['world.zip', 'world.json', 'module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip', 'RELEASE-NOTES.md'];
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), order.map((f) => `${sha(path.join(OUT, f))}  ${f}`).join('\n') + '\n');
console.log(JSON.stringify({ version: VERSION, worldZip, worldZipMb: mb(worldZip), assetsZipMb: mb(assetsZip), worldSha }, null, 2));
