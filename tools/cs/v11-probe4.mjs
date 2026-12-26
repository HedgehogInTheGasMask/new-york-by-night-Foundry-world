import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => { const t = m.text(); if (/PROBE4|NYCSIM/.test(t)) console.log('  [console]', t.slice(0, 200)); });
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await sleep(4500);
if (!(await page.evaluate(() => !!window.game?.ready))) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(2000);
await page.evaluate(() => {
  window.__cb = [];
  window.__p = foundry.applications.api.DialogV2.wait({ window: { title: 'PROBE4' }, content: '<div><input name="x" value="1"></div>', modal: true, rejectClose: false, buttons: [
    { action: 'save', label: 'Save', default: true, callback: () => { window.__cb.push('save'); return 'SAVE'; } },
    { action: 'cancel', label: 'Cancel', callback: () => { window.__cb.push('cancel'); return null; } },
  ] }).then(r => { window.__cb.push('resolved:' + JSON.stringify(r)); });
});
await sleep(900);
const dom = await page.evaluate(() => { const d = document.querySelector('.application.dialog'); return [...d.querySelectorAll('button')].map(b => ({ action: b.dataset.action, type: b.getAttribute('type'), text: b.textContent.trim() })); });
console.log('PROBE4 buttons', JSON.stringify(dom));
await page.evaluate(() => { document.querySelector('.application.dialog button[data-action="cancel"]').click(); });
await sleep(900);
console.log('PROBE4 after cancel click', JSON.stringify(await page.evaluate(() => ({ cb: window.__cb, dlg: !!document.querySelector('.application.dialog') }))));
// second: synthetic click with dispatchEvent MouseEvent
await page.evaluate(() => {
  window.__cb = [];
  window.__p = foundry.applications.api.DialogV2.wait({ window: { title: 'PROBE4b' }, content: '<div><input name="x" value="1"></div>', modal: true, rejectClose: false, buttons: [
    { action: 'save', label: 'Save', default: true, callback: () => { window.__cb.push('save'); return 'SAVE'; } },
    { action: 'cancel', label: 'Cancel', callback: () => { window.__cb.push('cancel'); return null; } },
  ] }).then(r => { window.__cb.push('resolved:' + JSON.stringify(r)); });
});
await sleep(900);
const box = await page.evaluate(() => { const b = [...document.querySelectorAll('.application.dialog button[data-action="cancel"]')].pop(); const r = b.getBoundingClientRect(); b.scrollIntoView(); const r2 = b.getBoundingClientRect(); return { x: r2.x + r2.width / 2, y: r2.y + r2.height / 2 }; });
await page.mouse.click(box.x, box.y);
await sleep(900);
console.log('PROBE4 after real mouse cancel', JSON.stringify(await page.evaluate(() => ({ cb: window.__cb, dlg: !!document.querySelector('.application.dialog') }))));
await browser.close();
