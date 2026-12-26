import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
console.log('createBrowserContext?', typeof browser.createBrowserContext, 'incognito?', typeof browser.createIncognitoBrowserContext);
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
const out = await page.evaluate(async () => {
  try {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn();
    const A = NYCSIM._api; const st = await A.ensureState();
    const info = { rev: st.rev, started: st.campaign.started, campaign: st.campaign, district: st.campaign.currentDistrict, activeN: st.activeEvents.length, config: { cd: st.configuration.cooldownNights, manual: st.configuration.manualGeneration, auto: st.configuration.autoApprove, max: st.configuration.maxPerNight } };
    const ctx = A.buildContext(st, { district: st.campaign.currentDistrict });
    info.ctx = { period: ctx.period, district: ctx.district, night: ctx.night };
    const res = await A.proposeEvents(st, { mode: 'quick', category: null, character: null, district: st.campaign.currentDistrict, count: 1, source: 'probe' });
    info.prop = { n: res.proposals.length, none: res.none, items: res.items.length, total: res.total };
    if (res.proposals[0]) { const r = res.proposals[0]; info.rec = { id: r.eventId, uid: r.uid, status: r.status, reason: String(r.reason).slice(0, 120) }; st.activeEvents = st.activeEvents.filter(a => a.uid !== r.uid); }
    return info;
  } catch (e) { return { err: String(e && e.stack || e), code: e && e.code }; }
});
console.log('PROBE5', JSON.stringify(out, null, 1).slice(0, 2500));
await browser.close();
