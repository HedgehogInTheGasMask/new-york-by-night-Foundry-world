import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
const users = await page.evaluate(() => [...document.querySelectorAll('select[name="userid"] option')].map(o => [o.value, o.textContent]));
const target = users.find(u => /Ejatina/i.test(u[1]));
await page.evaluate((v) => { const sel = document.querySelector('select[name="userid"]'); sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }, target[0]);
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 3000));
const out = await page.evaluate(async () => {
  const res = {};
  for (const p of game.packs) {
    if (!(p.metadata.packageType === 'world' || p.metadata.packageName === 'goldwater-cuckold')) continue;
    const tag = p.collection.replace(/[^a-z0-9_-]/gi, '_');
    let folders = [];
    try {
      const f = p.folders;
      if (f) folders = (f.contents || [...f]).map(d => JSON.parse(JSON.stringify(d._source ?? d.toObject())));
    } catch (e) { folders = ['ERR ' + e.message]; }
    try {
      if (!folders.length) {
        const all = await p.getDocuments({ _id: '__none__' }).catch(() => []);
      }
    } catch {}
    res[tag] = folders;
  }
  return JSON.stringify(res);
});
const parsed = JSON.parse(out);
for (const [k, v] of Object.entries(parsed)) {
  fs.writeFileSync(`work/live-104/pack-${k}-folders.json`, JSON.stringify(v));
  console.log(k, 'folders', v.length);
}
await browser.close();
