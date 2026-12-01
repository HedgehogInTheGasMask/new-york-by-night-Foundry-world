// LevelDB keeps old SST files after many writes; Foundry only reads the CURRENT manifest, so the
// stale files are shipped dead weight. Compact every collection and report the real size.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(ROOT, 'build/world-v3/data');
const size = (p) => fs.readdirSync(p).reduce((s, f) => s + (fs.statSync(path.join(p, f)).isFile() ? fs.statSync(path.join(p, f)).size : 0), 0);

for (const name of fs.readdirSync(dataDir)) {
  const dir = path.join(dataDir, name);
  if (!fs.statSync(dir).isDirectory()) continue;
  const before = size(dir);
  const files = fs.readdirSync(dir).length;
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  await db.compactRange(Buffer.from(''), Buffer.from([0xff, 0xff, 0xff]));
  await db.close();
  // reopen once so LevelDB writes a fresh manifest and drops unreferenced files on open
  const db2 = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db2.open();
  await db2.close();
  const after = size(dir);
  console.log(`${name.padEnd(10)} ${(before / 1048576).toFixed(1).padStart(7)}M -> ${(after / 1048576).toFixed(1).padStart(7)}M  files ${files} -> ${fs.readdirSync(dir).length}`);
}
