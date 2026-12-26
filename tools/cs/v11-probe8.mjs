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
const meta = await page.evaluate(async () => {
  let u = game.users.find(x => x.name === 'NYCSIM_QA_PLAYER');
  if (!u) u = await game.users.documentClass.create({ name: 'NYCSIM_QA_PLAYER', role: 1 });
  const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
  const subIds = new Set([top.id, ...game.folders.filter(f => f.folder?.id === top.id).map(f => f.id)]);
  const simJs = game.journal.contents.filter(j => j.folder && subIds.has(j.folder.id));
  const state = game.journal.contents.find(j => j.name.startsWith('00 — CITY'));
  const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
  return { qaId: u.id, stateId: state.id, statePageId: state.pages.contents[0].id, secret: 'Полное состояние хранится в постоянном хранилище', coreId: core.id, simFolderId: top.id, simJournalNames: simJs.map(j => j.name) };
});
const ctx2 = await browser.createBrowserContext();
const p2 = await ctx2.newPage(); await p2.setViewport({ width: 1440, height: 900 });
p2.on('console', m => { if (m.type() === 'error') console.log('  [p2 err]', m.text().slice(0, 200)); });
await login(p2, meta.qaId);
const res = await p2.evaluate(async (m) => {
  const out = { user: game.user.name, role: game.user.role, isGM: game.user.isGM };
  // 1) sidebar journal directory
  const tabs = [...document.querySelectorAll('#sidebar [data-tab]')];
  out.sidebarTabs = tabs.map(t => t.dataset.tab);
  const jtab = tabs.find(t => /journal/i.test(t.dataset.tab || ''));
  if (jtab) jtab.click();
  await new Promise(r => setTimeout(r, 900));
  const sb = document.querySelector('#sidebar');
  out.sidebarFolders = [...sb.querySelectorAll('.folder .folder-name, .folder-header h3, .folder-header h2, [data-folder-id]')].map(x => (x.textContent || '').trim()).filter(Boolean).slice(0, 25);
  out.sidebarJournalLinks = [...sb.querySelectorAll('li.document, .document.journal, [data-document-id]')].map(x => x.textContent.trim().slice(0, 40)).slice(0, 20);
  out.sidebarHasSim = /CITY SIMULATION|CITY SIMULATION CONTROL/.test(sb.innerText || '');
  // 2) direct ID access data-level
  const j = game.journal.get(m.stateId);
  out.jExists = !!j;
  out.pageExists = !!(j && j.pages.get(m.statePageId));
  out.pageTextLen = j ? String(j.pages.contents[0]?.text?.content || '').length : 0;
  out.pageHasSecret = j ? String(j.pages.contents[0]?.text?.content || '').includes(m.secret) : null;
  // 3) open sheet from console
  let sheetErr = null;
  try { if (j) await j.sheet.render(true); } catch (e) { sheetErr = String(e.message || e); }
  await new Promise(r => setTimeout(r, 1200));
  const wins = [...document.querySelectorAll('.application.sheet.journal, .application.journal-sheet, .journal-sheet, .application')].map(w => ({ cls: (w.className || '').slice(0, 50), title: (w.querySelector('.window-title')?.textContent || '').trim(), len: (w.innerText || '').length, hasSecret: (w.innerText || '').includes(m.secret), head: (w.innerText || '').slice(0, 120).replace(/\s+/g, ' ') }));
  out.sheetErr = sheetErr; out.windows = wins;
  out.domHasSecret = document.body.innerText.includes(m.secret);
  // 4) raw world settings readable?
  try { const ws = game.settings.storage?.get?.('world'); out.worldSettingsType = ws ? ws.constructor.name : 'none'; out.worldStateReadable = ws ? !!ws.get('citySimulation.state') : null; out.worldStateLen = ws ? JSON.stringify(ws.get('citySimulation.state') || null).length : null; } catch (e) { out.settingsErr = String(e.message || e); }
  try { out.gameDataKeys = Object.keys(game.data || {}).slice(0, 40); out.dataSettingsLen = JSON.stringify(game.data?.settings || null)?.length || 0; } catch (e) {}
  // 5) macro access
  const mac = game.macros.get(m.coreId);
  out.macroExists = !!mac; out.macroCmdLen = mac ? String(mac.command).length : 0; out.macroOwn = mac ? mac.ownership : null;
  let execRes = null; try { execRes = mac ? await mac.execute() : 'no macro'; } catch (e) { execRes = 'ERR ' + String(e.message || e); }
  out.macroExecute = typeof execRes === 'string' ? execRes.slice(0, 120) : JSON.stringify(execRes || null);
  await new Promise(r => setTimeout(r, 800));
  out.notesAfterExec = [...document.querySelectorAll('#notifications li')].map(x => x.innerText.slice(0, 140));
  out.nycsim = typeof globalThis.NYCSIM;
  return out;
}, meta);
const { sidebarFolders, ...rest } = res;
console.log('PLAYER8', JSON.stringify(rest).slice(0, 3500));
console.log('sidebarFoldersCount', sidebarFolders.length, 'hasSimFolder', sidebarFolders.some(x => /CITY SIMULATION/.test(x)));
await page.evaluate(async () => { for (const u of game.users.contents.filter(u => /^NYCSIM_QA_/.test(u.name))) { try { await u.delete(); } catch (e) {} } });
await browser.close();
