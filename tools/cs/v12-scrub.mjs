// Repairs the V1.2 migration: removes leftover plaintext secret keys from simulation journal page flags
// (Foundry merges flag updates, so the whole flag scope is deleted and re-set with public-only fields).
// Usage: VAULT_PW='...' node cs/v12-scrub.mjs
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const PW = process.env.VAULT_PW || '';
if (!PW) { console.error('VAULT_PW missing'); process.exit(1); }
const src = fs.readFileSync('../work/cs-src/engine.js', 'utf8');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 200)));
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
const nj = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (nj) { await page.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, GM); await page.evaluate(() => [...document.querySelectorAll('button')].find(x => /JOIN GAME SESSION/i.test(x.textContent))?.click()); }
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1500);
const r = await page.evaluate(async (engineSrc, pw) => {
  const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
  const fn = new Function('return (async () => {' + engineSrc + '\n})()'); await fn();
  const A = globalThis.NYCSIM._api; const out = {};
  const ok = await A.vaultUnlock(pw); out.unlock = { ok: ok.ok, records: ok.records };
  if (!ok.ok) return out;
  out.scrub = await A.vaultScrubPages();
  // world-wide scan of everything the client can read (GM view)

  const cat = A.loadCatalog(true);
  out.afterUnlock = { eventsWithGm: cat.events.filter(e => typeof e.gm === 'string' && e.gm.length > 0).length, rumorsWithTruth: cat.rumors.filter(r => r.truth !== undefined).length, npcWithSecrets: cat.npcs.filter(n => n.plans || n.faction || n.roles || n.status).length, facPlans: cat.factions.every(f => Array.isArray(f.plans)), distStats: cat.districts.every(d => !!d.stats), clockStages: cat.clocks.every(c => Array.isArray(c.stages)) };
  out.scanWorld = { canary: 0, truth: 0, gmField: 0, pages: 0, journals: 0, actors: 0 };
  const scan = (t) => { if (t.includes('NYCSIM_PRIVATE_CANARY_2026_01')) out.scanWorld.canary++; if (/"truth"\s*:/.test(t)) out.scanWorld.truth++; if (/"gm"\s*:/.test(t)) out.scanWorld.gmField++; };
  for (const j of game.journal.contents) { out.scanWorld.journals++; scan(JSON.stringify(j.flags || {})); for (const p of j.pages.contents) { out.scanWorld.pages++; scan(String(p.text?.content || '') + JSON.stringify(p.flags || {})); } }
  for (const a of game.actors.contents) { out.scanWorld.actors++; scan(JSON.stringify(a.flags || {}) + String(a.system?.biography || '') + String(a.system?.description || '') + String(a.system?.notes || '')); }
  for (const m of game.macros.contents) scan(String(m.command || '') + JSON.stringify(m.flags || {}));
  for (const s of game.scenes.contents) scan(JSON.stringify(s.flags || {}));
  try { out.settingsScan = { state: game.settings.get('citySimulation', 'state'), backups: game.settings.get('citySimulation', 'backups') }; } catch (e) { out.settingsScan = 'not registered'; }
  A.vaultLock(true);
  return out;
}, src, PW);
console.log(JSON.stringify(r, null, 1).slice(0, 3000));
fs.writeFileSync('../work/cs-src/v12-scrub-result.json', JSON.stringify(r, null, 1));
await browser.close();
