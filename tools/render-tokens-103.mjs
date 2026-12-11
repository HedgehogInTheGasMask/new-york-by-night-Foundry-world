// Render missing top-down tokens from the generator page, then build
// 1.0.1-style monochrome portraits and round portrait tokens for each new group.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import puppeteer from 'puppeteer-core';

const HTML = 'file:///C:/Users/user1/Desktop/ai%20slop/assets%20for%20vtm/tokens%20(1).html';
const OUT = path.resolve('build/goldwater-assets/assets/random-asspull');
for (const d of ['tokens', 'portraits', 'portraits-token']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
const groups = JSON.parse(fs.readFileSync('work/tokens3/groups.json', 'utf8'));
const need = [...new Set(groups.flatMap((g) => g.needRender))];
console.log('render', need.length, 'tokens');

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'] });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.error('PAGE', m.text().slice(0, 200)); });
await page.goto(HTML, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.VTMDefs && document.querySelectorAll("section.cat").length > 0', { timeout: 120000 });

const rendered = new Map();
for (let i = 0; i < need.length; i += 8) {
  const batch = need.slice(i, i + 8);
  const out = await page.evaluate((ids) => {
    const E = window.VTMEngine, Hm = window.VTMHuman, Cr = window.VTMCreatures;
    const defs = window.VTMDefs(E, Hm, Cr);
    const res = {};
    for (const id of ids) {
      const d = defs.find((x) => x.id === id);
      if (!d) { res[id] = null; continue; }
      const sc = new E.Scene(Object.assign({ seed: E.hashStr(d.id) }, d.scene || {}));
      d.build(sc);
      res[id] = E.render(sc, 1024, {}).toDataURL('image/png');
    }
    return res;
  }, batch);
  for (const [id, dataUrl] of Object.entries(out)) {
    if (!dataUrl) { console.error('missing def', id); continue; }
    rendered.set(id, Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
  console.log('rendered', Math.min(i + 8, need.length), '/', need.length);
}
await browser.close();

const vignette = (size) => Buffer.from(`<svg width="${size}" height="${size}"><defs><radialGradient id="v" cx="50%" cy="46%" r="62%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.88"/></radialGradient><radialGradient id="bg" cx="50%" cy="42%" r="75%"><stop offset="0%" stop-color="#2a252c"/><stop offset="70%" stop-color="#141116"/><stop offset="100%" stop-color="#07060a"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#bg)"/><rect width="100%" height="100%" fill="url(#v)"/></svg>`);
const grain = (size) => Buffer.from(`<svg width="${size}" height="${size}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)" opacity="0.16"/></svg>`);
const ring = (size) => {
  const c = size / 2, r = size * 0.468;
  return Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#0b090d" stroke-width="${size * 0.055}"/><circle cx="${c}" cy="${c}" r="${r - size * 0.034}" fill="none" stroke="#8d7040" stroke-width="${size * 0.008}" opacity="0.75"/><circle cx="${c}" cy="${c}" r="${r + size * 0.026}" fill="none" stroke="#000" stroke-width="${size * 0.012}" opacity="0.8"/></svg>`);
};
const circle = (size) => Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 2}" fill="#fff"/></svg>`);

let done = 0;
for (const g of groups) {
  const membersMissing = g.needRender.filter((id) => rendered.has(id));
  if (!membersMissing.length) continue;
  const primaryId = rendered.has(g.primary) ? g.primary : membersMissing[0];
  for (const id of membersMissing) {
    await sharp(rendered.get(id)).resize(512, 512, { fit: 'contain' })
      .webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(OUT, 'tokens', `${id}.webp`));
  }
  if (!g.existingActor) {
    const port = path.join(OUT, 'portraits', `${g.key}.jpg`);
    const round = path.join(OUT, 'portraits-token', `${g.key}.webp`);
    const fig = await sharp(rendered.get(primaryId)).resize(880, 880, { fit: 'contain' }).grayscale()
      .modulate({ brightness: 1.02 }).linear(1.08, -10).png().toBuffer();
    const base = await sharp(vignette(1024)).composite([{ input: fig, left: 72, top: 64 }]).grayscale().png().toBuffer();
    await sharp(base).composite([{ input: grain(1024), blend: 'soft-light' }, { input: vignette(1024), blend: 'multiply', opacity: 0.55 }])
      .jpeg({ quality: 84, mozjpeg: true }).toFile(port);
    const masked = await sharp(port).resize(512, 512).composite([{ input: circle(512), blend: 'dest-in' }]).png().toBuffer();
    await sharp(masked).composite([{ input: ring(512) }]).webp({ quality: 90, alphaQuality: 100 }).toFile(round);
    done++;
  }
}
console.log('tokens saved', need.length, 'portraits', done);
