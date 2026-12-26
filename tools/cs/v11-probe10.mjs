import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
async function login(p, userId) {
  await p.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
  await sleep(4500);
  const needJoin = await p.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
  if (needJoin) {
    await p.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, userId);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
  }
  await p.waitForFunction('window.game?.ready === true', { timeout: 240000 });
  await sleep(1800);
}
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
await login(page, GM);
const qa = await page.evaluate(async () => { let u = game.users.find(x => x.name === 'NYCSIM_QA_PLAYER'); if (!u) u = await game.users.documentClass.create({ name: 'NYCSIM_QA_PLAYER', role: 1 }); return { id: u.id, name: u.name, role: u.role }; });
console.log('QA', JSON.stringify(qa));
let pp = null;
try {
  pp = await (await browser.createBrowserContext()).newPage(); await pp.setViewport({ width: 1440, height: 900 });
  await login(pp, qa.id);
  console.log('P10 windows initial:', JSON.stringify(await pp.evaluate(() => [...document.querySelectorAll('.application, .window-app, dialog')].map(x => ({ cls: String(x.className || '').slice(0, 70), title: (x.querySelector('.window-title')?.textContent || '').trim().slice(0, 60) })))));
  console.log('P10 ui.windows:', JSON.stringify(await pp.evaluate(() => Object.values(ui.windows || {}).map(w => String(w.title || w.constructor?.name || '').slice(0, 40)))));
  for (let i = 0; i < 4; i++) {
    const closed = await pp.evaluate(() => {
      let did = 'none';
      try { for (const w of Object.values(ui.windows || {})) { if (/User Configuration/i.test(String(w.title || ''))) { w.close(); did = 'api'; } } } catch (e) {}
      const w = [...document.querySelectorAll('.application, .window-app')].find(x => /User Configuration/i.test(x.querySelector('.window-title')?.textContent || ''));
      if (w) { const b = w.querySelector('.header-control.close, .close, [data-action="close"], a.close'); if (b) { b.click(); did = did === 'api' ? 'api+dom' : 'dom'; } else did = did === 'none' ? 'no-btn:' + String(w.className).slice(0, 50) : did; }
      return did;
    });
    console.log('P10 close attempt', i, closed);
    await sleep(600);
  }
  console.log('P10 windows after:', JSON.stringify(await pp.evaluate(() => [...document.querySelectorAll('.application, .window-app, dialog')].map(x => ({ cls: String(x.className || '').slice(0, 70), title: (x.querySelector('.window-title')?.textContent || '').trim().slice(0, 60) })))));
  await pp.screenshot({ path: 'C:/Users/user1/AppData/Local/Temp/p10.png' });
} catch (e) { console.log('P10 ERR', String(e && e.stack || e).slice(0, 400)); }
try { if (pp) { await pp.close(); await sleep(700); } } catch (e) {}
try { const del = await page.evaluate(async (id) => { const u = game.users.get(id); if (!u) return 'absent'; await u.delete(); return 'deleted'; }, qa.id); console.log('P10 cleanup user', del); } catch (e) { console.log('P10 cleanup err', String(e).slice(0, 200)); }
console.log('P10 users:', JSON.stringify(await page.evaluate(() => game.users.contents.map(u => u.name))));
await browser.close();
