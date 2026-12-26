// V1.1 stage 1: baseline backup of the existing V1.0 simulation before any changes.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(root, 'work/cs-src');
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
await sleep(2000);

// Run the real INIT macro as requested (it opens the setup window because started=false).
await page.evaluate(() => { void game.macros.getName('NYC SIM — INIT').execute(); });
await page.waitForFunction(() => !!document.querySelector('.application.dialog .nycsim'), { timeout: 25000 });
await sleep(700);
const initDlg = await page.evaluate(() => { const d = document.querySelector('.application.dialog'); return { title: d.querySelector('.window-title')?.textContent?.trim(), buttons: [...d.querySelectorAll('button[data-action]')].map(b => b.dataset.action) }; });
console.log('INIT dialog:', JSON.stringify(initDlg));
// close with Cancel (no state change)
await page.evaluate(() => { const d = document.querySelector('.application.dialog'); const b = d.querySelector('button[data-action="cancel"]'); if (b) b.click(); });
await sleep(700);

// Probe DialogV2: does returning false from a button callback keep the dialog open?
const probe = await page.evaluate(async () => {
  const DV2 = foundry.applications.api.DialogV2;
  let clicks = 0;
  const p = DV2.wait({ window: { title: 'probe' }, content: '<div class="nycsim-dlg"><p>probe</p></div>', buttons: [{ action: 'ok', label: 'OK', callback: () => { clicks++; return false; } }, { action: 'cancel', label: 'Cancel', callback: () => null }] });
  await new Promise(r => setTimeout(r, 400));
  const d = [...document.querySelectorAll('.application.dialog')].pop();
  d.querySelector('button[data-action="ok"]').click();
  await new Promise(r => setTimeout(r, 500));
  const still = !!document.querySelector('.application.dialog');
  const res = { clicks, stillOpenAfterReturnFalse: still };
  if (still) [...document.querySelectorAll('.application.dialog')].pop().querySelector('button[data-action="cancel"]')?.click();
  await Promise.race([p, new Promise(r => setTimeout(r, 1500))]);
  return res;
});
console.log('DialogV2 probe:', JSON.stringify(probe));

const data = await page.evaluate(async () => {
  try {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); }
    const A = globalThis.NYCSIM._api;
    const st = A.getState();
    const bk = await A.getBackups();
    // backup all current simulation documents + state
    const backup = await A.backupState('V1.0 baseline before v1.1 changes', st);
    const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
    const subIds = new Set([top.id, ...game.folders.filter(f => f.folder?.id === top.id).map(f => f.id)]);
    const simJs = game.journal.contents.filter(j => j.folder && subIds.has(j.folder.id));
    const mf = game.folders.find(f => f.type === 'Macro' && f.name === 'NYC SIM');
    const simMacros = game.macros.filter(m => m.folder?.id === mf?.id);
    const cat = A.loadCatalog();
    return {
      at: new Date().toISOString(),
      sys: { foundry: game.version, system: game.system.id + '@' + game.system.version, world: game.world.id, worldTitle: game.world.title, gm: game.user.name },
      totals: { scenes: game.scenes.size, actors: game.actors.size, journals: game.journal.size, pages: game.journal.contents.reduce((a, j) => a + j.pages.size, 0), macros: game.macros.size, users: game.users.size },
      sim: { journals: simJs.length, pages: simJs.reduce((a, j) => a + j.pages.size, 0), journalsList: simJs.map(j => ({ id: j.id, name: j.name, pages: j.pages.size, ownershipDefault: j.ownership?.default ?? null, folder: game.folders.get(j.folder.id)?.name })), macros: simMacros.map(m => ({ id: m.id, name: m.name })) },
      users: game.users.contents.map(u => ({ id: u.id, name: u.name, role: u.role })),
      otherMacros: game.macros.filter(m => m.folder?.id !== mf?.id).map(m => ({ id: m.id, name: m.name })),
      catalog: { events: cat.events.length, personal: cat.personal.length, rumors: cat.rumors.length, districts: cat.districts.length, factions: cat.factions.length, clocks: cat.clocks.length, npc: cat.npcs.length, repeatCounts: cat.events.reduce((a, e) => { a[e.repeat] = (a[e.repeat] || 0) + 1; return a; }, {}) },
      state: st,
      backupsCountAfter: (await A.getBackups()).length,
      backupId: backup.id,
    };
  } catch (e) { return { error: String(e?.stack || e) }; }
});
if (data.error) { console.log('BASELINE ERROR', data.error); }
else {
  fs.writeFileSync(path.join(outDir, 'baseline-v11.json'), JSON.stringify(data, null, 1));
  console.log('BASELINE', JSON.stringify({ totals: data.totals, sim: { journals: data.sim.journals, pages: data.sim.pages, macros: data.sim.macros.length }, users: data.users, repeatCounts: data.catalog.repeatCounts, started: data.state.campaign.started, hist: data.state.eventHistory.length, backups: data.backupsCountAfter }, null, 1));
}
await browser.close();
