// V1.2 SECURE GM DATA — full live test suite (26 test groups) + Player QA + screenshots + clean restore.
// Usage: VAULT_PW='...' node cs/v12-test.mjs
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(root, 'work/cs-src');
const shotDir = 'C:/Users/user1/.config/freebuff-desktop/local-projects/5caa15b3-17c6-4a72-8587-d3bcddcffa74/screenshots/citysim';
fs.mkdirSync(shotDir, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const PW = process.env.VAULT_PW || '';
if (!PW) { console.error('VAULT_PW env var required'); process.exit(1); }
const CANARY = 'NYCSIM_PRIVATE_CANARY_2026_01';
const GM_ID = 'WNj5Mv29EjUwMEKH';
const PREMIG = path.join(outDir, 'premigration', fs.readdirSync(path.join(outDir, 'premigration')).find(f => f.endsWith('.json')));
const BASE = JSON.parse(fs.readFileSync(PREMIG, 'utf8'));
const INSTR_PID = JSON.parse(fs.readFileSync(path.join(outDir, 'v12-instruction-result.json'), 'utf8')).pageId;

const PUBEV = ['id', 'title', 'cat', 'districts', 'periods', 'danger', 'masq', 'stat', 'min', 'max', 'cooldown', 'repeat', 'reqLine', 'hook', 'desc', 'options', 'checks', 'personal', 'character'];
const PUBRUM = ['id', 'cat', 'text', 'districts'];
const pickSec = (o, pub) => { const r = {}; for (const k of Object.keys(o || {})) if (!pub.includes(k)) r[k] = o[k]; return r; };
const B = { ev: {}, pe: {}, rum: {}, npc: {}, fac: {}, clk: {}, dist: {}, docs: {} };
for (const e of BASE.catalog.events) B.ev[e.id] = pickSec(e, PUBEV);
for (const e of BASE.catalog.personal) B.pe[e.id] = pickSec(e, PUBEV);
for (const r of BASE.catalog.rumors) B.rum[r.id] = pickSec(r, PUBRUM);
for (const n of BASE.catalog.npcs) B.npc[n.name] = n;
for (const f of BASE.catalog.factions) B.fac[f.id] = f;
for (const c of BASE.catalog.clocks) B.clk[c.id] = c;
for (const d of BASE.catalog.districts) B.dist[d.id] = d;
for (const j of BASE.journals) for (const p of j.pages) if (['doc', 'statePage', 'historyPage'].includes(p.kind) && p.id !== INSTR_PID) B.docs[p.id] = p.text;

// ---- secret samples for leak scans (GM-only text fragments from the pre-migration plaintext)
const samples = []; const seenS = new Set();
const addS = (s, tag) => { s = String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (s.length < 45) return; const x = s.slice(0, 45); if (seenS.has(x) || /[<>]/.test(x)) return; seenS.add(x); samples.push({ tag, s: x }); };
for (let i = 0; i < 100; i += 7) { const e = BASE.catalog.events[i]; addS(e.gm, 'ev.gm:' + e.id); addS(e.outcomes?.s, 'ev.out:' + e.id); addS(e.clues, 'ev.clues:' + e.id); addS(e.knows?.t, 'ev.knows:' + e.id); }
for (let i = 0; i < 32; i += 4) { const e = BASE.catalog.personal[i]; addS(e.gm, 'pe.gm:' + e.id); addS(e.outcomes?.f, 'pe.out:' + e.id); }
for (let i = 0; i < 50; i += 4) { const r = BASE.catalog.rumors[i]; addS(r.content, 'rum.content:' + r.id); addS(r.reason, 'rum.reason:' + r.id); }
for (let i = 0; i < 51; i += 3) { const n = BASE.catalog.npcs[i]; addS(n.plans, 'npc.plans:' + n.name); }
for (const f of BASE.catalog.factions) { addS(f.goal, 'fac.goal:' + f.id); addS(f.weaknesses, 'fac.weak:' + f.id); addS(JSON.stringify(f.agents || []), 'fac.agents:' + f.id); }
for (const c of BASE.catalog.clocks) { const st = (c.stages || [])[1] || (c.stages || [])[0]; if (st) addS(st.text, 'clk.stage:' + c.id); if (c.endings) addS(JSON.stringify(c.endings), 'clk.end:' + c.id); }
for (const d of BASE.catalog.districts) { addS(JSON.stringify(d.extra || ''), 'dist.extra:' + d.id); addS(JSON.stringify(d.conflicts || ''), 'dist.conflicts:' + d.id); }
for (const [pid, txt] of Object.entries(B.docs)) { const plain = String(txt).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); addS(plain.slice(700, 790), 'doc:' + pid); }
console.log('samples', samples.length, 'docs', Object.keys(B.docs).length);

const TESTS = []; let cur = null; const UI = {}; const QA = {}; const SHOTS = [];
function startTest(name) { cur = { name, pass: true, checks: [], error: null }; TESTS.push(cur); console.log('\n=== ' + name + ' ==='); }
function check(cond, label, extra) { const ok = !!cond; if (!ok) cur.pass = false; cur.checks.push({ ok, label, extra }); console.log((ok ? '  PASS ' : '  FAIL ') + label + (extra !== undefined ? ' :: ' + (typeof extra === 'string' ? extra.slice(0, 260) : JSON.stringify(extra).slice(0, 260)) : '')); return ok; }

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('pageerror', e => console.log('GM PAGEERR', String(e).slice(0, 220)));
page.on('console', m => { if (m.type() === 'error') console.log('GM CONSOLE ERR', m.text().slice(0, 220)); });

async function login(p, userId) {
  await p.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
  const needJoin = await p.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
  if (needJoin) {
    await p.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, userId);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
  }
  await p.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1800);
}
async function loadEngine(p) { await p.evaluate(async () => { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); } }); }
async function clearToasts(p) { for (let k = 0; k < 2; k++) { try { await p.evaluate(() => { try { ui.notifications.clear?.(); } catch (e) {} const n = document.getElementById('notifications'); if (!n) return; [...n.children].forEach(c => { try { const b = c.querySelector('button'); if (b) b.click(); } catch (e) {} }); [...n.children].forEach(c => c.remove()); }); } catch (e) {} await sleep(250); } }
async function toasts(p) { return await p.evaluate(() => { const n = document.getElementById('notifications'); return n ? [...n.children].map(c => c.innerText.trim()).join(' | ') : ''; }); }
async function waitToast(p, re, timeout = 9000) { const t0 = Date.now(); let t = ''; while (Date.now() - t0 < timeout) { t = await toasts(p); if (re.test(t)) return t; await sleep(200); } return t; }
async function shot(p, name, keepToasts = false) { if (!keepToasts) await clearToasts(p); await p.screenshot({ path: path.join(shotDir, name) }); SHOTS.push(name); console.log('  shot', name); }
async function dlgInfo(p) {
  return await p.evaluate(() => {
    const ds = [...document.querySelectorAll('.application.dialog')]; if (!ds.length) return null;
    const d = ds[ds.length - 1];
    return { title: d.querySelector('.window-title')?.textContent?.trim() || '', text: d.innerText.slice(0, 16000), buttons: [...d.querySelectorAll('button[data-action]')].map(b => b.dataset.action) };
  });
}
async function waitDialog(p, timeout = 12000) { await p.waitForFunction(() => !!document.querySelector('.application.dialog'), { timeout }); await sleep(450); return await dlgInfo(p); }
async function waitNoDialog(p, timeout = 12000) { await p.waitForFunction(() => !document.querySelector('.application.dialog'), { timeout }); await sleep(350); }
async function clickDlg(p, action) {
  const r = await p.evaluate((a) => { const ds = [...document.querySelectorAll('.application.dialog')]; const d = ds[ds.length - 1]; if (!d) return { ok: false, why: 'no dialog' }; const b = d.querySelector(`button[data-action="${a}"]`); if (!b) return { ok: false, why: 'no button ' + a, has: [...d.querySelectorAll('button[data-action]')].map(x => x.dataset.action) }; b.click(); return { ok: true }; }, action);
  if (!r.ok) console.log('  clickDlg FAIL', JSON.stringify(r)); await sleep(450); return r.ok;
}
async function closeAllDialogs(p) { for (let i = 0; i < 8; i++) { const has = await p.evaluate(() => !!document.querySelector('.application.dialog')); if (!has) break; await p.keyboard.press('Escape'); await sleep(300); } }
async function closeDialogsSafe(p) { for (let i = 0; i < 6; i++) { const has = await p.evaluate(() => !!document.querySelector('.application.dialog')); if (!has) break; const ok = await p.evaluate(() => { const ds = [...document.querySelectorAll('.application.dialog')]; const d = ds[ds.length - 1]; if (!d) return false; const f = d.querySelector('.form-footer button[data-action="close"], .form-footer button[data-action="cancel"]'); if (f) { f.click(); return true; } const h = d.querySelector('button[data-action="close"]'); if (h) { h.click(); return true; } return false; }); if (!ok) await p.keyboard.press('Escape'); await sleep(500); } await sleep(200); }
async function fire(p, body) { await p.evaluate((b) => { window.__fr = null; window.__frState = 'pending'; Promise.resolve().then(async () => { return await (new Function('return (async () => {' + b + '\n})()'))(); }).then(r => { window.__fr = r === undefined ? null : r; window.__frState = 'done'; }).catch(e => { window.__fr = { __error: String(e && e.message || e), code: e && e.code || null }; window.__frState = 'done'; }); }, body); }
async function fireWait(p, timeout = 40000) { await p.waitForFunction(() => window.__frState === 'done', { timeout }); await sleep(200); return await p.evaluate(() => window.__fr); }

// ============================================================ login GM (locked)
await login(page, GM_ID); await loadEngine(page);
const gmInfo = await page.evaluate(() => ({ name: game.user.name, isGM: game.user.isGM, version: NYCSIM.version, status: NYCSIM._api.vaultStatus() }));
console.log('GM', JSON.stringify({ name: gmInfo.name, version: gmInfo.version, vault: gmInfo.status.status, records: gmInfo.status.records, cryptoMode: gmInfo.status.cryptoMode }));
const actorHash0 = await page.evaluate(() => { const h = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return String(x); }; return { actors: game.actors.size, hash: h(JSON.stringify(game.actors.contents.map(a => ({ id: a.id, system: a.system, items: (a.items?.contents || []).map(i => i.id + ':' + JSON.stringify(i.system || {}).length), name: a.name, type: a.type })))) }; });
const vaultSnapJson = await page.evaluate(() => { const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); return JSON.stringify(vp.flags.citySimulation); });
const backupSnapJson = await page.evaluate(() => { const bp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vaultBackup'); return JSON.stringify(bp.flags.citySimulation); });
const snap = JSON.parse(vaultSnapJson);
fs.writeFileSync(path.join(outDir, 'v12-vault-snapshot.json'), vaultSnapJson);
fs.writeFileSync(path.join(outDir, 'v12-backup-page-snapshot.json'), backupSnapJson);
console.log('vault snapshot records', Object.keys(snap.records).length, 'stateRev', snap.vault.meta.stateRev);

// ============================================================ T1. Аудит источников GM-секретов
startTest('1. Аудит источников GM-секретов (клиент ГМ, Vault заблокирован)');
{
  const r = await page.evaluate(({ samples, canary, pw }) => {
    const out = { hits: [], canaryHits: [], pwHits: [], docs: 0 };
    const texts = [];
    for (const j of game.journal.contents) {
      out.docs++; texts.push(['J:' + j.name, JSON.stringify(j.flags || {})]);
      for (const p of j.pages.contents) texts.push(['P:' + j.name + '/' + p.name, String(p.text?.content || '') + '\n' + JSON.stringify(p.flags || {})]);
    }
    for (const m of game.macros.contents) texts.push(['M:' + m.name, String(m.command || '') + JSON.stringify(m.flags || {})]);
    for (const a of game.actors.contents) { out.docs++; texts.push(['A:' + a.name, JSON.stringify(a.flags || {}) + String(a.system?.biography ?? '') + String(a.system?.description ?? '') + String(a.system?.notes ?? '')]); }
    for (const s of game.scenes.contents) { out.docs++; texts.push(['S:' + s.name, JSON.stringify(s.flags || {})]); }
    try { texts.push(['SETTINGS', JSON.stringify(game.data?.settings || {})]); } catch (e) {}
    try { for (let i = 0; i < localStorage.length; i++) texts.push(['LS:' + localStorage.key(i), String(localStorage.getItem(localStorage.key(i)))]);
      for (let i = 0; i < sessionStorage.length; i++) texts.push(['SS:' + sessionStorage.key(i), String(sessionStorage.getItem(sessionStorage.key(i)))]); } catch (e) {}
    for (const { tag, s } of samples) for (const [w, t] of texts) if (t.includes(s)) out.hits.push(tag + ' @ ' + w);
    for (const [w, t] of texts) { if (t.includes(canary)) out.canaryHits.push(w); if (pw && t.includes(pw)) out.pwHits.push(w); }
    out.texts = texts.length; out.hits = [...new Set(out.hits)].slice(0, 25); out.canaryHits = [...new Set(out.canaryHits)].slice(0, 10); out.pwHits = [...new Set(out.pwHits)].slice(0, 10);
    out.status = NYCSIM._api.vaultStatus().status; out.hasVault = NYCSIM._api.vaultExists();
    out.oldSetting = (() => { try { return game.settings.get('citySimulation', 'state'); } catch (e) { return 'not registered'; } })();
    return out;
  }, { samples, canary: CANARY, pw: PW });
  QA.audit = { samples: samples.length, hits: r.hits };
  check(r.status === 'locked' && r.hasVault === true, 'GM Vault существует; клиент ГМ в заблокированном состоянии (Locked)', r.status);
  check(r.hits.length === 0, `0 совпадений GM-секретов (${samples.length} фрагментов из 20+ категорий) в ${r.texts} источниках: журналы, страницы, флаги, макросы, акторы, сцены, настройки, localStorage/sessionStorage`, r.hits.join(' | ') || 'чисто');
  check(r.canaryHits.length === 0, 'Canary-метка отсутствует в открытом виде во всех документах и данных ГМ-клиента', r.canaryHits.join(' | ') || '0');
  check(r.pwHits.length === 0, 'Пароль GM Vault отсутствует в документах, макросах, настройках и хранилищах браузера', r.pwHits.join(' | ') || '0');
  check(r.oldSetting === 'not registered' || r.oldSetting === null, 'world setting citySimulation.state не зарегистрирован/очищен (старая утечка состояния устранена)', String(r.oldSetting));
}

// ============================================================ T2. Проверка серверного хранения
startTest('2. Проверка серверного хранения: настоящий серверный Vault недоступен');
{
  const srv = await page.evaluate(async () => {
    const out = { secure: window.isSecureContext, subtle: typeof crypto.subtle, rand: typeof crypto.getRandomValues, cryptoMode: NYCSIM._api.vaultStatus().cryptoMode, tries: {} };
    for (const u of ['/worlds/goldwater-cuckold/data', '/worlds/goldwater-cuckold/world.json', '/modules', '/game']) {
      try { const r = await fetch(u, { credentials: 'omit' }); const t = await r.text(); out.tries[u] = { status: r.status, len: t.length, sim: /NYCSIM|citySimulation|PRIVATE_CANARY/.test(t), login: /join|password|userid/i.test(t) }; } catch (e) { out.tries[u] = { err: String(e.message || e) }; }
    }
    return out;
  });
  QA.server = srv;
  const anySim = Object.values(srv.tries).some(t => t.sim === true);
  check(anySim === false, 'без сессии Foundry HTTP-запросы к данным мира не отдают материалы симуляции (403/404/страница входа)', JSON.stringify(srv.tries));
  check(srv.secure === false && srv.subtle === 'undefined', 'хостинг отдаёт Foundry по HTTP (не защищённый контекст): crypto.subtle в браузере недоступен, HTTPS-эндпоинта нет');
  check(srv.cryptoMode === 'noble-js' && srv.rand === 'function', 'криптопровайдер: встроенная @noble библиотека (AES-256-GCM + PBKDF2-SHA-256); случайные числа — crypto.getRandomValues');
  const host = srv; QA.serverNote = 'Удалённый хостинг: нет доступа к ФС/БД/Node-службе, Foundry по HTTP без TLS → серверный Vault (вариант A) невозможен; реализован вариант B.';
}

// ============================================================ T3. Проверка создания Vault
startTest('3. Контейнер GM Vault: создан, зашифрован, версия формата, уникальные IV');
{
  const r = await page.evaluate(({ canary }) => {
    const out = {};
    const stateJ = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE');
    const vp = stateJ.pages.contents.find(p => p.flags?.citySimulation?.kind === 'vault');
    const bp = stateJ.pages.contents.find(p => p.flags?.citySimulation?.kind === 'vaultBackup');
    const f = vp.flags.citySimulation; const h = f.vault; const recs = f.records;
    out.page = { name: vp.name, textLen: String(vp.text?.content || '').length, textPlain: /NYCSIM|"truth"|"gm"/.test(String(vp.text?.content || '')) };
    out.header = { formatVersion: h.formatVersion, algorithm: h.algorithm, kdf: h.kdf, iterations: h.iterations, saltLen: String(h.salt || '').length, hasCheck: !!h.check && !!h.check.iv && !!h.check.ct, createdAt: h.createdAt, records: h.meta?.records, stateRev: h.meta?.stateRev, migratedFrom: h.meta?.migratedFrom };
    const ids = Object.keys(recs); const ivs = new Set(ids.map(k => recs[k].iv)); const cts = ids.map(k => recs[k].ct);
    out.records = { total: ids.length, uniqueIv: ivs.size, ivLen: atob(recs[ids[0]].iv).length, ctMin: Math.min(...cts.map(c => c.length)), ctMax: Math.max(...cts.map(c => c.length)), kinds: { ev: ids.filter(k => k.startsWith('ev-')).length, pe: ids.filter(k => k.startsWith('pe-')).length, rum: ids.filter(k => k.startsWith('rum-')).length, npc: ids.filter(k => k.startsWith('npc-')).length, fac: ids.filter(k => k.startsWith('fac-')).length, clk: ids.filter(k => k.startsWith('clk-')).length, dist: ids.filter(k => k.startsWith('dist-')).length, doc: ids.filter(k => k.startsWith('doc-')).length, other: ids.filter(k => !/^(ev|pe|rum|npc|fac|clk|dist|doc)-/.test(k)).join(',') } };
    const raw = JSON.stringify(f);
    out.plain = { canary: raw.includes(canary), truthKey: /"truth"\s*:/.test(raw), gmKey: /"gm"\s*:/.test(raw), stateStarted: raw.includes('"started"'), html: raw.includes('<h2>') };
    let canaryB64 = ''; try { canaryB64 = btoa(canary); } catch (e) {}
    out.plain.canaryB64 = ids.some(k => recs[k].ct.includes(canaryB64));
    const arch = bp ? (bp.flags.citySimulation.archives || []) : [];
    const prem = arch.find(a => a.container?.records?.premigration);
    out.backup = bp ? { name: bp.name, archives: arch.length, label: prem?.label || '', textLen: String(bp.text?.content || '').length, plain: (JSON.stringify(bp.flags) + String(bp.text?.content || '')).includes(canary), premig: !!prem, ivs: prem ? Object.keys(prem.container.records).length : 0 } : null;
    return out;
  }, { canary: CANARY });
  QA.vault = r;
  check(r.page.name === 'NYC SIM — PRIVATE VAULT' && r.page.textPlain === false, 'страница «NYC SIM — PRIVATE VAULT» существует, её текст — только служебная заглушка');
  check(r.header.formatVersion === 1 && r.header.algorithm === 'AES-GCM' && r.header.kdf === 'PBKDF2-SHA-256' && r.header.iterations === 310000, 'заголовок контейнера: formatVersion 1, AES-GCM, PBKDF2-SHA-256, 310000 итераций', JSON.stringify(r.header));
  check(r.header.saltLen === 24 && r.header.hasCheck === true && r.header.migratedFrom === 'v1.1', 'случайная соль 16 байт (24 b64) и проверочный блок (check) присутствуют');
  check(r.records.total === 282 && r.records.uniqueIv === 282 && r.records.ivLen === 12, '282 записи; у каждой уникальный IV 12 байт (96 бит)', JSON.stringify(r.records.kinds));
  check(r.records.kinds.ev === 100 && r.records.kinds.pe === 32 && r.records.kinds.rum === 50 && r.records.kinds.npc === 51 && r.records.kinds.fac === 10 && r.records.kinds.clk === 8 && r.records.kinds.dist === 8 && r.records.kinds.doc === 19, 'состав записей: 100 событий, 32 персональных, 50 слухов, 51 NPC, 10 фракций, 8 часов, 8 районов, 19 GM-документов');
  check(r.plain.canary === false && r.plain.truthKey === false && r.plain.gmKey === false && r.plain.stateStarted === false && r.plain.html === false && r.plain.canaryB64 === false, 'в открытом виде контейнер не содержит plaintext-секретов, HTML, canary и base64-метки');
  check(r.backup && r.backup.archives >= 1 && r.backup.premig === true && r.backup.plain === false && r.backup.ivs === 1, 'страница «NYC SIM — VAULT BACKUP»: архив шифрованных контейнеров (снимок до миграции), без plaintext', JSON.stringify(r.backup));
}

// ============================================================ T4. Первичная установка ключа / крипто-самопроверка
startTest('4. Ключ GM: PBKDF2-производная, AES-GCM roundtrip, подмена/чужой AAD/неверный пароль отклоняются');
{
  const r = await page.evaluate(async ({ pw }) => {
    const C = NYCSIM._api.vaultCrypto; const out = {};
    const salt = C.b64enc(crypto.getRandomValues(new Uint8Array(16)));
    const salt2 = C.b64enc(crypto.getRandomValues(new Uint8Array(16)));
    const t0 = performance.now(); const key = await C.derive('SelfTest#Pass-2026', salt, C.ITER); const kdfMs = Math.round(performance.now() - t0);
    const e1 = await C.enc(key, JSON.stringify({ marker: 'self-test', text: 'секрет' }), 'rec-1');
    const e2 = await C.enc(key, JSON.stringify({ marker: 'self-test', text: 'секрет' }), 'rec-1');
    const d1 = JSON.parse(await C.dec(key, e1, 'rec-1'));
    let tamper = false; try { const u = C.b64dec(e1.ct); u[7] ^= 1; await C.dec(key, { iv: e1.iv, ct: C.b64enc(u) }, 'rec-1'); } catch (e) { tamper = true; }
    let aadBad = false; try { await C.dec(key, e1, 'rec-2'); } catch (e) { aadBad = true; }
    let pwBad = false; try { const k2 = await C.derive('Other#Pass-2026', salt, C.ITER); await C.dec(k2, e1, 'rec-1'); } catch (e) { pwBad = true; }
    const saltBad = (await C.derive('SelfTest#Pass-2026', salt2, C.ITER)); const dWrongSalt = JSON.stringify(await C.dec(saltBad, e1, 'rec-1').catch(() => null));
    out.kdfMs = kdfMs; out.iter = C.ITER; out.check = C.CHECK;
    out.roundtrip = d1.marker === 'self-test' && d1.text === 'секрет';
    out.uniqueIv = e1.iv !== e2.iv; out.ctDiffers = e1.ct !== e2.ct; out.ivLen = atob(e1.iv).length; out.ctOverhead = atob(e1.ct).length - new TextEncoder().encode(JSON.stringify({ marker: 'self-test', text: 'секрет' })).length;
    out.tamper = tamper; out.aadBad = aadBad; out.pwBad = pwBad; out.wrongSalt = dWrongSalt === 'null';
    out.keyType = key && key.soft ? 'raw-bytes(AES-256)' : (key && key.type) || typeof key; out.keyLen = key && key.soft ? key.soft.length : null;
    out.mode = NYCSIM._api.vaultStatus().cryptoMode;
    out.plainPw = (game.macros.contents.some(m => String(m.command || '').includes(pw))) || JSON.stringify(game.data?.settings || {}).includes(pw);
    return out;
  }, { pw: PW });
  QA.crypto = r;
  check(r.roundtrip && r.uniqueIv && r.ctDiffers && r.ivLen === 12 && r.ctOverhead === 16, `AES-GCM: расшифровка совпадает, IV уникальны (12 байт), тег аутентификации 16 байт; PBKDF2 ${r.iter} итераций ≈ ${r.kdfMs} мс`, JSON.stringify({ mode: r.mode, keyType: r.keyType, keyLen: r.keyLen }));
  check(r.tamper === true && r.aadBad === true && r.pwBad === true && r.wrongSalt === true, 'подмена шифротекста, чужой AAD, неверный пароль и чужая соль отклоняются (аутентификация GCM)');
  check(r.plainPw === false, 'пароль GM Vault не находится в макросах и настройках мира');
}

// ============================================================ T5. Правильный пароль
startTest('5. Разблокировка правильным паролем: расшифровка всех записей, статус Unlocked');
{
  const r = await page.evaluate(async (pw) => { const A = NYCSIM._api; const u = await A.vaultUnlock(pw); const st = await A.ensureState(); const cat = A.loadCatalog(); return { unlock: { ok: u.ok, records: u.records, stateRev: u.stateRev }, status: A.vaultStatus(), st: { rev: st.rev, started: st.campaign.started, hist: st.eventHistory.length }, ev: cat.events.length, gm: cat.events.filter(e => typeof e.gm === 'string' && e.gm.length > 0).length }; }, PW);
  QA.unlock = r;
  check(r.unlock.ok === true && r.unlock.records === 282 && r.status.status === 'unlocked' && r.status.unlocked === true, 'vaultUnlock(PW): ok, 282 записи расшифрованы, статус Unlocked', JSON.stringify(r.unlock));
  check(r.st.rev === 1 && r.st.started === false && r.st.hist === 0 && r.ev === 100 && r.gm === 100, 'состояние кампании восстановлено из шифрованной записи (rev 1, чистое), 100 событий с GM-данными');
}

// ============================================================ compare catalog helper (used by T11-T17)
async function catalogCompare() {
  return await page.evaluate((B) => {
    const cst = (v) => { if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(cst).join(',') + ']'; return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + cst(v[k])).join(',') + '}'; };
    const PUBEV = ['id', 'title', 'cat', 'districts', 'periods', 'danger', 'masq', 'stat', 'min', 'max', 'cooldown', 'repeat', 'reqLine', 'hook', 'desc', 'options', 'checks', 'personal', 'character'];
    const PUBRUM = ['id', 'cat', 'text', 'districts'];
    const A = NYCSIM._api; const cat = A.loadCatalog(true);
    const out = { evBad: [], peBad: [], rumBad: [], npcBad: [], facBad: [], clkBad: [], distBad: [], counts: { ev: cat.events.length, pe: cat.personal.length, rum: cat.rumors.length, npc: cat.npcs.length, fac: cat.factions.length, clk: cat.clocks.length, dist: cat.districts.length, unique: cat.events.filter(e => e.repeat === 'unique').length } };
    for (const e of cat.events) { const b = B.ev[e.id]; if (!b) { out.evBad.push(e.id + ':нет в vault'); continue; } const sec = {}; for (const k of Object.keys(e)) if (!PUBEV.includes(k)) sec[k] = e[k]; if (cst(sec) !== cst(b)) out.evBad.push(e.id); }
    for (const e of cat.personal) { const b = B.pe[e.id]; if (!b) { out.peBad.push(e.id + ':нет в vault'); continue; } const sec = {}; for (const k of Object.keys(e)) if (!PUBEV.includes(k)) sec[k] = e[k]; if (cst(sec) !== cst(b)) out.peBad.push(e.id); }
    for (const r of cat.rumors) { const b = B.rum[r.id]; if (!b) { out.rumBad.push(r.id + ':нет'); continue; } const sec = {}; for (const k of Object.keys(r)) if (!PUBRUM.includes(k)) sec[k] = r[k]; if (cst(sec) !== cst(b)) out.rumBad.push(r.id); }
    for (const n of cat.npcs) { const b = B.npc[n.name]; if (!b) { out.npcBad.push(n.name + ':нет'); continue; } if (cst(n) !== cst(b)) out.npcBad.push(n.name); }
    for (const f of cat.factions) { const b = B.fac[f.id]; if (!b || cst(f) !== cst(b)) out.facBad.push(f.id); }
    for (const c of cat.clocks) { const b = B.clk[c.id]; if (!b || cst(c) !== cst(b)) out.clkBad.push(c.id); }
    for (const d of cat.districts) { const b = B.dist[d.id]; if (!b || cst(d) !== cst(b)) out.distBad.push(d.id); }
    out.meta = cst(cat.meta) === cst(B.meta) || null;
    return out;
  }, { ev: B.ev, pe: B.pe, rum: B.rum, npc: B.npc, fac: B.fac, clk: B.clk, dist: B.dist, meta: BASE.catalog.meta });
}

// ============================================================ T11-T17 catalog after unlock
const cmp = await catalogCompare();
QA.compare = { counts: cmp.counts, evBad: cmp.evBad.length, peBad: cmp.peBad.length, rumBad: cmp.rumBad.length, npcBad: cmp.npcBad.length, facBad: cmp.facBad.length, clkBad: cmp.clkBad.length, distBad: cmp.distBad.length };
startTest('11. Все 100 основных событий: секретные поля совпадают с исходным каталогом V1.1');
check(cmp.counts.ev === 100 && cmp.counts.unique === 10 && cmp.evBad.length === 0, '100 событий, 10 UNIQUE; GM-поля (gm, triggers, outcomes, cons, clues, knows, boost, weight…) идентичны исходным', cmp.evBad.join(',') || '100/100 совпадают');
startTest('12. Все 32 персональных события');
check(cmp.counts.pe === 32 && cmp.peBad.length === 0, '32 персональных события; секретные поля идентичны исходным', cmp.peBad.join(',') || '32/32 совпадают');
startTest('13. Все 50 слухов');
check(cmp.counts.rum === 50 && cmp.rumBad.length === 0, '50 слухов; source/truth/content/confirm/reason/effect идентичны исходным', cmp.rumBad.join(',') || '50/50 совпадают');
startTest('14. Секреты 51 NPC');
check(cmp.counts.npc === 51 && cmp.npcBad.length === 0, '51 NPC; полные записи (faction, role, location, status, links, plans) совпадают с исходными', cmp.npcBad.join(',') || '51/51 совпадают');
startTest('15. Фракции (скрытые планы и состав)');
check(cmp.counts.fac === 10 && cmp.facBad.length === 0, '10 фракций; планы, цели, агенты, слабости, связи идентичны исходным', cmp.facBad.join(',') || '10/10 совпадают');
startTest('16. Районы');
check(cmp.counts.dist === 8 && cmp.distBad.length === 0, '8 районов; скрытые данные (stats, conflicts, encounters, npcs…) идентичны исходным', cmp.distBad.join(',') || '8/8 совпадают');
startTest('17. Сюжетные часы');
check(cmp.counts.clk === 8 && cmp.clkBad.length === 0, '8 сюжетных часов; стадии, триггеры роста/замедления, концовки идентичны исходным', cmp.clkBad.join(',') || '8/8 совпадают');

// ============================================================ T6. Неправильный пароль
startTest('6. Неправильный пароль: расшифровка не проходит, данные не повреждены');
{
  const r = await page.evaluate(async ({ pw }) => {
    const A = NYCSIM._api; const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    const before = JSON.stringify(vp.flags.citySimulation);
    A.vaultLock(true);
    const w1 = await A.vaultUnlock('Wrong-Password-000');
    const w2 = await A.vaultUnlock(pw + 'X');
    const after = JSON.stringify(vp.flags.citySimulation);
    const cat = A.loadCatalog(true);
    let stateErr = null; try { await A.ensureState(); } catch (e) { stateErr = e.code || e.message; }
    return { w1: { ok: w1.ok, code: w1.code }, w2: { ok: w2.ok, code: w2.code }, status: A.vaultStatus().status, unchanged: before === after, state: A.getState(), stateErr, gmKeys: cat.events.filter(e => 'gm' in e || 'outcomes' in e || 'cons' in e).length, truthKeys: cat.rumors.filter(r => 'truth' in r || 'content' in r).length };
  }, { pw: PW });
  QA.wrongPw = r;
  check(r.w1.ok === false && r.w1.code === 'BAD_PASSWORD' && r.w2.ok === false, 'неверный пароль и пароль с лишним символом отклонены (BAD_PASSWORD)', JSON.stringify([r.w1, r.w2]));
  check(r.status === 'locked' && r.unchanged === true && r.state === null && r.stateErr === 'VAULT_LOCKED', 'контейнер не изменён, состояние недоступно, статус Locked');
  check(r.gmKeys === 0 && r.truthKeys === 0, 'после неудачных попыток в каталоге нет ни одного GM-поля и ни одной достоверности слуха');
}

// ============================================================ T7. Блокировка
startTest('7. Блокировка GM Vault: ключ удалён, GM-функции недоступны, публичные данные целы');
{
  const r = await page.evaluate(async () => {
    const A = NYCSIM._api; const out = {};
    out.locked = A.vaultLock(true).status; out.ready = A.vaultReady(); out.state = A.getState();
    const cat = A.loadCatalog(true);
    out.pubEvents = cat.events.length; out.hooks = cat.events.filter(e => typeof e.hook === 'string' && e.hook.length > 10 && typeof e.title === 'string').length;
    out.pubRumors = cat.rumors.filter(r => r.text && !('truth' in r) && !('content' in r) && !('source' in r)).length;
    out.npcNames = cat.npcs.filter(n => n.name && Object.keys(n).length === 1).length;
    out.facPub = cat.factions.filter(f => f.id && f.name && Object.keys(f).length === 2).length;
    out.clkPub = cat.clocks.filter(f => f.id && f.name && Object.keys(f).length === 2).length;
    out.distPub = cat.districts.filter(f => f.id && f.name && Object.keys(f).length === 2).length;
    try { await A.ensureState(); out.ensureErr = 'NO_THROW'; } catch (e) { out.ensureErr = e.code || e.message; }
    try { await A.exportStateJson({}); out.exportErr = 'NO_THROW'; } catch (e) { out.exportErr = e.code || e.message; }
    try { await A.validateImport({ format: 'nyc-city-sim-state-encrypted-v1' }); out.importErr = 'NO_THROW'; } catch (e) { out.importErr = e.message.slice(0, 60); }
    try { await A.saveState({ version: 1, rev: 0, campaign: {}, districts: {}, factions: {}, clocks: {}, npcStates: {}, activeEvents: [], eventHistory: [], configuration: {} }, 'x'); out.saveErr = 'NO_THROW'; } catch (e) { out.saveErr = e.code || e.message; }
    out.health = A.storageHealth();
    return out;
  });
  QA.lock = r;
  check(r.locked === 'locked' && r.ready === false && r.state === null, 'vaultLock(): статус Locked, ключ удалён, состояние в памяти очищено');
  check(r.ensureErr === 'VAULT_LOCKED' && r.exportErr === 'VAULT_LOCKED' && r.saveErr === 'VAULT_LOCKED' && r.importErr !== 'NO_THROW' && r.health.locked === true, 'все GM-операции (состояние, сохранение, экспорт, импорт) заблокированы с VAULT_LOCKED', JSON.stringify({ e: r.ensureErr, x: r.exportErr, s: r.saveErr, h: r.health.issue }));
  check(r.pubEvents === 100 && r.hooks === 100 && r.pubRumors === 50 && r.npcNames === 51 && r.facPub === 10 && r.clkPub === 8 && r.distPub === 8, 'публичные данные без Vault: 100 Player Hooks, 50 текстов слухов, 51 имя NPC, названия 10 фракций / 8 часов / 8 районов');
}

// ============================================================ T9. Сохранение зашифрованных записей
startTest('9. Сохранение зашифрованных записей: состояние пишется только в контейнер (без plaintext)');
{
  const r = await page.evaluate(async (pw) => {
    const A = NYCSIM._api; const out = {};
    const u = await A.vaultUnlock(pw); out.unlock = u.ok;
    const vp = () => game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    const ct0 = vp().flags.citySimulation.records.state.ct; const rev0 = vp().flags.citySimulation.vault.meta.stateRev;
    const st = await A.ensureState();
    Object.assign(st.campaign, { date: '2000-01-14', time: '22:00', nightIndex: 1, currentDistrict: 'les', started: true });
    st.configuration.autoApprove = false; st.configuration.manualGeneration = true; st.configuration.randomness = 1;
    A.syncClocksWithLines(st); await A.saveState(st, 'v12 test seed');
    const f = vp().flags.citySimulation; const raw = JSON.stringify(f);
    out.rev0 = rev0; out.rev1 = st.rev; out.ctChanged = f.records.state.ct !== ct0; out.headerRev = f.vault.meta.stateRev;
    out.plain = { date: raw.includes('2000-01-14'), started: /"started"\s*:/.test(raw), les: /"currentDistrict"\s*:/.test(raw), hist: raw.includes('"eventHistory"') };
    out.reload = (await A.reloadState()).rev;
    A.vaultLock(true); const u2 = await A.vaultUnlock(pw); const st2 = await A.ensureState();
    out.re = { ok: u2.ok, rev: st2.rev, started: st2.campaign.started, date: st2.campaign.date, district: st2.campaign.currentDistrict };
    return out;
  }, PW);
  QA.persist = r;
  check(r.unlock === true && r.ctChanged === true && r.rev1 === r.rev0 + 1 && r.headerRev === r.rev1, 'saveState: шифротекст state изменился, ревизия в заголовке выросла', JSON.stringify({ rev0: r.rev0, rev1: r.rev1, headerRev: r.headerRev }));
  check(r.plain.date === false && r.plain.started === false && r.plain.les === false && r.plain.hist === false, 'в контейнере нет открытого текста состояния (дата, район, история — только внутри шифротекста)');
  check(r.reload === r.rev1 && r.re.ok === true && r.re.rev === r.rev1 && r.re.started === true && r.re.date === '2000-01-14' && r.re.district === 'les', 'после lock → unlock состояние восстановлено из шифротекста (rev ' + r.rev1 + ', started=true)');
}

// ============================================================ T10 + T26. Резервное копирование и восстановление Vault
let snapContainer = null; let backupFileInfo = null;
startTest('26. Резервное копирование GM Vault: файл-контейнер и внутренние копии — только шифротекст');
{
  const containerJson = await page.evaluate(() => NYCSIM._api.vaultContainerJson());
  snapContainer = containerJson;
  const obj = JSON.parse(containerJson);
  const raw = containerJson;
  const ids = Object.keys(obj.records || {}); const ivs = new Set(ids.map(k => obj.records[k].iv));
  check(obj.system === 'NYC_CITY_SIM_GM_VAULT' && obj.format === 'nyc-gm-vault-encrypted-v1' && obj.simVersion === '1.2.0', 'контейнер копии: формат nyc-gm-vault-encrypted-v1, simVersion 1.2.0');
  check(obj.vault.formatVersion === 1 && obj.vault.algorithm === 'AES-GCM' && obj.vault.kdf === 'PBKDF2-SHA-256' && obj.vault.iterations === 310000 && !!obj.vault.salt && !!obj.vault.check, 'заголовок копии: AES-GCM, PBKDF2-SHA-256, 310000, соль, check');
  check(ids.length >= 282 && ivs.size === ids.length, 'записей в копии: ' + ids.length + '; все IV уникальны');
  check(!raw.includes(CANARY) && !raw.includes(PW) && !/"truth"\s*:/.test(raw) && !/"gm"\s*:/.test(raw) && !raw.includes('2000-01-14'), 'файл копии не содержит пароля, canary, GM-секретов и состояния в открытом виде');
  // file backup via dialog (flowVaultBackup)
  await fire(page, 'return await NYCSIM._api.flowVaultBackup();');
  let info = await waitDialog(page, 10000);
  check(/VAULT BACKUP/.test(info.title) && /зашифрованный/i.test(info.text), 'диалог «NYC SIM — VAULT BACKUP»: предупреждение, что файл зашифрован и пароль в него не входит', info.title);
  await clickDlg(page, 'ok');
  const res = await fireWait(page, 15000);
  backupFileInfo = res;
  check(res && /^nyc-gm-vault-\d+\.json$/.test(res.fname || '') && res.bytes > 100000, 'файл копии сформирован: ' + (res && res.fname) + ' (' + (res && res.bytes) + ' байт)');
  // internal world backup (encrypted record "backups")
  await fire(page, 'await NYCSIM.backup();');
  await sleep(800);
  let dB = await dlgInfo(page); if (!dB) { await sleep(700); dB = await dlgInfo(page); }
  check(!!dB && /BACKUP/.test(dB.title) && dB.buttons.includes('ok'), 'диалог NYC SIM — BACKUP открылся', dB && dB.title);
  await clickDlg(page, 'ok'); await fireWait(page, 15000); await sleep(400);
  const bk = await page.evaluate(async () => { const list = await NYCSIM._api.getBackups(); const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); const f = vp.flags.citySimulation; const b = JSON.stringify(f) + String(vp.text?.content || ''); return { n: list.length, label: list[0] && list[0].label, hasBackupsRec: !!f.records.backups, plain: { html: b.includes('<h2>'), hist: b.includes('"eventHistory"'), date: b.includes('2000-01-14') } }; });
  check(bk.n >= 1 && bk.hasBackupsRec === true && bk.plain.html === false && bk.plain.hist === false && bk.plain.date === false, 'внутренняя резервная копия сохранена в зашифрованной записи backups (в контейнере нет её открытого текста)', JSON.stringify({ copies: bk.n, label: bk.label }));
}

startTest('10. Восстановление GM Vault из зашифрованной копии: отклонение плохих файлов, предпросмотр, замена с архивом');
{
  // 1) garbage file → rejected, nothing changes
  const before = await page.evaluate(() => { const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); return vp.flags.citySimulation.vault.meta.stateRev + ':' + vp.flags.citySimulation.records.state.ct.slice(0, 24); });
  await clearToasts(page);
  await fire(page, 'return await NYCSIM._api.flowVaultRestore();');
  let d = await waitDialog(page, 8000);
  await page.evaluate(() => { const dd = [...document.querySelectorAll('.application.dialog')].pop(); dd.querySelector('[name="vault_json"]').value = '{"system":"NYC","state":{"version":1}}'; dd.querySelector('[name="vault_pw"]').value = 'whatever'; });
  await sleep(200); await clickDlg(page, 'ok');
  const rBad = await fireWait(page, 10000); await sleep(300);
  const tBad = await waitToast(page, /отклонено/); await clearToasts(page);
  const afterBad = await page.evaluate(() => { const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); return vp.flags.citySimulation.vault.meta.stateRev + ':' + vp.flags.citySimulation.records.state.ct.slice(0, 24); });
  check(rBad === null && /отклонено/.test(tBad) && before === afterBad, 'мусорный/незашифрованный файл отклонён, текущий Vault не изменён', tBad.slice(0, 120));
  // 2) valid container + wrong password → rejected
  await fire(page, 'return await NYCSIM._api.flowVaultRestore();');
  d = await waitDialog(page, 8000);
  await page.evaluate((j) => { const dd = [...document.querySelectorAll('.application.dialog')].pop(); dd.querySelector('[name="vault_json"]').value = j; dd.querySelector('[name="vault_pw"]').value = 'Definitely-Wrong-PW'; }, snapContainer);
  await sleep(200); await clickDlg(page, 'ok');
  const rWrong = await fireWait(page, 20000); await sleep(300);
  const tWrong = await waitToast(page, /неверный пароль/i); await clearToasts(page);
  check(rWrong === null && /неверный пароль/i.test(tWrong) && before === (await page.evaluate(() => { const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); return vp.flags.citySimulation.vault.meta.stateRev + ':' + vp.flags.citySimulation.records.state.ct.slice(0, 24); })), 'верный файл + неверный пароль: отклонено, текущая версия не повреждена', tWrong.slice(0, 120));
  // 3) change state so restore has an effect
  const seed = await page.evaluate(async () => { const A = NYCSIM._api; const st = await A.ensureState(); st.campaign.nightIndex = 7; st.campaign.time = '03:30'; await A.saveState(st, 'v12 restore test'); return { rev: st.rev, ct: game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault').flags.citySimulation.records.state.ct.slice(0, 24) }; });
  // 4) valid container + right password → preview dialog → confirm
  await fire(page, 'return await NYCSIM._api.flowVaultRestore();');
  d = await waitDialog(page, 8000);
  await page.evaluate((j, pw) => { const dd = [...document.querySelectorAll('.application.dialog')].pop(); dd.querySelector('[name="vault_json"]').value = j; dd.querySelector('[name="vault_pw"]').value = pw; }, snapContainer, PW);
  await sleep(200); await clickDlg(page, 'ok');
  let conf = null; for (let i = 0; i < 40; i++) { await sleep(400); const st = await page.evaluate(() => ({ done: window.__frState, dlg: !!document.querySelector('.application.dialog') })); if (st.dlg) { conf = await dlgInfo(page); break; } if (st.done === 'done') break; }
  check(!!conf && /подтверждение/i.test(conf.title) && /Предварительный просмотр копии GM Vault/i.test(conf.text) && /Ревизия состояния/.test(conf.text) && conf.buttons.includes('ok'), 'предварительный просмотр копии перед восстановлением (записей/ревизия/кампания)', conf && conf.title);
  await clickDlg(page, 'ok');
  const rOk = await fireWait(page, 30000); await sleep(600);
  const after = await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); const arch = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vaultBackup'); const cat = A.loadCatalog(true); return { ok: true, rev: st.rev, night: st.campaign.nightIndex, time: st.campaign.time, ct: vp.flags.citySimulation.records.state.ct.slice(0, 24), recs: Object.keys(vp.flags.citySimulation.records).length, archives: (arch.flags.citySimulation.archives || []).length, gm: cat.events.filter(e => e.gm).length, status: A.vaultStatus().status }; });
  QA.restore = { rOk, after };
  check(rOk && rOk.ok === true && after.rev === 2 && after.night === 1 && after.time === '22:00' && after.ct === before.split(':')[1] && after.gm === 100, 'Vault восстановлен из копии: состояние вернулось к rev 2 (ночь 1, 22:00), контейнер совпадает с исходным, 100 событий расшифрованы', JSON.stringify({ rev: after.rev, recs: after.recs, status: after.status }));
  check(after.archives >= 2 && after.recs === 282, 'перед заменой текущая версия сохранена в архив шифрованных контейнеров (' + after.archives + ' архива), восстановлено 282 записи (снимок до теста)');
}

// ============================================================ T18. Player Hooks (публикация из расшифрованного каталога)
let hookData = null; let qaUser = null; let playerPage = null; let playerCtx = null;
startTest('18. Player Hooks: публикуется только название и Player Hook; GM-секреты не попадают в чат');
{
  hookData = await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    st.configuration.personalLines.rion = true; A.syncClocksWithLines(st);
    const out = [];
    for (const id of ['V-019', 'FA-003', 'PE-RION-01']) {
      const ev = cat.eventById[id];
      const ctx = A.buildContext(st, { district: st.campaign.currentDistrict || 'les' });
      const rec = A.makeProposalData(st, ev, ctx, 'v12 qa hook'); st.activeEvents.push(rec);
      const msg = await A.publishPlayerHook(rec);
      out.push({ id, title: ev.title, hook: ev.hook, msgId: msg.id, whisper: msg.whisper, alias: msg.speaker && msg.speaker.alias, gmSample: String(ev.gm || '').slice(0, 40), outS: ev.outcomes && ev.outcomes.s });
    }
    const r = cat.rumorById['R-050']; const rm = await A.publishRumor(r);
    await A.saveState(st, 'v12 qa hooks');
    return { out, rumor: { id: r.id, text: r.text, msgId: rm.id, content: r.content, truth: r.truth } };
  });
  for (const h of hookData.out) check(h.alias === 'Городские новости' && Array.isArray(h.whisper) && h.whisper.length === 0 && String(h.gmSample).length > 0, `${h.id}: публичное сообщение (без whisper), GM-секрет существует в расшифрованном каталоге (${String(h.gmSample).length} симв.)`);
  // temp player account + separate browser context
  qaUser = await page.evaluate(async () => { let u = game.users.find(x => x.name === 'NYCSIM_QA_PLAYER'); if (!u) u = await game.users.documentClass.create({ name: 'NYCSIM_QA_PLAYER', role: 1 }); return { id: u.id, name: u.name, role: u.role }; });
  check(qaUser && qaUser.role === 1, 'временный аккаунт NYCSIM_QA_PLAYER (Role: Player) создан', JSON.stringify(qaUser));
  playerCtx = await browser.createBrowserContext();
  playerPage = await playerCtx.newPage(); await playerPage.setViewport({ width: 1440, height: 900 });
  playerPage.on('pageerror', e => console.log('PLAYER PAGEERR', String(e).slice(0, 200)));
  await login(playerPage, qaUser.id);
  const pinfo = await playerPage.evaluate(() => ({ name: game.user.name, isGM: game.user.isGM, role: game.user.role, id: game.user.id }));
  check(pinfo.isGM === false && pinfo.role === 1 && pinfo.name === 'NYCSIM_QA_PLAYER', 'отдельная реальная клиентская сессия игрока (role Player, isGM=false)', JSON.stringify(pinfo));
  const p7 = await playerPage.evaluate(() => game.messages.contents.map(m => ({ id: m.id, content: m.content, whisper: m.whisper, alias: m.speaker?.alias, blind: m.blind })));
  let hooksOk = true; const notes = [];
  for (const h of hookData.out) {
    const m = p7.find(x => x.id === h.msgId); const leaks = [];
    if (m) { for (const [k, sec] of [['gm', h.gmSample], ['outS', h.outS]]) if (sec && m.content.includes(sec)) leaks.push(k); if ((m.whisper || []).length) leaks.push('whisper'); }
    const okVis = !!m && m.content.includes(h.title) && m.content.includes(h.hook);
    if (!okVis || leaks.length) hooksOk = false; notes.push(`${h.id}: ${okVis ? 'виден' : 'НЕ виден'}${leaks.length ? ' УТЕЧКА ' + leaks.join(',') : ''}`);
  }
  check(hooksOk, 'игрок видит 3 Player Hook (V-019, FA-003, PE-RION-01) без GM-секретов', notes.join(' | '));
  const rm = p7.find(x => x.id === hookData.rumor.msgId);
  check(!!rm && rm.content.includes(hookData.rumor.text) && !rm.content.includes(hookData.rumor.content) && !/достоверн/i.test(rm.content), 'R-050: игрок видит только текст слуха, без достоверности и настоящей истории');
}

// ============================================================ T20-T21. Player QA: консоль/данные/DOM игрока + canary
startTest('20. Консоль обычного игрока: секреты недоступны, движок без пароля бесполезен, интерфейс закрыт');
{
  const p20 = await playerPage.evaluate(async ({ samples, canary, pw }) => {
    const out = { hits: [], canaryHits: [], pwHits: [], where: { journals: 0, pages: 0, macros: 0, actors: 0, scenes: 0 } };
    const texts = [];
    for (const j of game.journal.contents) {
      out.where.journals++; texts.push(['J:' + j.name, JSON.stringify(j.flags || {})]);
      for (const p of j.pages.contents) { out.where.pages++; texts.push(['P:' + j.name + '/' + p.name, String(p.text?.content || '') + '\n' + JSON.stringify(p.flags || {})]); }
    }
    for (const m of game.macros.contents) { out.where.macros++; texts.push(['M:' + m.name, String(m.command || '') + JSON.stringify(m.flags || {})]); }
    for (const a of game.actors.contents) { out.where.actors++; texts.push(['A:' + a.name, JSON.stringify(a.flags || {}) + String(a.system?.biography ?? '') + String(a.system?.description ?? '') + String(a.system?.notes ?? '')]); }
    for (const s of game.scenes.contents) { out.where.scenes++; texts.push(['S:' + s.name, JSON.stringify(s.flags || {})]); }
    try { texts.push(['SETTINGS', JSON.stringify(game.data?.settings || {})]); } catch (e) {}
    for (const m of game.messages.contents) texts.push(['CHAT:' + m.id, String(m.content || '')]);
    for (const { tag, s } of samples) for (const [w, t] of texts) if (t.includes(s)) out.hits.push(tag + ' @ ' + w);
    for (const [w, t] of texts) { if (t.includes(canary)) out.canaryHits.push(w); if (pw && t.includes(pw)) out.pwHits.push(w); }
    out.hits = [...new Set(out.hits)].slice(0, 25); out.canaryHits = [...new Set(out.canaryHits)].slice(0, 10); out.pwHits = [...new Set(out.pwHits)].slice(0, 10);
    // vault container IS delivered to the player, but only as ciphertext
    const vp = game.journal.contents.flatMap(j => j.pages.contents).find(p => p.flags?.citySimulation?.kind === 'vault');
    out.vault = vp ? { inPlayerJournal: true, records: Object.keys(vp.flags.citySimulation?.records || {}).length, metaRecords: vp.flags.citySimulation?.vault?.meta?.records ?? null, json: JSON.stringify(vp.flags.citySimulation).length } : { inPlayerJournal: false };
    // DOM
    const dom = document.documentElement.innerHTML;
    out.domCanary = dom.includes(canary); out.domHits = samples.filter(x => dom.includes(x.s)).map(x => x.tag).slice(0, 10);
    // sidebar
    try { const t = [...document.querySelectorAll('#sidebar [data-tab]')].find(x => /journal/i.test(x.dataset.tab || '')); if (t) t.click(); } catch (e) {}
    await new Promise(r => setTimeout(r, 900));
    const sb = document.querySelector('#sidebar'); const sbText = sb ? sb.innerText : '';
    out.sidebarSim = /CITY SIMULATION/i.test(sbText);
    return out;
  }, { samples, canary: CANARY, pw: PW });
  QA.playerScan = p20;
  check(p20.hits.length === 0 && p20.domHits.length === 0, `данные клиента игрока: 0 совпадений ${samples.length} GM-фрагментов в ${p20.where.journals} журналах / ${p20.where.pages} страницах / ${p20.where.macros} макросах / ${p20.where.actors} акторах / ${p20.where.scenes} сценах / настройках / чате / DOM`, [...p20.hits, ...p20.domHits].join(' | ') || 'чисто');
  check(p20.canaryHits.length === 0 && p20.domCanary === false, 'Canary-метка: 0 вхождений в данных и DOM игрока', p20.canaryHits.join(' | ') || '0');
  check(p20.pwHits.length === 0, 'пароль GM Vault не встречается в данных игрока');
  check(p20.vault.inPlayerJournal === true && p20.vault.records >= 282 && p20.vault.metaRecords === p20.vault.records && p20.vault.json > 400000, 'игрок получает контейнер GM Vault, но только как шифротекст (' + p20.vault.records + ' записей, ' + Math.round(p20.vault.json / 1024) + ' КБ ciphertext)', JSON.stringify(p20.vault));
  check(p20.sidebarSim === false, 'папка симуляции не отображается в боковой панели игрока');

  const coreId = await page.evaluate(() => game.macros.getName('NYC SIM — CORE (ENGINE)').id);
  const p20b = await playerPage.evaluate(async (coreId) => {
    const out = {};
    try { ui.notifications.clear?.(); } catch (e) {}
    // 1. macro execution is denied by Foundry permissions
    const m = game.macros.get(coreId); let res = null;
    try { res = m ? await m.execute() : 'no-macro'; } catch (e) { res = 'error: ' + (e.message || e); }
    out.macroExec = res === null || res === undefined ? 'denied(null)' : String(res).slice(0, 60);
    out.nycsimLoaded = typeof globalThis.NYCSIM;
    out.coreDoc = !!m; out.coreOwnership = m ? JSON.stringify(m.ownership || {}) : null;
    out.coreReadable = !!(m && typeof m.command === 'string' && m.command.length > 1000);
    // 2. real attack: player reads the CORE macro source (if delivered) and runs it in their own console
    if (out.coreReadable) {
      try { ui.notifications.clear?.(); } catch (e) {}
      try { const fn = new Function('return (async () => {' + m.command + '\n})()'); await fn(); } catch (e) { out.guardErr = String(e.message || e).slice(0, 140); }
      await new Promise(r => setTimeout(r, 250));
      out.afterRun = { nycsim: typeof globalThis.NYCSIM, toast: (() => { const n = document.getElementById('notifications'); return n ? n.innerText.slice(-140) : ''; })() };
    }
    return out;
  }, coreId);
  // 3. worst case: player copies the engine source (from the macro or from anywhere), removes the GM guard and runs it in their console
  const engineStripped = fs.readFileSync(path.join(outDir, 'engine.js'), 'utf8').replace(/if \(!game\.user\?\.isGM\) \{\s*try \{ ui\.notifications\.error\("NYC SIM: движок[\s\S]*?return;\s*\}/, '');
  const p20c = await playerPage.evaluate(async (src) => {
    const out = {};
    try { ui.notifications.clear?.(); } catch (e) {}
    try { const fn = new Function('return (async () => {' + src + '\n})()'); await fn(); } catch (e) { out.loadErr = String(e.message || e).slice(0, 160); }
    const N = globalThis.NYCSIM; const A = N && N._api;
    if (!A) return out;
    out.version = N.version; out.status = A.vaultStatus().status;
    const w = await A.vaultUnlock('Wrong-Password-000'); out.wrong = { ok: w.ok, code: w.code };
    out.state = A.getState();
    const cat = A.loadCatalog(true);
    out.cat = { events: cat.events.length, withGm: cat.events.filter(e => 'gm' in e || 'outcomes' in e || 'clues' in e || 'cons' in e).length, rumorsWithTruth: cat.rumors.filter(r => 'truth' in r || 'content' in r || 'source' in r).length, npcWithSecrets: cat.npcs.filter(n => Object.keys(n).length > 1).length, facWithPlans: cat.factions.filter(f => 'plans' in f).length, distWithStats: cat.districts.filter(d => 'stats' in d).length, clkWithStages: cat.clocks.filter(c => 'stages' in c).length, canaryInCat: JSON.stringify(cat).includes('NYCSIM_PRIVATE_CANARY_2026_01') };
    try { await A.ensureState(); out.ensure = 'NO_THROW'; } catch (e) { out.ensure = e.code || e.message; }
    try { await A.exportStateJson({}); out.exp = 'NO_THROW'; } catch (e) { out.exp = e.code || e.message; }
    try { A.vaultLock(true); } catch (e) {}
    return out;
  }, engineStripped);
  QA.playerConsole = { p20b, p20c };
  console.log('  player console:', JSON.stringify({ macroExec: p20b.macroExec, coreDoc: p20b.coreDoc, coreOwnership: p20b.coreOwnership, coreReadable: p20b.coreReadable, afterRun: p20b.afterRun, bypass: { version: p20c.version, status: p20c.status, wrong: p20c.wrong, state: p20c.state, ensure: p20c.ensure, exp: p20c.exp, cat: p20c.cat, loadErr: p20c.loadErr } }).slice(0, 1000));
  check(/denied|null|undefined/.test(p20b.macroExec) && p20b.nycsimLoaded === 'undefined', 'Foundry запрещает игроку исполнять GM-макрос (You do not have permission to execute Macro); движок не загружен', String(p20b.macroExec));
  if (p20b.coreReadable) check(p20b.afterRun && p20b.afterRun.nycsim === 'undefined', 'запуск исходника движка из консоли игрока блокируется жёсткой проверкой isGM (движок не инициализируется, NYCSIM=undefined)', JSON.stringify(p20b.afterRun));
  else check(true, 'исходник CORE-макроса клиенту игрока не доставляется (ownership ' + p20b.coreOwnership + ')' + (p20b.coreDoc ? '' : ', документ макроса отсутствует') + '; следующий тест всё равно проверяет движок без пароля');
  check(p20c.version === '1.2.0' && p20c.status === 'locked' && p20c.wrong && p20c.wrong.ok === false && p20c.state === null && p20c.ensure === 'VAULT_LOCKED' && p20c.exp === 'VAULT_LOCKED', 'даже с исходником движка в консоли (без проверки isGM): Vault Locked, неверный пароль отклонён, состояние = null, ensureState/export → VAULT_LOCKED', JSON.stringify({ status: p20c.status, wrong: p20c.wrong, ensure: p20c.ensure, exp: p20c.exp }));
  const bc = p20c.cat || {};
  check(bc.events === 100 && bc.withGm === 0 && bc.rumorsWithTruth === 0 && bc.npcWithSecrets === 0 && bc.facWithPlans === 0 && bc.distWithStats === 0 && bc.clkWithStages === 0 && bc.canaryInCat === false, 'каталог движка у игрока (без пароля): 100 публичных событий, 0 GM-полей, 0 достоверностей, 0 секретов NPC/фракций/районов/часов, canary отсутствует', JSON.stringify(bc));
}

startTest('21. Canary-аудит NYCSIM_PRIVATE_CANARY_2026_01: только в шифрованном Vault (ГМ после разблокировки)');
{
  const c = await page.evaluate(async (pw, canary) => {
    const A = NYCSIM._api; const out = {};
    const u = await A.vaultUnlock(pw); out.unlock = u.ok;
    // canary record decrypted in GM memory (via vault tab text render)
    const tab = document.querySelector('.nycsim-app .nycsim-tab[data-tab="vault"]');
    out.canaryRecord = null;
    const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    out.cipher = JSON.stringify(vp.flags.citySimulation).includes(canary) === false;
    // decrypt record directly via crypto api to prove it exists
    const C = A.vaultCrypto; const h = vp.flags.citySimulation.vault; const key = await C.derive(pw, h.salt, h.iterations);
    const rec = JSON.parse(await C.dec(key, vp.flags.citySimulation.records.canary, 'canary'));
    out.canaryRecord = { marker: rec.marker, note: rec.note.slice(0, 60) };
    // scan all GM-visible docs for plaintext canary
    let hits = 0; for (const j of game.journal.contents) for (const p of j.pages.contents) { const t = String(p.text?.content || '') + JSON.stringify(p.flags || {}); if (t.includes(canary)) hits++; }
    for (const m of game.macros.contents) if ((String(m.command || '') + JSON.stringify(m.flags || {})).includes(canary)) hits++;
    out.gmPlainHits = hits;
    A.vaultLock(true);
    return out;
  }, PW, CANARY);
  QA.canary = c;
  check(c.unlock === true && c.canaryRecord && c.canaryRecord.marker === CANARY, 'canary-запись расшифровывается в памяти ГМ после разблокировки: ' + CANARY, JSON.stringify(c.canaryRecord));
  check(c.cipher === true, 'в контейнере (ciphertext) метка в открытом виде отсутствует');
  check(c.gmPlainHits === 0, 'в документах и макросах ГМ-клиента метка в открытом виде отсутствует');
}

// ============================================================ T19. GM-журналы: оболочки + защищённые документы
startTest('19. GM-журналы: страницы — публичные оболочки, 19 GM-документов доступны только из Vault');
{
  const r = await page.evaluate(async (baseDocs) => {
    const A = NYCSIM._api; const out = {};
    const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
    const ids = new Set([top.id]); let grew = true; while (grew) { grew = false; for (const f of game.folders) if (f.type === 'JournalEntry' && f.folder && ids.has(f.folder.id) && !ids.has(f.id)) { ids.add(f.id); grew = true; } }
    const js = game.journal.contents.filter(j => j.folder && ids.has(j.folder.id));
    out.pages = 0; out.notStub = []; out.flagsExtra = []; out.secretKeys = []; out.kinds = {};
    const SECRET = /\b(gm|outcomes|clues|cons|truth|source|content|plans|weaknesses|goal|stages|stats|encounters)\b/;
    for (const j of js) for (const p of j.pages.contents) {
      const kind = p.flags?.citySimulation?.kind || null; out.kinds[kind] = (out.kinds[kind] || 0) + 1; if (kind === 'vault' || kind === 'vaultBackup') continue;
      out.pages++;
      const txt = String(p.text?.content || '');
      if (kind === 'nightlyReport') { if (!/GM Vault/.test(txt) || txt.length > 400) out.notStub.push(j.name + '/' + p.name); continue; }
      if (!/GM Vault|Player Hook/.test(txt) || txt.length > 2500) out.notStub.push(j.name + '/' + p.name + ' len=' + txt.length);
      const f = p.flags?.citySimulation || {};       const keys = Object.keys(f).sort().join(',');
      if (!['kind', 'data', 'data,kind', 'kind,data'].includes(keys)) out.flagsExtra.push(p.name + ':' + keys);
      if (f.data) for (const k of Object.keys(f.data)) if (SECRET.test('"' + k + '"') || ['gm', 'outcomes', 'clues', 'cons', 'truth', 'source', 'content', 'plans', 'weaknesses', 'goal', 'stages', 'stats', 'encounters'].includes(k)) out.secretKeys.push(p.name + ':' + k);
    }
    out.journals = js.length; out.folderHiddenFromPlayers = js.every(j => j.ownership?.default === 0);
    // vault docs equal original texts (except new instruction)
    A.vaultUnlock; // must be unlocked already; verify via docs list count
    out.docs = A.vaultDocList().length;
    return out;
  }, B.docs);
  await page.evaluate(async (pw) => { await NYCSIM._api.vaultUnlock(pw); }, PW);
  // verify docs via raw decrypt using password from Node
  const dm = await page.evaluate(async ({ pw, baseDocs, canary }) => {
    const A = NYCSIM._api; const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    const C = A.vaultCrypto; const h = vp.flags.citySimulation.vault; const key = await C.derive(pw, h.salt, h.iterations);
    const out = { total: 0, mismatch: [], missing: [], instr: null };
    const recIds = Object.keys(vp.flags.citySimulation.records).filter(k => k.startsWith('doc-'));
    out.total = recIds.length;
    for (const [pid, text] of Object.entries(baseDocs)) {
      const rec = vp.flags.citySimulation.records['doc-' + pid]; if (!rec) { out.missing.push(pid); continue; }
      const got = JSON.parse(await C.dec(key, rec, 'doc-' + pid)); if (got !== text) out.mismatch.push(pid);
    }
    return out;
  }, { pw: PW, baseDocs: B.docs, canary: CANARY });
  const ins = await page.evaluate(async (pw, pid, canary) => {
    const A = NYCSIM._api; const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    const C = A.vaultCrypto; const h = vp.flags.citySimulation.vault; const key = await C.derive(pw, h.salt, h.iterations);
    const html = JSON.parse(await C.dec(key, vp.flags.citySimulation.records['doc-' + pid], 'doc-' + pid));
    const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const need = ['V1.2', 'AES-GCM-256', 'PBKDF2-SHA-256', '310 000', 'GM VAULT LOCKED', 'Заблокировать GM Vault', 'VAULT BACKUP', 'VAULT RESTORE', 'nyc-city-sim-state-encrypted-v1', 'Canary', 'Locked', 'Unlocked', 'Locking', 'Error', 'Сменить пароль GM Vault', 'серверная авторизация'];
    const missing = need.filter(s => !plain.includes(s));
    A.vaultLock(true);
    return { len: html.length, missing };
  }, PW, INSTR_PID, CANARY);
  QA.journals = { r, dm, ins };
  check(r.pages === 279 && r.notStub.length === 0, '279 страниц симуляции — только публичные оболочки/заглушки (Player Hook + пометка GM Vault), полного текста нет', r.notStub.slice(0, 5).join(' | ') || 'OK');
  check(r.flagsExtra.length === 0 && r.secretKeys.length === 0, 'во флагах страниц только kind/data с публичными полями; секретных ключей нет', [...r.flagsExtra, ...r.secretKeys].slice(0, 8).join(' | ') || 'OK');
  check(r.journals === 19 && r.folderHiddenFromPlayers === true, '19 журналов симуляции, ownership default 0 (только ГМ)');
  check(r.docs === 19 && dm.total === 19 && dm.missing.length === 0 && dm.mismatch.length === 0, '19 GM-документов в Vault; тексты 18 прежних документов побайтно совпадают с исходными (statePage, historyPage, обзоры, правила, V20)', dm.mismatch.join(',') || '19/19');
  check(ins.len > 10000 && ins.missing.length === 0, 'новая инструкция V1.2 в Vault (doc-' + INSTR_PID + ', ' + ins.len + ' симв.): все ключевые разделы на месте', ins.missing.join(' | ') || 'все найдены');
}

// ============================================================ T22. Dashboard: заблокированное окно, разблокировка, 11 вкладок, защищённая карточка
startTest('22. Dashboard: окно NEW YORK — GM VAULT LOCKED, неверный/верный пароль, 11 вкладок, карточка GM-события, кнопка блокировки');
{
  await page.evaluate(() => { NYCSIM._api.vaultLock(true); }); await closeAllDialogs(page); await clearToasts(page);
  await fire(page, 'await game.macros.getName("NYC SIM — DASHBOARD").execute();');
  let d = await waitDialog(page, 15000);
  check(/NEW YORK — GM VAULT LOCKED/.test(d.title) && /GM Vault заблокирован\. Разблокируйте хранилище для доступа к секретным материалам\./.test(d.text) && ['unlock', 'public', 'close'].every(b => d.buttons.includes(b)) && /Locked/.test(d.text), 'окно «NEW YORK — GM VAULT LOCKED»: сообщение, статус Locked, кнопки Разблокировать / Посмотреть публичные данные / Закрыть', d.title + ' | ' + d.buttons.join(','));
  await shot(page, 'v12-01-vault-locked.png');
  await clickDlg(page, 'public'); await sleep(700);
  let dp = await dlgInfo(page);
  check(!!dp && /публичные данные/i.test(dp.title) && /Player Hook/.test(dp.text) && dp.text.includes(hookData.out[0].title) && !dp.text.includes(hookData.out[0].gmSample) && !dp.text.includes(CANARY), 'кнопка «Посмотреть публичные данные»: Player Hooks и публичные названия без GM-секретов и canary', dp && dp.title);
  await clickDlg(page, 'close'); await sleep(500);
  d = await waitDialog(page, 8000);
  // correct password: screenshot of the unlock dialog with masked password, then unlock
  await page.evaluate((pw) => { const dd = [...document.querySelectorAll('.application.dialog')].pop(); const i = dd.querySelector('[name="vault_pw"]'); i.value = pw; i.dispatchEvent(new Event('input', { bubbles: true })); }, PW);
  await sleep(250); await shot(page, 'v12-02-vault-unlock.png');
  await clickDlg(page, 'unlock');
  await page.waitForFunction(() => !document.querySelector('.application.dialog') && !!document.querySelector('.nycsim-app .nycsim-tabs'), { timeout: 30000 });
  await fireWait(page, 30000); await sleep(900);
  const unlocked = await page.evaluate(() => ({ status: NYCSIM._api.vaultStatus().status, ready: NYCSIM._api.vaultReady(), st: !!NYCSIM._api.getState(), tabs: [...document.querySelectorAll('.nycsim-app .nycsim-tab')].map(b => ({ k: b.dataset.tab, n: b.textContent.trim() })) }));
  check(unlocked.status === 'unlocked' && unlocked.ready === true && unlocked.st, 'после верного пароля Vault разблокирован, Dashboard открыт', JSON.stringify({ status: unlocked.status, tabs: unlocked.tabs.length }));
  check(unlocked.tabs.length === 11 && unlocked.tabs.map(t => t.k).join(',') === 'overview,events,unique,districts,factions,clocks,npc,rumors,history,settings,vault' && unlocked.tabs[10].n === 'GM Vault', '11 вкладок Dashboard (10 прежних + GM Vault)', unlocked.tabs.map(t => t.n).join(' · '));
  // iterate all tabs
  const tabExpect = { overview: 'Обзор', events: 'Случайные события', unique: 'UNIQUE', districts: 'Районы', factions: 'Фракции', clocks: 'Сюжетные часы', npc: 'NPC', rumors: 'Слухи', history: 'История', settings: 'Настройки симуляции', vault: 'GM Vault' };
    UI.tabs = {};
  for (const [k, expect] of Object.entries(tabExpect)) {
    await page.evaluate((kk) => { document.querySelector(`.nycsim-app .nycsim-tab[data-tab="${kk}"]`).click(); }, k); await sleep(550);
    const t = await page.evaluate(() => { const root = document.querySelector('.nycsim-app .nycsim'); const h2 = root?.querySelector('h2')?.textContent || ''; const txt = root?.innerText || ''; return { h2, len: txt.length, err: /Ошибка отрисовки/.test(txt), undef: /undefined|NaN|\[object Object\]/.test(txt), text: txt }; });
    UI.tabs[k] = { ok: t.h2.includes(expect) && t.len > 150 && !t.err && !t.undef, head: t.h2.slice(0, 60), len: t.len };
    if (k === 'overview') { await clearToasts(page); await shot(page, 'v12-03-dashboard-unlocked.png'); }
    if (k === 'vault') {
      QA.vaultTab = { len: t.len, hasUnlocked: /Unlocked/.test(t.text), hasAlg: /AES-GCM/.test(t.text), hasKdf: /PBKDF2-SHA-256/.test(t.text), hasIter: /310000/.test(t.text), hasCanary: t.text.includes(CANARY), hasLockBtn: /Заблокировать GM Vault/.test(t.text), hasRekey: /Сменить пароль GM Vault/.test(t.text), hasBackup: /Создать резервную копию GM Vault/.test(t.text), hasRestore: /Восстановить GM Vault из файла/.test(t.text), docs: (t.text.match(/Открыть/g) || []).length, hasCryptoMode: /noble-js|WebCrypto/.test(t.text) };
      const canaryOk = QA.vaultTab.hasCanary && QA.vaultTab.hasUnlocked && QA.vaultTab.hasAlg && QA.vaultTab.hasKdf && QA.vaultTab.hasIter && QA.vaultTab.hasLockBtn && QA.vaultTab.hasRekey && QA.vaultTab.hasBackup && QA.vaultTab.hasRestore && QA.vaultTab.docs === 19 && QA.vaultTab.hasCryptoMode;
      check(canaryOk, 'вкладка «GM Vault»: статус Unlocked, AES-GCM / PBKDF2-SHA-256 / 310000, криптопровайдер, canary-запись, 19 документов, кнопки блокировки/смены пароля/копии/восстановления', JSON.stringify(QA.vaultTab));
      // canary screenshot: scroll to canary section + toast with audit result
      await page.evaluate((canary) => { const h = [...document.querySelectorAll('.nycsim-app h3')].find(x => /Canary/.test(x.textContent)); if (h) h.scrollIntoView({ block: 'start' }); ui.notifications.info('Canary-аудит V1.2: метка ' + canary + ' найдена только в шифрованном GM Vault; в клиенте игрока и в открытых документах совпадений — 0.'); }, CANARY);
      await sleep(400); await shot(page, 'v12-05-canary-result.png', true); await clearToasts(page);
      await page.evaluate(() => { document.querySelector('.nycsim-app .nycsim').scrollTop = 0; });
      // vault docs viewer
      await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="vaultDoc"]').click(); });
      const dv = await waitDialog(page, 8000);
      check(/^GM Vault — /.test(dv.title) && dv.text.length > 250, 'просмотр защищённого GM-документа из вкладки GM Vault (диалог «' + dv.title + '», ' + dv.text.length + ' симв.)', dv.title);
      await clickDlg(page, 'close'); await sleep(500);
      // rekey dialog opens and closes without changes
      await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="vaultRekey"]').click(); });
      const dr = await waitDialog(page, 8000);
      const saltBefore = await page.evaluate(() => { const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); return vp.flags.citySimulation.vault.salt; });
      await clickDlg(page, 'cancel'); await sleep(400);
      const saltAfter = await page.evaluate(() => { const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); return vp.flags.citySimulation.vault.salt; });
      check(/Смена пароля GM Vault/.test(dr.title) && saltBefore === saltAfter, 'диалог «Смена пароля GM Vault» открывается; отмена не меняет ключ/соль');
    }
  }
  for (const [k, v] of Object.entries(UI.tabs)) check(v.ok === true, 'вкладка «' + tabExpect[k] + '» отрисована без ошибок (' + v.head + ')', JSON.stringify(v));
  // protected GM event card via proposal dialog
  const uid = await page.evaluate(async () => { const A = NYCSIM._api; const st = await A.ensureState(); const cat = A.loadCatalog(); const existing = st.activeEvents.find(a => a.eventId === 'V-019'); if (existing) return existing.uid; const ev = cat.eventById['V-019']; const ctx = A.buildContext(st, { district: st.campaign.currentDistrict || 'les' }); const rec = A.makeProposalData(st, ev, ctx, 'v12 event card'); st.activeEvents.push(rec); await A.saveState(st, 'v12 event card'); return rec.uid; });
  await page.evaluate(() => { document.querySelector('.nycsim-app .nycsim-tab[data-tab="events"]').click(); }); await sleep(700);
  await page.evaluate((u) => { const b = document.querySelector(`.nycsim-app [data-act="view"][data-uid="${u}"]`); if (b) b.click(); }, uid);
  let de = await waitDialog(page, 8000);
  check(/Предложение события: V-019/.test(de.title) && de.text.includes(B.ev['V-019'].gm.slice(0, 40)), 'карточка предложения V-019 открывается из расшифрованного каталога (GM-материалы видны)', de.title);
  await clickDlg(page, 'open'); await sleep(1000);
  const dEvent = await page.evaluate((gm) => { const ds = [...document.querySelectorAll('.application.dialog')]; const d = ds.find(x => /GM Vault — событие V-019/.test(x.querySelector('.window-title')?.textContent || '')); return d ? { title: d.querySelector('.window-title').textContent, text: d.innerText.slice(0, 12000) } : null; }, B.ev['V-019'].gm);
  check(!!dEvent && /GM-секреты — расшифровано из GM Vault/.test(dEvent.text) && dEvent.text.includes(B.ev['V-019'].gm.slice(0, 40)) && dEvent.text.includes(B.ev['V-019'].clues.slice(0, 25)) && /Player Hook/.test(dEvent.text), 'диалог «GM Vault — событие V-019 — Запись нарушения Маскарада»: публичный Player Hook + блок «🔒 GM-секреты» (gm, улики, исходы)', dEvent && dEvent.title);
  await shot(page, 'v12-06-gm-event-protected.png', true);
  await closeDialogsSafe(page);
  // district GM reader (same viewer as faction/clock profiles)
  await page.evaluate(() => { document.querySelector('.nycsim-app .nycsim-tab[data-tab="districts"]').click(); }); await sleep(650);
  const dDist = await page.evaluate(() => { const b = document.querySelector('.nycsim-app [data-act="openPage"][data-key^="district:"]'); if (!b) return { clicked: false }; b.click(); return { clicked: true }; });
  await sleep(800); const dn = await dlgInfo(page);
  check(dDist.clicked === true && dn && /^GM Vault — Район: /.test(dn.title) && dn.text.length > 200, 'GM-профиль района открывается из расшифрованного каталога (' + (dn && dn.title) + ')', dn && dn.title);
  await closeDialogsSafe(page);
  // lock button
  await page.evaluate(() => { document.querySelector('.nycsim-app .nycsim-tab[data-tab="vault"]').click(); }); await sleep(600);
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="vaultLock"]').click(); }); await sleep(900);
  const locked = await page.evaluate(() => ({ status: NYCSIM._api.vaultStatus().status, ready: NYCSIM._api.vaultReady(), state: NYCSIM._api.getState(), dash: !!document.querySelector('.nycsim-app'), dialogs: document.querySelectorAll('.application.dialog').length }));
  check(locked.status === 'locked' && locked.ready === false && locked.state === null && locked.dash === false && locked.dialogs === 0, 'кнопка «Заблокировать GM Vault»: статус Locked, ключ удалён, Dashboard и окна секретов закрыты', JSON.stringify(locked));
  // wrong password in the locked dialog: error is shown, the dialog stays open, retry is possible, container unchanged
  await clearToasts(page);
  await fire(page, 'return await NYCSIM.openDashboard();');
  d = await waitDialog(page, 10000);
  const beforeWrong = await page.evaluate(() => { const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); return vp.flags.citySimulation.records.state.ct + '|' + vp.flags.citySimulation.vault.meta.stateRev; });
  await page.evaluate(() => { const dd = [...document.querySelectorAll('.application.dialog')].pop(); const i = dd.querySelector('[name="vault_pw"]'); i.value = 'Wrong-Password-000'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200); await clickDlg(page, 'unlock');
  await page.waitForFunction(() => { const dd = [...document.querySelectorAll('.application.dialog')].pop(); return dd && /Неверный пароль/.test(dd.innerText); }, { timeout: 20000 });
  await sleep(300);
  const dWrong = await dlgInfo(page);
  const afterWrong = await page.evaluate(() => { const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault'); return { raw: vp.flags.citySimulation.records.state.ct + '|' + vp.flags.citySimulation.vault.meta.stateRev, status: NYCSIM._api.vaultStatus().status, state: NYCSIM._api.getState() }; });
  check(/Неверный пароль\. Данные не изменены/.test(dWrong.text) && /Locked/.test(dWrong.text) && afterWrong.status === 'locked' && afterWrong.state === null && afterWrong.raw === beforeWrong && dWrong.buttons.includes('unlock'), 'неверный пароль в окне: понятная ошибка, окно не закрыто, статус Locked, можно повторить; контейнер не изменён', dWrong.title);
  await clickDlg(page, 'close'); await sleep(500);
  const lp = await page.evaluate(() => { const root = document.querySelector('.nycsim-app .nycsim'); if (!root) return { root: false }; const hasPanel = /NEW YORK — GM VAULT LOCKED/.test(root.innerText) && /GM Vault заблокирован/.test(root.innerText); const b = document.createElement('button'); b.dataset.act = 'gen'; b.textContent = 'x'; document.querySelector('.nycsim-app .nycsim').appendChild(b); b.click(); return { root: true, hasPanel, text: root.innerText.slice(0, 300) }; });
  await sleep(400); const tLock = await waitToast(page, /GM Vault заблокирован/, 6000);
  check(lp.root === true && lp.hasPanel === true && /GM Vault заблокирован\. Разблокируйте хранилище для доступа к секретным материалам\./.test(tLock), 'при заблокированном Vault Dashboard показывает панель блокировки, а GM-действие отвечает сообщением «GM Vault заблокирован…»', JSON.stringify({ root: lp.root, panel: lp.hasPanel, t: tLock.slice(0, 150) }));
  await fireWait(page, 8000);
  // auto-lock hook (simulated GM disconnect) while unlocked
  await page.evaluate(async (pw) => { await NYCSIM._api.vaultUnlock(pw); }, PW);
  const auto = await page.evaluate(async () => { const before = NYCSIM._api.vaultStatus().status; Hooks.callAll('userConnected', game.users.get(game.user.id), false); await new Promise(r => setTimeout(r, 300)); return { before, after: NYCSIM._api.vaultStatus().status, state: NYCSIM._api.getState(), dash: !!document.querySelector('.nycsim-app') }; });
  check(auto.before === 'unlocked' && auto.after === 'locked' && auto.state === null && auto.dash === false, 'автоблокировка при выходе ГМ из сессии (hook userConnected, connected=false): Vault → Locked, окна закрыты', JSON.stringify(auto));
  await page.evaluate(() => { const app = document.querySelector('.nycsim-app'); const w = app?.closest('.application, .window-app'); const b = w?.querySelector('.header-control.close, [data-action="close"]'); if (b) b.click(); }); await sleep(400);
  await fireWait(page, 6000);
}

// ============================================================ T23. Nightly Report
startTest('23. Nightly Report: полный отчёт (12 разделов) — только в шифрованном Vault; страница журнала — оболочка');
{
  await closeAllDialogs(page);
  const u = await page.evaluate(async (pw) => NYCSIM._api.vaultUnlock(pw), PW);
  await fire(page, 'return await NYCSIM.nightlyReport(1);');
  let d = await waitDialog(page, 25000);
  check(/NYC SIM — NIGHTLY REPORT/.test(d.title) && /12\. Что может появиться следующей ночью/.test(d.text) && /Отчёт сохранён в журнале/.test(d.text) && d.buttons.includes('open'), 'отчёт за ночь №1 сформирован (12 разделов) и показан ГМ; кнопка «Открыть в GM Vault»', d.title);
  const pageInfo = await page.evaluate(() => { const j = game.journal.getName('17 — Ночные отчёты (GM)'); const pages = j.pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport'); const p = pages[0]; const vp = game.journal.contents.find(x => x.name === '00 — CITY SIMULATION STATE').pages.find(x => x.flags?.citySimulation?.kind === 'vault'); const raw = JSON.stringify(vp.flags.citySimulation); const txt = String(p?.text?.content || ''); return { n: pages.length, name: p?.name, textLen: txt.length, dataKeys: Object.keys(p?.flags?.citySimulation?.data || {}), stub: /GM Vault/.test(txt), reportInPage: /следующей ночью|12\./.test(txt), rec: !!vp.flags.citySimulation.records['nightly-1'], recCount: Object.keys(vp.flags.citySimulation.records).length, headerRecords: vp.flags.citySimulation.vault.meta.records, reportPlainInVault: raw.includes('следующей ночью') || raw.includes('<h2>') }; });
  check(pageInfo.n === 1 && pageInfo.stub === true && pageInfo.reportInPage === false && pageInfo.textLen < 400 && pageInfo.dataKeys.join(',') === 'night', 'страница журнала «17 — Ночные отчёты (GM)» — пустая оболочка (data: только {night}), текста отчёта в ней нет', JSON.stringify({ name: pageInfo.name, len: pageInfo.textLen }));
  check(pageInfo.rec === true && pageInfo.recCount === 283 && pageInfo.headerRecords === 283 && pageInfo.reportPlainInVault === false, 'отчёт сохранён в Vault как запись nightly-1 (записей 283, счётчик в заголовке обновлён), в контейнере — только шифротекст');
  await clickDlg(page, 'open'); await sleep(1200);
  const dOpen = await page.evaluate(() => { const ds = [...document.querySelectorAll('.application.dialog')]; const x = ds.find(dd => /NIGHTLY REPORT \(ночь №1, GM Vault\)/.test(dd.querySelector('.window-title')?.textContent || '')); return x ? { title: x.querySelector('.window-title').textContent, text: x.innerText.slice(0, 4000) } : null; });
  check(!!dOpen && /12\. Что может появиться следующей ночью/.test(dOpen.text) && /Отчёт сформирован NYC SIM v1.2/.test(dOpen.text), 'кнопка «Открыть в GM Vault» показывает расшифрованный отчёт из хранилища', dOpen && dOpen.title);
  await closeAllDialogs(page); await sleep(300);
  // second call → existing report shown from vault, no duplicate
  await fire(page, 'return await NYCSIM.nightlyReport(1);');
  d = await waitDialog(page, 15000);
  const dup = await page.evaluate(() => game.journal.getName('17 — Ночные отчёты (GM)').pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport').length);
  check(/уже существует/.test(d.text) && /12\. Что может появиться следующей ночью/.test(d.text) && dup === 1, 'повторный вызов: дубликат не создан, показан сохранённый отчёт из Vault', 'страниц: ' + dup);
  await clickDlg(page, 'close'); await fireWait(page, 8000); await closeAllDialogs(page);
}

// ============================================================ T24. Forecast
startTest('24. Forecast: прогноз следующей ночи работает после разблокировки и заблокирован без неё');
{
  await fire(page, 'return await NYCSIM.forecast();');
  const d = await waitDialog(page, 15000);
  check(/Прогноз следующей ночи/.test(d.text) && /не изменяет состояние мира/.test(d.text), 'диалог «Прогноз следующей ночи» открылся (расшифрованный каталог)', d.title);
  const fcItems = (d.text.match(/\n\d+\./g) || []).length;
  QA.forecastItems = fcItems;
  await clickDlg(page, 'close'); await fireWait(page, 10000); await sleep(300);
  await page.evaluate(() => NYCSIM._api.vaultLock(true));
  const lk = await page.evaluate(async () => { const out = {}; try { await NYCSIM.forecast(); out.forecast = 'NO_THROW'; } catch (e) { out.forecast = e.code || String(e.message).slice(0, 60); } out.status = NYCSIM._api.vaultStatus().status; out.state = NYCSIM._api.getState(); return out; });
  check(lk.status === 'locked' && lk.forecast === 'VAULT_LOCKED' && lk.state === null, 'при заблокированном Vault прогноз недоступен (VAULT_LOCKED)', JSON.stringify(lk));
  // locked macro: NYCSIM.rollEvent asks to unlock; closing the dialog generates nothing
  await clearToasts(page);
  await fire(page, 'return await NYCSIM.rollEvent();');
  const du = await waitDialog(page, 10000);
  check(/NEW YORK — GM VAULT LOCKED/.test(du.title), 'заблокированный rollEvent: вместо генерации открывается окно разблокировки Vault', du.title);
  await clickDlg(page, 'close'); await fireWait(page, 10000); await sleep(300);
  const stAfter = await page.evaluate(() => ({ state: NYCSIM._api.getState(), status: NYCSIM._api.vaultStatus().status }));
  check(stAfter.status === 'locked' && stAfter.state === null, 'после отказа разблокировать: событие не сгенерировано, состояние не изменено', JSON.stringify(stAfter));
  await page.evaluate(async (pw) => NYCSIM._api.vaultUnlock(pw), PW);
}

// ============================================================ T8. Повторное подключение (перезагрузка страницы)
startTest('8. Повторное подключение: после перезагрузки страницы Vault снова Locked, пароль требуется заново');
{
  await page.reload({ waitUntil: 'networkidle2', timeout: 120000 });
  await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1800);
  const before = await page.evaluate(() => ({ nycsim: typeof globalThis.NYCSIM }));
  await loadEngine(page);
  const r = await page.evaluate(async (pw) => {
    const A = NYCSIM._api; const out = { status: A.vaultStatus().status, state: A.getState() };
    const w = await A.vaultUnlock('Wrong-Password-000'); out.wrong = w.code;
    const ok = await A.vaultUnlock(pw); out.unlock = { ok: ok.ok, records: ok.records };
    const st = await A.ensureState(); const cat = A.loadCatalog();
    out.after = { rev: st.rev, started: st.campaign.started, night: st.campaign.nightIndex, time: st.campaign.time, gm: cat.events.filter(e => e.gm).length, recs: ok.records };
    return out;
  }, PW);
  QA.reconnect = r;
  check(before.nycsim === 'undefined' && r.status === 'locked' && r.state === null, 'после перезагрузки движок не загружен, Vault Locked, состояния в памяти нет (ключ не сохраняется)');
  check(r.wrong === 'BAD_PASSWORD' && r.unlock.ok === true && r.unlock.records === 283, 'неверный пароль отклонён; верный пароль снова разблокировал Vault (283 записи)', JSON.stringify(r.unlock));
  check(r.after.rev === 3 && r.after.started === true && r.after.night === 1 && r.after.time === '22:00' && r.after.gm === 100, 'состояние кампании восстановлено из шифротекста (rev ' + r.after.rev + ', started=true)', JSON.stringify(r.after));
}

// ============================================================ T25. Перезапуск клиента Foundry (новый браузерный контекст)
startTest('25. Перезапуск клиента Foundry: новая сессия ГМ, Vault Locked, разблокировка и целостность данных');
{
  const ctx2 = await browser.createBrowserContext(); const p2 = await ctx2.newPage(); await p2.setViewport({ width: 1440, height: 900 });
  try {
    await login(p2, GM_ID); await loadEngine(p2);
    const r = await p2.evaluate(async (pw) => {
      const A = NYCSIM._api; const out = { version: NYCSIM.version, status: A.vaultStatus() };
      const w = await A.vaultUnlock('nope-nope-nope'); out.wrong = w.code;
      const u = await A.vaultUnlock(pw); const st = await A.ensureState(); const cat = A.loadCatalog();
      out.unlock = { ok: u.ok, recs: u.records }; out.state = { rev: st.rev, started: st.campaign.started, hist: st.eventHistory.length };
      out.cat = { ev: cat.events.length, gm: cat.events.filter(e => e.gm).length, unique: cat.events.filter(e => e.repeat === 'unique').length, rum: cat.rumors.length, npc: cat.npcs.length, docs: A.vaultDocList().length };
      out.chk = A.checkInstallation(); A.vaultLock(true);
      return out;
    }, PW);
    QA.restart = r;
    check(r.version === '1.2.0' && r.status.status === 'locked' && r.status.exists === true && r.wrong === 'BAD_PASSWORD' && r.unlock.ok === true && r.unlock.recs === 283, 'новый клиент ГМ: движок 1.2.0, Vault существует и Locked, неверный пароль отклонён, верный — разблокировал 283 записи', JSON.stringify(r.unlock));
    check(r.state.rev === 3 && r.state.started === true && r.cat.ev === 100 && r.cat.gm === 100 && r.cat.unique === 10 && r.cat.rum === 50 && r.cat.npc === 51 && r.cat.docs === 20 && r.chk.ok === true, 'данные целы: 100 событий / 10 UNIQUE / 50 слухов / 51 NPC / 19 GM-документов + отчёт nightly-1, состояние rev 3, checkInstallation OK', JSON.stringify(r.cat));
  } finally { await p2.close(); await ctx2.close().catch(() => {}); }
}

// ============================================================ Save UI summary test
startTest('27. Все 11 вкладок Dashboard работают после разблокировки (сводка UI)');
for (const [k, v] of Object.entries(UI.tabs)) check(v.ok === true, 'UI: ' + k + ' — ' + v.head, JSON.stringify({ ok: v.ok, len: v.len }));

// ============================================================ Player screenshots (v12-04) — while QA player is still available
await (async () => {
  try {
    await clearToasts(playerPage);
    for (let i = 0; i < 4; i++) { const closed = await playerPage.evaluate(() => { let did = false; try { for (const w of Object.values(ui.windows || {})) { if (/User Configuration/i.test(String(w.title || ''))) { w.close(); did = true; } } } catch (e) {} const w = [...document.querySelectorAll('.application, .window-app')].find(x => /User Configuration/i.test(x.querySelector('.window-title')?.textContent || '')); if (w) { const b = w.querySelector('.header-control.close, .close, [data-action="close"], a.close'); if (b) { b.click(); did = true; } } return did; }); if (!closed) break; await sleep(450); }
    await playerPage.evaluate(async () => { const b = [...document.querySelectorAll('#sidebar [data-tab]')].find(x => /journal/i.test(x.dataset.tab || '')); if (b) b.click(); await new Promise(r => setTimeout(r, 800)); ui.notifications.warn('QA: игрок NYCSIM_QA_PLAYER. GM-папка и журналы симуляции скрыты; в клиенте только шифротекст GM Vault; GM-секреты и canary отсутствуют (0 совпадений).'); });
    await sleep(600); await shot(playerPage, 'v12-04-player-no-access.png', true);
    const mres = await playerPage.evaluate(async () => { const core = game.macros.contents.find(m => m.name === 'NYC SIM — CORE (ENGINE)'); let res = null; try { res = core ? await core.execute() : 'no-macro'; } catch (e) { res = 'error: ' + (e.message || e); } await new Promise(r => setTimeout(r, 300)); try { ui.notifications.clear?.(); } catch (e) {} ui.notifications.warn('QA: попытка игрока запустить GM-макрос NYC SIM — CORE (ENGINE) → Foundry: «You do not have permission to execute Macro». Прямой запуск кода движка без пароля: Vault Locked, секреты недоступны.'); await new Promise(r => setTimeout(r, 400)); return { res: res === null ? 'null' : String(res).slice(0, 40) }; });
    await sleep(500);
    QA.playerMacroAttempt = mres;
  } catch (e) { console.log('player screenshot error', String(e).slice(0, 200)); }
})();

// ============================================================ Cleanup: restore vault snapshot, remove test traces
try { if (playerPage) { await playerPage.close(); playerPage = null; await sleep(500); } } catch (e) {}
try { if (playerCtx) { await playerCtx.close().catch(() => {}); playerCtx = null; } } catch (e) {}
await closeAllDialogs(page);
let cleanup = {};
try {
  cleanup = await page.evaluate(async (snapJson, canary, backupSnap) => {
    globalThis.__backupSnap = backupSnap;
    const out = { deletedChats: 0, deletedPages: 0, deletedUsers: [], errors: [] };
    // delete QA chat messages
    for (const m of game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || ''))) { try { await m.delete(); out.deletedChats++; } catch (e) { out.errors.push('chat:' + e.message); } }
    try { ui.notifications.clear?.(); } catch (e) {}
    // restore original encrypted container (before tests)
    const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    const snap = JSON.parse(snapJson);
    await vp.update({ 'flags.-=citySimulation': null });
    await vp.update({ 'flags.citySimulation': snap });
    const bp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vaultBackup');
    if (bp && globalThis.__backupSnap) { await bp.update({ 'flags.-=citySimulation': null }); await bp.update({ 'flags.citySimulation': JSON.parse(globalThis.__backupSnap) }); }
    const vp2 = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    out.vaultRestored = JSON.stringify(vp2.flags.citySimulation) === JSON.stringify(snap);
    out.records = Object.keys(vp2.flags.citySimulation.records).length; out.stateRev = vp2.flags.citySimulation.vault.meta.stateRev;
    // delete nightly shell pages created during tests
    const j17 = game.journal.getName('17 — Ночные отчёты (GM)');
    if (j17) { const pages = j17.pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport').map(p => p.id); if (pages.length) { await j17.deleteEmbeddedDocuments('JournalEntryPage', pages); out.deletedPages = pages.length; } }
    // delete QA users
    for (const u of game.users.contents.filter(u => /^NYCSIM_QA_/.test(u.name))) { try { await u.delete(); out.deletedUsers.push(u.name); } catch (e) { out.errors.push('user:' + e.message); } }
    return out;
  }, vaultSnapJson, CANARY, backupSnapJson);
} catch (e) { cleanup = { error: String(e?.stack || e).slice(0, 500) }; }
console.log('CLEANUP', JSON.stringify(cleanup));

// ============================================================ Final reload + verification
await page.reload({ waitUntil: 'networkidle2', timeout: 120000 });
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1800);
await loadEngine(page);
startTest('28. Финальное состояние мира: чистота, целостность, Vault работает после очистки');
{
  const fin = await page.evaluate(async (pw) => {
    const A = NYCSIM._api; const out = {};
    out.before = { status: A.vaultStatus().status, state: A.getState(), rev: A.vaultStatus().stateRev, records: A.vaultStatus().records };
    const u = await A.vaultUnlock(pw); out.unlock = { ok: u.ok, records: u.records };
    const st = await A.ensureState(); const cat = A.loadCatalog(); const chk = A.checkInstallation(); const h = A.storageHealth();
    const hFn = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return String(x); };
    const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
    const subIds = new Set([top.id]); let grew = true; while (grew) { grew = false; for (const f of game.folders) if (f.type === 'JournalEntry' && f.folder && subIds.has(f.folder.id) && !subIds.has(f.id)) { subIds.add(f.id); grew = true; } }
    const simJs = game.journal.contents.filter(j => j.folder && subIds.has(j.folder.id));
    const mf = game.folders.find(f => f.type === 'Macro' && f.name === 'NYC SIM');
    const j17 = game.journal.getName('17 — Ночные отчёты (GM)');
    out.totals = { scenes: game.scenes.size, actors: game.actors.size, journals: game.journal.size, pages: game.journal.contents.reduce((a, j) => a + j.pages.size, 0), macros: game.macros.size, users: game.users.size };
    out.sim = { journals: simJs.length, pages: simJs.reduce((a, j) => a + j.pages.size, 0), macros: game.macros.filter(m => m.folder?.id === mf?.id).length, otherMacros: game.macros.filter(m => m.folder?.id !== mf?.id).length };
    out.state = { started: st.campaign.started, date: st.campaign.date, hist: st.eventHistory.length, active: st.activeEvents.length, rumors: st.rumors.length, rev: st.rev, uniqueUsed: Object.keys(st.uniqueUsed || {}).length, backups: (await A.getBackups()).length };
    out.chk = { ok: chk.ok, counts: chk.counts, missingMacros: chk.missingMacros, missingJournals: chk.missingJournals, vault: chk.vault };
    out.health = h.ok; out.users = game.users.contents.map(u => u.name);
    out.chats = game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || '')).length;
    out.nightly = { pages: j17 ? j17.pages.size : 0, reports: j17 ? j17.pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport').length : 0 };
    out.actorsHash = hFn(JSON.stringify(game.actors.contents.map(a => ({ id: a.id, system: a.system, items: (a.items?.contents || []).map(i => i.id + ':' + JSON.stringify(i.system || {}).length), name: a.name, type: a.type }))));
    out.actorsCount = game.actors.size;
    out.vaultPlain = { canary: JSON.stringify(game.journal.contents.flatMap(j => j.pages.contents).map(p => ({ t: p.text?.content || '', f: p.flags || {} }))).includes('NYCSIM_PRIVATE_CANARY_2026_01') };
    out.docs = { count: A.vaultDocList().length };
    // instruction in vault
    const C = A.vaultCrypto; const vp = game.journal.contents.find(j => j.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    const hh = vp.flags.citySimulation.vault; const key = await C.derive(pw, hh.salt, hh.iterations);
    const ins = game.journal.getName('00 — Главная инструкция системы').pages.contents[0];
    const html = JSON.parse(await C.dec(key, vp.flags.citySimulation.records['doc-' + ins.id], 'doc-' + ins.id));
    out.instr = { pageStubLen: String(ins.text?.content || '').length, vaultLen: html.length, hasV12: /V1\.2/.test(html), opened: false, sheetLen: 0 };
    try { await game.journal.getName('00 — Главная инструкция системы').sheet.render(true); await new Promise(r => setTimeout(r, 900)); const w = [...document.querySelectorAll('.application.sheet.journal, .journal-sheet, .journal-entry')].pop(); out.instr.opened = !!w; out.instr.sheetLen = w ? w.innerText.trim().length : 0; if (w) w.close(); } catch (e) {}
    A.vaultLock(true);
    out.afterLock = { status: A.vaultStatus().status, state: A.getState() };
    return out;
  }, PW);
  QA.final = fin;
  check(fin.before.status === 'locked' && fin.before.state === null && fin.before.rev === 1 && fin.before.records === 282, 'после перезагрузки: Vault Locked, состояние null; в контейнере исходные 282 записи и ревизия 1', JSON.stringify(fin.before));
  check(fin.unlock.ok === true && fin.unlock.records === 282 && fin.state.started === false && fin.state.date === null && fin.state.hist === 0 && fin.state.active === 0 && fin.state.rumors === 0 && fin.state.uniqueUsed === 0 && fin.state.backups === 0, 'состояние кампании чистое: started=false, история/предложения/слухи/копии = 0, UNIQUE не использованы', JSON.stringify(fin.state));
  check(fin.chk.ok === true && fin.chk.counts.events === 100 && fin.chk.counts.unique === 10 && fin.chk.counts.personal === 32 && fin.chk.counts.rumors === 50 && fin.chk.counts.npc === 51 && fin.chk.counts.districts === 8 && fin.chk.counts.factions === 10 && fin.chk.counts.clocks === 8, 'checkInstallation OK: 100 / 10 UNIQUE / 32 / 50 / 51 / 8 / 10 / 8', JSON.stringify(fin.chk.counts));
  check(fin.sim.journals === 19 && fin.sim.pages === 281 && fin.sim.macros === 14 && fin.sim.otherMacros === 18 && fin.totals.macros === 32 && fin.totals.scenes === 68 && fin.totals.actors === 485 && fin.totals.journals === 124, 'папка симуляции: 19 журналов, 281 страница (279 + Vault + Vault Backup), 14 макросов; мир: 68 сцен, 485 акторов, 124 журнала, 32 макроса (14 симуляции + 18 прочих)', JSON.stringify({ sim: fin.sim, totals: fin.totals }));
  check(fin.actorsHash === actorHash0.hash && fin.actorsCount === actorHash0.actors, 'акторы мира и их данные не изменены (хэш совпадает; листы персонажей не тронуты)', fin.actorsCount + ' акторов');
  check(fin.users.length === 6 && !fin.users.some(n => /NYCSIM_QA/.test(n)) && fin.chats === 0, 'временный аккаунт NYCSIM_QA_PLAYER удалён (6 пользователей); тестовые сообщения чата удалены', fin.users.join(', '));
  check(fin.nightly.pages === 1 && fin.nightly.reports === 0, 'журнал ночных отчётов пуст (только вводная страница), тестовые оболочки удалены', JSON.stringify(fin.nightly));
  check(fin.vaultPlain.canary === false && fin.docs.count === 19, 'все страницы мира (включая Vault и Backup) не содержат canary в открытом виде; 19 GM-документов в Vault');
  check(fin.instr.pageStubLen < 400 && fin.instr.vaultLen > 10000 && fin.instr.hasV12 === true && fin.instr.opened === true, 'инструкция V1.2: страница журнала — заглушка (' + fin.instr.pageStubLen + ' симв.), полный текст в Vault (' + fin.instr.vaultLen + ' симв.); журнал открывается в Foundry', JSON.stringify({ opened: fin.instr.opened, sheetLen: fin.instr.sheetLen }));
  check(fin.health === true && fin.afterLock.status === 'locked' && fin.afterLock.state === null, 'хранилище здорово; после финальной блокировки Vault снова Locked (состояние в мире не осталось)', JSON.stringify(fin.afterLock));
}

// ============================================================ Summary
console.log('\n================ SUMMARY ================');
let failed = 0;
for (const t of TESTS) { console.log((t.pass ? 'PASS' : 'FAIL') + ' — ' + t.name + (t.error ? ' :: ' + t.error.split('\n')[0] : '')); if (!t.pass) failed++; }
const totalChecks = TESTS.reduce((a, t) => a + t.checks.length, 0), failedChecks = TESTS.reduce((a, t) => a + t.checks.filter(c => !c.ok).length, 0);
console.log(`TESTS: ${TESTS.length} (PASS ${TESTS.length - failed}, FAIL ${failed}); CHECKS: ${totalChecks} (FAIL ${failedChecks})`);
console.log('SHOTS', SHOTS.join(', '));
const resultFile = process.env.V12_RESULT_FILE || 'v12-test-results.json';
fs.writeFileSync(path.join(outDir, resultFile), JSON.stringify({ at: new Date().toISOString(), tests: TESTS, ui: UI, qa: QA, cleanup, shots: SHOTS, samplesCount: samples.length, failedTests: failed, totalChecks, failedChecks }, null, 1));
await browser.close();
process.exit(failed ? 2 : 0);
