// Build 1.0.1-style portraits and round portrait tokens from top-down token art.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import puppeteer from 'puppeteer-core';

const OUT = path.resolve('build/goldwater-assets/assets/random-asspull');
const groups = JSON.parse(fs.readFileSync('work/tokens3/groups.json', 'utf8'));
const need = groups.filter((g) => !g.existingActor);

// source: rendered file in module, else existing world asset
function srcFor(g) {
  const p = path.join(OUT, 'tokens', `${g.primary}.webp`);
  if (fs.existsSync(p)) return { file: p };
  const f = Object.entries(g.files).find(([, v]) => v);
  if (!f) return null;
  return { file: path.resolve('build/world-v103', f[1].replace('worlds/goldwater-cuckold/','')) };
}

const bg = (size) => Buffer.from(`<svg width="${size}" height="${size}"><defs><radialGradient id="g" cx="50%" cy="40%" r="72%"><stop offset="0%" stop-color="#4c454f"/><stop offset="62%" stop-color="#28232b"/><stop offset="100%" stop-color="#0d0b10"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
const edge = (size) => Buffer.from(`<svg width="${size}" height="${size}"><defs><radialGradient id="v" cx="50%" cy="45%" r="61%"><stop offset="58%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.9"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>`);
const grain = (size) => Buffer.from(`<svg width="${size}" height="${size}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)" opacity="0.13"/></svg>`);
const ringSvg = (size) => {
  const c = size / 2, r = size * 0.468;
  return Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#0b090d" stroke-width="${size * 0.055}"/><circle cx="${c}" cy="${c}" r="${r - size * 0.034}" fill="none" stroke="#8d7040" stroke-width="${size * 0.008}" opacity="0.75"/><circle cx="${c}" cy="${c}" r="${r + size * 0.026}" fill="none" stroke="#000" stroke-width="${size * 0.012}" opacity="0.8"/></svg>`);
};
const circle = (size) => Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 2}" fill="#fff"/></svg>`);

let n = 0;
for (const g of need) {
  const src = srcFor(g);
  if (!src) { console.error('no source', g.key); continue; }
  const fig = await sharp(src.file).resize(900, 900, { fit: 'contain' }).grayscale()
    .linear(1.5, 24).modulate({ brightness: 1.08 }).png().toBuffer();
  const base = await sharp(bg(1024)).composite([{ input: fig, left: 62, top: 58 }]).png().toBuffer();
  await sharp(base).composite([{ input: edge(1024) }, { input: grain(1024), blend: 'soft-light' }])
    .jpeg({ quality: 85, mozjpeg: true }).toFile(path.join(OUT, 'portraits', `${g.key}.jpg`));
  const masked = await sharp(path.join(OUT, 'portraits', `${g.key}.jpg`)).resize(512, 512)
    .composite([{ input: circle(512), blend: 'dest-in' }]).png().toBuffer();
  await sharp(masked).composite([{ input: ringSvg(512) }]).webp({ quality: 90, alphaQuality: 100 })
    .toFile(path.join(OUT, 'portraits-token', `${g.key}.webp`));
  n++;
}
console.log('portraits', n);
