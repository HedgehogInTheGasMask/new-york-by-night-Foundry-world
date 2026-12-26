import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 5000));
const needJoin = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (needJoin) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 2000));
const info = await page.evaluate(async () => {
  const out = {};
  const anyPage = game.journal.getName('00 — CITY SIMULATION STATE').pages.contents[0];
  out.setFlagSrc = String(anyPage.setFlag).slice(0, 700);
  out.updateSrc = String(anyPage.update).slice(0, 300);
  try {
    const j = game.journal.getName('00 — CITY SIMULATION STATE');
    const pg = j.pages.find(p => p.name === 'Служебные данные (не удалять)');
    out.rawFlags = Object.keys(pg.flags || {});
    out.cs = pg.flags.citySimulation ? Object.keys(pg.flags.citySimulation) : null;
    const p2 = j.pages.find(p => p.name === 'Состояние симуляции');
    out.statePageFlags = Object.keys(p2.flags || {});
  } catch (e) { out.readErr = String(e?.message || e); }
  out.globals = Object.keys(CONFIG).filter(k => /flag|scope/i.test(k));
  // look for scope registry
  for (const key of ['FlagScope', 'flagScopes', 'flags']) { try { out['CONFIG_' + key] = CONFIG[key] ? Object.keys(CONFIG[key]).slice(0, 20) : typeof CONFIG[key]; } catch (e) {} }
  try {
    const src = await (await fetch('/scripts/foundry-esm.js')).text();
    const i = src.indexOf('is not valid or not currently active');
    out.errCtx = src.slice(Math.max(0, i - 900), i + 120);
  } catch (e) { out.fetchErr = String(e?.message || e); }
  return out;
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
