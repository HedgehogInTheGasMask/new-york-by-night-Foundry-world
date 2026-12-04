// Dump raw chat message documents and their keys for diagnosis.
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const dir = path.resolve(process.argv[2] || 'build/world-v37/data/messages');
const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
await db.open();
let n = 0;
for await (const [k, v] of db.iterator()) {
  const s = v.toString('utf8');
  const key = k.toString('utf8');
  if (!s || s === 'null') { console.log('EMPTY', key, JSON.stringify(s)); continue; }
  let d;
  try { d = JSON.parse(s); } catch { console.log('BADJSON', key); continue; }
  if (n < 2) console.log(JSON.stringify({ key, doc: d }, null, 2));
  n++;
}
console.log('total', n);
await db.close();
