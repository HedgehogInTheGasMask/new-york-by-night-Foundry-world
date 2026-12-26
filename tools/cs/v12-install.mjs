// V1.2 installer/migrator: upgrades the live V1.1 world to the encrypted GM Vault.
// Usage: VAULT_PW='...' node cs/v12-install.mjs   (password is read from env only; never written to files)
// Order: 1) local pre-migration backup dump -> 2) migration inside the GM browser -> 3) macros update -> 4) reload + verify.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(root, 'work/cs-src');
const preDir = path.join(outDir, 'premigration');
fs.mkdirSync(preDir, { recursive: true });
const SIM_VERSION = '1.2.0';
const GM = 'WNj5Mv29EjUwMEKH';
const PW = process.env.VAULT_PW || '';
if (!PW || PW.length < 8) { console.error('VAULT_PW env var missing or too short (min 8, recommended 12+).'); process.exit(1); }
const engineSource = fs.readFileSync(path.join(outDir, 'engine.js'), 'utf8');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const BOOT = (name, call) => `// ${name}
(async () => {
  try {
    if (!game.user?.isGM) { ui.notifications.error("NYC SIM: макрос доступен только ГМ."); return; }
    const core = game.macros.getName("NYC SIM — CORE (ENGINE)");
    if (!core) { ui.notifications.error("NYC SIM: не найден служебный макрос NYC SIM — CORE (ENGINE)."); return; }
    if (!globalThis.NYCSIM || globalThis.NYCSIM.version !== "1.2.0") {
      const fn = new Function("return (async () => {" + core.command + "\\n})()");
      await fn();
    }
    if (!game.user?.isGM) return;
    await globalThis.NYCSIM.${call};
  } catch (e) { console.error("NYC SIM", e); if (globalThis.NYCSIM?.reportError) { try { await globalThis.NYCSIM.reportError(e); return; } catch (_) {} } ui.notifications.error("NYC SIM: " + (e?.message ?? e)); }
})();`;
const MACROS = [
  ['NYC SIM — INIT', 'init()', 'icons/svg/gear.svg'],
  ['NYC SIM — DASHBOARD', 'openDashboard()', 'icons/svg/window.svg'],
  ['NYC SIM — ROLL EVENT', 'rollEvent()', 'icons/svg/d20-grey.svg'],
  ['NYC SIM — ADVANCE TIME', 'advanceTime()', 'icons/svg/clockwork.svg'],
  ['NYC SIM — RESOLVE EVENT', 'resolveEvent()', 'icons/svg/checklist.svg'],
  ['NYC SIM — UPDATE DISTRICT', 'updateDistrict()', 'icons/svg/map.svg'],
  ['NYC SIM — UPDATE FACTION', 'updateFaction()', 'icons/svg/hierarchy.svg'],
  ['NYC SIM — RUMOR NETWORK', 'rumorNetwork()', 'icons/svg/eye.svg'],
  ['NYC SIM — BACKUP', 'backup()', 'icons/svg/save.svg'],
  ['NYC SIM — RESTORE', 'restore()', 'icons/svg/undo.svg'],
  ['NYC SIM — NIGHTLY REPORT', 'nightlyReport()', 'icons/svg/book.svg'],
  ['NYC SIM — VAULT BACKUP', 'vaultBackup()', 'icons/svg/padlock.svg'],
  ['NYC SIM — VAULT RESTORE', 'vaultRestore()', 'icons/svg/key.svg'],
];

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 200)));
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
await login(page, GM);
const summary = { startedAt: new Date().toISOString() };

// ---------- 0. current state (old or new engine)
const pre = await page.evaluate(async () => {
  const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
  let engErr = null; try { if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); } } catch (e) { engErr = String(e.message || e); }
  const A = globalThis.NYCSIM?._api; const out = { engErr, version: globalThis.NYCSIM?.version || null };
  const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
  const ids = new Set([top.id]); let grew = true; while (grew) { grew = false; for (const f of game.folders) if (f.type === 'JournalEntry' && f.folder && ids.has(f.folder.id) && !ids.has(f.id)) { ids.add(f.id); grew = true; } }
  const js = game.journal.contents.filter(j => j.folder && ids.has(j.folder.id));
  out.journals = js.map(j => ({ id: j.id, name: j.name, folder: j.folder?.name || null, pages: j.pages.contents.map(p => ({ id: p.id, name: p.name, kind: p.flags?.citySimulation?.kind || null, text: String(p.text?.content || ''), data: p.flags?.citySimulation?.data ?? null })) }));
  out.macros = game.macros.contents.filter(m => /^NYC SIM/.test(m.name)).map(m => ({ name: m.name, len: m.command.length }));
  try { out.catalog = A.loadCatalog(true); } catch (e) { out.catalogErr = String(e.message || e); }
  try { out.state = A.getState(); } catch (e) {}
  if (!out.state) { try { out.state = game.settings.get('citySimulation', 'state'); } catch (e) { out.state = null; } }
  try { out.backups = await A.getBackups(); } catch (e) { try { out.backups = game.settings.get('citySimulation', 'backups') || []; } catch (e2) { out.backups = []; } }
  out.users = game.users.contents.map(u => u.name);
  out.hasVaultPage = js.some(j => j.pages.contents.some(p => p.flags?.citySimulation?.kind === 'vault'));
  return out;
});
if (pre.engErr) console.log('pre-load engine warning:', pre.engErr);
summary.before = { version: pre.version, journals: pre.journals?.length, pages: pre.journals?.reduce((a, j) => a + j.pages.length, 0), macros: pre.macros?.length, hasVaultPage: pre.hasVaultPage, catalogEvents: pre.catalog?.events?.length, stateRev: pre.state?.rev, started: pre.state?.campaign?.started, backups: pre.backups?.length };
console.log('BEFORE', JSON.stringify(summary.before));
if (!pre.hasVaultPage && pre.version !== '1.2.0') {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const backupFile = path.join(preDir, `v12-premigration-plaintext-backup-${stamp}.json`);
  fs.writeFileSync(backupFile, JSON.stringify({ at: new Date().toISOString(), note: 'GM local backup before V1.2 migration (plaintext, keep offline, do not commit)', journals: pre.journals, macros: pre.macros, catalog: pre.catalog, state: pre.state, backups: pre.backups }, null, 1));
  summary.localBackup = backupFile; summary.localBackupBytes = fs.statSync(backupFile).size;
  console.log('LOCAL BACKUP', backupFile, summary.localBackupBytes);

  // ---------- 1. migration (new engine in a fresh scope; keeps the GM page alive)
  const mig = await page.evaluate(async (src, pw) => {
    if (globalThis.NYCSIM && globalThis.NYCSIM.version === '1.2.0') { /* already loaded */ } else { const fn = new Function('return (async () => {' + src + '\n})()'); await fn(); }
    const A = globalThis.NYCSIM._api;
    try { const r = await A.vaultMigrate(pw); return { ok: true, result: r }; } catch (e) { return { ok: false, error: String(e && e.stack || e).slice(0, 1500) }; }
  }, engineSource, PW);
  summary.migration = mig;
  console.log('MIGRATION', mig.ok ? JSON.stringify(mig.result).slice(0, 700) : ('ERROR ' + mig.error));
  if (!mig.ok) { fs.writeFileSync(path.join(outDir, 'v12-install-result.json'), JSON.stringify(summary, null, 1)); await browser.close(); process.exit(2); }
}

// ---------- 2. macros: CORE = v1.2 engine, bootstrap macros updated, 2 new vault macros (idempotent; can run without migration)
  const mac = await page.evaluate(async (src, macros, bootFn) => {
    const BOOTFN = new Function('return ' + bootFn)();
    const mf = game.folders.find(f => f.type === 'Macro' && f.name === 'NYC SIM');
    const out = [];
    let core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    if (!core) core = await Macro.create({ name: 'NYC SIM — CORE (ENGINE)', type: 'script', command: src, folder: mf?.id || null, ownership: { default: 0 }, flags: { citySimulation: { sim: true } } });
    else await core.update({ command: src, ownership: { default: 0 } });
    out.push(['CORE', src.length]);
    for (const [name, call, img] of macros) {
      const cmd = BOOTFN(name, call);
      let m = game.macros.getName(name);
      if (!m) m = await Macro.create({ name, type: 'script', command: cmd, img, folder: mf?.id || null, ownership: { default: 0 }, flags: { citySimulation: { sim: true } } });
      else await m.update({ command: cmd, ownership: { default: 0 } });
      out.push([name, cmd.length]);
    }
    return out;
  }, engineSource, MACROS, BOOT.toString());
  summary.macros = mac;
  console.log('MACROS', JSON.stringify(mac.map(m => m[0])));

// ---------- 3. reload and verify as GM
await page.reload({ waitUntil: 'networkidle2', timeout: 120000 });
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(2000);
const verify = await page.evaluate(async (pw) => {
  const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
  const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn();
  const A = globalThis.NYCSIM._api; const out = { version: globalThis.NYCSIM.version };
  out.statusBefore = A.vaultStatus();
  out.lockedState = A.getState();
  const c1 = A.loadCatalog();
  out.lockedCatalog = { events: c1.events.length, hasGm: c1.events.some(e => !!e.gm), hasTruth: c1.rumors.some(r => r.truth !== undefined), npcFields: Object.keys(c1.npcs[0] || {}).join(',') };
  const chk0 = A.checkInstallation(); out.chk = { ok: chk0.ok, missingMacros: chk0.missingMacros, missingJournals: chk0.missingJournals, counts: chk0.counts, vault: chk0.vault };
  const wrong = await A.vaultUnlock('definitely-wrong-password');
  out.wrong = { ok: wrong.ok, code: wrong.code };
  out.statusAfterWrong = A.vaultStatus().status;
  const ok = await A.vaultUnlock(pw);
  out.unlock = { ok: ok.ok, records: ok.records, stateRev: ok.stateRev };
  out.status = A.vaultStatus().status;
  const st = await A.ensureState(); const cat = A.loadCatalog();
  const anyEv = cat.events.find(e => typeof e.gm === 'string' && e.gm) || {}; const anyRum = cat.rumors[0] || {}; const anyFac = cat.factions[0] || {}; const anyClk = cat.clocks[0] || {}; const anyDist = cat.districts[0] || {};
  out.after = { version: A.checkInstallation().simVersion, ok: A.checkInstallation().ok, counts: A.checkInstallation().counts, started: st?.campaign?.started, rev: st?.rev, stateHasHistory: Array.isArray(st?.eventHistory), gmLen: String(anyEv.gm || '').length, eventsWithGm: cat.events.filter(e => typeof e.gm === 'string' && e.gm.length > 0).length, rumorsWithTruth: cat.rumors.filter(r => r.truth !== undefined).length, rumorTruth: anyRum.truth !== undefined, npcWithSecrets: cat.npcs.filter(n => n.plans || n.faction || n.status || n.roles || n.links).length, distStats: !!anyDist.stats, facPlans: Array.isArray(anyFac.plans), clockStages: Array.isArray(anyClk.stages), personalWithGm: cat.personal.filter(e => !!e.gm).length };
  // plaintext leak scan as GM (locked view): pages text & flags
  out.scan = { canaryInPages: 0, gmSampleInPages: 0, truthInPages: 0 };
  for (const j of game.journal.contents) for (const p of j.pages.contents) { const t = String(p.text?.content || '') + JSON.stringify(p.flags || {}); if (t.includes('NYCSIM_PRIVATE_CANARY_2026_01')) out.scan.canaryInPages++; if (t.includes('прямая улика нарушения Маскарада')) out.scan.gmSampleInPages++; if (/"truth":/.test(t)) out.scan.truthInPages++; }
  try { out.oldSettings = { state: game.settings.get('citySimulation', 'state'), backups: game.settings.get('citySimulation', 'backups') }; } catch (e) { out.oldSettings = 'not registered'; }
  A.vaultLock(true);
  return out;
}, PW);
summary.verify = verify;
console.log('VERIFY', JSON.stringify(verify).slice(0, 2200));
fs.writeFileSync(path.join(outDir, 'v12-install-result.json'), JSON.stringify(summary, null, 1));
console.log('DONE');
await browser.close();
