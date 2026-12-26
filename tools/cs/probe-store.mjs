import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
async function login() {
  await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
  await new Promise(r => setTimeout(r, 4000));
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
  await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
  await new Promise(r => setTimeout(r, 2000));
}
await login();
const r1 = await page.evaluate(async () => {
  const out = {};
  try {
    game.settings.register('nycsimProbe', 'state', { scope: 'world', config: false, type: Object, default: null });
    await game.settings.set('nycsimProbe', 'state', { hello: 'world', n: 42, at: new Date().toISOString() });
    out.setOk = true; out.got = game.settings.get('nycsimProbe', 'state');
  } catch (e) { out.setErr = String(e?.stack || e); }
  try {
    // page flag test
    const j = game.journal.getName('00 — CITY SIMULATION STATE');
    const pg = j.pages.find(p => p.name === 'Служебные данные (не удалять)');
    await pg.setFlag('citySimulation', 'probe', { x: 1 });
    out.pageFlagOk = true;
  } catch (e) { out.pageFlagErr = String(e?.stack || e); }
  return out;
});
console.log('STEP1', JSON.stringify(r1, null, 1));
await login();
const r2 = await page.evaluate(async () => {
  const out = {};
  try {
    game.settings.register('nycsimProbe', 'state', { scope: 'world', config: false, type: Object, default: null });
    out.persisted = game.settings.get('nycsimProbe', 'state');
  } catch (e) { out.getErr = String(e?.stack || e); }
  try {
    const j = game.journal.getName('00 — CITY SIMULATION STATE');
    const pg = j.pages.find(p => p.name === 'Служебные данные (не удалять)');
    out.pageFlag = pg.flags.citySimulation;
  } catch (e) { out.pageFlagErr = String(e?.message || e); }
  try { await game.settings.set('nycsimProbe', 'state', null); } catch (e) {}
  return out;
});
console.log('STEP2', JSON.stringify(r2, null, 1));
await browser.close();
