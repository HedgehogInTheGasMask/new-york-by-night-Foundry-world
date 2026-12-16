// Recursive host file listing via Foundry FilePicker (as GM Ejatina).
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
await new Promise(r => setTimeout(r, 2000));
const res = await page.evaluate(async (roots) => {
  const out = {};
  const seen = new Set();
  async function rec(dir) {
    if (seen.has(dir)) return;
    seen.add(dir);
    let r;
    try { r = await FilePicker.browse('data', dir); } catch (e) { out[dir] = { error: String(e.message || e) }; return; }
    out[dir] = { dirs: r.dirs, files: r.files };
    for (const d of r.dirs) await rec(d);
  }
  for (const root of roots) await rec(root);
  return out;
}, ['', 'worlds/goldwater-cuckold', 'modules/goldwater-assets', 'modules/nyc-2001-streets-v2', 'uploads', 'uploaded-chat-images', 'chicago', 'music']);
fs.writeFileSync('work/fs-probe-full.json', JSON.stringify(res, null, 1));
let n = 0; for (const v of Object.values(res)) n += (v.files || []).length;
console.log('DIRS', Object.keys(res).length, 'FILES', n);
await browser.close();
