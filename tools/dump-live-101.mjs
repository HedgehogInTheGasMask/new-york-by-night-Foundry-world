// Read-only dump of the live Foundry world + Дисциплины compendium (for 1.0.1).
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const WORLD = 'C:/Users/user1/AppData/Local/FoundryVTT/Data/worlds/goldwater-cuckold';
const PACK = 'C:/Users/user1/AppData/Local/FoundryVTT/Data/worlds/goldwater-cuckold/packs/discipliny';
const OUT = 'work/live2';
fs.mkdirSync(OUT, { recursive: true });

async function rows(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  const out = [];
  for await (const [k, v] of db.iterator()) out.push([k, v]);
  await db.close();
  return out;
}

for (const coll of ['actors', 'folders', 'scenes', 'items', 'journal', 'users', 'playlists']) {
  const dir = path.join(WORLD, 'data', coll);
  if (!fs.existsSync(dir)) continue;
  const all = await rows(dir);
  const top = [];
  const embedded = [];
  for (const [k, v] of all) {
    if (/^![a-z]+![^.]+$/.test(k)) top.push(JSON.parse(v));
    else embedded.push([k, JSON.parse(v)]);
  }
  fs.writeFileSync(path.join(OUT, `${coll}.json`), JSON.stringify(top));
  if (embedded.length) fs.writeFileSync(path.join(OUT, `${coll}-embedded.json`), JSON.stringify(embedded));
  console.log(coll, 'docs', top.length, 'embedded', embedded.length);
}

if (fs.existsSync(PACK)) {
  const pack = (await rows(PACK)).filter(([k]) => k.startsWith('!items!')).map(([, v]) => JSON.parse(v));
  fs.writeFileSync(path.join(OUT, 'pack-discipliny.json'), JSON.stringify(pack));
  console.log('pack items', pack.length);
} else console.log('pack missing', PACK);
