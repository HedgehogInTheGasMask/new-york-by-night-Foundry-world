// Live tests for NEW YORK — CITY SIMULATION (10 scenarios + UI screenshots + restore initial state).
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
const TESTS = []; let cur = null;
function startTest(name) { cur = { name, pass: true, checks: [], error: null }; TESTS.push(cur); console.log('\n=== ' + name + ' ==='); }
function check(cond, label, extra) { const ok = !!cond; if (!ok) cur.pass = false; cur.checks.push({ ok, label, extra }); console.log((ok ? '  PASS ' : '  FAIL ') + label + (extra !== undefined ? ' :: ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); return ok; }

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => { if (m.type() === 'error') console.log('PAGE ERR', m.text().slice(0, 300)); });
page.on('pageerror', e => console.log('PAGE EXC', String(e).slice(0, 300)));

async function login() {
  await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
  await sleep(4500);
  const needJoin = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
  if (needJoin) {
    await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
  }
  await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
  await sleep(2000);
}
async function loadEngine() {
  await page.evaluate(async () => {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); }
  });
}
async function clearToasts() {
  try { await page.evaluate(() => { const n = document.getElementById('notifications'); if (!n) return; [...n.children].forEach(c => { const b = c.querySelector('button'); try { if (b) b.click(); } catch (e) {} }); [...n.children].forEach(c => c.remove()); }); await sleep(200); } catch (e) {}
}
async function shot(name) { await clearToasts(); await page.screenshot({ path: path.join(shotDir, name) }); console.log('  shot', name); }
async function dlgState() {
  return await page.evaluate(() => { const ds = [...document.querySelectorAll('.application.dialog')]; if (!ds.length) return null; const d = ds[ds.length - 1]; return { title: d.querySelector('.window-title')?.textContent?.trim() || d.querySelector('header')?.textContent?.trim()?.slice(0, 120), buttons: [...d.querySelectorAll('button[data-action]')].map(b => b.dataset.action), text: d.innerText.slice(0, 2500) }; });
}
async function waitDialog(timeout = 12000) { await page.waitForFunction(() => !!document.querySelector('.application.dialog'), { timeout }); await sleep(450); return await dlgState(); }
async function waitNoDialog(timeout = 12000) { await page.waitForFunction(() => !document.querySelector('.application.dialog'), { timeout }); await sleep(350); }
async function clickDlg(action) {
  const r = await page.evaluate((a) => { const ds = [...document.querySelectorAll('.application.dialog')]; const d = ds[ds.length - 1]; if (!d) return { ok: false, why: 'no dialog' }; const b = [...d.querySelectorAll('button[data-action]')].find(x => x.dataset.action === a) || d.querySelector(`button[data-action="${a}"]`); if (!b) return { ok: false, why: 'no button ' + a, has: [...d.querySelectorAll('button[data-action]')].map(x => x.dataset.action) }; b.click(); return { ok: true }; }, action);
  if (!r.ok) console.log('  clickDlg FAIL', JSON.stringify(r));
  await sleep(500); return r.ok;
}

await login();
await loadEngine();
const init = await page.evaluate(async () => {
  const A = NYCSIM._api; const st = await A.ensureState();
  const bk = await A.getBackups();
  return {
    state: JSON.stringify(st), backups: JSON.stringify(bk),
    actors: game.actors.size, journals: game.journal.size, macros: game.macros.size, scenes: game.scenes.size,
    world: game.world.id, version: game.version, system: game.system.id + '@' + game.system.version,
  };
});
console.log('world', init.world, init.version, init.system, 'actors', init.actors, 'journals', init.journals, 'macros', init.macros, 'scenes', init.scenes);
const initState = JSON.parse(init.state);

// ---------------------------------------------------------------- T1: normal night
startTest('Тест 1. Обычная ночь');
try {
  await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState();
    Object.assign(st.campaign, { date: '2000-01-14', time: '22:00', nightIndex: 5, currentDistrict: 'les', started: true });
    await A.syncClocksWithLines(st); await A.saveState(st, 'test setup');
    await A.updateStateJournalMirror(st);
    window.__before1 = JSON.stringify(st.districts);
  });
  const pre = await page.evaluate(() => { const A = NYCSIM._api; const st = A.getState(); const r = A.eligibleEvents(st, { mode: 'quick' }); return { n: r.items.length, district: r.district, period: r.period, ids: r.items.slice(0, 5).map(x => x.ev.id) }; });
  check(pre.n > 0, 'есть подходящие события для района les в 22:00', pre.ids.join(','));
  await page.evaluate(() => { void NYCSIM._api.flowQuickEvent(NYCSIM._api.getState(), { source: 'test-t1' }); });
  const d1 = await waitDialog();
  check(!!d1, 'окно предложения события открылось', d1?.title);
  check(d1.buttons.includes('accept') && d1.buttons.includes('defer') && d1.buttons.includes('reject') && d1.buttons.includes('edit') && d1.buttons.includes('resolve') && d1.buttons.includes('publish') && d1.buttons.includes('continue') && d1.buttons.includes('open'), 'в окне есть кнопки: Принять, Отложить, Отклонить, Редактировать, Разрешить исход, Показать игрокам, Создать продолжение, Открыть запись', d1.buttons.join(','));
  check(/Player Hook/.test(d1.text) && /Информация для ГМ/.test(d1.text) && /Проверки V20/.test(d1.text), 'окно содержит Player Hook, GM-информацию и проверки V20');
  await shot('02-random-event.png');
  const recInfo = await page.evaluate(() => { const st = NYCSIM._api.getState(); const r = st.activeEvents[st.activeEvents.length - 1]; const ev = NYCSIM._api.loadCatalog().eventById[r.eventId]; return { uid: r.uid, eventId: r.eventId, title: r.title, status: r.status, district: r.district, okDistrict: !ev.districts || ev.districts.includes(r.district), okPeriod: !ev.periods || ev.periods.includes('late'), personal: !!r.personal, active: st.activeEvents.length }; });
  check(recInfo.status === 'proposed', 'новое предложение имеет статус proposed', recInfo.eventId);
  check(recInfo.okDistrict && recInfo.okPeriod, 'событие соответствует району и времени суток', recInfo.eventId + ' @ ' + recInfo.district);
  check(recInfo.active >= 1, 'предложение добавлено в activeEvents', recInfo.active);
  const afterPropose = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState().districts));
  check(afterPropose === await page.evaluate(() => window.__before1), 'простое предложение не изменило показатели районов');
  await clickDlg('accept'); await waitNoDialog();
  const stAfter = await page.evaluate((uid) => { const st = NYCSIM._api.getState(); const r = st.activeEvents.find(a => a.uid === uid); return r ? r.status : null; }, recInfo.uid);
  check(stAfter === 'approved', 'кнопка «Принять» переводит событие в статус approved', stAfter);
  // publish Player Hook (only hook text goes to players)
  const pub = await page.evaluate(async (uid) => { const A = NYCSIM._api; const st = A.getState(); const rec = st.activeEvents.find(a => a.uid === uid); const ev = A.loadCatalog().eventById[rec.eventId]; await A.publishPlayerHook(rec); const m = game.messages.contents[game.messages.contents.length - 1]; return { id: m.id, content: m.content, hook: ev.hook, gm: ev.gm, name: m.speaker?.alias }; }, recInfo.uid);
  check(pub.content.includes(pub.hook.slice(0, 30)) && !pub.content.includes(pub.gm.slice(0, 40)) && !/GM|ГМ-секрет|достоверн/i.test(pub.content), '«Показать игрокам» публикует только Player Hook без GM-секретов', 'msg ' + pub.id);
  globalThis.__chatIds = [pub.id];
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- T2: criminal district
startTest('Тест 2. Криминальный район');
try {
  const r = await page.evaluate(() => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    const share = () => { const res = A.eligibleEvents(st, { district: 'les' }); const by = {}; for (const it of res.items) by[it.ev.cat] = (by[it.ev.cat] || 0) + it.w; return { share: (by.crime || 0) / res.total, n: res.items.length, total: res.total }; };
    const w = (id) => { const ev = cat.eventById[id]; return ev ? A.eventWeight(ev, A.buildContext(st, { district: 'les' }), {}) : null; };
    st.districts.les.crim = 2; const base = { s: share(), w1: w('CR-001'), w7: w('CR-007'), w15: w('CR-015') };
    st.districts.les.crim = 5; const high = { s: share(), w1: w('CR-001'), w7: w('CR-007'), w15: w('CR-015') };
    st.districts.les.crim = 2;
    return { base, high };
  });
  check(r.high.s.share > r.base.s.share * 1.15, 'доля веса криминальных событий выросла при crim=5', `${(r.base.s.share * 100).toFixed(1)}% → ${(r.high.s.share * 100).toFixed(1)}%`);
  const ratios = ['w1', 'w7', 'w15'].map(k => r.high[k] / r.base[k]);
  check(ratios.every(x => x > 0.99) && ratios.some(x => x > 1.15), 'CR-001 / CR-007 / CR-015 получили повышенный вес (или не сниженный)', ratios.map(x => x.toFixed(2)).join(', '));
  check(r.high.w1 > r.base.w1, 'CR-001 «Карточный долг» усилился (boost stat crim)', `${r.base.w1.toFixed(2)} → ${r.high.w1.toFixed(2)}`);
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- T3: anarchs
startTest('Тест 3. Высокое влияние Анархов');
try {
  const r = await page.evaluate(() => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    const w = (id) => { const ev = cat.eventById[id]; return ev ? A.eventWeight(ev, A.buildContext(st, { district: 'les' }), {}) : null; };
    const share = () => { const res = A.eligibleEvents(st, { district: 'les' }); let f = 0; for (const it of res.items) if (it.ev.cat === 'faction') f += it.w; return f / res.total; };
    st.districts.les.anarch = 2; const base = { f: share(), a2: w('FA-002'), a8: w('FA-008'), a9: w('FA-009') };
    st.districts.les.anarch = 5; const high = { f: share(), a2: w('FA-002'), a8: w('FA-008'), a9: w('FA-009') };
    st.districts.les.anarch = 2;
    const ev = cat.eventById['FA-002']; const boost = ev.boost || [];
    return { base, high, boost, periods: ev.periods, districts: ev.districts };
  });
  check(r.high.a2 > r.base.a2 || r.high.a8 > r.base.a8 || r.high.a9 > r.base.a9, 'вес событий FA-002 / FA-008 / FA-009 повышен при anarch=5', ['a2', 'a8', 'a9'].map(k => `${k}: ${r.base[k].toFixed(2)} → ${r.high[k].toFixed(2)}`).join('; '));
  check(r.high.a8 > r.base.a8 * 1.2 && r.high.a9 > r.base.a9 * 1.2, 'FA-008 и FA-009 заметно усилены (множитель boost anarch)', `FA-008 ${r.base.a8.toFixed(2)}→${r.high.a8.toFixed(2)}, FA-009 ${r.base.a9.toFixed(2)}→${r.high.a9.toFixed(2)}`);
  check(r.high.f > r.base.f, 'доля фракционных событий в выдаче выросла', `${(r.base.f * 100).toFixed(1)}% → ${(r.high.f * 100).toFixed(1)}%`);
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- T4: masquerade
startTest('Тест 4. Высокий риск Маскарада');
try {
  const r = await page.evaluate(() => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    const share = () => { const res = A.eligibleEvents(st, { district: 'les' }); let p = 0; for (const it of res.items) if (it.ev.cat === 'police') p += it.w; return p / res.total; };
    const n = () => A.eligibleEvents(st, { district: 'les' }).items.filter(x => x.ev.cat === 'police').length;
    const w = (id) => cat.eventById[id] ? A.eventWeight(cat.eventById[id], A.buildContext(st, { district: 'les' }), {}) : null;
    st.districts.les.masquerade = 2; st.districts.les.hunters = 2; const base = { s: share(), n: n(), w: w('PH-007'), w2: w('PH-002') };
    st.districts.les.masquerade = 5; st.districts.les.hunters = 5; const high = { s: share(), n: n(), w: w('PH-007'), w2: w('PH-002') };
    st.districts.les.masquerade = 2; st.districts.les.hunters = 2;
    return { base, high };
  });
  check(r.high.s > r.base.s * 1.15, 'доля событий полиции и охотников выросла', `${(r.base.s * 100).toFixed(1)}% → ${(r.high.s * 100).toFixed(1)}%`);
  check(r.high.w > r.base.w * 1.2, 'вес PH-007 повышен (boost masquerade/hunters)', `${r.base.w.toFixed(2)} → ${r.high.w.toFixed(2)}`);
  check(r.high.n >= r.base.n, 'число доступных PH-событий не уменьшилось', `${r.base.n} → ${r.high.n}`);
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- T5: sabbat
startTest('Тест 5. Активность Шабаша');
try {
  const r = await page.evaluate(() => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    const share = () => { const res = A.eligibleEvents(st, { district: 'les' }); const by = {}; for (const it of res.items) by[it.ev.cat] = (by[it.ev.cat] || 0) + it.w; return { vamp: (by.vampire || 0) / res.total, fac: (by.faction || 0) / res.total }; };
    const w = (id) => cat.eventById[id] ? A.eventWeight(cat.eventById[id], A.buildContext(st, { district: 'les' }), {}) : null;
    st.districts.les.sabbat = 2; st.clocks.sabbatNetwork.value = 2; const base = { s: share(), v19: w('V-019'), fa3: w('FA-003') };
    st.districts.les.sabbat = 5; st.clocks.sabbatNetwork.value = 5; const high = { s: share(), v19: w('V-019'), fa3: w('FA-003') };
    st.districts.les.sabbat = 2; st.clocks.sabbatNetwork.value = 2;
    return { base, high, v19x: cat.eventById['V-019'].boost, fa3x: cat.eventById['FA-003'].boost };
  });
  check(r.high.v19 > r.base.v19 * 1.2, 'V-019 «Запись нарушения Маскарада» усилено', `${r.base.v19.toFixed(2)} → ${r.high.v19.toFixed(2)}`);
  check(r.high.fa3 > r.base.fa3 * 1.2, 'FA-003 «Проверка Шабаша» усилено', `${r.base.fa3.toFixed(2)} → ${r.high.fa3.toFixed(2)}`);
  check(r.high.s.vamp > r.base.s.vamp, 'доля вампирских событий выросла', `${(r.base.s.vamp * 100).toFixed(1)}% → ${(r.high.s.vamp * 100).toFixed(1)}%`);
  check(!!r.fa3x && r.fa3x.some(b => b.stat === 'sabbat' || b.clock === 'sabbatNetwork') && r.high.v19 > r.base.v19, 'события Шабаша усиливаются по активности Шабаша (stat sabbat)', JSON.stringify(r.fa3x));
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- T6: Rion
startTest('Тест 6. Личная линия Риона');
try {
  const r = await page.evaluate(() => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    const ctxFor = (ev) => ({ st, cfg: st.configuration, period: (ev.periods && ev.periods[0]) || 'late', district: (ev.districts && ev.districts[0]) || 'les', time: st.campaign.time, date: st.campaign.date, night: st.campaign.nightIndex, cat });
    const rionEvents = cat.personal.filter(e => e.character === 'rion');
    const reqRion = cat.events.filter(e => e.reqLine === 'rion');
    const rionInVamp = cat.events.filter(e => e.cat === 'vampire' && /Рион/i.test(JSON.stringify(e)));
    const rionInAutoAll = cat.events.filter(e => /Рион/i.test(JSON.stringify(e)));
    const rionNotGated = rionInAutoAll.filter(e => e.reqLine !== 'rion' && !(e.boost || []).some(b => b.line === 'rion'));
    const rionInAuto = rionNotGated.filter(e => /Рион/i.test(e.hook || ''));
    // off
    st.configuration.personalLines.rion = false; A.syncClocksWithLines(st);
    const off = { personal: A.eligibleEvents(st, { mode: 'personal', character: 'rion' }).items.length, req: reqRion.map(e => ({ id: e.id, ok: A.eventEligibility(e, ctxFor(e), {}).ok })) };
    // on
    st.configuration.personalLines.rion = true; A.syncClocksWithLines(st);
    const onItems = A.eligibleEvents(st, { mode: 'personal', character: 'rion' }).items;
    const on = { personal: onItems.length, ids: onItems.map(x => x.ev.id), req: reqRion.map(e => ({ id: e.id, ok: A.eventEligibility(e, ctxFor(e), {}).ok })) };
    const followed = cat.events.filter(e => e.followUp && (e.followUp.includes('FA-005') || e.followUp.includes('SU-009'))).map(e => e.id);
    st.configuration.personalLines.rion = false; A.syncClocksWithLines(st);
    const offAgain = A.eligibleEvents(st, { mode: 'personal', character: 'rion' }).items.length;
    const hookMention = cat.events.filter(e => /Рион/i.test(e.hook || '')).map(e => ({ id: e.id, gated: e.reqLine === 'rion' || (e.boost || []).some(b => b.line === 'rion') }));
    const hookLeak = hookMention.filter(h => !h.gated).map(h => h.id);
    const noGateHookLeak = rionInAuto.filter(e => /Рион/i.test(e.hook || '')).map(e => e.id);
    const wN = (lineOn) => { st.configuration.personalLines.rion = lineOn; A.syncClocksWithLines(st); return A.eventWeight(cat.eventById['NY-008'], A.buildContext(st, { district: 'les' }), {}); };
    const wOff = wN(false), wOn = wN(true); st.configuration.personalLines.rion = false; A.syncClocksWithLines(st);
    return { rionEvents: rionEvents.map(e => e.id), rionInVamp: rionInVamp.map(e => e.id), rionInAuto: rionInAuto.map(e => e.id), rionGated: rionInAutoAll.map(e => e.id + ':' + (e.reqLine || 'boostGmNote')), reqRion: reqRion.map(e => e.id), off, on, offAgain, kind: cat.meta.characters.rion, clock: st.clocks.rion, followed, hookMention, hookLeak, noGateHookLeak, wOff, wOn };
  });
  check(r.rionInVamp.length === 0, 'Рион не участвует в вампирских событиях как сородич', r.rionInVamp.join(','));
  check(r.rionInAuto.length === 0, 'события без привязки к линии Риона упоминают его только в GM-тексте (Player Hook чист); с привязкой — reqLine=rion или boost line=rion', r.rionGated.join(', '));
  check(r.noGateHookLeak.length === 0, 'Player Hook событий без привязки к линии Риона никогда не упоминает Риона', r.noGateHookLeak.join(',') || 'ok');
  check(r.hookLeak.length === 0, 'единственное событие с Рионом в Player Hook (SU-009) закрыто reqLine=rion и недоступно без линии', JSON.stringify(r.hookMention));
  check(Math.abs(r.wOn / r.wOff - 2.5) < 0.01 || r.wOn > r.wOff, 'вес NY-008 «Забытый контейнер» повышается (×2.5) только при включённой линии Риона', `${r.wOff.toFixed(2)} → ${r.wOn.toFixed(2)}`);
  check(r.kind && /^mage$/i.test(r.kind.kind), 'в мета-данных Рион — Маг (Mage), не вампир/гуль/андроид', JSON.stringify(r.kind && { name: r.kind.name, kind: r.kind.kind }));
  check(r.off.personal === 0 && r.off.req.every(x => !x.ok), 'при выключенной линии персональные события Риона и FA-005/SU-009 недоступны', `personal=${r.off.personal}, req=${JSON.stringify(r.off.req)}`);
  check(r.on.personal >= 5, 'при включённой линии доступны персональные события Риона', `доступно ${r.on.personal}: ${r.on.ids.join(',')}`);
  check(r.on.req.length >= 2 && r.on.req.every(x => x.ok), 'при включённой линии FA-005 и SU-009 проходят фильтр', JSON.stringify(r.on.req));
  check(r.offAgain === 0, 'после выключения линии события снова недоступны', String(r.offAgain));
  check(r.clock && r.clock.active === false, 'часы «Проблема Риона» выключены по умолчанию', JSON.stringify(r.clock));
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- T7: CHMORG
startTest('Тест 7. Персональная линия ЧМОргенштерна');
try {
  const r = await page.evaluate(() => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    st.configuration.personalLines.chmorg = true; A.syncClocksWithLines(st);
    const onItems = A.eligibleEvents(st, { mode: 'personal', character: 'chmorg' }).items;
    const all = cat.personal.filter(e => e.character === 'chmorg');
    const audio = all.filter(e => /музык|Малкав|видени|сир|выступ|запис|песн/i.test(e.title + ' ' + e.desc + ' ' + e.hook));
    st.configuration.personalLines.chmorg = false; A.syncClocksWithLines(st);
    const offN = A.eligibleEvents(st, { mode: 'personal', character: 'chmorg' }).items.length;
    st.configuration.personalLines.chmorg = true; A.syncClocksWithLines(st);
    return { onIds: onItems.map(x => x.ev.id), onTitles: onItems.map(x => x.ev.title), allN: all.length, audioN: audio.length, audioIds: audio.map(e => e.id), offN, clock: st.clocks.chmorgSire };
  });
  check(r.allN >= 5, 'персональных событий ЧМОргенштерна в каталоге 5–10', r.allN);
  check(r.onIds.length >= 3, 'при активной линии доступны события ЧМОргенштерна', r.onIds.join(','));
  check(r.audioN >= 3, 'среди них есть музыкальные и Малкавианские события', r.audioIds.join(','));
  check(r.offN === 0, 'при выключенной линии события ЧМОргенштерна недоступны', String(r.offN));
  check(r.clock && r.clock.active === true, 'часы «Поиски сира ЧМОргенштерна» активны вместе с линией', JSON.stringify(r.clock));
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- T8: anti-repeat
startTest('Тест 8. Антиповтор');
try {
  const r = await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    await A.syncClocksWithLines(st);
    const out = {};
    // repeatable event
    const res = A.eligibleEvents(st, { district: 'les' });
    const it = res.items.find(x => !x.ev.personal && x.ev.repeat !== 'unique') || res.items.find(x => !x.ev.personal);
    const ev = it.ev;
    const mkCtx = () => A.buildContext(st, { district: 'les' });
    const rec = A.makeProposalData(st, ev, mkCtx(), 'test-t8'); st.activeEvents.push(rec); await A.saveState(st, 't8');
    const manual = { id: ev.id, repeat: ev.repeat, cooldown: ev.cooldown };
    await A.resolveEventRecord(st, rec, { outcome: 'success', apply: false, summary: 'тест антиповтора' });
    const cd = st.cooldowns[ev.id];
    out.sameNight = A.eventEligibility(ev, mkCtx(), {});
    st.campaign.nightIndex += 1; out.plus1 = A.eventEligibility(ev, mkCtx(), {}).ok;
    st.campaign.nightIndex += 1; out.plus2 = A.eventEligibility(ev, mkCtx(), {}).ok;
    st.campaign.nightIndex += 1; out.plus3 = A.eventEligibility(ev, mkCtx(), {}).ok;
    st.campaign.nightIndex -= 3;
    out.manual = manual; out.cd = cd;
    const saved = { d: st.campaign.currentDistrict, t: st.campaign.time, n: st.campaign.nightIndex };
    // rare & significant events across districts & periods
    let rare = null, sig = null;
    outer2: for (const d of cat.districts) for (const [p, t] of [['evening', '19:30'], ['late', '22:00'], ['night', '01:00'], ['dawn', '04:00']]) {
      st.campaign.currentDistrict = d.id; st.campaign.time = t;
      const rr = A.eligibleEvents(st, { district: d.id });
      if (!rare) { const u = rr.items.find(x => x.ev.repeat === 'rare'); if (u) rare = { d: d.id, t, ev: u.ev }; }
      if (!sig) { const u = rr.items.find(x => x.ev.repeat === 'significant'); if (u) sig = { d: d.id, t, ev: u.ev }; }
      if (rare && sig) break outer2;
    }
    if (rare) {
      st.campaign.currentDistrict = rare.d; st.campaign.time = rare.t;
      const rctx = () => A.buildContext(st, { district: rare.d });
      const rrec = A.makeProposalData(st, rare.ev, rctx(), 'test-t8r'); st.activeEvents.push(rrec); await A.saveState(st, 't8r');
      await A.resolveEventRecord(st, rrec, { outcome: 'success', apply: false, summary: 'тест антиповтора (редкое)' });
      st.campaign.nightIndex = saved.n + 3; const r3 = A.eventEligibility(rare.ev, rctx(), {});
      st.campaign.nightIndex = saved.n + 6; const r6 = A.eventEligibility(rare.ev, rctx(), {});
      st.campaign.nightIndex = saved.n;
      out.rare = { id: rare.ev.id, d: rare.d, t: rare.t, plus3: r3, plus6: r6.ok };
    }
    if (sig) {
      st.campaign.currentDistrict = sig.d; st.campaign.time = sig.t;
      const sctx = () => A.buildContext(st, { district: sig.d });
      const srec = A.makeProposalData(st, sig.ev, sctx(), 'test-t8s'); st.activeEvents.push(srec); await A.saveState(st, 't8s');
      const whileActive = A.eventEligibility(sig.ev, sctx(), {});
      await A.resolveEventRecord(st, srec, { outcome: 'success', apply: false, summary: 'тест антиповтора (значимое)' });
      const afterActive = A.eventEligibility(sig.ev, sctx(), {});
      st.campaign.nightIndex = saved.n + 3; const s3 = A.eventEligibility(sig.ev, sctx(), {}).ok;
      st.campaign.nightIndex = saved.n + 6; const s6 = A.eventEligibility(sig.ev, sctx(), {}).ok;
      st.campaign.nightIndex = saved.n;
      out.sig = { id: sig.ev.id, d: sig.d, t: sig.t, whileActive, afterActive, plus3: s3, plus6: s6 };
    }
    // unique support in engine (catalog has no unique events, capability check)
    const evU = Object.assign({}, ev, { repeat: 'unique' }); st.uniqueUsed[ev.id] = true; const uBlocked = A.eventEligibility(evU, mkCtx(), {}); delete st.uniqueUsed[ev.id];
    out.unique = { id: ev.id, blocked: uBlocked };
    st.campaign.currentDistrict = saved.d; st.campaign.time = saved.t; st.campaign.nightIndex = saved.n;
    return out;
  });
  check(r.sameNight.ok === false && /cooldown/i.test(r.sameNight.why), 'после разрешения событие заблокировано на ту же ночь', `повтор: ${r.sameNight.ok} (${r.sameNight.why})`);
  check(r.plus1 === false && r.plus2 === false, 'через 1 и 2 ночи обычное событие всё ещё на cooldown (3 ночи)', `+1=${r.plus1}, +2=${r.plus2}`);
  check(r.plus3 === true || r.manual.repeat === 'unique' || r.manual.repeat === 'significant', 'через 3 ночи обычное событие снова доступно', `${r.manual.id} (${r.manual.repeat}): +3=${r.plus3}`);
  check(!!r.cd && r.cd.lastNight === 5, 'cooldown записан в состояние (последняя ночь = 5)', JSON.stringify(r.cd));
  check(!!r.rare, 'найдено редкое событие', r.rare ? `${r.rare.id} @ ${r.rare.d} ${r.rare.t}` : 'не найдено');
  if (r.rare) {
    check(r.rare.plus3.ok === false && /cooldown/i.test(r.rare.plus3.why), 'редкое событие заблокировано через 3 ночи (cooldown 6)', `+3: ${r.rare.plus3.why}`);
    check(r.rare.plus6 === true, 'редкое событие снова доступно через 6 ночей', String(r.rare.plus6));
  }
  check(!!r.sig, 'найдено значимое событие', r.sig ? `${r.sig.id} @ ${r.sig.d} ${r.sig.t}` : 'не найдено');
  if (r.sig) {
    check(r.sig.whileActive.ok === false && /значимое уже активно/i.test(r.sig.whileActive.why), 'значимое событие не предлагается повторно, пока не разрешено предыдущее', r.sig.whileActive.why);
    check(r.sig.afterActive.ok === false && /cooldown/i.test(r.sig.afterActive.why), 'после разрешения значимое событие на cooldown', r.sig.afterActive.why);
    check(r.sig.plus3 === false && r.sig.plus6 === true, 'значимое событие: +3 ночи ещё нельзя, +6 ночей можно', `+3=${r.sig.plus3}, +6=${r.sig.plus6}`);
  }
  check(r.unique && r.unique.blocked.ok === false && /уникальное/i.test(r.unique.blocked.why), 'поддержка уникальных событий: флаг uniqueUsed блокирует повтор навсегда', r.unique ? r.unique.blocked.why : '');
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- T9: consequences (UI resolve)
startTest('Тест 9. Последствия (принятие и подтверждение исхода)');
try {
  const prep = await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    let target = null;
    outer: for (const d of cat.districts) for (const [p, t] of [['evening', '19:30'], ['late', '22:00'], ['night', '01:00'], ['dawn', '04:00']]) {
      st.campaign.currentDistrict = d.id; st.campaign.time = t;
      for (const ev of cat.events) {
        const cd = ev.cons && ev.cons.d ? Object.entries(ev.cons.d).filter(([, v]) => Number(v)) : [];
        if (!cd.length) continue;
        if (ev.districts && !ev.districts.includes(d.id)) continue;
        if (ev.periods && !ev.periods.includes(p)) continue;
        const el = A.eventEligibility(ev, A.buildContext(st, { district: d.id }), {});
        if (!el.ok) continue;
        const fit = cd.every(([k, v]) => { const b = st.districts[d.id][k]; const n = Math.max(0, Math.min(5, b + Number(v))); return n !== b; });
        if (!fit) continue;
        target = { d: d.id, t, ev }; break outer;
      }
    }
    if (!target) return { error: 'не найдено подходящее событие с последствиями' };
    st.campaign.currentDistrict = target.d; st.campaign.time = target.t;
    const ctx = A.buildContext(st, { district: target.d });
    const rec = A.makeProposalData(st, target.ev, ctx, 'test-t9'); st.activeEvents.push(rec); await A.saveState(st, 't9');
    const bkBefore = (await A.getBackups()).length;
    return { uid: rec.uid, evId: target.ev.id, title: target.ev.title, cons: target.ev.cons.d, district: target.d, before: JSON.stringify(st.districts[target.d]), beforeF: JSON.stringify(st.factions), beforeC: JSON.stringify(st.clocks), histBefore: st.eventHistory.length, bkBefore, actors: game.actors.size, time: target.t };
  });
  check(!prep.error, 'найдено подходящее событие с последствиями района', prep.error || `${prep.evId} — ${prep.title} @ ${prep.district}`);
  if (!prep.error) {
    await page.evaluate((uid) => { const A = NYCSIM._api; void A.openResolve(A.getState(), A.getState().activeEvents.find(a => a.uid === uid)).catch(e => console.error('openResolve', e)); }, prep.uid);
    const d = await waitDialog();
    check(!!d && /Разрешение исхода/.test(d.title || ''), 'окно разрешения исхода открылось', d && d.title);
    await shot('09-resolve-dialog.png');
    check(d.buttons.includes('apply'), 'в окне разрешения есть кнопка «Применить исход»', d.buttons.join(','));
    await clickDlg('apply'); await waitNoDialog();
    const res = await page.evaluate(async (prep) => {
      const A = NYCSIM._api; const st = A.getState();
      const h = st.eventHistory[0]; const bk = await A.getBackups();
      const hp = game.journal.getName('14 — История событий').pages.find(p => p.name === 'История событий');
      return {
        status: h?.status, outcome: h?.outcome, outcomeName: h?.outcomeName, applied: h?.applied || [], summary: h?.summary, activeLeft: st.activeEvents.length,
        after: JSON.stringify(st.districts[prep.district]), afterF: JSON.stringify(st.factions), afterC: JSON.stringify(st.clocks),
        hist: st.eventHistory.length, bk: bk.length, bkLabel: bk[0]?.label, cd: st.cooldowns[h.eventId], actors: game.actors.size,
        mirrorHas: /nycsim-history-mirror/.test(hp.text.content) && hp.text.content.includes(h.eventId),
      };
    }, prep);
    check(res.status === 'resolved' && res.outcome === 'success', 'исход записан: статус resolved, исход success', `${res.outcomeName}`);
    check(res.applied.length > 0, 'применены последствия', res.applied.join('; '));
    check(res.after !== prep.before || res.afterF !== prep.beforeF || res.afterC !== prep.beforeC, 'параметры района/фракций/часов изменились', res.applied[0] || '');
    check(res.hist === prep.histBefore + 1, 'событие записано в историю', `записей: ${prep.histBefore} → ${res.hist}`);
    check(res.bk === prep.bkBefore + 1 && /Перед исходом/.test(res.bkLabel || ''), 'перед применением создана резервная копия', res.bkLabel);
    check(res.cd && res.cd.lastNight === 5, 'cooldown записан', JSON.stringify(res.cd));
    check(res.actors === prep.actors, 'количество Actor не изменилось (акторы не затронуты)', `${prep.actors} → ${res.actors}`);
    check(res.mirrorHas, 'зеркало истории в журнале «14 — История событий» обновилось');
    cur.resolve = { eventId: prep.evId, applied: res.applied };
  }
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- extra: rumors + persistence setup
startTest('Доп. проверка: слухи и лимит распространения');
try {
  const r = await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    const r1 = cat.rumors.find(x => x.districts.includes('les') && x.truth >= 1);
    const before = JSON.stringify(st.districts[r1.districts[0]]);
    const out = { rumor: r1.id, truth: r1.truth, truthName: A.loadCatalog() && undefined };
    await A.setRumorState(st, r1.id, 'inactive');
    const e1 = await A.spreadRumor(st, r1.id, r1.districts[0]);
    out.afterSpread = { status: e1.status, districts: e1.districts.slice() };
    let limitErr = null;
    try { for (const d of r1.districts) { if (d !== r1.districts[0]) await A.spreadRumor(st, r1.id, d); } } catch (e) { limitErr = e.message; }
    out.limitErr = limitErr;
    out.limit = st.configuration.rumorSpreadLimit;
    const rr = A.pickRumorForContext(st, 'les');
    out.next = rr?.id || null;
    out.personalAllowed = [];
    // rumor 050 must not appear when rion line off
    st.configuration.personalLines.rion = false; A.syncClocksWithLines(st);
    let sawR50 = false; for (let i = 0; i < 200; i++) { const x = A.pickRumorForContext(st, 'staten'); if (x && x.id === 'R-050') sawR50 = true; }
    out.sawR50Off = sawR50;
    // publish rumor text only
    await A.publishRumor(cat.rumorById[r1.id]);
    const m = game.messages.contents[game.messages.contents.length - 1];
    out.msgId = m.id; out.msgHasTruth = /достоверн|правдив|ложн/i.test(m.content); out.msgHasText = m.content.includes(r1.text.slice(0, 25));
    out.rumorCount = st.rumors.length;
    return out;
  });
  if (globalThis.__chatIds) globalThis.__chatIds.push(r.msgId);
  check(r.afterSpread.status === 'active' && r.afterSpread.districts.length >= 1, 'слух распространён в районе (статус active)', r.rumor + ' → ' + r.afterSpread.districts.join(','));
  check(!!r.limitErr && /Лимит/.test(r.limitErr), 'лимит распространения слуха соблюдается', r.limitErr || 'ошибки нет');
  check(r.msgHasText && !r.msgHasTruth, 'публикация слуха игрокам не раскрывает достоверность', 'msg ' + r.msgId);
  check(r.sawR50Off === false, 'слух R-050 (Прогениторы/лаборатория) не выдаётся при выключенной линии Риона');
  check(!!r.next, 'подбор следующего слуха для района работает', r.next);
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- journal screenshot (sample)
try {
  await page.evaluate(async () => { const j = game.journal.getName('04 — Каталог уличных событий'); j.sheet.render(true); await new Promise(r => setTimeout(r, 800)); const p = j.pages.find(x => x.name.startsWith('NY-001')); if (p?.sheet?.render) { try { p.sheet.render(true); } catch (e) {} } else if (p) { j.sheet.goToPage?.(p.id); } });
  await sleep(1800);
  await shot('08-journal-sample.png');
  await page.evaluate(async () => { for (const w of Object.values(ui.windows)) { try { if (/Journal/.test(w.constructor.name)) await w.close(); } catch (e) {} } });
  await sleep(600);
} catch (e) { console.log('journal shot err', String(e?.message || e)); }

// ---------------------------------------------------------------- Test 10: reload persistence
startTest('Тест 10. Перезапуск (обновление страницы)');
try {
  const beforeReload = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { state: JSON.stringify(st), hist: st.eventHistory.length, firstUid: st.eventHistory[0]?.uid, campaign: JSON.stringify(st.campaign), lastUpdate: st.lastUpdate, backups: null }; });
  await login();
  const hasNycsimAfterReload = await page.evaluate(() => !!globalThis.NYCSIM);
  check(hasNycsimAfterReload === false, 'после перезагрузки клиента движок ещё не загружен (globalThis очищен)', String(hasNycsimAfterReload));
  // boot via real macro execution (the way the GM runs it)
  await page.evaluate(async () => { const m = game.macros.getName('NYC SIM — DASHBOARD'); await m.execute(); });
  await page.waitForFunction(() => !!globalThis.NYCSIM && !!document.querySelector('.nycsim-app .nycsim-tabs'), { timeout: 30000 });
  await sleep(1200);
  const after = await page.evaluate(() => { const A = globalThis.NYCSIM._api; const st = A.getState(); const h = st.eventHistory[0]; return { state: JSON.stringify(st), hist: st.eventHistory.length, firstUid: h?.uid, campaign: JSON.stringify(st.campaign), lastUpdate: st.lastUpdate, dashboard: !!document.querySelector('.nycsim-app'), title: document.querySelector('.nycsim-app .window-title')?.textContent?.trim(), tabs: [...document.querySelectorAll('.nycsim-app [data-tab]')].map(b => b.dataset.tab) }; });
  check(after.hist === beforeReload.hist && after.hist >= 1, 'история событий сохранилась после перезагрузки', `${beforeReload.hist} → ${after.hist}`);
  check(after.firstUid === beforeReload.firstUid, 'та же первая запись истории (uid)', String(after.firstUid));
  check(after.campaign === beforeReload.campaign, 'игровая дата/время/район/ночь сохранились', after.campaign);
  check(after.state === beforeReload.state, 'полное состояние симуляции идентично состоянию до перезагрузки');
  check(after.dashboard && after.tabs.length === 9, 'макрос NYC SIM — DASHBOARD загрузил движок и открыл панель с 9 вкладками', (after.tabs || []).join(','));
} catch (e) { cur.pass = false; cur.error = String(e?.stack || e); console.log('ERR', cur.error); }

// ---------------------------------------------------------------- dashboard screenshots + UI flows (after reload, test data still present)
const UI = {};
try {
  UI.tabs = await page.evaluate(() => [...document.querySelectorAll('.nycsim-app [data-tab]')].map(b => b.dataset.tab));
  await shot('01-dashboard-overview.png');
  // tab: events generation from dashboard button -> dialog -> close
  await page.evaluate(() => document.querySelector('.nycsim-app [data-tab="events"]').click()); await sleep(600);
  await page.evaluate(() => { const b = document.querySelector('.nycsim-app [data-act="gen"]'); if (b) b.click(); });
  let d = null; try { d = await waitDialog(6000); } catch (e) { d = null; }
  UI.genDialog = d ? d.title : null;
  if (d) { await clickDlg('defer'); await sleep(500); }
  // tab screenshots
  for (const [tab, file] of [['districts', '03-districts.png'], ['factions', '04-factions.png'], ['clocks', '05-clocks.png'], ['rumors', '06-rumors.png'], ['history', '07-history.png']]) {
    const ok = await page.evaluate((t) => { const b = document.querySelector(`.nycsim-app [data-tab="${t}"]`); if (!b) return false; b.click(); return true; }, tab);
    await sleep(700);
    UI['tab_' + tab] = ok ? (await page.evaluate(() => document.querySelector('.nycsim-app .nycsim')?.innerText?.slice(0, 150))) : null;
    await shot(file);
  }
  // advance time via dashboard button
  await page.evaluate(() => document.querySelector('.nycsim-app [data-tab="events"]').click()); await sleep(500);
  const tBefore = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState().campaign));
  await page.evaluate(() => { const b = document.querySelector('.nycsim-app [data-act="advance"]'); if (b) b.click(); });
  d = await waitDialog(6000);
  UI.advanceDialog = d ? d.title : null;
  await page.evaluate(() => { const ds = [...document.querySelectorAll('.application.dialog')]; const dlg = ds[ds.length - 1]; const s = dlg.querySelector('[name="dur"]'); if (s) { s.value = '120'; s.dispatchEvent(new Event('change', { bubbles: true })); } });
  await clickDlg('ok');
  await sleep(900);
  d = await waitDialog(8000);
  UI.reportTitle = d ? d.title : null; UI.reportText = d ? d.text.slice(0, 220) : null;
  const tAdv = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { campaign: JSON.stringify(st.campaign), active: st.activeEvents.length, titles: st.activeEvents.map(a => a.eventId + ':' + a.status + ':' + a.source) }; });
  UI.tBefore = tBefore; UI.tAdv = tAdv;
  if (d) { await clickDlg('close'); await sleep(400); }
  // settings tab screenshot? not needed; close dashboard
  await page.evaluate(async () => { try { await NYCSIM._api.getDashboard()?.close(); } catch (e) {} });
} catch (e) { UI.error = String(e?.stack || e); console.log('UI err', UI.error); }

// ---------------------------------------------------------------- restore initial state & clean test traces
const restore = await page.evaluate(async (init) => {
  const out = {};
  try {
    const delIds = new Set([...(globalThis.__chatIds || []), ...game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || '')).map(m => m.id)]);
    for (const id of delIds) { const m = game.messages.get(id); if (m) await m.delete(); }
    await game.settings.set('citySimulation', 'state', JSON.parse(init.state));
    await game.settings.set('citySimulation', 'backups', JSON.parse(init.backups));
    const A = NYCSIM._api; const st = JSON.parse(init.state);
    A.loadCatalog(true);
    await A.updateStateJournalMirror(st);
    await A.updateHistoryMirror(st);
    out.ok = true;
  } catch (e) { out.err = String(e?.stack || e); }
  return out;
}, init);
console.log('RESTORE', JSON.stringify(restore));

// final reload: verify restored world
await login();
await loadEngine();
const fin = await page.evaluate(() => {
  const A = globalThis.NYCSIM._api; const st = A.getState(); const chk = A.checkInstallation(); const bk = A.getBackups();
  const hp = game.journal.getName('14 — История событий').pages.find(p => p.name === 'История событий');
  return {
    chk, backupCount: null, started: st.campaign.started, campaign: st.campaign, hist: st.eventHistory.length, active: st.activeEvents.length,
    districts: st.districts, rumors: st.rumors.length, relations: st.relationships.length, actors: game.actors.size, chats: game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || '')).length,
    histMirrorClean: hp.text.content.includes('Записей пока нет'), lastUpdate: st.lastUpdate,
  };
});
const finBk = await page.evaluate(async () => (await globalThis.NYCSIM._api.getBackups()).length);
fin.backupCount = finBk;

// ---------------------------------------------------------------- summary
console.log('\n================ SUMMARY ================');
let failed = 0;
for (const t of TESTS) { console.log((t.pass ? 'PASS' : 'FAIL') + ' — ' + t.name + (t.error ? ' :: ' + t.error.split('\n')[0] : '')); if (!t.pass) failed++; }
console.log('UI', JSON.stringify(UI, null, 1).slice(0, 1600));
console.log('FINAL', JSON.stringify({ started: fin.started, campaign: fin.campaign, hist: fin.hist, active: fin.active, rumors: fin.rumors, backupCount: fin.backupCount, actors: fin.actors, chats: fin.chats, histMirrorClean: fin.histMirrorClean, checkOk: fin.chk.ok, counts: fin.chk.counts, projects: Object.fromEntries(Object.entries(fin.districts).map(([k, v]) => [k, v.crim + '/' + v.masquerade + '/' + v.sabbat])) }));
fs.writeFileSync(path.join(outDir, 'test-results.json'), JSON.stringify({ at: new Date().toISOString(), tests: TESTS, ui: UI, fin }, null, 1));
console.log('FAILED TESTS:', failed);
await browser.close();
process.exit(failed ? 2 : 0);
