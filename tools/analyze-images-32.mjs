// Classify character images: square portrait (opaque rectangle) vs round
// portrait-token (transparent corners / circular mask). Covers every image the
// world references plus the directories holding portrait/token art.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'file:///C:/Users/user1/.bun/install/cache/sharp@0.35.5@@@1/dist/index.cjs';

const ROOT = path.resolve(import.meta.dir, '..');
const ASSETS = path.join(ROOT, 'build/goldwater-assets');
const inventory = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit/v32-inventory.json'), 'utf8'));

const toAssetRel = (src) => {
  if (typeof src !== 'string' || !src) return null;
  const m = /^(?:worlds\/goldwater-cuckold\/|modules\/goldwater-assets\/)?(.*)$/.exec(src);
  return m ? m[1] : null;
};

const wanted = new Set();
const add = (src) => {
  const rel = toAssetRel(src);
  if (!rel) return;
  const abs = path.join(ASSETS, decodeURIComponent(rel));
  if (fs.existsSync(abs) && !fs.statSync(abs).isDirectory()) wanted.add(rel.replace(/\\/g, '/'));
};

for (const a of inventory.actors) {
  add(a.img);
  add(a.main);
  for (const v of a.variants) add(v.imgSrc);
}

// every image in the portrait / token directories
const walk = (dir, out = []) => {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(png|jpe?g|webp|gif)$/i.test(e.name)) out.push(p);
  }
  return out;
};
for (const d of [
  'assets/worldofdarkness/goldwater-cuckold',
  'assets/worldofdarkness/goldwater-cuckold/new-york/Портреты-и-токены',
  'assets/worldofdarkness/goldwater-cuckold/tokens-new-york',
  'assets/worldofdarkness/goldwater-cuckold/tokens-new-york/vtm_ny2000/01_main',
  'assets/_unsorted/images',
]) {
  for (const f of walk(path.join(ASSETS, d))) {
    wanted.add(path.relative(ASSETS, f).replace(/\\/g, '/'));
  }
}

const classify = async (file) => {
  try {
    const img = sharp(file);
    const meta = await img.metadata();
    const w = meta.width, h = meta.height;
    const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const at = (x, y) => data[(y * info.width + x) * 4 + 3];
    const inset = Math.max(2, Math.round(Math.min(w, h) * 0.02));
    const corners = [at(inset, inset), at(w - 1 - inset, inset), at(inset, h - 1 - inset), at(w - 1 - inset, h - 1 - inset)];
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] === 0) clear++;
    return {
      w, h,
      corners,
      transparentCorners: corners.filter(a => a === 0).length,
      clearShare: +(clear / (data.length / 4)).toFixed(3),
      centerAlpha: at(Math.floor(w / 2), Math.floor(h / 2)),
    };
  } catch (err) {
    return { error: String(err) };
  }
};

const out = {};
for (const rel of [...wanted].sort()) {
  out[rel] = await classify(path.join(ASSETS, rel));
}
fs.writeFileSync(path.join(ROOT, 'audit/v32-images.json'), JSON.stringify(out, null, 2));
console.log('analysed', Object.keys(out).length, 'images');
