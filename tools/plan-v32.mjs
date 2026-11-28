// Build the 3.2.0 decision table: for every actor, what its portrait is
// (square/round), which variants it has, which variant 3.1.0 wrongly added
// (the square portrait), and which round portrait-token file actually belongs
// to it. Read-only; writes audit/v32-plan.json.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dir, '..');
const inventory = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit/v32-inventory.json'), 'utf8'));
const images = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit/v32-images.json'), 'utf8'));

const kindOf = (rel) => {
  if (!rel) return 'UNKNOWN';
  const m = images[rel.replace(/\\/g, '/')];
  if (!m || m.error) return 'UNKNOWN';
  if (m.transparentCorners >= 3) return 'ROUND';
  if (m.transparentCorners === 0) return 'SQUARE';
  return 'MIXED';
};

// index images by normalised stem (strip _token / " токен" / extension)
const norm = (s) => s.toLowerCase().replace(/[«»"'’“”]/g, '').replace(/\s+/g, ' ').trim();
const stemOf = (rel) => {
  const base = path.basename(rel);
  const noExt = base.replace(/\.(png|jpe?g|webp|gif)$/i, '');
  return norm(noExt.replace(/[ _-]?токен$/i, '').replace(/_token$/i, '').replace(/_Token$/, ''));
};
const byStem = new Map();
for (const rel of Object.keys(images)) {
  const s = stemOf(rel);
  if (!byStem.has(s)) byStem.set(s, []);
  byStem.get(s).push(rel);
}

const rows = [];
for (const a of inventory.actors) {
  const imgFile = a.imgFile;
  const imgKind = imgFile ? kindOf(imgFile) : 'NONE';
  const variants = a.variants;
  const addedIn31 = variants.filter(v => v.imgSrc === a.img);
  const stem = imgFile ? stemOf(imgFile) : norm(a.name);
  const candidates = (byStem.get(stem) ?? []).filter(r => r !== imgFile);
  const roundCandidates = candidates.filter(r => kindOf(r) === 'ROUND');
  const mainFile = a.main ? a.main.replace(/^(?:worlds\/goldwater-cuckold\/|modules\/goldwater-assets\/)/, '') : null;

  rows.push({
    actor: a.name,
    id: a.id,
    folder: a.folder,
    img: a.img,
    imgFile,
    imgKind,
    main: a.main,
    mainRound: mainFile ? kindOf(mainFile) : null,
    variantCount: variants.length,
    variantKinds: variants.map(v => ({
      src: v.imgSrc,
      kind: v.imgSrc === a.img ? imgKind : (v.imgSrc.includes('goldwater-cuckold/')
        ? kindOf(v.imgSrc.slice(v.imgSrc.indexOf('goldwater-cuckold/') + 'goldwater-cuckold/'.length))
        : 'OTHER'),
      isImg: v.imgSrc === a.img,
    })),
    wrongSquareVariant: addedIn31.length > 0 && imgKind === 'SQUARE',
    roundCandidates,
    needsRound: imgKind !== 'ROUND',
  });
}

const stats = {
  actors: rows.length,
  withVariants: rows.filter(r => r.variantCount).length,
  imgRound: rows.filter(r => r.imgKind === 'ROUND').length,
  imgSquare: rows.filter(r => r.imgKind === 'SQUARE').length,
  imgNone: rows.filter(r => r.imgKind === 'NONE' || r.imgKind === 'UNKNOWN').length,
  wrongSquareVariant: rows.filter(r => r.wrongSquareVariant).length,
  squareWithRoundCandidate: rows.filter(r => r.wrongSquareVariant && r.roundCandidates.length).length,
  squareWithoutRoundCandidate: rows.filter(r => r.wrongSquareVariant && !r.roundCandidates.length).length,
};
fs.writeFileSync(path.join(ROOT, 'audit/v32-plan.json'), JSON.stringify({ stats, rows }, null, 2));
console.log(JSON.stringify(stats, null, 2));
console.log('\n=== WRONG SQUARE VARIANTS ===');
for (const r of rows.filter(x => x.wrongSquareVariant)) {
  console.log([r.actor.padEnd(38), (r.folder ?? '-').padEnd(24), `v=${r.variantCount}`,
    r.roundCandidates.length ? 'ROUND: ' + r.roundCandidates.join(' ; ') : 'NO ROUND FILE'].join(' | '));
}
console.log('\n=== IMG NOT ROUND (no variant added in 3.1.0) ===');
for (const r of rows.filter(x => !x.wrongSquareVariant && x.imgKind !== 'ROUND')) {
  console.log([r.actor.padEnd(38), (r.folder ?? '-').padEnd(24), `v=${r.variantCount}`, r.imgKind,
    r.imgFile ?? '-'].join(' | '));
}
