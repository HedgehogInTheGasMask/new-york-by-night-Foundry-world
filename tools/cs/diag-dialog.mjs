import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4500));
const needJoin = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (needJoin) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 2000));
await page.evaluate(async () => { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); const A = globalThis.NYCSIM._api; const st = A.getState(); st.campaign.started = true; st.campaign.date = '2000-01-14'; st.campaign.time = '22:00'; st.campaign.currentDistrict = 'les'; st.campaign.nightIndex = 5; st.configuration.autoPersonalEvents = false; const cat = A.loadCatalog(); const ev = cat.eventById['V-005']; const rec = A.makeProposalData(st, ev, A.buildContext(st, { district: 'les' }), 'diag'); setTimeout(() => { A.openProposal(st, rec).catch(e => console.error(e)); }, 50); return true; });
await page.waitForFunction(() => !!document.querySelector('.application.dialog'), { timeout: 12000 });
await new Promise(r => setTimeout(r, 700));
const rect = await page.evaluate(() => { const d = document.querySelector('.application.dialog'); const r = d.getBoundingClientRect(); const c = d.querySelector('.nycsim-dlg'); const rc = c.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), cw: Math.round(rc.width), ch: Math.round(rc.height), overflow: getComputedStyle(c).overflowY, vw: innerWidth, vh: innerHeight, btnDisplay: getComputedStyle(d.querySelector('button[data-action]')).display }; });
console.log(JSON.stringify(rect));
await page.screenshot({ path: 'C:/Users/user1/.config/freebuff-desktop/local-projects/5caa15b3-17c6-4a72-8587-d3bcddcffa74/screenshots/citysim/_diag-dialog.png' });
await browser.close();
