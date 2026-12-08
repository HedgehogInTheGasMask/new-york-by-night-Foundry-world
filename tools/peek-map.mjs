// Read-only: list scenes and their background images from a Foundry data folder.
import { ClassicLevel } from 'classic-level';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/peek-map.mjs <dataPath>');
const db = new ClassicLevel(dir, { readOnly: true, keyEncoding: 'utf8', valueEncoding: 'json' });
await db.open().catch(async e => { if (String(e).includes('already open')) return; throw e; });
let n = 0;
for await (const [key, value] of db.iterator()) {
  n++;
  const src = value?.background?.src || '';
  console.log(key, '|', value?.name, '|', value?.width + 'x' + value?.height, '|', src);
}
console.log('total', n);
await db.close();
