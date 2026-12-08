// Turn the Pollinations 512px sketches into book-style 1024px portraits and 512px round tokens.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('./node_modules/sharp');

const SLUGS = [
  'businessman-m1', 'businessman-m2', 'businesswoman-f1', 'businesswoman-f2',
  'passerby-m1', 'passerby-m2', 'passerby-f1', 'passerby-f2',
  'prostitute-f1', 'prostitute-f2', 'dealer-m1', 'dealer-m2',
  'cop-m1', 'cop-m2', 'homeless-m1', 'homeless-m2',
  'student-f1', 'nurse-f1', 'bartender-m1', 'guard-m1', 'biker-m1', 'oldwoman-f1',
  'bogatyr',
];

const SRC = path.resolve('work/poll');
const OUT = path.resolve('work/final-portraits');
const OUT_T = path.resolve('work/final-portrait-tokens');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(OUT_T, { recursive: true });

const SIZE = 1024;
const noise = Buffer.alloc(SIZE * SIZE * 4);
let seed = 1337;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
for (let i = 0; i < SIZE * SIZE; i++) {
  const v = 90 + Math.floor(rnd() * 76);
  noise[i * 4] = v; noise[i * 4 + 1] = v; noise[i * 4 + 2] = v; noise[i * 4 + 3] = 26;
}
const noisePng = await sharp(noise, { raw: { width: SIZE, height: SIZE, channels: 4 } }).png().toBuffer();
const vignette = Buffer.from(`<svg width="${SIZE}" height="${SIZE}">
  <defs><radialGradient id="v" cx="50%" cy="46%" r="72%">
    <stop offset="0.45" stop-color="#000" stop-opacity="0"/>
    <stop offset="0.78" stop-color="#000" stop-opacity="0.18"/>
    <stop offset="1" stop-color="#000" stop-opacity="0.46"/>
  </radialGradient></defs>
  <rect width="100%" height="100%" fill="url(#v)"/>
</svg>`);
const mask = Buffer.from(`<svg width="512" height="512"><circle cx="256" cy="256" r="247" fill="#fff"/></svg>`);
const ring = Buffer.from(`<svg width="512" height="512">
  <circle cx="256" cy="256" r="244" fill="none" stroke="#191410" stroke-width="12"/>
  <circle cx="256" cy="256" r="236" fill="none" stroke="#8d7652" stroke-width="2" opacity="0.75"/>
  <circle cx="256" cy="256" r="251" fill="none" stroke="#000" stroke-width="2" opacity="0.55"/>
</svg>`);

let done = 0;
for (const slug of SLUGS) {
  const src = path.join(SRC, slug + '.jpg');
  if (!fs.existsSync(src) || fs.statSync(src).size < 12000) {
    console.log('skip', slug);
    continue;
  }
  const portrait = await sharp(src)
    .extract({ left: 0, top: 0, width: 512, height: 472 })
    .resize(SIZE, SIZE, { fit: 'cover' })
    .grayscale()
    .modulate({ brightness: 1.03 })
    .composite([{ input: noisePng, blend: 'soft-light' }, { input: vignette }])
    .jpeg({ quality: 90, chromaSubsampling: '4:4:4' })
    .toBuffer();
  fs.writeFileSync(path.join(OUT, slug + '.jpg'), portrait);

  const token = await sharp(portrait)
    .resize(480, 480)
    .extend({ top: 16, bottom: 16, left: 16, right: 16, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }, { input: ring }])
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
  fs.writeFileSync(path.join(OUT_T, slug + '.webp'), token);
  done++;
  console.log('done', slug);
}
console.log('processed', done, 'of', SLUGS.length);
