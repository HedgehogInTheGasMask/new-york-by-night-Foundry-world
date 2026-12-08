// Point the two global-map scenes in build/world-v40 at the ASCII map shipped in the 1.0.0 assets module.
import path from 'node:path';
import { createRequire } from 'node:module';
const { ClassicLevel } = createRequire(import.meta.url)('./node_modules/classic-level');

const SRC = 'modules/goldwater-assets/assets/_unsorted/images/new-york/new-york-purple.webp';
const dir = path.resolve('build/world-v40/data/scenes');
const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
await db.open();
let changed = 0;
for await (const [key, raw] of db.iterator()) {
  if (!key.startsWith('!scenes!') || key.includes('.lights') || key.includes('.sounds') || key.includes('.tiles') || key.includes('.drawings') || key.includes('.tokens') || key.includes('.notes') || key.includes('.regions') || key.includes('.walls') || key.includes('.templates')) continue;
  const scene = JSON.parse(raw);
  const src = scene.background?.src || '';
  if (src.includes('new-york/') && /карта/.test(decodeURIComponent(src))) {
    scene.background.src = SRC;
    await db.put(key, JSON.stringify(scene));
    console.log('patched', scene.name, '->', SRC);
    changed++;
  }
}
await db.close();
console.log('changed', changed);
