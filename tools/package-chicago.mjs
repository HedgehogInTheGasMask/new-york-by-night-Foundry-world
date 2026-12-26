// Package Chicago Goy 1.0.0 and its self-hosted modules into dist/chicago-v1.0.0.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const VERSION = '1.0.0';
const BUILD = path.resolve('build/chicago-goy');
const MODS = path.resolve('build/chicago-modules');
const OUT = path.resolve('dist/chicago-v1.0.0');
const REPO = 'https://github.com/HedgehogInTheGasMask/chicago-goy-Foundry-world/releases/latest/download';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
if (desc.id !== 'chicago-goy' || desc.version !== VERSION) throw new Error('unexpected world');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const manifest = { ...desc, type: 'world', manifest: `${REPO}/world.json`, download: `${REPO}/world.zip` };
delete manifest.lastPlayed; delete manifest.playtime;
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(manifest, null, 2) + '\n');

const modules = ['ru-ru', 'gm-radio', 'vtm-v20-library'];
for (const id of modules) {
  const dir = path.join(MODS, id);
  const md = JSON.parse(fs.readFileSync(path.join(dir, 'module.json'), 'utf8'));
  md.manifest = `${REPO}/${id}.json`;
  md.download = `${REPO}/${id}.zip`;
  fs.writeFileSync(path.join(dir, 'module.json'), JSON.stringify(md, null, 2) + '\n');
  fs.copyFileSync(path.join(dir, 'module.json'), path.join(OUT, `${id}.json`));
  console.log('zipping', id, '...');
  makeZip(path.join(OUT, `${id}.zip`), dir);
}
fs.copyFileSync(path.resolve('docs/CHICAGO-GOY-1.0.0.md'), path.join(OUT, 'RELEASE-NOTES.md'));
console.log('zipping world...');
makeZip(path.join(OUT, 'world.zip'), BUILD);

const files = ['world.zip', 'world.json', ...modules.map(id => `${id}.json`), ...modules.map(id => `${id}.zip`), 'RELEASE-NOTES.md'];
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), files.map(f => `${sha(path.join(OUT, f))}  ${f}`).join('\n') + '\n');
console.log(JSON.stringify({
  version: VERSION,
  worldMb: (fs.statSync(path.join(OUT, 'world.zip')).size / 1048576).toFixed(1),
  worldSha: sha(path.join(OUT, 'world.zip')),
  modules: modules.map(id => `${id}.zip ${(fs.statSync(path.join(OUT, `${id}.zip`)).size / 1048576).toFixed(2)}MB`),
}, null, 2));
