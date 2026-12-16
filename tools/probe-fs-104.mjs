// List files/dirs on the live host via Foundry FilePicker and print module versions.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1400, height: 900 });
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
const users = await page.evaluate(() => [...document.querySelectorAll('select[name="userid"] option')].map(o => [o.value, o.textContent]));
const target = users.find(u => /Ejatina/i.test(u[1]));
await page.evaluate((v) => { const sel = document.querySelector('select[name="userid"]'); sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }, target[0]);
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 3000));

const info = await page.evaluate(() => ({
  modules: [...game.modules].map(m => [m.id, m.version, m.active]).sort(),
  systems: [...(game.systems || [])].map(s => [s.id, s.version]),
  packs: [...game.packs].map(p => [p.collection, p.metadata.packageName, p.metadata.type, p.size]),
}));
fs.writeFileSync('work/fs-probe-info.json', JSON.stringify(info, null, 1));
console.log('MODULES', JSON.stringify(info.modules));

async function browse(path) {
  return await page.evaluate(async (p) => {
    const r = await FilePicker.browse('data', p);
    return { dirs: r.dirs, files: r.files };
  }, path);
}
const out = {};
async function walk(root, rel = '') {
  const full = rel ? `${root}/${rel}` : root;
  const r = await browse(full);
  out[full] = { dirs: r.dirs, files: r.files };
  for (const d of r.dirs) {
    const rr = await browse(d);
    const rem = d.slice(root.length + 1);
    out[d] = { dirs: rr.dirs, files: rr.files };
    for (const dd of rr.dirs) await walk(root, dd.slice(root.length + 1));
  }
}
for (const root of ['', 'worlds/goldwater-cuckold', 'modules/goldwater-assets', 'modules/goldwater-scenes', 'modules/nyc-2001-streets-v2']) {
  try {
    if (root === '') { out[''] = await browse(''); continue; }
    const r = await browse(root);
    if (!r) continue;
    out[root] = r;
    for (const d of r.dirs) { const rr = await browse(d); out[d] = rr; for (const dd of rr.dirs) { const r3 = await browse(dd); out[dd] = r3; } }
  } catch (e) { console.log('ERR', root, String(e.message || e).slice(0, 200)); }
}
fs.writeFileSync('work/fs-probe.json', JSON.stringify(out, null, 1));
let total = 0;
for (const [d, v] of Object.entries(out)) { total += v.files.length; console.log(d, 'dirs', v.dirs.map(x => x.split('/').pop()).join(','), 'files', v.files.length); }
console.log('TOTAL FILES', total);
await browser.close();
