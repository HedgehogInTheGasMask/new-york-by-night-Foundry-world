// Compact every LevelDB collection of build/world-v38 so deleted records do not ship as dead SST files.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const dataDir = path.resolve('build/world-v38/data');
const size = (p) => fs.readdirSync(p).reduce((s, f) => s + (fs.statSync(path.join(p, f)).isFile() ? fs.statSync(path.join(p, f)).size : 0), 0);
for (const name of fs.readdirSync(dataDir)) {
  const dir = path.join(dataDir, name);
  if (!fs.statSync(dir).isDirectory()) continue;
  const before = size(dir);
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  await db.compactRange(Buffer.from(''), Buffer.from([0xff, 0xff, 0xff]));
  await db.close();
  const db2 = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db2.open();
  await db2.close();
  console.log(`${name.padEnd(10)} ${(before / 1048576).toFixed(1).padStart(7)}M -> ${(size(dir) / 1048576).toFixed(1).padStart(7)}M`);
}
