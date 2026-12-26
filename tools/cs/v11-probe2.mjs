import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => { const t = m.text(); if (/NYCSIM|probe/i.test(t)) console.log('  [console]', t.slice(0, 200)); });
page.on('pageerror', e => console.log('  [pageerror]', String(e).slice(0, 200)));
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await sleep(4500);
if (!(await page.evaluate(() => !!window.game?.ready))) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(2000);
const drv = async () => page.evaluate(() => { const ds = [...document.querySelectorAll('.application.dialog')]; if (!ds.length) return null; const d = ds[ds.length - 1]; return { title: d.querySelector('.window-title')?.textContent?.trim(), text: d.innerText.slice(0, 500).replace(/\s+/g, ' '), buttons: [...d.querySelectorAll('button[data-action]')].map(b => b.dataset.action) }; });
const pre = await page.evaluate(async () => { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); const A = NYCSIM._api; const s0 = await A.ensureState(); const out = { s0: { started: s0.campaign.started, rev: s0.rev } }; await game.settings.set('citySimulation', 'state', null); out.afterNullGet = A.getState() === null ? 'null' : 'obj rev ' + A.getState()?.rev + ' started ' + A.getState()?.campaign?.started; const s1 = await A.ensureState(); out.afterEnsure = { started: s1.campaign.started, rev: s1.rev, date: s1.campaign.date }; return out; });
console.log('PROBE null', JSON.stringify(pre));
// fresh reset via force
const fr = await page.evaluate(async () => { const A = NYCSIM._api; const fresh = A.buildInitialState(); await A.saveState(fresh, 'probe reset', { force: true }); await game.settings.set('citySimulation', 'backups', []); await A.updateStateJournalMirror(fresh); await A.updateHistoryMirror(fresh); const g = A.getState(); return { started: g.campaign.started, rev: g.rev, b: (await A.getBackups()).length }; });
console.log('PROBE fresh', JSON.stringify(fr));
const seed = await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); Object.assign(st.campaign, { date: '2000-01-14', time: '22:00', nightIndex: 1, currentDistrict: 'les', started: true }); await A.saveState(st, 'probe seed'); await A.updateStateJournalMirror(st); const g = A.getState(); const st2 = A.getState(); return { sameRef: g === st, rev: st.rev, grev: g.rev }; });
console.log('PROBE seed', JSON.stringify(seed));
// reconfig save
await page.evaluate(() => { const A = NYCSIM._api; void A.openSetup(A.getState(), { reconfig: true }); });
await page.waitForFunction(() => !!document.querySelector('.application.dialog')); await sleep(600);
console.log('PROBE dlg opened', JSON.stringify(await drv()));
const fields = await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); return [...d.querySelectorAll('[name]')].map(e => e.name + '=' + e.value); });
console.log('PROBE fields', JSON.stringify(fields));
await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const t = d.querySelector('[name="time"]'); t.value = '23:00'; t.dispatchEvent(new Event('input', { bubbles: true })); });
await sleep(300);
await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); d.querySelector('button[data-action="save"]').click(); });
await sleep(1800);
console.log('PROBE after save', JSON.stringify(await drv()));
const post = await page.evaluate(() => { const A = NYCSIM._api; const g = A.getState(); return { rev: g.rev, time: g.campaign.time, backups: null, dialogs: document.querySelectorAll('.application.dialog').length, nycsim: document.querySelectorAll('.nycsim-app').length, notes: [...document.querySelectorAll('#notifications li')].map(x => x.innerText.slice(0, 120)) }; });
console.log('PROBE post', JSON.stringify(post));
await browser.close();
