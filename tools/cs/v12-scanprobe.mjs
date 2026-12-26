import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 120000, args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
const nj = await p.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (nj) { await p.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, GM); await p.evaluate(() => [...document.querySelectorAll('button')].find(x => /JOIN GAME SESSION/i.test(x.textContent))?.click()); }
await p.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1500);
const r = await p.evaluate(() => {
  const out = { canary: [], truth: [], gm: [] };
  for (const j of game.journal.contents) {
    const scan = (t, where) => {
      if (t.includes('NYCSIM_PRIVATE_CANARY_2026_01')) out.canary.push(where);
      if (/"truth"\s*:/.test(t)) out.truth.push(where);
      if (/"gm"\s*:/.test(t)) out.gm.push(where);
    };
    scan(JSON.stringify(j.flags || {}), 'J:' + j.name);
    for (const pg of j.pages.contents) scan(String(pg.text?.content || '') + JSON.stringify(pg.flags || {}), 'P:' + j.name + ' / ' + pg.name + ' [' + (pg.flags?.citySimulation?.kind || '') + ']');
  }
  for (const m of game.macros.contents) { const t = String(m.command || '') + JSON.stringify(m.flags || {}); if (t.includes('NYCSIM_PRIVATE_CANARY_2026_01')) out.canary.push('M:' + m.name); if (/"truth"\s*:/.test(t)) out.truth.push('M:' + m.name); if (/"gm"\s*:/.test(t)) out.gm.push('M:' + m.name); }
  for (const a of game.actors.contents) { const t = JSON.stringify(a.flags || {}) + String(a.system?.biography || '') + String(a.system?.description || '') + String(a.system?.notes || ''); if (t.includes('NYCSIM_PRIVATE_CANARY_2026_01')) out.canary.push('A:' + a.name); }
  out.canary = out.canary.slice(0, 10); out.truth = out.truth.slice(0, 8); out.truthN = out.truth.length; out.gm = out.gm.slice(0, 8); out.gmN = out.gm.length;
  return out;
});
console.log(JSON.stringify(r, null, 1).slice(0, 3000));
await b.close();
