// Package build/world-v38 into dist/v3.8.0 with the release manifest and checksums.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const BUILD = path.resolve('build/world-v38');
const DIST = path.resolve('dist');
const OUT = path.join(DIST, 'v3.8.0');
const VERSION = '3.8.0';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
if (desc.id !== 'goldwater-cuckold') throw new Error('unexpected world id: ' + desc.id);
if (desc.version !== VERSION) throw new Error('world.json version is ' + desc.version);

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

const zipInfo = makeZip(path.join(OUT, 'world.zip'), BUILD);
for (const f of ['module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip']) {
  fs.copyFileSync(path.join(DIST, f), path.join(OUT, f));
}
fs.copyFileSync(path.resolve('docs/RELEASE-NOTES-3.8.0.md'), path.join(OUT, 'RELEASE-NOTES.md'));

const worldSha = sha(path.join(OUT, 'world.zip'));
const mb = (f) => (fs.statSync(path.join(OUT, f)).size / 1048576).toFixed(1);
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${worldSha}  world.zip\n`);

const order = ['world.zip', 'world.json', 'module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip', 'RELEASE-NOTES.md'];
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), order.map((f) => `${sha(path.join(OUT, f))}  ${f}`).join('\n') + '\n');

const files = fs.readdirSync(OUT).sort().map((f) => ({ f, bytes: fs.statSync(path.join(OUT, f)).size, sha256: sha(path.join(OUT, f)) }));
const result = { version: VERSION, out: OUT, zipInfo, worldSha, files };
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/package-38.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify({ version: VERSION, zipInfo, worldSha, mb: Object.fromEntries(order.map((f) => [f, mb(f)])) }, null, 2));
