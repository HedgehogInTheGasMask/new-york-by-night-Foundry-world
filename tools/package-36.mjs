import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const BUILD = path.resolve('build/world-v36');
const OUT = 'C:/Users/user1/Desktop/Goldwater cuckold 3.6.0';
const ZIP = path.join(OUT, 'world.zip');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// unpacked world: exactly what Foundry expects at the world folder level
for (const c of ['data', 'packs', 'assets']) fs.cpSync(path.join(BUILD, c), path.join(OUT, c), { recursive: true });
fs.copyFileSync(path.join(BUILD, 'world.json'), path.join(OUT, 'world.json'));

const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
const manifest = { ...desc, type: 'world',
  manifest: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json',
  download: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.zip' };
delete manifest.lastPlayed; delete manifest.playtime;
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(manifest, null, 2) + '\n');

const zip = makeZip(ZIP, BUILD);
const sha = crypto.createHash('sha256').update(fs.readFileSync(ZIP)).digest('hex');
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${sha}  world.zip\n`);
console.log(JSON.stringify({ OUT, ZIP, size: fs.statSync(ZIP).size, sha256: sha, zip }, null, 2));
