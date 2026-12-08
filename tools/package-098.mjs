// Repackage the previous full build (build/world-v40) as 0.9.8.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const VERSION = '0.9.8';
const TAG = 'v0.9.8';
const BUILD = path.resolve('build/world-v40');
const PREV = path.resolve('dist/v4.0.0');
const OUT = path.resolve('dist/v0.9.8');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-098-'));
fs.cpSync(BUILD, tmp, { recursive: true });
const desc = JSON.parse(fs.readFileSync(path.join(tmp, 'world.json'), 'utf8'));
desc.version = VERSION;
fs.writeFileSync(path.join(tmp, 'world.json'), JSON.stringify(desc, null, 2) + '\n');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of ['module.json', 'fxmaster.json', 'fxmaster-5.0.1.zip']) {
  fs.copyFileSync(path.join(PREV, f), path.join(OUT, f));
}
// The assets module is shared across releases: ship the same one as 1.0.0.
fs.copyFileSync(path.resolve('dist/v1.0.0/goldwater-assets.zip'), path.join(OUT, 'goldwater-assets.zip'));
const manifest = {
  ...desc,
  type: 'world',
  manifest: `https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/${TAG}/world.json`,
  download: `https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/${TAG}/world.zip`,
};
delete manifest.lastPlayed;
delete manifest.playtime;
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.copyFileSync(path.resolve('docs/RELEASE-NOTES-0.9.8.md'), path.join(OUT, 'RELEASE-NOTES.md'));

const zip = path.join(OUT, 'world.zip');
makeZip(zip, tmp);
fs.rmSync(tmp, { recursive: true, force: true });
const worldSha = sha(zip);
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${worldSha}  world.zip\n`);
const order = ['world.zip', 'world.json', 'module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip', 'RELEASE-NOTES.md'];
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), order.map(f => `${sha(path.join(OUT, f))}  ${f}`).join('\n') + '\n');
console.log(JSON.stringify({ version: VERSION, zip, mb: (fs.statSync(zip).size / 1048576).toFixed(1), worldSha }, null, 2));
