// Contact sheets: for every actor whose portrait is square, place the square
// portrait next to the round portrait-token candidate so the pairing can be
// checked by eye. Page N covers 10 pairs.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'file:///C:/Users/user1/.bun/install/cache/sharp@0.35.5@@@1/dist/index.cjs';

const ROOT = path.resolve(import.meta.dir, '..');
const ASSETS = path.join(ROOT, 'build/goldwater-assets');
const OUT = path.join(ROOT, 'audit/v32-sheets');
fs.mkdirSync(OUT, { recursive: true });

const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit/v32-plan.json'), 'utf8'));
const images = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit/v32-images.json'), 'utf8'));
const abs = (rel) => path.join(ASSETS, rel);

const kindOf = (rel) => {
  const m = images[rel];
  if (!m || m.error) return 'UNKNOWN';
  return m.transparentCorners >= 3 ? 'ROUND' : 'SQUARE';
};

// Manual candidate hints for the actors whose round file does not share their stem.
const HINTS = {
  'Элизабет Хорсманден «Марлена»': ['assets/worldofdarkness/goldwater-cuckold/eliz_token.png'],
  'Эшлинг Стёрбридж': ['assets/worldofdarkness/goldwater-cuckold/AISLING STURBRIDGE, HIGH REGENT OF CHANTRY OF THE FIVE BOROUGHS_token.png'],
  'Гебель Фон Штирлиц': ['assets/_unsorted/images/token_1 (3).png', 'assets/_unsorted/images/token_2 (3).png'],
  'Билли О\'Кэннон': ['assets/worldofdarkness/goldwater-cuckold/billytoken.png'],
  'Бэн 10': ['assets/_unsorted/images/token_1 (4).png', 'assets/_unsorted/images/token_2 (3).png'],
  'Кривозубич': ['assets/worldofdarkness/goldwater-cuckold/cb556494-4b49-478f-985d-c96f808eca25.png'],
  'Шон Даллес': ['assets/_unsorted/images/token_1 (2).png', 'assets/_unsorted/images/token_1 (4).png'],
};

const items = [];
for (const r of plan.rows) {
  if (!r.wrongSquareVariant) continue;
  let cands = r.roundCandidates.filter(c => kindOf(c) === 'ROUND');
  if (!cands.length && HINTS[r.actor]) cands = HINTS[r.actor].filter(c => images[c]);
  items.push({ actor: r.actor, folder: r.folder, img: r.imgFile, cands, variants: r.variantCount });
}

const CELL = 190;
const PAD = 10;
const LABEL = 22;
const COLS = 2;
const ROWS = 5;

const thumb = async (file) => sharp(abs(file))
  .resize(CELL, CELL, { fit: 'contain', background: { r: 240, g: 240, b: 240, alpha: 1 } })
  .png().toBuffer();

const label = (text, width) => sharp(Buffer.from(
  `<svg width="${width}" height="${LABEL}" xmlns="http://www.w3.org/2000/svg">
     <rect width="100%" height="100%" fill="#111"/>
     <text x="6" y="16" font-family="Segoe UI, Arial" font-size="13" fill="#fff">${text
       .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</text>
   </svg>`)).png().toBuffer();

let sheet = 0;
for (let i = 0; i < items.length; i += ROWS) {
  const page = items.slice(i, i + ROWS);
  sheet++;
  const width = COLS * (CELL * 2 + PAD) + PAD;
  const height = page.length * (CELL + LABEL + PAD) + PAD;
  const composites = [];
  for (let r = 0; r < page.length; r++) {
    const it = page[r];
    const n = i + r + 1;
    const y = PAD + r * (CELL + LABEL + PAD);
    composites.push({ input: await label(`${n}. ${it.actor} [v${it.variants}]`, width - PAD * 2), left: PAD, top: y });
    if (it.img) composites.push({ input: await thumb(it.img), left: PAD, top: y + LABEL });
    else composites.push({ input: await label('NO PORTRAIT', CELL), left: PAD, top: y + LABEL + 80 });
    const c0 = it.cands[0];
    if (c0) composites.push({ input: await thumb(c0), left: PAD + CELL + 8, top: y + LABEL });
    else composites.push({ input: await label('NO ROUND FILE', CELL), left: PAD + CELL + 8, top: y + LABEL + 80 });
    // up to two extra candidates in the second column
    for (let k = 1; k < Math.min(3, it.cands.length); k++) {
      composites.push({ input: await thumb(it.cands[k]), left: PAD + (CELL * 2 + PAD + 8) + (k - 1) * (CELL + 8), top: y + LABEL });
    }
  }
  const file = path.join(OUT, `sheet-${String(sheet).padStart(2, '0')}.png`);
  await sharp({ create: { width, height, channels: 3, background: { r: 30, g: 30, b: 30 } } })
    .composite(composites).png().toFile(file);
  console.log('sheet', sheet, '->', path.relative(ROOT, file), `(items ${i + 1}-${i + page.length})`);
}

fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(items, null, 2));
console.log('total pairs', items.length);
for (let i = 0; i < items.length; i++) {
  const it = items[i];
  console.log(`${i + 1}. ${it.actor} | ${it.img ?? '-'} -> ${it.cands[0] ?? 'NO ROUND'}${it.cands.length > 2 ? ' (+extra)' : ''}`);
}
