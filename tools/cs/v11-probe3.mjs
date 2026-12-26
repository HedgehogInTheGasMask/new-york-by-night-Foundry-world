import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => { const t = m.text(); if (/NYCSIM|probe/i.test(t)) console.log('  [console]', t.slice(0, 200)); });
page.on('pageerror', e => console.log('  [pageerror]', String(e).slice(0, 300)));
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await sleep(4500);
if (!(await page.evaluate(() => !!window.game?.ready))) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(2000);
const drv = async () => page.evaluate(() => { const ds = [...document.querySelectorAll('.application.dialog')]; return ds.map(d => ({ title: d.querySelector('.window-title')?.textContent?.trim(), id: d.id || d.dataset?.appid || '', cls: d.className, vis: d.offsetParent !== null, buttons: [...d.querySelectorAll('button[data-action]')].map(b => b.dataset.action) })); });
const allWins = async () => page.evaluate(() => [...document.querySelectorAll('.application')].map(d => (d.className || '').slice(0, 80) + ' | ' + (d.querySelector('.window-title')?.textContent?.trim() || '')));
const clk = async (action) => { const r = await page.evaluate((a) => { const ds = [...document.querySelectorAll('.application.dialog')]; const d = ds[ds.length - 1]; if (!d) return 'no dialog'; const b = d.querySelector(`button[data-action="${a}"]`); if (!b) return 'no btn ' + a; b.click(); return 'ok ' + (d.querySelector('.window-title')?.textContent?.trim()); }, action); console.log('  click', action, '->', r); await sleep(500); };
await page.evaluate(async () => { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); });
// resetFresh like test
const rf = await page.evaluate(async () => { const A = NYCSIM._api; await A.ensureState(); await game.settings.set('citySimulation', 'state', null); await game.settings.set('citySimulation', 'backups', []); const st = await A.ensureState(); A.loadCatalog(true); await A.updateStateJournalMirror(st); await A.updateHistoryMirror(st); return { started: st.campaign.started, rev: st.rev, raw: A.getState()?.rev }; });
console.log('PROBE resetFresh', JSON.stringify(rf));
// T3 simulation
await page.evaluate(() => { void game.macros.getName('NYC SIM — INIT').execute(); });
await sleep(1200);
console.log('PROBE dialogs after INIT', JSON.stringify(await drv()));
const setf = await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); if (!d) return 'no dialog'; const set = (n, v) => { const el = d.querySelector(`[name="${n}"]`); if (!el) return 'MISSING ' + n; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); return 'ok'; }; return { date: set('date', '2000-01-14'), time: set('time', '22:00'), district: (() => { const s = d.querySelector('[name="district"]'); if (!s) return 'MISSING district'; s.value = 'les'; s.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; })() }; });
console.log('PROBE setf', JSON.stringify(setf));
await clk('cancel');
await sleep(500);
const st3 = await page.evaluate(() => { const A = NYCSIM._api; const g = A.getState(); return { started: g.campaign.started, rev: g.rev, date: g.campaign.date, time: g.campaign.time, district: g.campaign.currentDistrict }; });
console.log('PROBE state after T3', JSON.stringify(st3), 'wins', JSON.stringify(await allWins()));
// seed started
await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); Object.assign(st.campaign, { date: '2000-01-14', time: '22:00', nightIndex: 1, currentDistrict: 'les', started: true }); await A.saveState(st, 'probe seed'); await A.updateStateJournalMirror(st); });
// T4 simulation via INIT macro
await page.evaluate(() => { void game.macros.getName('NYC SIM — INIT').execute(); });
await sleep(1200);
console.log('PROBE dialogs after INIT(started)', JSON.stringify(await drv()));
await clk('reconfig');
console.log('PROBE dialogs after reconfig click', JSON.stringify(await drv()));
await clk('cancel');
console.log('PROBE dialogs after confirm cancel', JSON.stringify(await drv()));
// second try
await page.evaluate(() => { void NYCSIM._api.openInitStatus(NYCSIM._api.getState()); });
await sleep(1000);
await clk('reconfig');
await clk('ok');
await sleep(800);
console.log('PROBE dialogs after confirm ok', JSON.stringify(await drv()));
await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const t = d.querySelector('[name="time"]'); t.value = '23:00'; t.dispatchEvent(new Event('input', { bubbles: true })); });
await sleep(300);
await clk('save');
await sleep(1500);
console.log('PROBE dialogs after save', JSON.stringify(await drv()));
console.log('PROBE wins after save', JSON.stringify(await allWins()));
const st4 = await page.evaluate(() => { const A = NYCSIM._api; const g = A.getState(); return { started: g.campaign.started, rev: g.rev, time: g.campaign.time }; });
console.log('PROBE state after T4', JSON.stringify(st4));
await browser.close();
