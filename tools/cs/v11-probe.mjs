// Probe DialogV2 internals + user creation capabilities.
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
  const out = {};
  const DV2 = foundry.applications.api.DialogV2;
  out.hasAddEventListener = typeof DV2.prototype.addEventListener;
  out.hasClose = typeof DV2.prototype.close;
  out.waitSrc = DV2.wait.toString().slice(0, 2600);
  out.onClickSrc = DV2.prototype._onClickButton ? DV2.prototype._onClickButton.toString().slice(0, 900) : null;
  out.closeSrc = DV2.prototype.close ? DV2.prototype.close.toString().slice(0, 500) : null;
  // test custom dialog with content buttons and manual close via instance
  try {
    const d = new DV2({ window: { title: 'probe-custom' }, content: '<div class="nycsim-dlg"><p>hi</p><button data-x="close">CloseMe</button></div>', modal: true, buttons: [] });
    await d.render({ force: true });
    await new Promise(r => setTimeout(r, 300));
    out.customRendered = !!d.element && d.element.isConnected;
    out.customElementClass = d.element?.className?.slice(0, 120);
    out.customButtons = d.element ? [...d.element.querySelectorAll('button')].map(b => b.dataset.x || b.dataset.action || b.textContent.trim()).slice(0, 8) : [];
    // result + close event probe
    let closedEvent = null; let resultVal = 'unset';
    try { d.addEventListener('close', () => { closedEvent = true; }); } catch (e) { out.closeListenerErr = String(e); }
    d.element.querySelector('[data-x="close"]').click();
    await new Promise(r => setTimeout(r, 100));
    d.close('my-result');
    await new Promise(r => setTimeout(r, 400));
    out.afterCloseConnected = d.element?.isConnected;
    out.closedEvent = closedEvent;
    out.resultAfterClose = d.result;
    out.closeReturns = typeof d.close('x');
  } catch (e) { out.customErr = String(e?.stack || e); }
  out.userCreateAllowed = !!(game.users.documentClass && game.users.documentClass.create);
  out.usersSize = game.users.size;
  out.roles = Object.keys(CONFIG.User?.roles || {}).length;
  return out;
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
