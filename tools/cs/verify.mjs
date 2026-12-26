// Independent final verification of the live world after installation & tests.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4500));
const needJoin = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (needJoin) {
  await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
}
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 2000));
const r = await page.evaluate(async () => {
  const out = {};
  const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
  if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); }
  const A = globalThis.NYCSIM._api; const chk = A.checkInstallation(); const st = A.getState(); const cat = A.loadCatalog();
  out.sys = { foundry: game.version, system: game.system.id + '@' + game.system.version, world: game.world.id, worldTitle: game.world.title, user: game.user.name, isGM: game.user.isGM };
  out.totals = { actors: game.actors.size, journals: game.journal.size, macros: game.macros.size, scenes: game.scenes.size };
  const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
  const sub = game.folders.filter(f => f.type === 'JournalEntry' && f.folder?.id === top.id).map(f => f.name);
  out.folderTree = { top: top?.name, sub };
  const ids = new Set([top.id, ...game.folders.filter(f => f.folder?.id === top.id).map(f => f.id)]);
  const js = game.journal.contents.filter(j => j.folder && ids.has(j.folder.id));
  out.journals = js.sort((a, b) => a.name.localeCompare(b.name)).map(j => ({ name: j.name, pages: j.pages.size, gmOnly: (j.ownership?.default ?? 0) === 0, inFolder: game.folders.get(j.folder.id)?.name }));
  out.journalCount = js.length; out.pageCount = js.reduce((a, j) => a + j.pages.size, 0);
  const mf = game.folders.find(f => f.type === 'Macro' && f.name === 'NYC SIM');
  out.macros = game.macros.filter(m => m.folder?.id === mf?.id).map(m => m.name).sort();
  out.macroFolder = mf?.name;
  out.check = chk;
  out.catalog = { events: cat.events.length, personal: cat.personal.length, rumors: cat.rumors.length, districts: cat.districts.length, factions: cat.factions.length, clocks: cat.clocks.length, npc: cat.npcs.length, archetypes: cat.archetypes.length, relations0: cat.relations.length, chars: Object.keys(cat.meta?.characters || {}) };
  out.personalByChar = {}; for (const e of cat.personal) out.personalByChar[e.character] = (out.personalByChar[e.character] || 0) + 1;
  out.rumorsByCat = {}; for (const x of cat.rumors) out.rumorsByCat[x.cat] = (out.rumorsByCat[x.cat] || 0) + 1;
  out.catCounts = cat.catCounts;
  out.state = { started: st.campaign.started, campaign: st.campaign, hist: st.eventHistory.length, active: st.activeEvents.length, rumors: st.rumors.length, backups: (await A.getBackups()).length, lastUpdate: st.lastUpdate, clocks: Object.fromEntries(Object.entries(st.clocks).map(([k, v]) => [k, v.active + ':' + v.value])), districts: Object.fromEntries(Object.entries(st.districts).map(([k, v]) => [k, Object.values(v).join('')])), factions: Object.fromEntries(Object.entries(st.factions).map(([k, v]) => [k, [v.influence, v.resources, v.activity, v.cohesion, v.suspicion, v.heat].join('')])) };
  out.stateMirror = (() => { const p = cat.stateRef && game.journal.get(cat.stateRef.journalId)?.pages.get(cat.stateRef.pageId); return p ? p.text.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300) : null; })();
  out.historyMirror = (() => { const p = cat.historyRef && game.journal.get(cat.historyRef.journalId)?.pages.get(cat.historyRef.pageId); return p ? p.text.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(-160) : null; })();
  const pool = game.folders.find(f => f.type === 'Actor' && f.name === 'NYC SIM — Пул типажей');
  out.pool = { folder: pool?.name, parent: pool?.folder?.name, grand: pool?.folder?.folder?.name, actors: pool ? game.actors.filter(a => a.folder?.id === pool.id).map(a => a.name) : [] };
  out.playersFolder = game.folders.get('Td8Lnd0EPbkHUqem')?.name; out.players = game.actors.filter(a => a.folder?.id === 'Td8Lnd0EPbkHUqem').map(a => a.name + ' [' + a.type + ']');
  out.encFolder = game.folders.get('x31e5aKzpPeR40RB')?.name; const encSub = game.folders.filter(f => f.folder?.id === 'x31e5aKzpPeR40RB').map(f => f.id);
  out.encounters = game.journal.filter(j => j.folder && encSub.includes(j.folder.id)).length;
  out.otherMacros = game.macros.filter(m => m.folder?.id !== mf?.id).length;
  out.chatTestLeftovers = game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || '')).length;
  out.worldFlagKeys = Object.keys(game.world.flags || {});
  return out;
});
fs.writeFileSync('C:/Users/user1/.config/freebuff-desktop/local-projects/713cd0eb-d58c-4c17-b9e5-faa3c0e90dde/repo/work/cs-src/verify-result.json', JSON.stringify(r, null, 1));
console.log(JSON.stringify(r, null, 1));
await browser.close();
