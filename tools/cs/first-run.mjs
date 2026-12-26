// First-run check: INIT macro -> setup window -> save -> verify -> restore clean initial state.
import puppeteer from 'puppeteer-core';
const shotDir = 'C:/Users/user1/.config/freebuff-desktop/local-projects/5caa15b3-17c6-4a72-8587-d3bcddcffa74/screenshots/citysim';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 300)));
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await sleep(4500);
const needJoin = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (needJoin) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await sleep(2000);
// run real INIT macro (fresh client: engine boots from NYC SIM — CORE (ENGINE))
await page.evaluate(() => { void game.macros.getName('NYC SIM — INIT').execute(); });
await page.waitForFunction(() => !!document.querySelector('.application.dialog .nycsim'), { timeout: 20000 });
await sleep(600);
const clean = await page.evaluate(() => JSON.stringify({ s: game.settings.get('citySimulation', 'state'), b: game.settings.get('citySimulation', 'backups') }));
console.log('clean state before:', clean.slice(0, 140), '| NYCSIM version', await page.evaluate(() => globalThis.NYCSIM?.version));
const dlgInfo = await page.evaluate(() => { const d = document.querySelector('.application.dialog'); return { title: d.querySelector('.window-title')?.textContent?.trim(), hasDate: !!d.querySelector('[name="date"]'), hasTime: !!d.querySelector('[name="time"]'), hasDistrict: !!d.querySelector('[name="district"]'), hasRion: !!d.querySelector('[name="line_rion"]'), rionChecked: d.querySelector('[name="line_rion"]')?.checked, buttons: [...d.querySelectorAll('button[data-action]')].map(b => b.dataset.action) }; });
console.log('SETUP DIALOG', JSON.stringify(dlgInfo));
await page.evaluate(() => { const n = document.getElementById('notifications'); if (n) [...n.children].forEach(c => c.remove()); });
await page.screenshot({ path: shotDir + '/10-setup-window.png' });
// empty save must be rejected (no arbitrary date)
await page.evaluate(() => { document.querySelector('.application.dialog button[data-action="save"]').click(); });
await sleep(700);
const afterEmpty = await page.evaluate(() => { const st = game.settings.get('citySimulation', 'state'); const still = !!document.querySelector('.application.dialog .nycsim'); return { still, started: st?.campaign?.started, date: st?.campaign?.date }; });
console.log('after empty save:', JSON.stringify(afterEmpty));
// reopen setup via INIT macro, then fill and save
await page.evaluate(() => { void globalThis.NYCSIM.init(); });
await page.waitForFunction(() => !!document.querySelector('.application.dialog .nycsim'), { timeout: 20000 });
await sleep(600);
await page.evaluate(() => { const d = document.querySelector('.application.dialog'); d.querySelector('[name="date"]').value = '2000-01-14'; d.querySelector('[name="time"]').value = '22:00'; const s = d.querySelector('[name="district"]'); s.value = 'les'; s.dispatchEvent(new Event('change', { bubbles: true })); const n = d.querySelector('[name="night"]'); if (n) n.value = '1'; });
await page.evaluate(() => { document.querySelector('.application.dialog button[data-action="save"]').click(); });
await page.waitForFunction(() => !document.querySelector('.application.dialog'), { timeout: 15000 });
await sleep(800);
const saved = await page.evaluate(() => { const st = globalThis.NYCSIM._api.getState(); const pg = game.journal.getName('00 — CITY SIMULATION STATE').pages.find(p => p.name === 'Состояние симуляции'); return { started: st.campaign.started, campaign: st.campaign, rionClock: st.clocks.rion, chmorgClock: st.clocks.chmorgSire, keys: Object.keys(st), mirrorHasCampaign: /2000-01-14 22:00/.test(pg.text.content) }; });
console.log('SAVED', JSON.stringify(saved));
// restore clean unstarted state
const restored = await page.evaluate(async (cleanJson) => {
  const A = globalThis.NYCSIM._api; const c = JSON.parse(cleanJson);
  await game.settings.set('citySimulation', 'state', c.s); await game.settings.set('citySimulation', 'backups', c.b);
  const st = await A.ensureState(); await A.updateStateJournalMirror(st); await A.updateHistoryMirror(st);
  // remove unused empty subfolder if present
  let removed = null; const f = game.folders.find(x => x.type === 'JournalEntry' && x.name === 'Служебное (не редактировать)');
  if (f) { const has = game.journal.some(j => j.folder?.id === f.id); if (!has) { await f.delete(); removed = true; } }
  return { started: (await A.getState()).campaign.started, backups: (await A.getBackups()).length, removed, lastUpdate: (await A.getState()).lastUpdate };
}, clean);
console.log('RESTORED', JSON.stringify(restored));
await browser.close();
