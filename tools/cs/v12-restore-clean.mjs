// Recovery helper: restores the encrypted Vault container from work/cs-src/v12-vault-snapshot.json
// and removes V1.2 test traces (QA user, QA chat hooks, nightly shell pages). Does not need the password for restore;
// optionally verifies unlock with VAULT_PW.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const PW = process.env.VAULT_PW || '';
const snapJson = fs.readFileSync('../work/cs-src/v12-vault-snapshot.json', 'utf8');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
const nj = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (nj) { await page.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, GM); await page.evaluate(() => [...document.querySelectorAll('button')].find(x => /JOIN GAME SESSION/i.test(x.textContent))?.click()); }
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1500);
const r = await page.evaluate(async (snapJson, pw) => {
  const out = { errors: [] };
  for (const m of game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || ''))) { try { await m.delete(); out.chats = (out.chats || 0) + 1; } catch (e) { out.errors.push('chat ' + e.message); } }
  const j17 = game.journal.getName('17 — Ночные отчёты (GM)');
  if (j17) { const pages = j17.pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport').map(p => p.id); if (pages.length) { await j17.deleteEmbeddedDocuments('JournalEntryPage', pages); out.pages = pages.length; } }
  for (const u of game.users.contents.filter(u => /^NYCSIM_QA_/.test(u.name))) { try { await u.delete(); out.users = (out.users || 0) + 1; } catch (e) { out.errors.push('user ' + e.message); } }
  const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
  await vp.update({ 'flags.-=citySimulation': null });
  await vp.update({ 'flags.citySimulation': JSON.parse(snapJson) });
  const vp2 = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
  out.records = Object.keys(vp2.flags.citySimulation.records).length; out.stateRev = vp2.flags.citySimulation.vault.meta.stateRev;
  // prune test archives from the vault backup page: keep only archives that contain the pre-migration snapshot
  const bp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vaultBackup');
  if (bp) { const arch = bp.flags.citySimulation.archives || []; const kept = arch.filter(a => a.container?.records?.premigration); if (kept.length !== arch.length) { await bp.update({ 'flags.-=citySimulation': null }); await bp.update({ 'flags.citySimulation': { kind: 'vaultBackup', archives: kept } }); out.prunedArchives = arch.length - kept.length; } out.archives = kept.length; }
  if (pw) {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    try { if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); } } catch (e) { out.errors.push('engine ' + e.message); }
    const A = globalThis.NYCSIM?._api; if (A) {
      const u = await A.vaultUnlock(pw); out.unlock = u.ok;
      if (u.ok) { const st = await A.ensureState(); out.state = { rev: st.rev, started: st.campaign.started, hist: st.eventHistory.length }; A.vaultLock(true); }
    }
  }
  return out;
}, snapJson, PW);
console.log('RESTORE_CLEAN', JSON.stringify(r));
await browser.close();
