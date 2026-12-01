// Set the world version in build/world-v3/world.json.
// Usage: node tools/bump-version.mjs 3.5.0
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
  console.error('usage: node tools/bump-version.mjs X.Y.Z');
  process.exit(1);
}
const file = path.join(ROOT, 'build/world-v3/world.json');
const world = JSON.parse(fs.readFileSync(file, 'utf8'));
const before = world.version;
world.version = version;
fs.writeFileSync(file, JSON.stringify(world, null, 2) + '\n');
console.log({ before, after: version });
