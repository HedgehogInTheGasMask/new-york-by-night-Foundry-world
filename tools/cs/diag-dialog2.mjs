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
await page.evaluate(async () => { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); const A = globalThis.NYCSIM._api; const st = A.getState(); st.campaign.started = true; st.campaign.date = '2000-01-14'; st.campaign.time = '22:00'; st.campaign.currentDistrict = 'les'; st.campaign.nightIndex = 5; const cat = A.loadCatalog(); const ev = cat.eventById['V-005']; const rec = A.makeProposalData(st, ev, A.buildContext(st, { district: 'les' }), 'diag'); setTimeout(() => { A.openProposal(st, rec).catch(e => console.error(e)); }, 50); return true; });
await page.waitForFunction(() => !!document.querySelector('.application.dialog'), { timeout: 12000 });
await new Promise(r => setTimeout(r, 700));
const info = await page.evaluate(() => {
  const d = document.querySelector('.application.dialog');
  const wc = d.querySelector('.window-content');
  const wd = d.querySelector('.nycsim-dlg');
  const n = wd.querySelector('.nycsim');
  const p = n.querySelector('p');
  const footer = d.querySelector('footer, .form-footer, .dialog-buttons');
  const pick = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { tag: el.tagName, cls: el.className, l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), sw: el.scrollWidth, cw: el.clientWidth, sl: el.scrollLeft, disp: cs.display, just: cs.justifyContent, ov: cs.overflowX, pos: cs.position, ws: cs.whiteSpace, tr: cs.transform, ml: cs.marginLeft, pl: cs.paddingLeft, ta: cs.textAlign }; };
  return { d: pick(d), wc: pick(wc), wd: pick(wd), n: pick(n), p: pick(p), h2: pick(n.querySelector('h2')), footer: pick(footer), footerKids: footer ? [...footer.children].slice(0, 3).map(c => pick(c)) : null, wcChildren: [...wc.children].map(c => c.tagName + '.' + c.className) };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
