// Token Variant Art search paths for 3.4.0: keep only folders that ship with the world.
// The live world had extra paths (a local C:\ folder, the caeora module, the world token
// folders). Those made the name search return the same files that are already stored as
// token variants, which the HUD shows as duplicate tiles.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'build/world-v3/data/settings');
const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
await db.open();
try {
  for await (const [k, v] of db.iterator()) {
    const doc = JSON.parse(v.toString('utf8'));
    if (doc.key !== 'token-variants.settings') continue;
    const s = JSON.parse(doc.value);
    const drop = (t) => /01_main|v33\/brute|caeora/i.test(t) || /^[A-Za-z]:[\\/]/.test(t);
    const before = (s.searchPaths ?? []).map(p => p.text);
    s.searchPaths = (s.searchPaths ?? []).filter(p => !drop(p.text));
    doc.value = JSON.stringify(s);
    await db.put(k, Buffer.from(JSON.stringify(doc)));
    console.log('before:', before);
    console.log('after :', s.searchPaths.map(p => p.text));
  }
} finally { await db.close(); }
