// Quick runtime smoke of v1.1 engine functions (no state mutation).
import puppeteer from 'puppeteer-core';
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
await sleep(1500);
const r = await page.evaluate(async () => {
  try {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    const fn = new Function('return (async () => {' + core.command + '\n})()');
    await fn();
    const N = globalThis.NYCSIM; const A = N._api;
    const st = await A.ensureState();
    const chk = A.checkInstallation();
    const uniq = A.uniqueReport(st);
    const health = A.storageHealth();
    const fc = A.forecastNextNight(st);
    const rep = A.buildNightlyReport(st, st.campaign.nightIndex || 0);
    const cat = A.loadCatalog();
    return {
      version: N.version, chkOk: chk.ok, counts: chk.counts, rev: st.rev, changeLog: Array.isArray(st.changeLog), uniqueTotal: uniq.total, uniqueUsed: uniq.used,
      health, forecastItems: fc.items.length, forecastFirst: fc.items[0]?.title, reportLen: rep.html.length, reportCounts: rep.counts,
      uniqueList: uniq.list.map(x => x.id + ':' + x.status),
      explainSample: (() => { const ev = cat.eventById['NY-002']; const ctx = A.buildContext(st, { district: 'les' }); return A.explainEvent(st, ev, ctx, { weight: 1.2, total: 10 }); })(),
      errTest: (() => { try { A.validateStoredState({}); return 'no-throw'; } catch (e) { return String(e.message); } })(),
      v2: A.validateStoredState({ version: 1, campaign: {}, districts: {}, factions: {}, clocks: {}, npcStates: {}, activeEvents: [], eventHistory: [], rumors: [], configuration: {} }).ok,
    };
  } catch (e) { return { err: String(e?.stack || e) }; }
});
console.log(JSON.stringify(r, null, 1).slice(0, 4000));
await browser.close();
