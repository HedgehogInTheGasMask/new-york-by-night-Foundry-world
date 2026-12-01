// Report per-collection document counts and value bytes in a world data folder.
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const dir = process.argv[2];
const names = ['actors', 'cards', 'combats', 'folders', 'items', 'journal', 'macros', 'messages', 'playlists', 'scenes', 'settings', 'tables', 'users'];
const root = path.join(dir, 'data');
let total = 0;
for (const n of names) {
  let bytes = 0, docs = 0, emb = 0;
  try {
    const db = new ClassicLevel(path.join(root, n), { keyEncoding: 'buffer', valueEncoding: 'buffer' });
    await db.open();
    try {
      for await (const [k, v] of db.iterator()) {
        bytes += v.length;
        const key = k.toString('utf8');
        if (/^![a-z]+![^.]+$/.test(key)) docs++; else emb++;
      }
    } finally { await db.close(); }
  } catch (e) { console.log(n, 'ERR', e.message); continue; }
  total += bytes;
  console.log(`${n.padEnd(10)} docs=${String(docs).padStart(5)} embedded=${String(emb).padStart(6)} bytes=${(bytes / 1048576).toFixed(1)}M`);
}
console.log('total values', (total / 1048576).toFixed(1), 'M');
