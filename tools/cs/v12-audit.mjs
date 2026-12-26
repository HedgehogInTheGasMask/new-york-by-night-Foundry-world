// V1.2 audit probe: what GM secrets exist in the live world and what a Player client receives.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const outFile = '../work/cs-src/v12-audit.json';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
async function login(p, userId) {
  await p.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
  await sleep(4500);
  const needJoin = await p.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
  if (needJoin) {
    await p.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, userId);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
  }
  await p.waitForFunction('window.game?.ready === true', { timeout: 240000 });
  await sleep(1800);
}
const res = {};
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
await login(page, GM);
res.gm = await page.evaluate(async () => {
  const out = {};
  const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
  const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn();
  const A = NYCSIM._api; const cat = A.loadCatalog(); const st = A.getState(); const backups = await A.getBackups();
  const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
  const subIds = []; const walk = (id) => { for (const f of game.folders) if (f.type === 'JournalEntry' && f.folder?.id === id) { subIds.push(f.id); walk(f.id); } }; walk(top.id);
  const all = new Set([top.id, ...subIds]);
  const js = game.journal.contents.filter(j => j.folder && all.has(j.folder.id));
  out.folders = game.folders.filter(f => f.type === 'JournalEntry' && (f.id === top.id || all.has(f.id))).map(f => ({ id: f.id, name: f.name, parent: f.folder?.name || null }));
  out.journals = js.map(j => ({ id: j.id, name: j.name, folder: j.folder?.name, ownership: j.ownership, pages: j.pages.contents.map(p => ({ id: p.id, name: p.name, textLen: String(p.text?.content || '').length, flagKind: p.flags?.citySimulation?.kind || null, flagDataLen: p.flags?.citySimulation?.data ? JSON.stringify(p.flags.citySimulation.data).length : 0 })) }));
  out.settings = { stateBytes: JSON.stringify(st || null).length, stateRev: st?.rev, stateStarted: st?.campaign?.started, backupsCount: backups.length, backupsBytes: JSON.stringify(backups).length };
  out.macros = game.macros.filter(m => /^NYC SIM/.test(m.name)).map(m => ({ name: m.name, commandLen: m.command.length, ownership: m.ownership?.default ?? null }));
  // catalog shapes
  const keys = (o) => Object.keys(o || {});
  out.catalog = { events: cat.events.length, personal: cat.personal.length, rumors: cat.rumors.length, npcs: cat.npcs.length, factions: cat.factions.length, clocks: cat.clocks.length, districts: cat.districts.length };
  out.samples = {
    event_v019: cat.eventById['V-019'], event_ny008: cat.eventById['NY-008'], personal_rion01: cat.eventById['PE-RION-01'],
    rumor_r050: cat.rumorById['R-050'], rumor_r001: cat.rumorById['R-001'], npc0: cat.npcs[0], npc1: cat.npcs[1], faction_camarilla: cat.factionById['camarilla'], faction_progenitors: cat.factionById['progenitors'],
    clock_masquerade: cat.clockById['masquerade'], district_les: cat.districtById['les'],
    metaKeys: keys(cat.meta), meta_characters: cat.meta?.characters, meta_relations0: (cat.meta?.relations || [])[0], meta_archetypes0: (cat.meta?.archetypes || [])[0], defaultConfig: cat.meta?.defaultConfig,
  };
  out.eventFieldSet = [...new Set(cat.events.flatMap(e => Object.keys(e)))].sort();
  out.personalFieldSet = [...new Set(cat.personal.flatMap(e => Object.keys(e)))].sort();
  out.rumorFieldSet = [...new Set(cat.rumors.flatMap(e => Object.keys(e)))].sort();
  out.npcFieldSet = [...new Set(cat.npcs.flatMap(e => Object.keys(e)))].sort();
  out.factionFieldSet = [...new Set(cat.factions.flatMap(e => Object.keys(e)))].sort();
  out.clockFieldSet = [...new Set(cat.clocks.flatMap(e => Object.keys(e)))].sort();
  out.districtFieldSet = [...new Set(cat.districts.flatMap(e => Object.keys(e)))].sort();
  // actors / scenes leak check
  const players = game.folders.get('Td8Lnd0EPbkHUqem')?.name;
  out.playerActors = game.actors.contents.filter(a => a.folder?.id === 'Td8Lnd0EPbkHUqem').map(a => ({ name: a.name, type: a.type, bioLen: String(a.system?.biography || (a.system?.biography?.value) || '').length, keys: Object.keys(a.system || {}).slice(0, 12) }));
  out.scenesFlags = game.scenes.size;
  out.chatCount = game.messages.size;
  return out;
});
console.log('GM audit done: journals', res.gm.journals.length, 'pages', res.gm.journals.reduce((a, j) => a + j.pages.length, 0));

// ---------- player client ----------
const qa = await page.evaluate(async () => { let u = game.users.find(x => x.name === 'NYCSIM_QA_PLAYER'); if (!u) u = await game.users.documentClass.create({ name: 'NYCSIM_QA_PLAYER', role: 1 }); return { id: u.id, name: u.name, role: u.role }; });
let pp = null;
try {
  pp = await (await browser.createBrowserContext()).newPage(); await pp.setViewport({ width: 1440, height: 900 });
  await login(pp, qa.id);
  res.player = await pp.evaluate(() => {
    const out = {};
    out.user = { name: game.user.name, role: game.user.role, isGM: game.user.isGM };
    out.collections = { journals: game.journal.size, actors: game.actors.size, scenes: game.scenes.size, macros: game.macros.size, items: game.items?.size, tables: game.tables?.size, messages: game.messages?.size };
    // any journal page with citySimulation flags
    const pages = [];
    for (const j of game.journal.contents) for (const p of j.pages.contents) { const f = p.flags?.citySimulation; if (f) pages.push({ journal: j.name, page: p.name, kind: f.kind || null, hasData: !!f.data, dataLen: f.data ? JSON.stringify(f.data).length : 0, textLen: String(p.text?.content || '').length }); }
    out.simFlagPages = { count: pages.length, kinds: pages.reduce((a, p) => { a[p.kind || 'none'] = (a[p.kind || 'none'] || 0) + 1; return a; }, {}), sample: pages.slice(0, 4), textTotal: pages.reduce((a, p) => a + p.textLen, 0) };
    // secrets in journal text / flags delivered to player
    const markers = ['GM-описание', 'Достоверность', 'Прогениторы', 'Нейроинтерфейс', 'Melatropin', 'тайно', 'Скрытые планы', 'Планы:'];
    const fullText = game.journal.contents.map(j => j.pages.contents.map(p => String(p.text?.content || '')).join(' ')).join(' ');
    const fullFlags = JSON.stringify(game.journal.contents.map(j => j.pages.contents.map(p => ({ n: p.name, f: p.flags }))));
    out.leak = { journalsTextChars: fullText.length, flagsChars: fullFlags.length, markerHits: markers.map(m => m + ':' + (fullText.split(m).length - 1)) };
    // direct sample of event V-019 page flag
    let sample = null; for (const j of game.journal.contents) for (const p of j.pages.contents) { const f = p.flags?.citySimulation; if (f?.kind === 'event' && (f.data || f).id === 'V-019') sample = { journal: j.name, page: p.name, keys: Object.keys(f.data || f), gm: String((f.data || f).gm || '').slice(0, 80) }; }
    out.sampleV019 = sample;
    // macros: CORE source available?
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    out.macros = { count: game.macros.size, simNames: game.macros.contents.filter(m => /^NYC SIM/.test(m.name)).map(m => m.name), coreLen: core ? core.command.length : null, coreHasCatalog: core ? /Melatropin|PRIVATE CANARY|cons\s*:/.test(core.command) : null };
    // settings visible to player?
    out.settings = { registered: [...game.settings.settings.entries()].filter(([, v]) => v.namespace === 'citySimulation').length };
    try { out.settings.dataKeys = Object.keys(game.data?.settings || {}); } catch (e) { out.settings.dataKeys = 'err'; }
    try { out.settings.storageWorld = Object.keys(game.settings.storage?.get?.('world') || {}).slice(0, 40); } catch (e) { out.settings.storageWorld = 'err:' + String(e.message).slice(0, 60); }
    try { const raw = JSON.stringify(game.data?.settings || {}); out.settings.simInDataSettings = raw.includes('citySimulation'); } catch (e) {}
    // ACTORS: player actors system text
    out.actors = { playersFolder: (() => { const f = game.folders.get('Td8Lnd0EPbkHUqem'); return game.actors.contents.filter(a => a.folder?.id === f?.id).map(a => ({ name: a.name, type: a.type, sysLen: JSON.stringify(a.system || {}).length })); })() };
    out.world = { flags: JSON.stringify(game.world?.flags || {}).length, simWorldFlag: JSON.stringify(game.world?.flags?.citySimulation || null).slice(0, 80) };
    return out;
  });
} catch (e) { res.playerError = String(e && e.stack || e).slice(0, 500); }
try { if (pp) { await pp.close(); await sleep(600); } } catch (e) {}
try { await page.evaluate(async (id) => { const u = game.users.get(id); if (u) await u.delete(); }, qa.id); } catch (e) {}
res.usersAfter = await page.evaluate(() => game.users.contents.map(u => u.name));
fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
console.log('audit saved', outFile);
await browser.close();
