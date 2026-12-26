// Retake the canary screenshot without a toast covering the canary record (read-only: state is not saved).
import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const PW = process.env.VAULT_PW || '';
const shotDir = 'C:/Users/user1/.config/freebuff-desktop/local-projects/5caa15b3-17c6-4a72-8587-d3bcddcffa74/screenshots/citysim';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 120000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
const nj = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (nj) { await page.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, GM); await page.evaluate(() => [...document.querySelectorAll('button')].find(x => /JOIN GAME SESSION/i.test(x.textContent))?.click()); }
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1500);
const r = await page.evaluate(async (pw) => {
  const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
  const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn();
  const A = globalThis.NYCSIM._api; const u = await A.vaultUnlock(pw); if (!u.ok) return { err: u.code };
  const st = await A.ensureState(); const saved = JSON.stringify(st);
  // in-memory only (no saveState): make the dashboard think the campaign is configured so no setup dialog appears
  Object.assign(st.campaign, { started: true, date: '2000-01-14', time: '22:00', currentDistrict: 'les', nightIndex: 1 });
  A.loadCatalog();
  await game.macros.getName('NYC SIM — DASHBOARD').execute();
  await new Promise(r => setTimeout(r, 1200));
  const tab = [...document.querySelectorAll('.nycsim-app .nycsim-tab')].find(b => b.dataset.tab === 'vault'); tab.click();
  await new Promise(r => setTimeout(r, 700));
  const c = document.querySelector('.nycsim-app .nycsim');
  const h = [...c.querySelectorAll('h3')].find(x => /Canary/.test(x.textContent));
  h.scrollIntoView({ block: 'start' });
  c.scrollTop = Math.max(0, c.scrollTop - 110);
  await new Promise(r => setTimeout(r, 300));
  const txt = c.innerText;
  return { canaryVisible: txt.includes('NYCSIM_PRIVATE_CANARY_2026_01'), savedInVault: saved === JSON.stringify(await A.ensureState().catch(() => '{}')), rev: A.vaultStatus().stateRev };
}, PW);
console.log('SHOTFIX', JSON.stringify(r));
await page.evaluate(() => { document.querySelector('.nycsim-app .nycsim').scrollIntoView?.(); });
await page.screenshot({ path: shotDir + '/v12-05-canary-result.png' });
console.log('shot v12-05-canary-result.png (clean)');
await browser.close();
