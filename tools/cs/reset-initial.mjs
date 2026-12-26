// Resets simulation state to the clean initial (unstarted) state, clears backups and mirrors.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4500));
const needJoin = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (needJoin) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 2000));
const r = await page.evaluate(async () => {
  try {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); }
    const A = globalThis.NYCSIM._api;
    await A.ensureState();
    await game.settings.set('citySimulation', 'state', null);
    await game.settings.set('citySimulation', 'backups', []);
    const st = await A.ensureState();
    A.loadCatalog(true);
    await A.updateStateJournalMirror(st);
    await A.updateHistoryMirror(st);
    return { started: st.campaign.started, hist: st.eventHistory.length, backups: (await A.getBackups()).length, lastUpdate: st.lastUpdate };
  } catch (e) { return { err: String(e?.stack || e) }; }
});
console.log('RESET', JSON.stringify(r));
await browser.close();
