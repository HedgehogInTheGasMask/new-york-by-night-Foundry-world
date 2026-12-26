// Stop the active world on the remote Foundry host: join as the GM user and use "Return to Setup".
// Usage: node tools/stop-active-world.mjs --gm "<GM name>"
import puppeteer from 'puppeteer-core';
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => { if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : '1']); return a; }, []));
const HOST = 'http://132.243.125.175:30000';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const status = async () => (await fetch(HOST + '/api/status')).json();
let st = await status();
console.log('start status', JSON.stringify(st));
if (!st.active) { console.log('no active world'); process.exit(0); }
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 300000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1400, height: 900 });
await page.goto(HOST + '/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
const users = await page.evaluate(() => [...document.querySelectorAll('select[name="userid"] option')].map(o => [o.value, o.textContent]));
const gmRe = new RegExp(args.gm || 'Ejatina', 'i');
const gm = args.gm === 'any' ? users.find(u => u[0]) : users.find(u => gmRe.test(u[1]));
console.log('picked', gm && gm[1]);
if (gm) {
  await page.evaluate((v) => { const sel = document.querySelector('select[name="userid"]'); sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }, gm[0]);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
  await page.waitForFunction('window.game?.ready === true', { timeout: 300000 }); await sleep(2500);
  await page.keyboard.press('Escape'); await sleep(1200);
  const clicked = await page.evaluate(() => {
    const els = [...document.querySelectorAll('button,a')].filter(b => /return to setup|вернуться к настройкам/i.test(b.innerText || ''));
    if (els.length) { els[els.length - 1].click(); return els[els.length - 1].innerText.trim(); }
    return null;
  });
  console.log('clicked:', clicked);
  await sleep(6000);
}
await browser.close();
for (let i = 0; i < 24; i++) { st = await status(); if (!st.active) break; await sleep(2500); }
console.log('after stop status', JSON.stringify(st));
process.exit(st.active ? 2 : 0);
