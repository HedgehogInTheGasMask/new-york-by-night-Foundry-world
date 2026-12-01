import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(ROOT, 'build/world-v3/world.json');
const world = JSON.parse(fs.readFileSync(file, 'utf8'));
const before = world.version;
world.version = '3.4.0';
fs.writeFileSync(file, JSON.stringify(world, null, 2) + '\n');
console.log({ before, after: world.version, actors: 'see verify' });
