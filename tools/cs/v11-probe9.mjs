import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => { if (m.type() === 'error' || /NYCSIM|Error/.test(m.text())) console.log('  [console]', m.type(), m.text().slice(0, 200)); });
page.on('pageerror', e => console.log('  [pageerror]', String(e).slice(0, 300)));
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await sleep(4500);
if (!(await page.evaluate(() => !!window.game?.ready))) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(2000);
const drv = async () => page.evaluate(() => ({ dialogs: [...document.querySelectorAll('.application.dialog')].map(d => d.querySelector('.window-title')?.textContent?.trim()), notes: [...document.querySelectorAll('#notifications li')].map(x => x.innerText.slice(0, 140)), apps: [...document.querySelectorAll('.application')].map(d => (d.className || '').slice(0, 40)) }));
await page.evaluate(async () => { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); });
const st0 = await page.evaluate(async () => { const A = NYCSIM._api; const st = await A.ensureState(); return { started: st.campaign.started, rev: st.rev, staten: st.districts.staten }; });
console.log('PROBE9 state', JSON.stringify(st0));
await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); Object.assign(st.campaign, { date: '2000-01-14', time: '22:00', nightIndex: 5, currentDistrict: 'les', started: true }); await A.saveState(st, 'probe9 seed'); await A.updateStateJournalMirror(st); });
const p9open = page.evaluate(async () => { await NYCSIM._api.openDashboard('overview'); }).catch(e => console.log('openDash err', String(e).slice(0, 80)));
await sleep(3000);
await page.evaluate(() => { document.querySelector('.nycsim-app [data-tab="districts"]').click(); });
await sleep(900);
console.log('PROBE9 tab districts', JSON.stringify(await page.evaluate(() => ({ has: !!document.querySelector('.nycsim-app [data-act="districtEdit"][data-id="staten"]'), head: document.querySelector('.nycsim-app .nycsim').innerText.slice(0, 80) }))));
await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="districtEdit"][data-id="staten"]').click(); });
await sleep(2000);
console.log('PROBE9 after click districtEdit', JSON.stringify(await drv()));
const f = await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); if (!d) return null; return [...d.querySelectorAll('[name]')].map(e => e.name + '=' + e.value); });
console.log('PROBE9 fields', JSON.stringify(f));
await browser.close();
