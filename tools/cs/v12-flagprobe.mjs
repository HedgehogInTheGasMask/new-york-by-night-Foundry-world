import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 120000, args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
const nj = await p.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (nj) { await p.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, GM); await p.evaluate(() => [...document.querySelectorAll('button')].find(x => /JOIN GAME SESSION/i.test(x.textContent))?.click()); }
await p.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1500);
const r = await p.evaluate(async () => {
  const out = {};
  const top = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE');
  const mk = async () => (await top.createEmbeddedDocuments('JournalEntryPage', [{ name: 'ZZ FLAGPROBE', type: 'text', text: { format: 1, content: '<p>x</p>' }, flags: { citySimulation: { kind: 'probe', data: { a: 1, b: 2, c: 3 }, extra: 'keep' } } }]))[0];
  try {
    let pg = await mk();
    await pg.update({ 'flags.citySimulation.data': { a: 1 } });
    pg = top.pages.get(pg.id); out.dotted = JSON.stringify(pg.flags.citySimulation);
    await pg.update({ 'flags.citySimulation': { kind: 'probe', data: { a: 1 } } });
    pg = top.pages.get(pg.id); out.wholeScope = JSON.stringify(pg.flags.citySimulation);
    await pg.update({ 'flags.citySimulation.-=data': null });
    pg = top.pages.get(pg.id); out.delNested = JSON.stringify(pg.flags.citySimulation);
    await pg.update({ 'flags.-=citySimulation': null });
    pg = top.pages.get(pg.id); out.delScope = JSON.stringify(pg.flags);
    await pg.update({ 'flags.citySimulation': { kind: 'probe', data: { a: 1 } } });
    pg = top.pages.get(pg.id); out.afterDeleteSet = JSON.stringify(pg.flags.citySimulation);
    await pg.delete(); out.deleted = !top.pages.get(pg.id);
  } catch (e) { out.err = String(e.message || e); }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
