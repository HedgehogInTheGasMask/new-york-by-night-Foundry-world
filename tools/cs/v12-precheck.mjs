// Safe pre-check: loads the v1.2 engine source in a GM browser page WITHOUT changing the world.
// Verifies: engine loads, public/secret access when locked, Web Crypto roundtrip (AES-GCM + PBKDF2), unique IVs, tamper detection.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const src = fs.readFileSync('../work/cs-src/engine.js', 'utf8');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 300)));
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await sleep(4500);
const needJoin = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
if (needJoin) { await page.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, GM); await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click()); }
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(2000);
const r = await page.evaluate(async (engineSrc) => {
  const out = {};
  try {
    globalThis.NYCSIM = null;
    const fn = new Function('return (async () => {' + engineSrc + '\n})()'); await fn();
    const N = globalThis.NYCSIM; const A = N._api;
    out.version = N.version;
    out.vault = { exists: A.vaultExists(), ready: A.vaultReady(), status: A.vaultStatus().status };
    const cat = A.loadCatalog(true);
    out.catalog = { events: cat.events.length, personal: cat.personal.length, rumors: cat.rumors.length, npcs: cat.npcs.length, districts: cat.districts.length, factions: cat.factions.length, clocks: cat.clocks.length, hasGm: !!cat.eventById['V-019'].gm, unique: cat.events.filter(e => e.repeat === 'unique').length };
    out.locked = { state: A.getState(), health: A.storageHealth(), chk: (() => { const c = A.checkInstallation(); return { ok: c.ok, missing: c.missingMacros, counts: c.counts }; })() };
    const C = A.vaultCrypto; const t0 = performance.now();
    const salt = C.b64enc(crypto.getRandomValues(new Uint8Array(16)));
    const key = await C.derive('Precheck#Password-2026', salt, C.ITER);
    const t1 = performance.now();
    const e1 = await C.enc(key, JSON.stringify({ marker: C.canary(), text: 'секрет' }), 'rec-1');
    const e2 = await C.enc(key, JSON.stringify({ marker: C.canary(), text: 'секрет' }), 'rec-1');
    const t2 = performance.now();
    const d1 = JSON.parse(await C.dec(key, e1, 'rec-1'));
    const tampered = { iv: e1.iv, ct: C.b64enc((() => { const u = C.b64dec(e1.ct); u[5] ^= 0x01; return u; })()) };
    let tamperFails = false; try { await C.dec(key, tampered, 'rec-1'); } catch (e) { tamperFails = true; }
    let wrongAadFails = false; try { await C.dec(key, e1, 'rec-2'); } catch (e) { wrongAadFails = true; }
    const wrongKey = await C.derive('WrongPassword', salt, C.ITER);
    let wrongPwFails = false; try { await C.dec(wrongKey, e1, 'rec-1'); } catch (e) { wrongPwFails = true; }
    out.crypto = { kdfMs: Math.round(t1 - t0), encDecMs: Math.round(t2 - t1), iter: C.ITER, roundtrip: d1.marker === C.canary(), uniqueIv: e1.iv !== e2.iv, ctDiffers: e1.ct !== e2.ct, tamperFails, wrongAadFails, wrongPwFails, testKeyExtractable: key.extractable };
    // locked export must throw
    let exportLocked = null; try { await A.exportStateJson({}); exportLocked = 'NO_THROW'; } catch (e) { exportLocked = e.code || String(e.message); }
    out.exportLocked = exportLocked;
    // repeat engine load error free?
    out.ok = true;
  } catch (e) { out.ok = false; out.error = String(e && e.stack || e).slice(0, 900); }
  return out;
}, src);
console.log('PRECHECK', JSON.stringify(r, null, 1).slice(0, 2600));
await browser.close();
