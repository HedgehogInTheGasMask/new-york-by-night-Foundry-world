// Package Goldwater cuckold 1.0.3, Goldwater Assets 1.3.0 and Goldwater Scenes 1.0.0.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const VERSION = '1.0.3';
const MODULE_VERSION = '1.3.0';
const BUILD = path.resolve('build/world-v103');
const MODULE_BUILD = path.resolve('build/goldwater-assets');
const SCENES_BUILD = path.resolve('build/goldwater-scenes');
const OUT = path.resolve('dist/v1.0.3');
const SCENES_OUT = path.resolve('dist/goldwater-scenes');
const FX_SRC = path.resolve('dist/v1.0.0');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
if (desc.id !== 'goldwater-cuckold') throw new Error('unexpected world id');
if (desc.version !== VERSION) throw new Error('world version ' + desc.version);
const moduleDesc = JSON.parse(fs.readFileSync(path.join(MODULE_BUILD, 'module.json'), 'utf8'));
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
  ...desc, type: 'world',
  manifest: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json',
  download: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.zip',
};
delete manifest.lastPlayed; delete manifest.playtime;
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.copyFileSync(path.join(MODULE_BUILD, 'module.json'), path.join(OUT, 'module.json'));
for (const f of ['fxmaster.json', 'fxmaster-5.0.1.zip']) fs.copyFileSync(path.join(FX_SRC, f), path.join(OUT, f));
fs.copyFileSync(path.resolve('docs/RELEASE-NOTES-1.0.3.md'), path.join(OUT, 'RELEASE-NOTES.md'));

const worldZip = path.join(OUT, 'world.zip');
makeZip(worldZip, BUILD);
const assetsZip = path.join(OUT, 'goldwater-assets.zip');
makeZip(assetsZip, MODULE_BUILD);
const worldSha = sha(worldZip);
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${worldSha}  world.zip\n`);
const order = ['world.zip', 'world.zip.sha256', 'world.json', 'module.json', 'goldwater-assets.zip'];
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), order.map((f) => `${sha(path.join(OUT, f))}  ${f}`).join('\n') + '\n');

fs.rmSync(SCENES_OUT, { recursive: true, force: true });
fs.mkdirSync(SCENES_OUT, { recursive: true });
const scenesManifest = JSON.parse(fs.readFileSync(path.join(SCENES_BUILD, 'module.json'), 'utf8'));
fs.writeFileSync(path.join(SCENES_OUT, 'module.json'), JSON.stringify(scenesManifest, null, 2) + '\n');
const scenesZip = path.join(SCENES_OUT, 'goldwater-scenes.zip');
makeZip(scenesZip, SCENES_BUILD);
fs.writeFileSync(path.join(SCENES_OUT, 'goldwater-scenes.zip.sha256'), `${sha(scenesZip)}  goldwater-scenes.zip\n`);

console.log(JSON.stringify({
  version: VERSION,
  worldMb: (fs.statSync(worldZip).size / 1048576).toFixed(1), worldSha,
  assetsMb: (fs.statSync(assetsZip).size / 1048576).toFixed(1),
  scenesMb: (fs.statSync(scenesZip).size / 1048576).toFixed(1),
}, null, 2));
