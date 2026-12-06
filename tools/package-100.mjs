// Package the finished 4.0.0 world as 1.0.0 (the release numbering is now SemVer with 0.x test builds).
// Reads the already optimized build/world-v40 but does not touch it: world.json inside the archive is set to 1.0.0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const VERSION = '1.0.0';
const BUILD = path.resolve('build/world-v40');
const PREV = path.resolve('dist/v4.0.0');
const OUT = path.resolve('dist/v1.0.0');
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-v100-'));
const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
desc.version = VERSION;
fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify(desc, null, 2) + '\n');

// Everything except the world data is copied as-is; the archive is rebuilt from the optimized tree.
fs.cpSync(BUILD, dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify(desc, null, 2) + '\n');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of ['module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip']) {
  fs.copyFileSync(path.join(PREV, f), path.join(OUT, f));
}

const manifest = JSON.parse(fs.readFileSync(path.join(PREV, 'world.json'), 'utf8'));
manifest.version = VERSION;
manifest.manifest = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json';
manifest.download = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.zip';
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(manifest, null, 2) + '\n');

const worldZip = makeZip(path.join(OUT, 'world.zip'), dir);
fs.rmSync(dir, { recursive: true, force: true });

const worldSha = sha(fs.readFileSync(path.join(OUT, 'world.zip')));
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${worldSha}  world.zip\n`);
const order = ['world.zip', 'world.json', 'module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip', 'RELEASE-NOTES.md'];
for (const f of order) {
  if (!fs.existsSync(path.join(OUT, f))) fs.writeFileSync(path.join(OUT, f), '');
}
fs.writeFileSync(
  path.join(OUT, 'SHA256SUMS.txt'),
  order.map((f) => `${sha(fs.readFileSync(path.join(OUT, f)))}  ${f}`).join('\n') + '\n',
);
console.log(JSON.stringify({
  version: VERSION,
  worldZip,
  worldZipBytes: fs.statSync(path.join(OUT, 'world.zip')).size,
  worldSha,
}, null, 2));
