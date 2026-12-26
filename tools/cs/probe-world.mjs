import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 2000));
const info = await page.evaluate(() => {
  const w = game.world; const proto = Object.getPrototypeOf(w);
  const chain = []; let p = proto; while (p && chain.length < 5) { chain.push(p.constructor?.name); p = Object.getPrototypeOf(p); }
  const methods = []; let q = proto; while (q && methods.length < 80) { methods.push(...Object.getOwnPropertyNames(q)); q = Object.getPrototypeOf(q); }
  return {
    ctor: w.constructor?.name, chain, keys: Object.keys(w), flags: w.flags, sourceFlags: w._source?.flags, hasUpdate: typeof w.update, hasSetFlag: typeof w.setFlag,
    methods: [...new Set(methods)].filter(m => /flag|update|save|data|source/i.test(m)),
    docName: w.documentName, isDocument: w instanceof foundry.abstract.Document,
  };
});
console.log(JSON.stringify(info, null, 1));
// try update via setFlag emulation
const t = await page.evaluate(async () => {
  try {
    const w = game.world;
    const cur = foundry.utils.deepClone(w._source.flags ?? {});
    cur.citySimulation = Object.assign({}, cur.citySimulation, { probe: { at: Date.now() } });
    await w.update({ flags: cur });
    return { ok: true, after: game.world.flags, src: game.world._source.flags };
  } catch (e) { return { ok: false, err: String(e?.stack || e) }; }
});
console.log('UPDATE', JSON.stringify(t, null, 1));
await browser.close();
