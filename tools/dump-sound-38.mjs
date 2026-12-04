import path from 'node:path';
import { ClassicLevel } from 'classic-level';
const db = new ClassicLevel(path.resolve('build/world-v37/data/playlists'), { keyEncoding: 'buffer', valueEncoding: 'buffer' });
await db.open();
let n = 0;
for await (const [k, v] of db.iterator()) {
  const key = k.toString('utf8');
  if (!key.startsWith('!playlists.sounds!')) continue;
  console.log(key, JSON.stringify(JSON.parse(v.toString('utf8')), null, 2));
  if (++n >= 1) break;
}
await db.close();
