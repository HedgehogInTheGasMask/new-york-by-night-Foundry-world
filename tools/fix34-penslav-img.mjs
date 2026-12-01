// The live world keeps Пенислав's portrait inside the goldwater-assets module. The release
// ships the same bytes inside the world instead (module stays 1.0.0), so repoint the actor.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'build/world-v3/data/actors');
const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
await db.open();
try {
  const key = '!actors!e6UZB7JBne9fncoQ';
  const doc = JSON.parse((await db.get(key)).toString('utf8'));
  const before = doc.img;
  doc.img = 'worlds/goldwater-cuckold/assets/portraits/Пенислав Дристаярович портрет.PNG';
  await db.put(key, Buffer.from(JSON.stringify(doc)));
  console.log({ before, after: doc.img });
} finally { await db.close(); }
