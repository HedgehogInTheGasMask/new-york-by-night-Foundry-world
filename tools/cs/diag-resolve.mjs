import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => console.log('CONSOLE', m.type(), m.text().slice(0, 300)));
page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 800)));
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4500));
const needJoin = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (needJoin) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 2000));
const info = await page.evaluate(async () => {
  const out = {};
  out.chat = { g: typeof globalThis.ChatMessage, fd: typeof foundry.documents?.ChatMessage, dc: typeof game.messages?.documentClass, docNames: Object.keys(foundry.documents || {}).slice(0, 40), msgCtor: game.messages?.constructor?.name, contents0: game.messages?.contents?.length };
  try { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); } catch (e) { out.engineErr = String(e?.stack || e); }
  return out;
});
console.log(JSON.stringify(info, null, 1));
// open resolve dialog for first event via API in a test-ish state
const r = await page.evaluate(() => {
  const A = globalThis.NYCSIM._api; const st = A.getState();
  st.campaign.started = true; st.campaign.date = '2000-01-14'; st.campaign.time = '22:00'; st.campaign.currentDistrict = 'les'; st.campaign.nightIndex = 5;
  const cat = A.loadCatalog(); const ev = cat.eventById['NY-001'];
  const rec = A.makeProposalData(st, ev, A.buildContext(st, { district: 'les' }), 'diag'); st.activeEvents.push(rec);
  window.__diagRec = rec.uid;
  setTimeout(() => { A.openResolve(st, rec).then(v => console.log('RESOLVE RETURNED', JSON.stringify(v)?.slice(0, 200))).catch(e => console.error('openResolve ERR', e?.stack || String(e))); }, 50);
  return { uid: rec.uid, ev: ev.id };
});
console.log('prep', JSON.stringify(r));
await new Promise(r => setTimeout(r, 2500));
const dom = await page.evaluate(() => ({ apps: [...document.querySelectorAll('.application')].map(a => a.className.slice(0, 80)), dialogs: document.querySelectorAll('.application.dialog').length, nycsimDlg: document.querySelectorAll('.nycsim-dlg').length, html: document.querySelector('.application.dialog')?.innerText?.slice(0, 200) }));
console.log('DOM', JSON.stringify(dom, null, 1));
await browser.close();
