import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => { const t = m.text(); if (/NYCSIM|probe|Error/i.test(t)) console.log('  [console]', t.slice(0, 300)); });
page.on('pageerror', e => console.log('  [pageerror]', String(e).slice(0, 300)));
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await sleep(4500);
if (!(await page.evaluate(() => !!window.game?.ready))) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(2000);
const drv = async () => page.evaluate(() => [...document.querySelectorAll('.application.dialog')].map(d => ({ title: d.querySelector('.window-title')?.textContent?.trim(), buttons: [...d.querySelectorAll('button[data-action]')].map(b => b.dataset.action) })));
await page.evaluate(async () => { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); });
const s1 = await page.evaluate(async () => { try { const A = NYCSIM._api; const st = A.getState(); Object.assign(st.campaign, { date: '2000-01-14', time: '22:00', nightIndex: 30, currentDistrict: 'les', started: true }); await A.saveState(st, 't10 setup'); await A.updateStateJournalMirror(st); return { ok: true, rev: A.getState().rev }; } catch (e) { return { err: String(e && e.stack || e) }; } });
console.log('PROBE6 s1', JSON.stringify(s1));
await page.evaluate(() => { globalThis.__err = null; NYCSIM._api.flowQuickEvent(NYCSIM._api.getState(), { source: 'test-t10' }).then(r => { globalThis.__done = r ? r.eventId : null; }).catch(e => { globalThis.__err = String(e && e.stack || e); }); });
await sleep(2500);
console.log('PROBE6 after 2.5s', JSON.stringify(await page.evaluate(() => ({ err: globalThis.__err, done: globalThis.__done, dialogs: [...document.querySelectorAll('.application.dialog')].map(d => d.querySelector('.window-title')?.textContent?.trim()), notes: [...document.querySelectorAll('#notifications li')].map(x => x.innerText.slice(0, 140)) }))));
await browser.close();
