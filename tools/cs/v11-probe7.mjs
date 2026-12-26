import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
async function login(p, userId) {
  await p.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
  await sleep(4500);
  const need = await p.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
  if (need) {
    await p.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, userId);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
  }
  await p.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(2000);
}
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
await login(page, 'WNj5Mv29EjUwMEKH');
const gm = await page.evaluate(async () => {
  const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
  const subIds = new Set([top.id, ...game.folders.filter(f => f.folder?.id === top.id).map(f => f.id)]);
  const simJs = game.journal.contents.filter(j => j.folder && subIds.has(j.folder.id));
  const mf = game.folders.find(f => f.type === 'Macro' && f.name === 'NYC SIM');
  let u = game.users.find(x => x.name === 'NYCSIM_QA_PLAYER');
  if (!u) u = await game.users.documentClass.create({ name: 'NYCSIM_QA_PLAYER', role: 1 });
  return {
    qaId: u.id, qaRole: u.role,
    folder: { id: top.id, name: top.name, ownership: top.ownership, default: top.ownership?.default },
    journals: simJs.map(j => j.name.slice(0, 26) + ' :: own=' + JSON.stringify(j.ownership) + ' flags=' + JSON.stringify(Object.keys(j.flags || {}))),
    otherJournalSample: game.journal.contents.filter(j => !simJs.includes(j)).slice(0, 3).map(j => j.name.slice(0, 20) + ' :: own=' + JSON.stringify(j.ownership)),
    macros: game.macros.filter(m => m.folder?.id === mf?.id).slice(0, 3).map(m => m.name + ' :: own=' + JSON.stringify(m.ownership)),
    simTypes: [...new Set(simJs.map(j => j.constructor.name))],
  };
});
console.log('GM folders', JSON.stringify(gm.folder));
console.log('GM journals', gm.journals.slice(0, 6).join('\n  '));
console.log('GM otherJournalSample', gm.otherJournalSample.join('\n  '));
console.log('GM macros', gm.macros.join('\n  '));
console.log('qaId', gm.qaId, gm.qaRole);

const ctx2 = await browser.createBrowserContext();
const p2 = await ctx2.newPage(); await p2.setViewport({ width: 1440, height: 900 });
p2.on('console', m => { if (m.type() === 'error') console.log('  [p2 err]', m.text().slice(0, 200)); });
await login(p2, gm.qaId);
const pl = await p2.evaluate(() => {
  const usr = game.user;
  const all = game.journal.contents.map(j => ({ n: j.name, id: j.id, own: j.ownership }));
  const state = all.find(x => x.n.startsWith('00 — CITY'));
  const doc = state ? game.journal.get(state.id) : null;
  const testPerm = (perm) => { try { return doc ? doc.testUserPermission(usr, perm) : 'no doc'; } catch (e) { return String(e.message || e); } };
  const topics = game.journal.contents.slice(0, 2).map(j => j.name);
  return {
    user: usr.name, role: usr.role, isGM: usr.isGM,
    journalSize: game.journal.size, simVisible: all.filter(x => /^(0\d|1\d) — /.test(x.n)).length,
    stateInCollection: !!doc, stateOwn: state ? state.own : null,
    permOBS: testPerm('OBSERVER'), permLIM: testPerm('LIMITED'), permOWN: testPerm('OWNER'),
    folderVisible: game.folders.filter(f => f.type === 'JournalEntry').map(f => f.name).slice(0, 5),
    macroSize: game.macros.size, macros: game.macros.contents.map(m => m.name).slice(0, 40),
    actorsSize: game.actors.size, scenesSize: game.scenes.size,
    topics,
    pageCount: doc ? doc.pages.size : null,
    firstPageHTML: doc ? String(doc.pages.contents[0]?.text?.content || '').slice(0, 120) : null,
  };
});
console.log('PLAYER', JSON.stringify(pl, null, 1).slice(0, 2600));
// cleanup QA user
await page.evaluate(async () => { for (const u of game.users.contents.filter(u => /^NYCSIM_QA_/.test(u.name))) { try { await u.delete(); } catch (e) {} } });
await browser.close();
