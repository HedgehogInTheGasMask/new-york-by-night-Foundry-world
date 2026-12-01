// Package the finished build/world-v3 into dist/v3.4.0 and report exact hashes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { makeZip } from './zip.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const OLD_DIST = path.join(ROOT, 'dist/v3.3.0');
const VERSION = '3.4.0';
const OUT = path.join(ROOT, 'dist', `v${VERSION}`);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
if (desc.id !== 'goldwater-cuckold') throw new Error('unexpected world id');
if (desc.version !== VERSION) throw new Error(`world.json version is ${desc.version}, expected ${VERSION}`);

const releaseManifest = { ...desc };
delete releaseManifest.lastPlayed;
delete releaseManifest.playtime;
releaseManifest.type = 'world';
releaseManifest.manifest = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json';
releaseManifest.download = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.zip';

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(releaseManifest, null, 2) + '\n');
for (const f of ['module.json', 'fxmaster.json', 'fxmaster-5.0.1.zip']) fs.copyFileSync(path.join(OLD_DIST, f), path.join(OUT, f));

fs.rmSync(path.join(OUT, 'world.zip'), { force: true });
const zip = makeZip(path.join(OUT, 'world.zip'), BUILD);

const result = {
  version: VERSION,
  files: Object.fromEntries(fs.readdirSync(OUT).map(f => [f, { bytes: fs.statSync(path.join(OUT, f)).size, sha256: sha(fs.readFileSync(path.join(OUT, f))) }])),
  assetsZip: { bytes: fs.statSync(path.join(ROOT, 'dist/goldwater-assets.zip')).size, sha256: sha(fs.readFileSync(path.join(ROOT, 'dist/goldwater-assets.zip'))) },
  zip,
};
fs.writeFileSync(path.join(ROOT, 'audit/package-v34.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
