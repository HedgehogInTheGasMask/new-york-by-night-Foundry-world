// Switch the remote Foundry host to another world: stop the active world (Return to Setup), then launch the target world from the setup page.
// Usage: node tools/launch-world.mjs --world <worldId> [--stop-gm "<GM name>"]
import puppeteer from 'puppeteer-core';
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => { if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : '1']); return a; }, []));
const HOST = 'http://132.243.125.175:30000';
const WORLD = args.world || 'chicago-goy';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const status = async () => (await fetch(HOST + '/api/status')).json();

let st = await status();
console.log('start status', JSON.stringify(st));

if (st.active) {
  // join as GM, then use the in-game "Return to Setup"
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 300000, args: ['--no-sandbox'] });
  const page = await browser.newPage(); await page.setViewport({ width: 1400, height: 900 });
  await page.goto(HOST + '/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
  const active = await page.evaluate(() => document.querySelector('.world-title h1')?.textContent?.trim() || document.querySelector('#join-game .world-title')?.textContent?.trim() || document.title);
  console.log('join title', active);
  const users = await page.evaluate(() => [...document.querySelectorAll('select[name="userid"] option')].map(o => [o.value, o.textContent]));
  const gmRe = new RegExp(args['stop-gm'] || 'Ejatina', 'i');
  const gm = args['stop-gm'] === 'any' ? users.find(u => u[0]) : users.find(u => gmRe.test(u[1]));
  console.log('users', JSON.stringify(users), 'picked', gm && gm[1]);
  if (gm) {
    await page.evaluate((v) => { const sel = document.querySelector('select[name="userid"]'); sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }, gm[0]);
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
    await page.waitForFunction('window.game?.ready === true', { timeout: 300000 }); await sleep(2500);
    const info = await page.evaluate(() => ({
      shutDown: typeof game.shutDown,
      buttons: [...document.querySelectorAll('button,a')].map(b => b.innerText.trim()).filter(t => /setup|настрой/i.test(t)).slice(0, 12),
    }));
    console.log('game info', JSON.stringify(info));
    // open the Escape / game menu to find Return to Setup
    await page.keyboard.press('Escape'); await sleep(1200);
    const clicked = await page.evaluate(() => {
      const els = [...document.querySelectorAll('button,a')].filter(b => /return to setup|вернуться к настройкам/i.test(b.innerText || ''));
      if (els.length) { els[els.length - 1].click(); return els[els.length - 1].innerText.trim(); }
      return null;
    });
    console.log('clicked setup button:', clicked);
    if (!clicked) {
      const sd = await page.evaluate(async () => { try { if (typeof game.shutDown === 'function') { game.shutDown(); return 'game.shutDown() called'; } return 'no shutDown'; } catch (e) { return 'err ' + e.message; } });
      console.log('fallback', sd);
    }
    await sleep(6000);
  }
  await browser.close();
  for (let i = 0; i < 24; i++) { st = await status(); if (!st.active) break; await sleep(2500); }
  console.log('after stop status', JSON.stringify(st));
}

if (st.active) { console.log('STILL ACTIVE — cannot launch'); process.exit(2); }

// launch the target world from setup
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 300000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1400, height: 900 });
await page.goto(HOST + '/setup', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4000);
const info = await page.evaluate((wid) => {
  const card = document.querySelector(`li[data-package-id="${wid}"]`);
  return { hasCard: !!card, hasLaunch: !!card?.querySelector('[data-action="worldLaunch"]'), url: location.href };
}, WORLD);
console.log('setup', JSON.stringify(info));
if (!info.hasLaunch) { await browser.close(); process.exit(3); }
await page.evaluate((wid) => document.querySelector(`li[data-package-id="${wid}"] [data-action="worldLaunch"]`).click(), WORLD);
for (let i = 0; i < 24; i++) { await sleep(2500); st = await status(); if (st.active) break; }
console.log('after launch status', JSON.stringify(st), 'page', await page.evaluate(() => location.href));
await browser.close();
process.exit(st.active ? 0 : 4);
