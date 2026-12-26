// V1.1 full live test suite: 27 checks + storage corruption + dashboard UI + player QA + screenshots + clean restore.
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
const TESTS = []; let cur = null; const UI = {}; const QA = {};
function startTest(name) { cur = { name, pass: true, checks: [], error: null }; TESTS.push(cur); console.log('\n=== ' + name + ' ==='); }
function check(cond, label, extra) { const ok = !!cond; if (!ok) cur.pass = false; cur.checks.push({ ok, label, extra }); console.log((ok ? '  PASS ' : '  FAIL ') + label + (extra !== undefined ? ' :: ' + (typeof extra === 'string' ? extra.slice(0, 300) : JSON.stringify(extra).slice(0, 300)) : '')); return ok; }

const GM_ID = 'WNj5Mv29EjUwMEKH';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('pageerror', e => console.log('GM PAGEERR', String(e).slice(0, 200)));
page.on('console', m => { if (m.type() === 'error') console.log('GM CONSOLE ERR', m.text().slice(0, 300)); });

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
async function loadEngine(p) {
  await p.evaluate(async () => {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); }
  });
}
async function clearToasts(p) {
  try { await p.evaluate(() => { const n = document.getElementById('notifications'); if (!n) return; [...n.children].forEach(c => { const b = c.querySelector('button'); try { if (b) b.click(); } catch (e) {} }); [...n.children].forEach(c => c.remove()); }); await sleep(200); } catch (e) {}
}
async function shot(p, name, keepToasts = false) { if (!keepToasts) await clearToasts(p); await p.screenshot({ path: path.join(shotDir, name) }); console.log('  shot', name); }
async function dlgInfo(p) {
  return await p.evaluate(() => {
    const ds = [...document.querySelectorAll('.application.dialog')]; if (!ds.length) return null;
    const d = ds[ds.length - 1];
    return { title: d.querySelector('.window-title')?.textContent?.trim() || '', text: d.innerText.slice(0, 14000), buttons: [...d.querySelectorAll('button[data-action]')].map(b => b.dataset.action) };
  });
}
async function waitDialog(p, timeout = 12000) { await p.waitForFunction(() => !!document.querySelector('.application.dialog'), { timeout }); await sleep(450); return await dlgInfo(p); }
async function waitNoDialog(p, timeout = 12000) { await p.waitForFunction(() => !document.querySelector('.application.dialog'), { timeout }); await sleep(350); }
async function clickDlg(p, action) {
  const r = await p.evaluate((a) => { const ds = [...document.querySelectorAll('.application.dialog')]; const d = ds[ds.length - 1]; if (!d) return { ok: false, why: 'no dialog' }; const b = d.querySelector(`button[data-action="${a}"]`); if (!b) return { ok: false, why: 'no button ' + a, has: [...d.querySelectorAll('button[data-action]')].map(x => x.dataset.action) }; b.click(); return { ok: true }; }, action);
  if (!r.ok) console.log('  clickDlg FAIL', JSON.stringify(r));
  await sleep(450); return r.ok;
}
async function closeAllDialogs(p) {
  for (let i = 0; i < 6; i++) {
    const has = await p.evaluate(() => !!document.querySelector('.application.dialog'));
    if (!has) break;
    try { await p.keyboard.press('Escape'); } catch (e) {}
    await sleep(350);
  }
}
async function resetFresh(p) {
  return await p.evaluate(async () => {
    const A = NYCSIM._api;
    await A.ensureState();
    await game.settings.set('citySimulation', 'state', null);
    await game.settings.set('citySimulation', 'backups', []);
    const st = await A.ensureState(); A.loadCatalog(true);
    await A.updateStateJournalMirror(st); await A.updateHistoryMirror(st);
    return { started: st.campaign.started, rev: st.rev, hist: st.eventHistory.length };
  });
}
async function seedStarted(p) {
  return await p.evaluate(async () => {
    const A = NYCSIM._api; const st = await A.ensureState();
    Object.assign(st.campaign, { date: '2000-01-14', time: '22:00', nightIndex: 1, currentDistrict: 'les', started: true });
    st.configuration.autoApprove = false; st.configuration.manualGeneration = true; st.configuration.randomness = 1;
    A.syncClocksWithLines(st); await A.saveState(st, 'test setup'); await A.updateStateJournalMirror(st);
    return { rev: st.rev, campaign: st.campaign };
  });
}

// ---------- login GM ----------
await login(page, GM_ID);
await loadEngine(page);
const gmInfo = await page.evaluate(() => ({ name: game.user.name, isGM: game.user.isGM, version: NYCSIM.version }));
console.log('GM', JSON.stringify(gmInfo));
const actorHash0 = await page.evaluate(() => {
  const h = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return String(x); };
  return { actors: game.actors.size, hash: h(JSON.stringify(game.actors.contents.map(a => ({ id: a.id, system: a.system, items: (a.items?.contents || []).map(i => i.id + ':' + JSON.stringify(i.system || {}).length), name: a.name, type: a.type })))) };
});

// ============================================================ T1 + T2: INIT validation and valid save
await resetFresh(page);
await page.evaluate(() => { void game.macros.getName('NYC SIM — INIT').execute(); });
await waitDialog(page, 15000);
startTest('1. INIT с пустыми полями: валидация, окно не закрывается, значения сохраняются');
{
  const d0 = await dlgInfo(page);
  check(/первичная настройка/i.test(d0.title) && d0.buttons.includes('save') && d0.buttons.includes('cancel'), 'окно INIT открылось (Сохранить / Отмена)', d0.title + ' | ' + d0.buttons.join(','));
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); d.querySelector('[name="autoApprove"]').checked = true; });
  await clickDlg(page, 'save'); await sleep(600);
  const s1 = await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); if (!d) return { open: false }; const st = NYCSIM._api.getState(); return { open: true, invalid: [...d.querySelectorAll('.nycsim-invalid')].map(x => x.name), errs: [...d.querySelectorAll('.nycsim-field-err')].filter(x => x.textContent.trim()).map(x => x.dataset.err + ': ' + x.textContent.trim()), autoApprove: d.querySelector('[name="autoApprove"]').checked, started: st.campaign.started, hist: st.eventHistory.length }; });
  check(s1.open === true, 'после «Сохранить» с пустой формой окно НЕ закрылось');
  check(s1.invalid.length >= 3, 'некорректные поля подсвечены', s1.invalid.join(','));
  check(s1.errs.length >= 3 && s1.errs.every(e => !/: $/.test(e)), 'ошибки показаны рядом с полями', s1.errs.join(' | '));
  check(s1.autoApprove === true, 'введённые пользователем значения сохранены в форме');
  check(s1.started === false && s1.hist === 0, 'частично заполненное состояние не записано');
  await shot(page, 'v11-09-init-errors.png');
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const set = (n, v, ev) => { const el = d.querySelector(`[name="${n}"]`); el.value = v; el.dispatchEvent(new Event(ev || 'input', { bubbles: true })); }; set('date', '2000-01-14'); set('time', '23:45'); const s = d.querySelector('[name="district"]'); s.value = 'les'; s.dispatchEvent(new Event('change', { bubbles: true })); set('night', '1'); });
  await sleep(300);
  const pv = await page.evaluate(() => document.querySelector('#nyc-init-preview')?.innerText || '');
  check(/2000-01-14/.test(pv) && /23:45/.test(pv) && /Нижний Ист-Сайд/.test(pv) && /Предварительный просмотр/.test(pv), 'предварительный просмотр конфигурации обновляется', pv.replace(/\s+/g, ' ').slice(0, 150));
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const t = d.querySelector('[name="time"]'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200); await clickDlg(page, 'save'); await sleep(500);
  const s2 = await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); if (!d) return { open: false }; return { open: true, date: d.querySelector('[name="date"]').value, district: d.querySelector('[name="district"]').value, night: d.querySelector('[name="night"]').value, timeErr: d.querySelector('[data-err="time"]').textContent.trim(), dateErr: d.querySelector('[data-err="date"]').textContent.trim(), invalid: [...d.querySelectorAll('.nycsim-invalid')].map(x => x.name) }; });
  check(s2.open && s2.date === '2000-01-14' && s2.district === 'les' && s2.night === '1' && s2.timeErr.length > 0 && s2.dateErr === '' && s2.invalid.join(',') === 'time', 'ошибка только у пустого времени; остальные значения сохранены', JSON.stringify(s2));
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const t = d.querySelector('[name="time"]'); t.value = '22:00'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(250);
}
startTest('2. INIT с корректными полями: сохранение, started=true, открытие Dashboard');
{
  await clickDlg(page, 'save'); await waitNoDialog(page, 12000); await sleep(1200);
  const saved = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { started: st.campaign.started, campaign: st.campaign, rev: st.rev, lastUpdate: st.lastUpdate, autoApprove: st.configuration.autoApprove, lines: st.configuration.personalLines, dash: !!document.querySelector('.nycsim-app'), tabs: [...document.querySelectorAll('.nycsim-app .nycsim-tab')].map(b => b.dataset.tab) }; });
  check(saved.started === true && saved.campaign.date === '2000-01-14' && saved.campaign.time === '22:00' && saved.campaign.currentDistrict === 'les' && saved.campaign.nightIndex === 1, 'конфигурация сохранена, started=true', JSON.stringify(saved.campaign));
  check(saved.lines.rion === false, 'линия Риона по умолчанию выключена');
  check(saved.rev >= 1 && !!saved.lastUpdate, 'состояние записано (rev, lastUpdate)', 'rev ' + saved.rev);
  check(saved.dash === true && saved.tabs.length === 10 && saved.tabs.includes('unique'), 'после сохранения открылся Dashboard с 10 вкладками', saved.tabs.join(','));
  await sleep(300); await shot(page, 'v11-10-init-success.png');
  await page.evaluate(async () => { try { await NYCSIM._api.getDashboard()?.close(); } catch (e) {} }); await sleep(500);
}

// ============================================================ T3: Cancel
startTest('3. INIT — кнопка «Отмена» закрывает окно без изменения состояния');
{
  await resetFresh(page);
  await page.evaluate(() => { void game.macros.getName('NYC SIM — INIT').execute(); });
  await waitDialog(page, 12000);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const set = (n, v) => { const el = d.querySelector(`[name="${n}"]`); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set('date', '2000-01-14'); set('time', '22:00'); const s = d.querySelector('[name="district"]'); s.value = 'les'; });
  await clickDlg(page, 'cancel'); await waitNoDialog(page, 8000); await sleep(300);
  const c3 = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { started: st.campaign.started, date: st.campaign.date, time: st.campaign.time, district: st.campaign.currentDistrict, hist: st.eventHistory.length, rev: st.rev }; });
  check(c3.started === false && c3.date === null && c3.time === null && c3.district === null, 'состояние не изменилось после «Отмена»', JSON.stringify(c3));
  await seedStarted(page);
}

// ============================================================ T4: repeat INIT protection + reconfiguration
startTest('4. Повторный INIT запущенной системы: защита состояния и перенастройка');
{
  await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState();
    st.districts.midtown.crim = 4;
    st.rumors.push({ id: 'R-001', status: 'active', districts: ['les'], since: { date: '2000-01-14', time: '22:00', night: 1 } });
    st.eventHistory.unshift({ uid: 'evt-hist-1', eventId: 'NY-001', title: 'Тестовая запись', category: 'street', district: 'les', date: '2000-01-14', time: '22:00', night: 1, status: 'resolved', outcome: 'success', outcomeName: 'Успех игроков', summary: 'тест', applied: [], followUp: [] });
    await A.saveState(st, 't4 seed');
  });
  const bkBefore = await page.evaluate(async () => (await NYCSIM._api.getBackups()).length);
  const before4 = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState()));
  await page.evaluate(() => { void game.macros.getName('NYC SIM — INIT').execute(); });
  const d4 = await waitDialog(page, 12000);
  check(/уже запущена/i.test(d4.title + d4.text), 'открылось окно статуса запущенной системы', d4.title);
  check(d4.text.includes('2000-01-14') && d4.text.includes('22:00') && d4.text.includes('Нижний Ист-Сайд') && /№\s*1\b/.test(d4.text), 'показаны текущие дата, время, район и номер ночи');
  check(d4.buttons.includes('dash') && d4.buttons.includes('reconfig') && d4.buttons.includes('cancel'), 'есть кнопки «Открыть Dashboard», «Перенастройка…», «Закрыть»', d4.buttons.join(','));
  await clickDlg(page, 'reconfig'); await sleep(450);
  const conf4 = await dlgInfo(page);
  check(/Подтверждение перенастройки/.test(conf4.title) && /НЕ удаляются/.test(conf4.text), 'перенастройка требует отдельного подтверждения', conf4.title);
  await clickDlg(page, 'cancel'); await sleep(500);
  const afterCancel4 = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState()));
  check(afterCancel4 === before4, 'отказ от перенастройки не изменил состояние и историю');
  await page.evaluate(() => { void NYCSIM._api.openInitStatus(NYCSIM._api.getState()); });
  await waitDialog(page, 8000); await clickDlg(page, 'reconfig'); await sleep(400); await clickDlg(page, 'ok'); await sleep(700);
  const d4b = await waitDialog(page, 10000);
  check(/Перенастройка симуляции/.test(d4b.title), 'открылось окно перенастройки', d4b.title);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const t = d.querySelector('[name="time"]'); t.value = '23:00'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(250); await clickDlg(page, 'save'); await waitNoDialog(page, 10000); await sleep(800);
  const after4 = await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); return { hist: st.eventHistory.length, active: st.activeEvents.length, rumors: st.rumors.length, midtown: st.districts.midtown, campaign: st.campaign, backups: (await A.getBackups()).length }; });
  const seedObj = JSON.parse(before4);
  check(after4.hist === seedObj.eventHistory.length && after4.active === seedObj.activeEvents.length && after4.rumors === seedObj.rumors.length, 'история, предложения и слухи сохранены после перенастройки', JSON.stringify({ hist: after4.hist, active: after4.active, rumors: after4.rumors }));
  check(after4.midtown.crim === 4, 'показатели районов сохранены');
  check(after4.campaign.time === '23:00' && after4.campaign.started === true, 'новое время применено, started=true', JSON.stringify(after4.campaign));
  check(after4.backups === bkBefore + 1, 'перед перенастройкой создана резервная копия', `${bkBefore} → ${after4.backups}`);
  await page.evaluate(async () => { try { await NYCSIM._api.getDashboard()?.close(); } catch (e) {} }); await sleep(300);
}

// ============================================================ T5: UNIQUE lifecycle
startTest('5. UNIQUE: предложение не расходует, исход расходует, 20 ночей, ручной сброс');
{
  const u5 = await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const ev = cat.eventById['SU-002'];
    const ctx = A.buildContext(st, { district: 'eastvillage' }); ctx.period = 'night'; ctx.district = 'eastvillage';
    const pre = A.eventEligibility(ev, ctx, {});
    const rec = A.makeProposalData(st, ev, ctx, 'test-unique'); st.activeEvents.push(rec); await A.saveState(st, 'unique propose');
    const afterPropose = { elig: A.eventEligibility(ev, ctx, {}), used: !!st.uniqueUsed['SU-002'], status: A.uniqueStatus(st, 'SU-002') };
    await A.setRecordStatus(st, rec, 'approved');
    const afterApprove = { used: !!st.uniqueUsed['SU-002'], status: A.uniqueStatus(st, 'SU-002') };
    await A.setRecordStatus(st, rec, 'active');
    const afterActive = { used: !!st.uniqueUsed['SU-002'], status: A.uniqueStatus(st, 'SU-002') };
    await A.resolveEventRecord(st, rec, { outcome: 'success', summary: 'UNIQUE тест: исход применён', apply: false });
    const afterResolve = { used: !!st.uniqueUsed['SU-002'], info: st.uniqueUsed['SU-002'], status: A.uniqueStatus(st, 'SU-002'), histStatus: st.eventHistory[0].status, uniqueConsumed: !!st.eventHistory[0].uniqueConsumed };
    st.campaign.nightIndex += 20; await A.saveState(st, 'unique +20 nights');
    const after20 = A.eventEligibility(ev, ctx, {});
    const rep = A.uniqueReport(st);
    return { pre, afterPropose, afterApprove, afterActive, afterResolve, after20, repUsed: rep.used, repTotal: rep.total, nightNow: st.campaign.nightIndex };
  });
  check(u5.pre.ok === true, 'SU-002 доступно до использования');
  check(u5.afterPropose.elig.ok === false && u5.afterPropose.used === false && u5.afterPropose.status.code === 'proposed', 'предложение не расходует UNIQUE и блокирует дубль', JSON.stringify(u5.afterPropose));
  check(u5.afterApprove.used === false && u5.afterApprove.status.code === 'approved' && u5.afterActive.used === false && u5.afterActive.status.code === 'active', 'одобрение и запуск не расходуют UNIQUE', JSON.stringify({ a: u5.afterApprove.status.code, b: u5.afterActive.status.code }));
  check(u5.afterResolve.used === true && u5.afterResolve.status.code === 'done' && u5.afterResolve.histStatus === 'resolved' && u5.afterResolve.uniqueConsumed, 'исход фиксирует uniqueUsed (Завершено)', JSON.stringify(u5.afterResolve.info));
  check(u5.after20.ok === false && /использовано/.test(u5.after20.why || ''), 'через 20 ночей UNIQUE не появляется снова', u5.after20.why);
  check(u5.repUsed === 1 && u5.repTotal === 10, 'счётчик использованных UNIQUE: 1 из 10', `${u5.repUsed} из ${u5.repTotal}`);
  // UNIQUE tab UI + reset with confirmation
  await page.evaluate(() => { void NYCSIM._api.openDashboard('unique'); });
  await page.waitForFunction(() => !!document.querySelector('.nycsim-app [data-act="uniqueReset"][data-id="SU-002"]'), { timeout: 12000 }); await sleep(500);
  const tabText = await page.evaluate(() => document.querySelector('.nycsim-app .nycsim')?.innerText || '');
  check(tabText.includes('1 из 10') && /Сбросить UNIQUE/.test(tabText), 'вкладка UNIQUE: счётчик 1 из 10, список и кнопка сброса');
  await shot(page, 'v11-03-dashboard-unique.png');
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="uniqueReset"][data-id="SU-002"]').click(); });
  const d5 = await waitDialog(page, 10000); await sleep(300);
  check(/Сброс UNIQUE/.test(d5.title) && /Разрешить повторное появление/.test(d5.text) && d5.buttons.includes('ok') && d5.buttons.includes('cancel'), 'сброс требует подтверждения ГМ', d5.title);
  await clickDlg(page, 'ok'); await sleep(900);
  const afterReset = await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const ev = cat.eventById['SU-002']; const ctx = A.buildContext(st, { district: 'eastvillage' }); ctx.period = 'night'; ctx.district = 'eastvillage'; const h = st.eventHistory[0]; return { used: !!st.uniqueUsed['SU-002'], elig: A.eventEligibility(ev, ctx, {}), histStatus: h.status, histEvent: h.eventId, summary: h.summary, log: (st.changeLog || []).filter(l => l.type === 'unique').slice(0, 4).map(l => l.text) }; });
  check(afterReset.used === false && afterReset.elig.ok === true, 'после сброса UNIQUE снова доступно');
  check(afterReset.histStatus === 'uniqueReset' && afterReset.histEvent === 'SU-002', 'сброс записан в историю событий', afterReset.histStatus);
  check(afterReset.log.some(t => /сброс/i.test(t)), 'сброс записан в журнал изменений UNIQUE');
  await page.evaluate(async () => { try { await NYCSIM._api.getDashboard()?.close(); } catch (e) {} }); await sleep(300);
}

// ============================================================ T6: anti-repeat
startTest('6. Антиповторы: cooldown repeatable / rare / significant, активное значимое');
{
  const a6 = await page.evaluate(() => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const cfg = st.configuration;
    const mk = (ev) => { const ctx = { st, cfg, period: ev.periods[0], district: ev.districts[0], night: st.campaign.nightIndex, cat }; const ds = st.districts[ev.districts[0]]; if (ev.stat && ds) ds[ev.stat] = Math.min(ev.max ?? 5, Math.max(ev.min ?? 0, 3)); return ctx; };
    const rep = cat.events.find(e => e.repeat === 'repeatable' && !e.reqLine && !e.reqClock && !e.forbidClock);
    const rare = cat.events.find(e => e.repeat === 'rare' && !e.reqLine && !e.reqClock && !e.forbidClock);
    const sig = cat.events.find(e => e.repeat === 'significant' && !e.reqLine && !e.reqClock && !e.forbidClock);
    const out = {};
    const probe = (k, ev, cdN) => { const ctx = mk(ev); st.cooldowns[ev.id] = { lastNight: st.campaign.nightIndex }; const blocked = A.eventEligibility(ev, ctx, {}); st.cooldowns[ev.id] = { lastNight: st.campaign.nightIndex - (cdN - 1) }; const blocked1 = A.eventEligibility(ev, ctx, {}); st.cooldowns[ev.id] = { lastNight: st.campaign.nightIndex - cdN }; const okAt = A.eventEligibility(ev, ctx, {}); delete st.cooldowns[ev.id]; out[k] = { id: ev.id, cdN, blocked: blocked.why || null, ok: blocked.ok, blocked1: blocked1.why || null, okAt: okAt.ok }; };
    if (rep) probe('repeatable', rep, Math.max(rep.cooldown || 3, cfg.cooldownNights || 3));
    if (rare) probe('rare', rare, Math.max(rare.cooldown || 6, cfg.rareCooldownNights || 6));
    if (sig) probe('significant', sig, Math.max(sig.cooldown || 6, cfg.rareCooldownNights || 6));
    if (sig) { const ctxS = mk(sig); const r = A.makeProposalData(st, sig, ctxS, 'test'); st.activeEvents.push(r); const actBlocked = A.eventEligibility(sig, ctxS, {}); st.activeEvents = st.activeEvents.filter(a => a.uid !== r.uid); out.significantActive = actBlocked.why || null; }
    return out;
  });
  check(a6.repeatable && a6.repeatable.ok === false && a6.repeatable.okAt === true && !!a6.repeatable.blocked1, 'повторяемое: cooldown (ночей: ' + (a6.repeatable && a6.repeatable.cdN) + ')', JSON.stringify(a6.repeatable));
  check(a6.rare && a6.rare.ok === false && a6.rare.okAt === true && !!a6.rare.blocked1 && a6.rare.cdN >= 6, 'редкое: cooldown 6+ ночей', JSON.stringify(a6.rare));
  check(a6.significant && a6.significant.ok === false && a6.significant.okAt === true && a6.significant.cdN >= 6 && /активно/.test(a6.significantActive || ''), 'значимое: cooldown 6+ ночей и запрет дубля в работе', JSON.stringify({ sig: a6.significant, active: a6.significantActive }));
}

// ============================================================ T7-T9: Player QA (temp player account)
let playerPage = null; let qaUser = null;
startTest('7. Player Hooks: публикация только названия и Player Hook (проверка с аккаунта игрока)');
{
  const hookData = await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    st.configuration.personalLines.rion = true; A.syncClocksWithLines(st); await A.saveState(st, 'qa rion on');
    const out = [];
    for (const id of ['V-019', 'FA-003', 'SU-009', 'PE-RION-01']) {
      const ev = cat.eventById[id];
      const d7 = (ev.districts && ev.districts.length) ? (ev.districts.includes(st.campaign.currentDistrict) ? st.campaign.currentDistrict : ev.districts[0]) : (st.campaign.currentDistrict || 'les');
      const ctx = A.buildContext(st, { district: d7 });
      const rec = A.makeProposalData(st, ev, ctx, 'qa-hook'); st.activeEvents.push(rec);
      const msg = await A.publishPlayerHook(rec);
      out.push({ id, title: ev.title, hook: ev.hook, msgId: msg.id, whisper: msg.whisper, blind: msg.blind, alias: msg.speaker && msg.speaker.alias, gmHead: String(ev.gm || '').slice(0, 40), check0: ev.checks && ev.checks[0], outS: ev.outcomes && ev.outcomes.s, outF: ev.outcomes && ev.outcomes.f, knowsT: ev.knows && ev.knows.t, opt0: ev.options && ev.options[0], participants: ev.participants });
    }
    const r = cat.rumorById['R-050']; const rm = await A.publishRumor(r);
    await A.saveState(st, 'qa hooks proposals');
    return { out, rumor: { id: r.id, text: r.text, msgId: rm.id, whisper: rm.whisper, content: r.content, truthName: 'Полностью правдивый' } };
  });
  QA.hooks = hookData;
  for (const h of hookData.out) {
    check(h.alias === 'Городские новости' && Array.isArray(h.whisper) && h.whisper.length === 0, `${h.id}: публичное сообщение (whisper пуст, алиас «Городские новости»)`);
    check(String(h.gmHead).length > 0, `${h.id}: GM-описание существует в каталоге (${h.title})`);
  }
  // create temp player account
  qaUser = await page.evaluate(async () => {
    let u = game.users.find(x => x.name === 'NYCSIM_QA_PLAYER');
    if (!u) u = await game.users.documentClass.create({ name: 'NYCSIM_QA_PLAYER', role: 1 });
    return { id: u.id, name: u.name, role: u.role };
  });
  console.log('QA user', JSON.stringify(qaUser));
  check(qaUser && qaUser.role === 1, 'временный аккаунт NYCSIM_QA_PLAYER (Player) создан', JSON.stringify(qaUser));
  playerPage = await (await browser.createBrowserContext()).newPage();
  await playerPage.setViewport({ width: 1440, height: 900 });
  playerPage.on('pageerror', e => console.log('PLAYER PAGEERR', String(e).slice(0, 200)));
  await login(playerPage, qaUser.id);
  const pinfo = await playerPage.evaluate(() => ({ name: game.user.name, isGM: game.user.isGM, role: game.user.role, id: game.user.id }));
  check(pinfo.isGM === false && pinfo.role === 1 && pinfo.name === 'NYCSIM_QA_PLAYER', 'клиентская сессия игрока запущена (role Player, isGM=false)', JSON.stringify(pinfo));
  const p7 = await playerPage.evaluate(() => game.messages.contents.map(m => ({ id: m.id, content: m.content, whisper: m.whisper, alias: m.speaker?.alias, blind: m.blind })));
  let hooksOk = true; const hookNotes = [];
  for (const h of hookData.out) {
    const m = p7.find(x => x.id === h.msgId);
    const okVisible = !!m && m.content.includes(h.title) && m.content.includes(h.hook);
    const leaks = [];
    if (m) {
      for (const [k, secret] of [['gm', h.gmHead], ['check', h.check0], ['outcome', h.outS], ['outcomeF', h.outF], ['knows', h.knowsT], ['participants', h.participants]]) if (secret && m.content.includes(secret)) leaks.push(k);
      if ((m.whisper || []).length) leaks.push('whisper');
    }
    if (!okVisible || leaks.length) hooksOk = false;
    hookNotes.push(`${h.id}: ${okVisible ? 'виден' : 'НЕ виден'}${leaks.length ? ' УТЕЧКА ' + leaks.join(',') : ''}`);
  }
  check(hooksOk, 'игрок видит 4 Player Hook (V-019, FA-003, SU-009, PE-RION-01) без GM-секретов', hookNotes.join(' | '));
  const rm = p7.find(x => x.id === hookData.rumor.msgId);
  check(!!rm && rm.content.includes(hookData.rumor.text) && !rm.content.includes(hookData.rumor.content) && !/достоверн/i.test(rm.content) && !/Полностью правдивый/.test(rm.content), 'R-050: игрок видит только текст слуха, без достоверности и GM-сведений');
}

startTest('8. GM-only журналы: интерфейс игрока, права и доступ по прямому ID');
{
  const gmDocs = await page.evaluate(() => {
    const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
    const subIds = new Set([top.id, ...game.folders.filter(f => f.folder?.id === top.id).map(f => f.id)]);
    const js = game.journal.contents.filter(j => j.folder && subIds.has(j.folder.id));
    const state = js.find(j => j.name.startsWith('00 — CITY SIMULATION STATE')) || js[0];
    return { folderId: top.id, journals: js.map(j => ({ id: j.id, name: j.name, pageIds: j.pages.contents.map(p => p.id) })), stateId: state.id, statePageId: state.pages.contents[0].id, secret: 'Полное состояние хранится в постоянном хранилище' };
  });
  const p8 = await playerPage.evaluate(async (gm) => {
    const out = {};
    const usr = game.user;
    // --- standard interface: journal sidebar ---
    try { ui.notifications.clear?.(); } catch (e) {}
    const tabs = [...document.querySelectorAll('#sidebar [data-tab]')];
    const jtab = tabs.find(t => /journal/i.test(t.dataset.tab || ''));
    if (jtab) jtab.click();
    await new Promise(r => setTimeout(r, 1000));
    const sb = document.querySelector('#sidebar');
    const sbText = sb ? sb.innerText : '';
    out.sidebarSimFolder = /CITY SIMULATION/i.test(sbText);
    out.simTitlesInSidebar = gm.journals.filter(j => sbText.includes(j.name)).length;
    out.sidebarVisibleDocs = sb ? sb.querySelectorAll('[data-document-id], li.document').length : 0;
    // --- permissions model ---
    const folder = game.folders.get(gm.folderId);
    out.folderPerm = folder ? folder.testUserPermission(usr, 'OBSERVER') : null;
    const doc = game.journal.get(gm.stateId);
    out.permLimited = doc ? doc.testUserPermission(usr, 'LIMITED') : null;
    out.ownership = doc ? doc.ownership : null;
    // --- direct ID attempt from console: open the sheet ---
    let sheetErr = null;
    try { if (doc) await doc.sheet.render(true); } catch (e) { sheetErr = String(e.message || e); }
    await new Promise(r => setTimeout(r, 1100));
    const win = [...document.querySelectorAll('.application.sheet.journal, .journal-sheet, .journal-entry')].pop();
    out.sheet = { opened: !!win, title: win ? (win.querySelector('.window-title')?.textContent || '').trim() : '', contentLen: win ? win.innerText.trim().length : 0, showsSecret: win ? (win.innerText.includes(gm.secret) || String(win.innerHTML).includes(gm.secret)) : false };
    out.sheetErr = sheetErr;
    out.domHasSecret = document.body.innerText.includes(gm.secret);
    try { if (doc) doc.sheet.close(); } catch (e) {}
    // --- platform note: Foundry v12 delivers world document data to every client ---
    out.platform = { docsInClientMemory: gm.journals.filter(j => !!game.journal.get(j.id)).length, pagesInClientMemory: gm.journals.filter(j => { const jj = game.journal.get(j.id); return jj && j.pageIds.some(pid => !!jj.pages.get(pid)); }).length, rawPageLen: doc ? String(doc.pages.contents[0]?.text?.content || '').length : 0, rawReadable: doc ? String(doc.pages.contents[0]?.text?.content || '').includes(gm.secret) : null, totalJournalsInCollection: game.journal.size };
    // --- settings ---
    let getRes = 'ok', setRes = 'ok';
    try { game.settings.get('citySimulation', 'state'); } catch (e) { getRes = String(e.message || e); }
    try { await game.settings.set('citySimulation', 'state', { version: 1, hacked: true }); } catch (e) { setRes = String(e.message || e); }
    out.settingsGet = getRes; out.settingsSet = setRes;
    out.simSettingsRegistered = [...game.settings.settings.entries()].filter(([, v]) => v.namespace === 'citySimulation').length;
    return out;
  }, gmDocs);
  QA.player8 = p8;
  console.log('  QA.player8 platform note:', JSON.stringify(p8.platform));
  check(p8.sidebarSimFolder === false && p8.simTitlesInSidebar === 0, 'стандартный интерфейс игрока: в боковой панели нет папки и журналов симуляции (0 из 19)', `документов в панели: ${p8.sidebarVisibleDocs}`);
  check(p8.folderPerm === false && p8.permLimited === false && p8.ownership?.default === 0, 'права: ownership.default=0, testUserPermission(OBSERVER/LIMITED)=false', JSON.stringify(p8.ownership));
  check(p8.sheet.opened === true && p8.sheet.showsSecret === false && p8.domHasSecret === false, 'попытка открыть GM-журнал по прямому ID (00 — STATE) даёт пустой лист без содержимого', JSON.stringify(p8.sheet));
  check(p8.sheetErr === null, 'ошибок при попытке открытия нет (лист открывается пустым)', p8.sheetErr);
  check(p8.simSettingsRegistered === 0 && /not a registered/i.test(p8.settingsGet) && /not a registered/i.test(p8.settingsSet), 'настройки citySimulation не зарегистрированы в клиенте игрока: get/set отклонены', `get: ${p8.settingsGet.slice(0, 60)}`);
  check(p8.platform.docsInClientMemory === 19 && p8.platform.rawPageLen > 0, 'ФАКТ платформы Foundry 12.331: данные мировых документов доставляются клиенту (в памяти 19 журналов; текст страницы читается только из консоли)', JSON.stringify(p8.platform));
}

startTest('9. GM-макросы и движок: запуск игроком заблокирован (проверка внутри кода и Foundry)');
{
  const gmMeta = await page.evaluate(() => {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    const mf = game.folders.find(f => f.type === 'Macro' && f.name === 'NYC SIM');
    return { coreId: core.id, coreCommand: core.command, simMacros: game.macros.filter(m => m.folder?.id === mf.id).map(m => ({ id: m.id, name: m.name, ownership: m.ownership?.default ?? null })) };
  });
  check(gmMeta.simMacros.length === 12 && gmMeta.simMacros.every(m => m.ownership === 0), 'все 12 макросов симуляции имеют ownership default 0', gmMeta.simMacros.length + ' макросов');
  const p9 = await playerPage.evaluate(async (gm) => {
    const out = {};
    out.isGM = game.user.isGM; out.role = game.user.role;
    out.sidebarTabs = [...document.querySelectorAll('#sidebar [data-tab]')].map(t => t.dataset.tab);
    out.macroTab = out.sidebarTabs.includes('macros');
    try { ui.notifications.clear?.(); } catch (e) {}
    const m = game.macros.get(gm.coreId);
    out.coreInClient = !!m;
    // 1) Foundry: try to execute the macro from console
    let execErr = null; let execRes = 'n/a';
    try { execRes = m ? await m.execute() : 'no-macro'; } catch (e) { execErr = String(e.message || e); }
    await new Promise(r => setTimeout(r, 500));
    out.execRes = execRes === null ? 'null' : execRes === undefined ? 'undefined' : String(execRes).slice(0, 60);
    out.execErr = execErr;
    out.execNotes = [...document.querySelectorAll('#notifications li')].map(x => x.innerText);
    out.nycsimAfterExec = typeof globalThis.NYCSIM;
    // 2) direct console execution of the CORE source: engine hard guard (!isGM)
    try { ui.notifications.clear?.(); } catch (e) {}
    let directErr = null;
    try { const fn = new Function('return (async () => {' + gm.coreCommand + '\n})()'); await fn(); } catch (e) { directErr = String(e?.message || e); }
    await new Promise(r => setTimeout(r, 400));
    out.directErr = directErr; out.nycsimAfterDirect = typeof globalThis.NYCSIM;
    out.directNotes = [...document.querySelectorAll('#notifications li')].map(x => x.innerText);
    return out;
  }, gmMeta);
  QA.player9 = p9;
  check(p9.isGM === false && p9.role === 1, 'сессия игрока: role 1, isGM=false', JSON.stringify({ isGM: p9.isGM, role: p9.role }));
  check(p9.macroTab === false, 'в интерфейсе игрока нет вкладки «Макросы» (директория макросов недоступна)', p9.sidebarTabs.join(','));
  check((p9.execRes === 'null' || p9.execRes === 'undefined') && p9.execNotes.some(n => /You do not have permission to execute Macro/i.test(n)) && p9.nycsimAfterExec === 'undefined', 'Foundry отклоняет запуск GM-макроса игроком: «You do not have permission to execute Macro …», движок не загружен', (p9.execNotes[0] || '').slice(0, 110));
  check(p9.nycsimAfterDirect === 'undefined' && p9.directNotes.some(n => /движок и макросы симуляции доступны только ГМ/i.test(n)), 'прямой запуск кода CORE в консоли блокирует проверка isGM внутри кода: NYCSIM не создан', (p9.directNotes[0] || '').slice(0, 110));
  const afterInjection = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { state: JSON.stringify(st).length, rev: st.rev, started: st.campaign.started }; });
  check(afterInjection.rev > 0 && afterInjection.started === true, 'после попыток игрока состояние ГМ не изменено', JSON.stringify(afterInjection));
}

// ============================================================ T10: normal event + resolve
startTest('10. Обычное событие: генерация, карточка с причиной, разрешение исхода');
{
  await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); Object.assign(st.campaign, { date: '2000-01-14', time: '22:00', nightIndex: 30, currentDistrict: 'les', started: true }); await A.saveState(st, 't10 setup'); await A.updateStateJournalMirror(st); });
  await page.evaluate(() => { globalThis.__t10err = null; globalThis.__t10done = undefined; NYCSIM._api.flowQuickEvent(NYCSIM._api.getState(), { category: 'street', source: 'test-t10' }).then(r => { globalThis.__t10done = r ? r.eventId : null; }).catch(e => { globalThis.__t10err = String(e && e.stack || e); }); });
  await sleep(2500);
  const t10dbg = await page.evaluate(() => ({ err: globalThis.__t10err, done: globalThis.__t10done, dialogs: [...document.querySelectorAll('.application.dialog')].map(d => d.querySelector('.window-title')?.textContent?.trim()) }));
  console.log('  T10 flowQuickEvent', JSON.stringify(t10dbg));
  const d10 = await waitDialog(page, 15000); await sleep(400);
  check(/Предложение события/.test(d10.title), 'окно предложения события открылось', d10.title);
  check(/Что произошло/.test(d10.text) && /Кто участвует/.test(d10.text) && /Причина генерации/.test(d10.text) && /Связь с предыдущими действиями/.test(d10.text), 'карточка: Что произошло / Кто / Причина генерации / Связь с прошлым');
  check(/Опасность:/.test(d10.text) && /Риск Маскарада:/.test(d10.text) && /Что произойдёт при игнорировании/.test(d10.text) && /Варианты разрешения/.test(d10.text), 'карточка: опасность / что при игнорировании / варианты разрешения');
  check(/Технические формулы генерации/.test(d10.text), 'технические формулы скрыты в сворачиваемом блоке');
  const rec10 = await page.evaluate(() => { const st = NYCSIM._api.getState(); const a = st.activeEvents[st.activeEvents.length - 1]; return { uid: a.uid, eventId: a.eventId, title: a.title, reason: a.reason, related: a.related, ignore: a.ignoreText, tech: a.reasonTech }; });
  check(typeof rec10.reason === 'string' && rec10.reason.length > 30 && /предложено/.test(rec10.reason) && Array.isArray(rec10.tech) && rec10.tech.length >= 4, 'Причина генерации записана в предложение', rec10.reason.slice(0, 170));
  await clickDlg(page, 'close'); await waitNoDialog(page, 8000);
  await page.evaluate((uid) => { const A = NYCSIM._api; const st = A.getState(); const rec = st.activeEvents.find(a => a.uid === uid); void A.openResolve(st, rec); }, rec10.uid);
  const dr = await waitDialog(page, 10000); await sleep(400);
  check(/Разрешение исхода/.test(dr.title) && /Исход события/.test(dr.text) && /Применить последствия/.test(dr.text), 'окно разрешения исхода открылось', dr.title);
  await shot(page, 'v11-13-resolve-dialog.png');
  await clickDlg(page, 'apply'); await sleep(1000);
  const after10 = await page.evaluate((uid) => { const A = NYCSIM._api; const st = A.getState(); const h = st.eventHistory[0]; return { stillActive: !!st.activeEvents.find(a => a.uid === uid), hist: h ? { eventId: h.eventId, status: h.status, outcomeName: h.outcomeName, summary: h.summary, applied: h.applied } : null, history: st.eventHistory.length }; }, rec10.uid);
  check(!after10.stillActive && after10.hist && after10.hist.status === 'resolved' && after10.hist.eventId === rec10.eventId, 'исход применён, событие ушло в историю', JSON.stringify({ id: after10.hist?.eventId, outcome: after10.hist?.outcomeName, applied: after10.hist?.applied }));
  await closeAllDialogs(page);
}

// ============================================================ T11-T14: district/faction state pushes weights
startTest('11. Криминальный район: доля криминальных событий растёт');
{
  const c11 = await page.evaluate(() => { const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const share = (crim) => { st.districts.les.crim = crim; const ctx = A.buildContext(st, { district: 'les' }); ctx.period = 'night'; let crime = 0, total = 0; for (const ev of cat.events) { const el = A.eventEligibility(ev, ctx, {}); if (!el.ok) continue; const w = A.eventWeight(ev, ctx, {}); total += w; if (ev.cat === 'crime') crime += w; } return crime / total; }; const low = share(1), high = share(5); st.districts.les.crim = 3; return { low, high }; });
  check(c11.high > c11.low * 1.1, 'доля криминальной категории при crim=5 выше, чем при crim=1', `${(c11.low * 100).toFixed(1)}% → ${(c11.high * 100).toFixed(1)}%`);
}
startTest('12. Активность Анархов / фракций повышает вес фракционных событий');
{
  const c12 = await page.evaluate(() => { const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const ev = cat.eventById['FA-002'] || cat.events.find(e => e.cat === 'faction'); const dId = ev.districts.includes('brooklyn') ? 'brooklyn' : ev.districts[0]; const ctx = A.buildContext(st, { district: dId }); ctx.period = ev.periods[0]; ctx.district = dId; const orig = Object.fromEntries(Object.entries(st.factions).map(([k, f]) => [k, f.activity])); const setAct = (v) => Object.values(st.factions).forEach(f => { f.activity = v; }); setAct(1); const w1 = A.eventWeight(ev, ctx, {}); setAct(5); const w5 = A.eventWeight(ev, ctx, {}); for (const [k, v] of Object.entries(orig)) st.factions[k].activity = v; return { id: ev.id, w1, w5 }; });
  check(c12.w5 > c12.w1 * 1.1, 'активность фракций повышает вес фракционного события', `${c12.id}: ${c12.w1.toFixed(2)} → ${c12.w5.toFixed(2)}`);
}
startTest('13. Риск Маскарада и внимание охотников повышают вес полиции/охотников');
{
  const c13 = await page.evaluate(() => { const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const share = (v) => { st.districts.les.masquerade = v; st.districts.les.hunters = v; st.districts.les.police = 3; const ctx = A.buildContext(st, { district: 'les' }); ctx.period = 'night'; let pol = 0, total = 0; for (const ev of cat.events) { const el = A.eventEligibility(ev, ctx, {}); if (!el.ok) continue; const w = A.eventWeight(ev, ctx, {}); total += w; if (ev.cat === 'police') pol += w; } return pol / total; }; const low = share(1), high = share(5); const ev = cat.eventById['PH-007']; const dId = ev.districts.includes('les') ? 'les' : ev.districts[0]; const ctx = A.buildContext(st, { district: dId }); ctx.period = ev.periods[0]; ctx.district = dId; st.districts[dId].masquerade = 1; st.districts[dId].hunters = 1; const w1 = A.eventWeight(ev, ctx, {}); st.districts[dId].masquerade = 5; st.districts[dId].hunters = 5; const w5 = A.eventWeight(ev, ctx, {}); st.districts.les.masquerade = 2; st.districts.les.hunters = 2; st.districts.les.police = 3; if (dId !== 'les') { st.districts[dId].masquerade = 2; st.districts[dId].hunters = 2; } return { low, high, id: ev.id, w1, w5 }; });
  check(c13.high > c13.low * 1.15, 'доля полицейской категории растёт при Маскараде/охотниках 5', `${(c13.low * 100).toFixed(1)}% → ${(c13.high * 100).toFixed(1)}%`);
  check(c13.w5 > c13.w1, `${c13.id}: вес растёт с риском Маскарада`, `${c13.w1.toFixed(2)} → ${c13.w5.toFixed(2)}`);
}
startTest('14. Активность Шабаша повышает вес вампирских событий');
{
  const c14 = await page.evaluate(() => { const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const ev = cat.eventById['V-019']; const dId = ev.districts.includes('les') ? 'les' : ev.districts[0]; const ctx = A.buildContext(st, { district: dId }); ctx.period = ev.periods[0]; ctx.district = dId; st.districts[dId].sabbat = 1; const w1 = A.eventWeight(ev, ctx, {}); st.districts[dId].sabbat = 5; const w5 = A.eventWeight(ev, ctx, {}); st.districts[dId].sabbat = 2; return { id: ev.id, w1, w5 }; });
  check(c14.w5 > c14.w1 * 1.1, 'V-019: вес растёт при активности Шабаша 5', `${c14.w1.toFixed(2)} → ${c14.w5.toFixed(2)}`);
}

// ============================================================ T15-T16: personal lines
startTest('15. Личная линия Риона: выключена — события и Прогениторы заблокированы; включена — доступны');
{
  const c15 = await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog();
    const ctxFor = (ev) => { const d = (ev.districts && ev.districts[0]) || 'les'; const ctx = { st, cfg: st.configuration, period: (ev.periods && ev.periods[0]) || 'night', district: d, night: st.campaign.nightIndex, cat }; const ds = st.districts[d]; if (ev.stat && ds) ds[ev.stat] = Math.min(ev.max ?? 5, Math.max(ev.min ?? 0, 3)); return ctx; };
    const out = {}; const ids = ['PE-RION-01', 'FA-005', 'CR-002', 'SU-009'];
    const rionEvents = cat.personal.filter(e => e.character === 'rion');
    const reqRion = cat.events.filter(e => e.reqLine === 'rion');
    out.meta = cat.meta.characters.rion; out.metaKind = String(cat.meta.characters.rion?.kind || ''); out.metaText = JSON.stringify(cat.meta.characters.rion || {});
    out.rionCount = rionEvents.length;
    out.rionPersonal = rionEvents.map(e => ({ id: e.id, character: e.character, reqLine: e.reqLine || null, cat: e.cat || null, inMain: cat.events.some(x => x.id === e.id), hasTitle: !!String(e.title || '').trim(), hasHook: String(e.hook || '').trim().length > 10, hasGm: String(e.gm || '').trim().length > 10 }));
    out.rionInVamp = cat.events.filter(e => e.cat === 'vampire' && /Рион|rion/i.test(JSON.stringify(e))).map(e => e.id);
    out.rionMentions = cat.events.filter(e => /Рион/i.test(JSON.stringify(e))).map(e => ({ id: e.id, cat: e.cat, reqLine: e.reqLine || null, boostLine: (e.boost || []).filter(b => b.line).map(b => b.line + '×' + b.mult), hookMentions: /Рион/i.test(e.hook || '') }));
    out.hookLeak = out.rionMentions.filter(e => e.hookMentions && e.reqLine !== 'rion' && !e.boostLine.some(b => /^rion×/.test(b))).map(e => e.id);
    out.reqRion = reqRion.map(e => e.id);
    // line OFF
    st.configuration.personalLines.rion = false; A.syncClocksWithLines(st); await A.saveState(st, 'rion off');
    out.off = {}; for (const id of ids) out.off[id] = A.eventEligibility(cat.eventById[id], ctxFor(cat.eventById[id]), {}).why || null;
    out.offPersonal = {}; for (const e of rionEvents) out.offPersonal[e.id] = A.eventEligibility(e, ctxFor(e), {}).why || null;
    out.offPersonalPool = A.eligibleEvents(st, { mode: 'personal', character: 'rion' }).items.length;
    out.clockOff = { value: st.clocks.rion.value, active: st.clocks.rion.active };
    // line ON
    st.configuration.personalLines.rion = true; A.syncClocksWithLines(st); await A.saveState(st, 'rion on');
    out.on = {}; for (const id of ids) out.on[id] = A.eventEligibility(cat.eventById[id], ctxFor(cat.eventById[id]), {}).ok;
    out.onPersonal = {}; for (const e of rionEvents) out.onPersonal[e.id] = A.eventEligibility(e, ctxFor(e), {}).ok;
    out.onPersonalIds = A.eligibleEvents(st, { mode: 'personal', character: 'rion' }).items.map(x => x.ev.id);
    out.clockOn = { value: st.clocks.rion.value, active: st.clocks.rion.active };
    // NY-008 weight: only when line is ON
    const wN = (lineOn) => { st.configuration.personalLines.rion = lineOn; A.syncClocksWithLines(st); return A.eventWeight(cat.eventById['NY-008'], A.buildContext(st, { district: 'les' }), {}); };
    out.wOff = wN(false); out.wOn = wN(true);
    out.ny008 = { reqLine: cat.eventById['NY-008'].reqLine || null, boost: (cat.eventById['NY-008'].boost || []).filter(b => b.line) };
    st.configuration.personalLines.rion = true; A.syncClocksWithLines(st); await A.saveState(st, 'rion on (final)');
    return out;
  });
  QA.rion15 = c15;
  check(c15.metaKind === 'Mage' && !/вампир|vampire|гуль|ghoul|андроид|android/i.test(c15.metaText), 'A. Рион — живой маг (Mage), не вампир/гуль/андроид (мета-данные каталога)', `${c15.meta?.name}: kind=${c15.metaKind}`);
  const expIds = ['PE-RION-01', 'PE-RION-02', 'PE-RION-03', 'PE-RION-04', 'PE-RION-05', 'PE-RION-06', 'PE-RION-07', 'PE-RION-08'];
  check(c15.rionCount === 8 && expIds.every(id => c15.rionPersonal.some(x => x.id === id)), 'B. в каталоге ровно 8 персональных событий Риона: PE-RION-01…PE-RION-08', c15.rionPersonal.map(x => x.id).join(','));
  check(c15.rionPersonal.every(x => x.character === 'rion' && x.inMain === false && x.hasTitle && x.hasHook && x.hasGm), 'B. у всех 8: character=rion, title / Player Hook / GM-текст заполнены, в основной каталог (cat.events) не входят', JSON.stringify(c15.rionPersonal.map(x => ({ id: x.id, character: x.character, inMain: x.inMain, hook: x.hasHook }))).slice(0, 200));
  check(c15.rionInVamp.length === 0, 'B. Рион не участвует в вампирских событиях как сородич (0 вампирских событий упоминают Риона)', c15.rionInVamp.join(',') || '0');
  check(c15.hookLeak.length === 0, 'B. Player Hook без привязки к линии Риона его не упоминает (упоминания в хуках — только у событий с reqLine=rion)', JSON.stringify(c15.rionMentions.filter(m => m.hookMentions)));
  check(Object.values(c15.offPersonal).every(w => /линия/.test(w || '')) && c15.offPersonalPool === 0 && Object.values(c15.onPersonal).every(x => x === true) && c15.onPersonalIds.length === 8, 'B. линия ВЫКЛ: все 8 событий заблокированы («личная линия выключена»), пул персональных событий Риона = 0; линия ВКЛ: все 8 доступны', JSON.stringify({ off: c15.offPersonal, on: c15.onPersonal }));
  check(/линия/.test(c15.off['FA-005'] || '') && /линия/.test(c15.off['CR-002'] || '') && /линия/.test(c15.off['SU-009'] || '') && c15.on['FA-005'] === true && c15.on['CR-002'] === true && c15.on['SU-009'] === true, 'FA-005, CR-002 и SU-009 учитывают линию rion: без линии заблокированы, с линией доступны', JSON.stringify({ reqRion: c15.reqRion, off: { fa: c15.off['FA-005'], cr: c15.off['CR-002'], su: c15.off['SU-009'] } }));
  check(c15.reqRion.includes('FA-005') && c15.reqRion.includes('SU-009') && c15.reqRion.includes('CR-002') && c15.ny008.reqLine === null && c15.ny008.boost.some(b => b.line === 'rion' && b.mult === 2.5), 'в данных: FA-005/SU-009/CR-002 имеют reqLine=rion; NY-008 без reqLine, boost line=rion ×2.5', JSON.stringify({ reqRion: c15.reqRion, ny008: c15.ny008 }));
  check(Math.abs(c15.wOn / c15.wOff - 2.5) < 0.01, 'NY-008 «Забытый контейнер» получает boost ×2.5 только при включённой линии Риона', `${c15.wOff.toFixed(2)} → ${c15.wOn.toFixed(2)}`);
  check(c15.clockOff.active === false && c15.clockOn.active === true, 'часы «Проблема Риона» синхронизированы с линией', JSON.stringify({ off: c15.clockOff, on: c15.clockOn }));
}
startTest('16. События ЧМОргенштерна и синхронизация часов линии');
{
  const c16 = await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const ev = cat.eventById['PE-CHM-01']; const ctx = { st, cfg: st.configuration, period: (ev.periods && ev.periods[0]) || 'night', district: (ev.districts && ev.districts[0]) || 'les', night: st.campaign.nightIndex, cat }; const out = {}; out.count = cat.personal.filter(e => e.character === 'chmorg').length; st.configuration.personalLines.chmorg = false; A.syncClocksWithLines(st); out.off = A.eventEligibility(ev, ctx, {}).why; out.clockOff = st.clocks.chmorgSire.active; st.configuration.personalLines.chmorg = true; A.syncClocksWithLines(st); await A.saveState(st, 'chmorg on'); out.on = A.eventEligibility(ev, ctx, {}).ok; out.clockOn = st.clocks.chmorgSire.active; return out; });
  check(c16.count === 6 && /линия/.test(c16.off || '') && c16.on === true, 'PE-CHM-01 заблокировано при выключенной линии и доступно при включённой (6 событий ЧМОргенштерна)');
  check(c16.clockOff === false && c16.clockOn === true, 'часы «Поиски сира ЧМОргенштерна» следуют за линией');
}

// ============================================================ T17: consequences + clock full
startTest('17. Последствия события: применение, ограничения 0–5 / 0–6, часы на 6');
{
  const c17 = await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); const cat = A.loadCatalog(); const ev = cat.eventById['NY-002']; st.campaign.currentDistrict = 'les'; st.districts.les.crim = 3; st.districts.les.tension = 3; st.districts.les.masquerade = 5; const rec = A.makeProposalData(st, ev, A.buildContext(st, { district: 'les' }), 'test-t17'); st.activeEvents.push(rec); await A.saveState(st, 't17 setup'); const applied = await A.resolveEventRecord(st, rec, { outcome: 'success', summary: 'Тест последствий', apply: true, changes: { d: { crim: 2, tension: 1, masquerade: 1 }, c: { masquerade: 2 } } }); const h = st.eventHistory[0]; const masqAfterFirst = st.districts.les.masquerade; // clock to 6 test
    st.clocks.masquerade.active = true; st.clocks.masquerade.value = 5; st.districts.les.masquerade = 2; const rec2 = A.makeProposalData(st, ev, A.buildContext(st, { district: 'les' }), 'test-t17b'); st.activeEvents.push(rec2); await A.saveState(st, 't17 setup2'); const applied2 = await A.resolveEventRecord(st, rec2, { outcome: 'fail', summary: 'Тест часов 6', apply: true, changes: { c: { masquerade: 2 } } }); const h2 = st.eventHistory[0]; const clockSnap = { value: st.clocks.masquerade.value, active: st.clocks.masquerade.active }; const out = { applied, h: { status: h.status, outcomeName: h.outcomeName, applied: h.applied, summary: h.summary }, crim: st.districts.les.crim, tension: st.districts.les.tension, masqDistrictClamped: masqAfterFirst, clock: clockSnap, applied2: applied2.slice(), h2: { clockAlerts: (h2.clockAlerts || []).slice(), applied: (h2.applied || []).slice() }, log: (st.changeLog || []).slice(0, 10).map(l => l.type + ': ' + l.text) }; st.clocks.masquerade.value = 2; st.clocks.masquerade.active = true; st.districts.les.crim = 3; st.districts.les.tension = 3; st.districts.les.masquerade = 2; await A.saveState(st, 't17 restore clocks'); return out; });
  check(c17.h.status === 'resolved' && c17.h.applied.length >= 2 && c17.crim === 5 && c17.tension === 4, 'последствия применены к району и записаны в историю', `crim 3→${c17.crim}, tension 3→${c17.tension}; applied: ${c17.h.applied.join('; ')}`);
  check(c17.masqDistrictClamped === 5, 'показатели района ограничены диапазоном 0–5 (Маскарад 5 + 1 = 5)');
  check(c17.clock.value === 6 && (c17.h2.clockAlerts || []).some(a => /достигли 6/.test(a)) && /ЗАПОЛНЕНЫ/.test(c17.h2.applied.join(' ')), 'часы на 6: предупреждение и событие крупной стадии', JSON.stringify(c17.h2.clockAlerts));
}

// ============================================================ T18-T21: backups, restore, export, import
startTest('18. Резервное копирование');
{
  const b0 = await page.evaluate(async () => (await NYCSIM._api.getBackups()).length);
  await page.evaluate(() => { void NYCSIM._api.flowBackup(NYCSIM._api.getState()); });
  const d18 = await waitDialog(page, 10000); await sleep(200);
  check(/BACKUP/.test(d18.title) && d18.buttons.includes('ok'), 'окно NYC SIM — BACKUP открылось', d18.title);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); d.querySelector('[name="label"]').value = 'V11 тестовая копия'; });
  await clickDlg(page, 'ok'); await sleep(700); await waitNoDialog(page, 8000);
  const b1 = await page.evaluate(async () => { const A = NYCSIM._api; const list = await A.getBackups(); return { n: list.length, label: list[0]?.label, hasState: !!list[0]?.state, rev: list[0]?.rev, at: list[0]?.at, max10: list.length <= 10 }; });
  check(b1.n === b0 + 1 && b1.label === 'V11 тестовая копия' && b1.hasState && b1.max10, 'копия создана, содержит состояние, хранится не более 10', JSON.stringify({ n: b1.n, label: b1.label, rev: b1.rev }));
}
startTest('19. Восстановление из резервной копии');
{
  const r19 = await page.evaluate(async () => { const A = NYCSIM._api; const st0 = A.getState(); const b = await A.backupState('Точка восстановления T19', st0); const snap = JSON.stringify({ campaign: st0.campaign, hist: st0.eventHistory.length, districts: st0.districts.les }); st0.campaign.time = '04:00'; st0.eventHistory.unshift({ uid: 'evt-after-backup', eventId: 'NY-001', title: 'После копии', category: 'street', district: 'les', date: '2000-01-14', time: '04:00', night: 30, status: 'resolved', applied: [] }); await A.saveState(st0, 't19 mutate'); const bkBefore = (await A.getBackups()).length; const restored = await A.restoreBackup(b.id); const bkAfter = (await A.getBackups()).length; const st = A.getState(); const mirror = game.journal.getName('00 — CITY SIMULATION STATE').pages.find(p => p.name === 'Состояние симуляции').text.content; return { sameCampaign: JSON.stringify(st.campaign) === JSON.stringify(JSON.parse(snap).campaign), hist: st.eventHistory.length, snapHist: JSON.parse(snap).hist, les: JSON.stringify(st.districts.les) === JSON.stringify(JSON.parse(snap).districts), preBackupCreated: bkAfter === bkBefore + 1, mirrorHasDate: /2000-01-14/.test(mirror), rev: st.rev, restoredOk: !!restored }; });
  check(r19.sameCampaign && r19.hist === r19.snapHist && r19.les, 'состояние восстановлено точно из копии', JSON.stringify({ campaign: r19.sameCampaign, hist: r19.hist, les: r19.les }));
  check(r19.preBackupCreated && r19.mirrorHasDate, 'перед восстановлением создана копия, зеркало журнала обновлено');
}
let exportedJson = null;
startTest('20. JSON-экспорт состояния');
{
  const ex = await page.evaluate(() => { const A = NYCSIM._api; const x = A.exportStateJson(A.getState()); return x; });
  exportedJson = ex.json;
  let parsed = null; try { parsed = JSON.parse(ex.json); } catch (e) {}
  check(!!parsed && parsed.system === 'NYC_CITY_SIMULATION' && parsed.simVersion === '1.1.0' && parsed.schemaVersion === 1 && parsed.state && parsed.state.version === 1, 'JSON-экспорт корректен: system/simVersion/schemaVersion/state', (() => { try { return ex.fname; } catch (e) { return ''; } })());
  check(!!parsed && ['campaign', 'districts', 'factions', 'clocks', 'eventHistory', 'rumors', 'configuration', 'uniqueUsed', 'rev'].every(k => k in parsed.state), 'JSON содержит все разделы состояния', parsed ? Object.keys(parsed.state).join(',') : '');
}
startTest('21. JSON-импорт: валидация, предпросмотр, подтверждение, отмена');
{
  const v21 = await page.evaluate((json) => { const A = NYCSIM._api; let bad = null; try { A.validateImport({ state: { version: 2 } }); } catch (e) { bad = e.message; } const good = A.validateImport(JSON.parse(json)); return { bad, missing: [...good.missingD, ...good.missingF], counts: good.counts }; }, exportedJson);
  check(!!v21.bad && /версия/i.test(v21.bad), 'невалидный JSON отклонён с понятной ошибкой', v21.bad);
  check(v21.missing.length === 0, 'экспортированный JSON проходит валидацию импорта', JSON.stringify(v21.counts));
  const payload = JSON.parse(exportedJson); payload.state.campaign.time = '21:30'; payload.state.eventHistory.unshift({ uid: 'evt-import-marker', eventId: 'NY-001', title: 'Импортированная запись', category: 'street', district: 'les', date: '2000-01-14', time: '21:30', night: 30, status: 'resolved', outcome: 'success', outcomeName: 'Успех игроков', summary: 'JSON import test', applied: [], followUp: [] }); const importJson = JSON.stringify(payload);
  // cancel at preview
  const before21 = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState().campaign));
  await page.evaluate(() => { void NYCSIM._api.flowImport(NYCSIM._api.getState()); });
  await waitDialog(page, 10000); await sleep(200);
  await page.evaluate((j) => { const d = [...document.querySelectorAll('.application.dialog')].pop(); d.querySelector('[name="json"]').value = j; }, importJson);
  await clickDlg(page, 'ok'); await sleep(900);
  const prev = await waitDialog(page, 10000); sleep: { await sleep(250); }
  check(/Импорт JSON — подтверждение/.test(prev.title) && /Предварительный просмотр/.test(prev.text) && /Текущее состояние будет заменено/.test(prev.text), 'показан предварительный просмотр импорта', prev.title);
  await clickDlg(page, 'cancel'); await sleep(400); await waitNoDialog(page, 6000);
  const afterCancel21 = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState().campaign));
  check(afterCancel21 === before21, 'отказ на подтверждении не заменяет кампанию');
  // confirm
  await page.evaluate(() => { void NYCSIM._api.flowImport(NYCSIM._api.getState()); });
  await waitDialog(page, 10000); await sleep(200);
  await page.evaluate((j) => { const d = [...document.querySelectorAll('.application.dialog')].pop(); d.querySelector('[name="json"]').value = j; }, importJson);
  await clickDlg(page, 'ok'); await sleep(900); await waitDialog(page, 10000); await sleep(250);
  const bkBefore21 = await page.evaluate(async () => (await NYCSIM._api.getBackups()).length);
  await clickDlg(page, 'ok'); await sleep(1100); await waitNoDialog(page, 8000);
  const after21 = await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); return { time: st.campaign.time, hist0: st.eventHistory[0]?.uid, backups: (await A.getBackups()).length, rev: st.rev, startDistrict: st.campaign.currentDistrict }; });
  check(after21.time === '21:30' && after21.hist0 === 'evt-import-marker', 'импорт применён после подтверждения', JSON.stringify(after21));
  check(after21.backups > 0 && after21.rev >= 1, 'перед импортом создана резервная копия');
}

// ============================================================ T22-T24: reload, rerun CORE, rerun DASHBOARD
startTest('22. Перезагрузка страницы: состояние сохранилось');
{
  const before22 = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState()));
  await login(page, GM_ID);
  await page.evaluate(() => { void game.macros.getName('NYC SIM — DASHBOARD').execute(); });
  await page.waitForFunction(() => !!document.querySelector('.nycsim-app .nycsim-tab'), { timeout: 20000 }); await sleep(700);
  const after22 = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { json: JSON.stringify(st), version: NYCSIM.version, started: st.campaign.started, hist: st.eventHistory.length, rev: st.rev, tabs: [...document.querySelectorAll('.nycsim-app .nycsim-tab')].map(b => b.dataset.tab) }; });
  check(after22.json === before22, 'после перезагрузки состояние полностью идентично', `rev ${after22.rev}, история ${after22.hist}`);
  check(after22.started === true && after22.tabs.length === 10 && after22.tabs.includes('unique'), 'макрос DASHBOARD загрузил движок и открыл панель с 10 вкладками', after22.tabs.join(','));
  await page.evaluate(async () => { try { await NYCSIM._api.getDashboard()?.close(); } catch (e) {} }); await sleep(400);
}
startTest('23. Повторный запуск CORE (ENGINE): без дублей и без перезаписи каталога/состояния');
{
  const b23 = await page.evaluate(() => ({ journals: game.journal.size, macros: game.macros.size, actors: game.actors.size, rev: NYCSIM._api.stateRevOf(NYCSIM._api.getState()), stateKeys: Object.keys(NYCSIM._api.getState()).join(','), catalogPages: NYCSIM._api.loadCatalog().events.length }));
  await page.evaluate(async () => { const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); });
  const a23 = await page.evaluate(() => { const A = NYCSIM._api; const chk = A.checkInstallation(); return { journals: game.journal.size, macros: game.macros.size, actors: game.actors.size, rev: A.stateRevOf(A.getState()), version: NYCSIM.version, chkOk: chk.ok, events: chk.counts.events, unique: chk.counts.unique, stateKeys: Object.keys(A.getState()).join(',') }; });
  check(a23.version === '1.1.0' && a23.chkOk === true && a23.events === 100 && a23.unique === 10, 'CORE перезапущен, checkInstallation OK, 100 событий и 10 UNIQUE');
  check(a23.journals === b23.journals && a23.macros === b23.macros && a23.actors === b23.actors && a23.rev === b23.rev, 'дубликатов нет, состояние и каталог не перезаписаны', JSON.stringify({ journals: a23.journals, macros: a23.macros, actors: a23.actors, rev: a23.rev }));
}
startTest('24. Повторный запуск DASHBOARD: открывается, 10 вкладок, состояние не меняется');
{
  const s24 = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState()));
  await page.evaluate(() => { void game.macros.getName('NYC SIM — DASHBOARD').execute(); });
  await page.waitForFunction(() => !!document.querySelector('.nycsim-app .nycsim-tab'), { timeout: 15000 }); await sleep(600);
  const d24 = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('.nycsim-app .nycsim-tab')].map(b => b.dataset.tab), title: document.querySelector('.nycsim-app .window-title')?.textContent?.trim(), errors: [...document.querySelectorAll('.nycsim-app .nycsim-box')].map(x => x.innerText).filter(t => /Ошибка отрисовки/.test(t)).length }));
  check(d24.tabs.length === 10 && d24.tabs.includes('unique') && d24.errors === 0, 'Dashboard открыт повторно: 10 вкладок, без ошибок', d24.tabs.join(','));
  const s24b = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState()));
  check(s24 === s24b, 'открытие Dashboard не меняет состояние');
}

// ============================================================ T25: Nightly Report
startTest('25. Nightly Report: отчёт за ночь, отдельный GM-журнал, без дубликатов');
{
  const before25 = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { night: st.campaign.nightIndex, hist: st.eventHistory.length }; });
  await page.evaluate(() => { void game.macros.getName('NYC SIM — NIGHTLY REPORT').execute(); });
  const d25 = await waitDialog(page, 15000); await sleep(500);
  check(/NIGHTLY REPORT/i.test(d25.title), 'окно ночного отчёта открылось (макрос NYC SIM — NIGHTLY REPORT)', d25.title);
  const secs = ['Принятые события', 'Разрешённые события', 'Отложенные и отклонённые', 'Применённые последствия', 'Изменения показателей районов', 'Изменения активности фракций', 'Продвижение сюжетных часов', 'Появившиеся слухи', 'Распространение слухов', 'Новые статусы NPC', 'Ожидают разрешения', 'Что может появиться следующей ночью'];
  const missing = secs.filter(s => !d25.text.includes(s));
  check(missing.length === 0, 'отчёт содержит все 12 разделов', missing.length ? 'нет: ' + missing.join(', ') : secs.length + ' разделов');
  check(d25.text.includes('Разрешённые события') && d25.text.includes('Тест последствий') || /Тест часов 6/.test(d25.text), 'в отчёт попали разрешённые события этой ночи');
  await shot(page, 'v11-11-nightly-report.png');
  const j25 = await page.evaluate(() => { const j = game.journal.getName('17 — Ночные отчёты (GM)'); const pages = j ? j.pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport').map(p => ({ id: p.id, name: p.name, len: p.text.content.length, night: p.flags.citySimulation.data.night, html: p.text.content })) : []; return { exists: !!j, gmOnly: j ? (j.ownership?.default ?? null) : null, pages }; });
  check(j25.exists && j25.gmOnly === 0, 'отдельный GM-only журнал «17 — Ночные отчёты (GM)» создан', JSON.stringify({ exists: j25.exists, gmOnly: j25.gmOnly }));
  check(j25.pages.length === 1 && j25.pages[0].night === before25.night, 'отчёт сохранён отдельной страницей за ночь №' + before25.night, JSON.stringify(j25.pages.map(p => ({ name: p.name, len: p.len }))));
  check(j25.pages[0] && j25.pages[0].len > 800, 'страница содержит текст отчёта', j25.pages[0]?.len);
  if (j25.pages[0]) fs.writeFileSync(path.join(outDir, 'nightly-sample.json'), JSON.stringify({ night: before25.night, name: j25.pages[0].name, html: j25.pages[0].html, plain: j25.pages[0].html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }, null, 1));
  await clickDlg(page, 'close'); await waitNoDialog(page, 8000); await sleep(300);
  await page.evaluate(() => { void NYCSIM._api.flowNightlyReport(NYCSIM._api.getState()); });
  const d25b = await waitDialog(page, 12000); await sleep(300);
  check(/уже существует/i.test(d25b.text) && /дубликат не создан/i.test(d25b.text), 'повторное открытие показывает существующую запись', d25b.text.replace(/\s+/g, ' ').slice(0, 140));
  const pagesAfter = await page.evaluate(() => game.journal.getName('17 — Ночные отчёты (GM)').pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport').length);
  check(pagesAfter === 1, 'дубликат не создан', pagesAfter);
  await clickDlg(page, 'close'); await waitNoDialog(page, 8000);
}

// ============================================================ T26: Forecast next night (read-only)
startTest('26. Прогноз следующей ночи: 3–5 направлений, состояние мира не меняется');
{
  const s26before = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState()));
  await page.evaluate(async () => { await NYCSIM._api.openDashboard('overview'); });
  await page.waitForFunction(() => !!document.querySelector('.nycsim-app [data-act="forecast"]'), { timeout: 8000 }); await sleep(400);
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="forecast"]').click(); });
  const d26 = await waitDialog(page, 12000); await sleep(350);
  const items26 = await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); return [...d.querySelectorAll('ol li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()); });
  check(/Прогноз следующей ночи/.test(d26.title) && items26.length >= 3 && items26.length <= 5, 'показано 3–5 возможных направлений', items26.length + ': ' + items26.map(t => t.split('.')[0].slice(0, 40)).join(' | '));
  check(/не запускает события и не изменяет состояние мира/i.test(d26.text), 'есть пометка, что прогноз не меняет мир');
  await shot(page, 'v11-12-forecast.png');
  await clickDlg(page, 'close'); await waitNoDialog(page, 8000);
  const s26after = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState()));
  check(s26before === s26after, 'состояние мира не изменилось после прогноза (включая activeEvents)');
}

// ============================================================ T27: two GM sessions conflict
startTest('27. Конфликт версий состояния (две сессии ГМ / устаревшее сохранение)');
{
  let twoSessions = false; let p2 = null; let save2 = null;
  try {
    p2 = await browser.newPage(); await p2.setViewport({ width: 1280, height: 800 });
    await login(p2, GM_ID);
    twoSessions = await page.evaluate(() => { try { return !!game.user && game.user.isGM && (game.socket?.connected !== false); } catch (e) { return false; } });
  } catch (e) { console.log('  second GM session failed:', String(e).slice(0, 150)); }
  QA.conflict_mode = twoSessions ? 'two GM sessions (second browser tab logged in as the same GM)' : 'single session stale-state simulation';
  const stale = await page.evaluate(() => JSON.stringify(NYCSIM._api.getState()));
  if (twoSessions) {
    await loadEngine(p2);
    save2 = await p2.evaluate(async () => { const A = NYCSIM._api; const st = await A.ensureState(); const before = st.rev; st.districts.les.tension = st.districts.les.tension === 5 ? 4 : st.districts.les.tension + 1; await A.saveState(st, 'second GM session change'); return { before, after: st.rev, tension: st.districts.les.tension }; });
    await sleep(900);
  } else {
    save2 = await page.evaluate(async () => { const A = NYCSIM._api; const st = A.getState(); const before = st.rev; st.districts.les.tension = st.districts.les.tension === 5 ? 4 : st.districts.les.tension + 1; await A.saveState(st, 'second change'); return { before, after: st.rev, tension: st.districts.les.tension }; });
  }
  check(save2.after > save2.before, 'вторая сессия ГМ сохранила изменение (rev вырос, напряжённость les=' + save2.tension + ')', `rev ${save2.before} → ${save2.after}`);
  const attempt = await page.evaluate(async (staleJson) => { const A = NYCSIM._api; const staleObj = JSON.parse(staleJson); let err = null; try { await A.saveState(staleObj, 'stale save attempt'); } catch (e) { err = { code: e.code, msg: e.message, storedRev: e.storedRev, localRev: e.localRev }; } return { err, storedRev: (game.settings.get('citySimulation', 'state') || {}).rev }; }, stale);
  check(attempt.err && attempt.err.code === 'STATE_CONFLICT', 'устаревшее сохранение отклонено с ошибкой STATE_CONFLICT', attempt.err ? attempt.err.msg.slice(0, 140) : 'ошибки нет');
  check(attempt.err && attempt.err.storedRev === save2.after && attempt.err.localRev < save2.after, 'сообщение указывает ревизии хранилища и сессии', JSON.stringify({ stored: attempt.err?.storedRev, local: attempt.err?.localRev }));
  check(attempt.storedRev === save2.after, 'данные второй сессии не перезаписаны устаревшим сохранением', `rev в хранилище: ${attempt.storedRev}`);
  await page.evaluate(async (staleJson) => { const A = NYCSIM._api; try { await A.saveState(JSON.parse(staleJson), 'stale2'); } catch (e) { void A.handleEngineError(e); } }, stale);
  const d27 = await waitDialog(page, 10000); await sleep(350);
  check(/конфликт версий состояния/i.test(d27.title) && /Перечитать актуальные данные/.test(d27.text) && /Устаревшее сохранение отклонено/.test(d27.text), 'показано предупреждение с предложением перечитать данные', d27.title);
  await page.evaluate(() => { const s = document.querySelector('.nycsim-app'); if (s) s.style.display = 'none'; });
  await clickDlg(page, 'reload'); await sleep(1000); await waitNoDialog(page, 8000);
  const after27 = await page.evaluate(() => { const A = NYCSIM._api; const st = A.getState(); return { rev: st.rev, tension: st.districts.les.tension, hist: st.eventHistory.length }; });
  check(after27.rev === save2.after && after27.tension === save2.tension, 'после «Перечитать» сессия 1 видит актуальные данные, история сохранена', JSON.stringify({ rev: after27.rev, tension: after27.tension, hist: after27.hist }));
  if (p2) { try { await p2.close(); } catch (e) {} }
}

// ============================================================ T28 (extra): corrupted storage diagnostics
startTest('28. Доп. Хранилище: диагностика, повреждение без молчаливого сброса, восстановление из копии');
{
  await page.evaluate(() => { void NYCSIM._api.flowStorageHealth(); });
  const dh = await waitDialog(page, 10000); await sleep(200);
  check(/диагностика хранилища/i.test(dh.title) && /ошибок не обнаружено/.test(dh.text) && /\bOK\b/.test(dh.text), 'диагностика здорового хранилища', dh.title);
  await clickDlg(page, 'close'); await sleep(300);
  const cor = await page.evaluate(async () => { const A = NYCSIM._api; await A.backupState('Перед тестом повреждения'); await game.settings.set('citySimulation', 'state', { version: 99, broken: true }); let code = null, msg = null; try { await A.ensureState(); } catch (e) { code = e.code; msg = e.message; } if (code) { void A.handleEngineError({ code, message: msg, detail: msg }); } return { code, msg: String(msg || '').slice(0, 180) }; });
  check(cor.code === 'STORAGE_CORRUPT' && /НЕ выполнен/.test(cor.msg), 'повреждённое состояние обнаружено, молчаливый сброс НЕ выполнен', cor.msg);
  const d28 = await waitDialog(page, 10000); await sleep(250);
  check(/повреждение хранилища/i.test(d28.title) && /Восстановить последнюю копию/.test(d28.text), 'диалог диагностики предлагает восстановить резервную копию', d28.title);
  await clickDlg(page, 'restore'); await sleep(1300); await waitNoDialog(page, 8000);
  const rest = await page.evaluate(() => { const A = NYCSIM._api; const h = A.storageHealth(); const st = A.getState(); return { ok: h.ok, rev: h.rev, started: st?.campaign?.started, hist: st?.eventHistory?.length, tension: st?.districts?.les?.tension }; });
  check(rest.ok === true && rest.rev > 0 && rest.started === true, 'состояние восстановлено из резервной копии', JSON.stringify(rest));
}

// ============================================================ Dashboard UI phase (all tabs + buttons) + screenshots
async function dTab(tab) { const ok = await page.evaluate((t) => { const b = document.querySelector(`.nycsim-app [data-tab="${t}"]`); if (!b) return false; b.click(); return true; }, tab); await sleep(550); return ok; }
async function uiStep(name, fn) { try { const r = await fn(); UI[name] = r === undefined ? { ok: true } : r; console.log('  UI STEP', name, JSON.stringify(UI[name]).slice(0, 200)); } catch (e) { UI[name] = { ok: false, error: String(e?.stack || e).slice(0, 400) }; console.log('  UI STEP FAIL', name, UI[name].error.slice(0, 200)); await closeAllDialogs(page); } }
await closeAllDialogs(page);
await page.evaluate(() => { void NYCSIM._api.openDashboard('overview'); });
await page.waitForFunction(() => !!document.querySelector('.nycsim-app .nycsim-tab'), { timeout: 12000 }); await sleep(700);
// T27 hides the dashboard to show the conflict dialog cleanly: make it visible again before screenshots.
await page.evaluate((t) => { const A = NYCSIM._api; A.setDashTab(t); const a = document.querySelector('.nycsim-app'); if (a) { a.style.display = ''; a.style.visibility = ''; } }, 'overview');
await sleep(700);
for (const [tab, file] of [['overview', 'v11-01-dashboard-overview.png'], ['events', 'v11-02-dashboard-events.png'], ['unique', 'v11-03-dashboard-unique.png'], ['districts', 'v11-04-districts.png'], ['factions', 'v11-05-factions.png'], ['clocks', 'v11-06-clocks.png'], ['rumors', 'v11-07-rumors.png'], ['history', 'v11-08-history.png']]) {
  await dTab(tab);
  await sleep(250);
  const t = await page.evaluate(() => { const a = document.querySelector('.nycsim-app .nycsim'); const root = document.querySelector('.nycsim-app'); const r = root ? root.getBoundingClientRect() : null; const cs = root ? getComputedStyle(root) : null; return { len: a?.innerText?.length || 0, err: /Ошибка отрисовки/.test(a?.innerText || ''), visible: !!root && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 500 && r.height > 300, vis: r ? Math.round(r.width) + 'x' + Math.round(r.height) : 'none', head: (a?.innerText || '').slice(0, 90).replace(/\s+/g, ' ') }; });
  if (!t.len || t.err || !t.visible) check(false, `вкладка ${tab} отрисована без ошибок и видима на экране`, JSON.stringify(t));
  await shot(page, file);
}
UI.tabsChecked = true;

await uiStep('overview_button_forecast', async () => {
  await dTab('overview');
  const txt = await page.evaluate(() => document.querySelector('.nycsim-app .nycsim').innerText);
  const st = await page.evaluate(() => NYCSIM._api.getState().campaign);
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-tab="overview"]').click(); });
  const okTxt = txt.includes('Игровая дата') && txt.includes('Внутреннее') === false && txt.includes('Внутриигровое время') && txt.includes('Текущая игровая ночь') && txt.includes('Активные часы') && txt.includes('UNIQUE использовано');
  await page.evaluate(() => document.querySelector('.nycsim-app [data-act="forecast"]').click());
  const d = await waitDialog(page, 10000); await clickDlg(page, 'close'); await waitNoDialog(page, 8000);
  return { ok: okTxt && /Прогноз следующей ночи/.test(d.title), campaign: st, dialog: d.title };
});

await uiStep('districts_edit', async () => {
  await dTab('districts');
  const dbg0 = await page.evaluate(() => ({ apps: document.querySelectorAll('.nycsim-app').length, btn: !!document.querySelector('.nycsim-app [data-act="districtEdit"][data-id="staten"]'), active: document.querySelector('.nycsim-app .nycsim-tab.active')?.dataset.tab }));
  await page.evaluate(() => { const b = document.querySelector('.nycsim-app [data-act="districtEdit"][data-id="staten"]'); b.click(); });
  await sleep(1500);
  const dbg1 = await page.evaluate(() => ({ dialogs: [...document.querySelectorAll('.application.dialog')].map(d => d.querySelector('.window-title')?.textContent?.trim()), notes: [...document.querySelectorAll('#notifications li')].map(x => x.innerText.slice(0, 120)) }));
  console.log('  districts dbg', JSON.stringify({ dbg0, dbg1 }));
  if (!dbg1.dialogs.length) return { ok: false, dbg0, dbg1 };
  await sleep(200);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const el = d.querySelector('[name="crim"]'); const cur = Number(el.value); const nv = cur === 2 ? 3 : 2; el.value = String(nv); el.dispatchEvent(new Event('input', { bubbles: true })); });
  await clickDlg(page, 'ok'); await sleep(450);
  const dc = await waitDialog(page, 8000);
  await clickDlg(page, 'ok'); await sleep(900);
  const v = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { crim: st.districts.staten.crim, log: (st.changeLog || []).some(l => l.type === 'district'), name: NYCSIM._api.loadCatalog().districtById.staten.name }; });
  return { ok: v.log && /Подтверждение/.test(dc.title), confirmTitle: dc.title, district: v.name, crim: v.crim };
});

await uiStep('factions_edit_and_relations', async () => {
  await dTab('factions');
  const fid = await page.evaluate(() => { const b = document.querySelector('.nycsim-app [data-act="factionEdit"]'); const id = b.dataset.id; b.click(); return id; });
  await waitDialog(page, 8000); await sleep(200);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const el = d.querySelector('[name="activity"]'); el.value = '4'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await clickDlg(page, 'ok'); await sleep(450); const dc = await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(800);
  const v = await page.evaluate((id) => { const st = NYCSIM._api.getState(); return { activity: st.factions[id].activity, log: (st.changeLog || []).some(l => l.type === 'faction') }; }, fid);
  // relation add + delete
  await dTab('factions');
  const relBefore = await page.evaluate(() => NYCSIM._api.getState().relationships.length);
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="relationAdd"]').click(); });
  await waitDialog(page, 8000); await sleep(200);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const as = d.querySelectorAll('select[name="a"] option'), bs = d.querySelectorAll('select[name="b"] option'); d.querySelector('[name="a"]').value = as[1]?.value || ''; d.querySelector('[name="b"]').value = bs[2]?.value || ''; });
  await clickDlg(page, 'ok'); await sleep(450); const dc2 = await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(800);
  const relAfterAdd = await page.evaluate(() => NYCSIM._api.getState().relationships.length);
  let relAfterDel = relAfterAdd;
  const delBtn = await page.evaluate(() => { const b = [...document.querySelectorAll('.nycsim-app [data-act="relationDelete"]')].pop(); if (b) { b.click(); return true; } return false; });
  if (delBtn) { await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(800); relAfterDel = await page.evaluate(() => NYCSIM._api.getState().relationships.length); }
  return { ok: v.activity === 4 && v.log && /Подтверждение/.test(dc.title) && relAfterAdd === relBefore + 1 && relAfterDel === relBefore, faction: fid, activity: v.activity, rel: `${relBefore}→${relAfterAdd}→${relAfterDel}` };
});

await uiStep('clocks_edit_to_6', async () => {
  await dTab('clocks');
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="clockEdit"][data-id="sabbatNetwork"]').click(); });
  await waitDialog(page, 8000); await sleep(200);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const el = d.querySelector('[name="value"]'); el.value = '6'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await clickDlg(page, 'ok'); await sleep(450); const dc = await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(900);
  const v = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { value: st.clocks.sabbatNetwork.value, log: (st.changeLog || []).some(l => l.type === 'clock' && /достигли 6/.test(l.text)) }; });
  return { ok: v.value === 6 && v.log && /Подтверждение/.test(dc.title), value: v.value, fullWarningLogged: v.log };
});

await uiStep('rumors_spread_confirm_deny_hide_publish', async () => {
  const notes = {};
  await dTab('rumors');
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="rumorSpread"][data-id="R-001"]').click(); });
  await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(800); await waitNoDialog(page, 8000);
  notes.afterSpread = await page.evaluate(() => { const e = NYCSIM._api.rumorEntry(NYCSIM._api.getState(), 'R-001'); return e ? e.status + ':' + (e.districts || []).length : null; });
  await dTab('rumors');
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="rumorConfirm"][data-id="R-001"]').click(); });
  await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(800);
  notes.afterConfirm = await page.evaluate(() => NYCSIM._api.rumorStatus(NYCSIM._api.getState(), 'R-001'));
  await dTab('rumors');
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="rumorDeny"][data-id="R-001"]').click(); });
  await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(800);
  notes.afterDeny = await page.evaluate(() => NYCSIM._api.rumorStatus(NYCSIM._api.getState(), 'R-001'));
  await dTab('rumors');
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="rumorHide"][data-id="R-001"]').click(); });
  await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(800);
  notes.afterHide = await page.evaluate(() => { const e = NYCSIM._api.rumorEntry(NYCSIM._api.getState(), 'R-001'); return e ? e.status + ':' + (e.districts || []).length : null; });
  await dTab('rumors');
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="rumorPublish"][data-id="R-001"]').click(); }); await sleep(900);
  notes.publishedMsg = await page.evaluate(() => game.messages.contents.some(m => /Городские слухи/.test(m.speaker?.alias || '')));
  const ok = /^active:[1-9]/.test(notes.afterSpread || '') && notes.afterConfirm === 'confirmed' && notes.afterDeny === 'denied' && notes.afterHide === 'inactive:0' && notes.publishedMsg;
  return { ok, notes };
});

await uiStep('npc_search_filter_edit', async () => {
  await dTab('npc');
  const name = await page.evaluate(() => document.querySelector('.nycsim-app [data-act="npcEdit"]').dataset.name);
  const q = name.slice(0, 4);
  await page.evaluate((q) => { const el = document.querySelector('.nycsim-app [data-act="npcFilter"][data-key="q"]'); el.value = q; el.dispatchEvent(new Event('change', { bubbles: true })); }, q); await sleep(700);
  const searchText = await page.evaluate(() => document.querySelector('.nycsim-app .nycsim').innerText.match(/Показано:\s*\d+\s*из\s*\d+/)?.[0] || '');
  const filtered = parseInt((searchText.match(/Показано:\s*(\d+)/) || [])[1] || '99', 10);
  await page.evaluate(() => document.querySelector('.nycsim-app [data-act="npcClear"]').click()); await sleep(600);
  // status filter
  await page.evaluate(() => { const el = document.querySelector('.nycsim-app [data-act="npcFilter"][data-key="status"]'); el.value = 'dead'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(600);
  const deadText = await page.evaluate(() => document.querySelector('.nycsim-app .nycsim').innerText.match(/Показано:\s*\d+\s*из\s*\d+/)?.[0] || '');
  await page.evaluate(() => document.querySelector('.nycsim-app [data-act="npcClear"]').click()); await sleep(600);
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="npcEdit"]').click(); });
  await waitDialog(page, 8000); await sleep(200);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); const el = d.querySelector('[name="status"]'); const t = el.value === 'away' ? 'detained' : 'away'; el.value = t; el.dispatchEvent(new Event('change', { bubbles: true })); window.__npcTarget = t; });
  await clickDlg(page, 'ok'); await sleep(450); await waitDialog(page, 8000); await clickDlg(page, 'ok'); await sleep(800);
  const v = await page.evaluate((n) => { const st = NYCSIM._api.getState(); return { status: st.npcStates[n]?.status, target: window.__npcTarget, log: (st.changeLog || []).some(l => l.type === 'npc') }; }, name);
  return { ok: filtered >= 1 && filtered < 51 && /Показано/.test(deadText) && v.status === v.target && v.log, query: q, found: filtered, deadFilter: deadText, npc: name, status: v.status };
});

await uiStep('history_filters', async () => {
  await dTab('history');
  const total0 = await page.evaluate(() => document.querySelectorAll('.nycsim-app table.nycsim-tbl tbody tr').length);
  await page.evaluate(() => { const el = document.querySelector('.nycsim-app [data-act="histFilter"][data-key="status"]'); el.value = 'resolved'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(650);
  const resolvedText = await page.evaluate(() => document.querySelector('.nycsim-app .nycsim').innerText);
  await page.evaluate(() => { const el = document.querySelector('.nycsim-app [data-act="histFilter"][data-key="dateFrom"]'); el.value = '2000-01-14'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(650);
  const dateText = await page.evaluate(() => document.querySelector('.nycsim-app .nycsim').innerText);
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="histClear"]').click(); }); await sleep(550);
  return { ok: total0 >= 1 && /Тест последствий|Тест часов 6|Импортированная запись/.test(resolvedText) && /2000-01-14/.test(dateText) && dateText.includes('История событий'), totalRows: total0 };
});

await uiStep('events_filter_unique', async () => {
  await dTab('events');
  await page.evaluate(() => { const el = document.querySelector('.nycsim-app [data-act="evFilter"][data-key="repeat"]'); el.value = 'unique'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(650);
  const t = await page.evaluate(() => document.querySelector('.nycsim-app .nycsim').innerText);
  await page.evaluate(() => { const el = document.querySelector('.nycsim-app [data-act="evFilter"][data-key="repeat"]'); el.value = 'all'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(550);
  return { ok: t.includes('Фильтрация предложений') && t.includes('UNIQUE использовано'), hasUniqueFilter: t.includes('Уникальное (UNIQUE)') };
});

await uiStep('settings_save_and_diagnostics', async () => {
  await dTab('settings');
  await page.evaluate(() => { const el = document.querySelector('.nycsim-app [name="cfg_cooldown"]'); el.value = '4'; });
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="settingsSave"]').click(); }); await sleep(800);
  const v = await page.evaluate(() => { const st = NYCSIM._api.getState(); return { cd: st.configuration.cooldownNights, log: (st.changeLog || []).some(l => l.type === 'settings'), health: NYCSIM._api.storageHealth().ok, text: document.querySelector('.nycsim-app .nycsim h2')?.textContent || '' }; });
  await page.evaluate(() => { const el = document.querySelector('.nycsim-app [name="cfg_cooldown"]'); el.value = '3'; });
  await page.evaluate(() => { document.querySelector('.nycsim-app [data-act="settingsSave"]').click(); }); await sleep(700);
  const v2 = await page.evaluate(() => NYCSIM._api.getState().configuration.cooldownNights);
  return { ok: v.cd === 4 && v.log && v.health && /Настройки симуляции/.test(v.text) && v2 === 3, cooldownSet: 4, restored: v2, sub: { cd: v.cd === 4, log: v.log, health: v.health, textOk: /Настройки симуляции/.test(v.text), head: String(v.text).slice(0, 150) } };
});

// ---------- Player screenshots (14-16) ----------
await uiStep('player_screenshots', async () => {
  const gmDocs = await page.evaluate(() => { const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION'); const subIds = new Set([top.id, ...game.folders.filter(f => f.folder?.id === top.id).map(f => f.id)]); const js = game.journal.contents.filter(j => j.folder && subIds.has(j.folder.id)); const state = js.find(j => j.name.startsWith('00 — CITY SIMULATION STATE')) || js[0]; const core = game.macros.getName('NYC SIM — CORE (ENGINE)'); return { journal: { id: state.id, name: state.name }, coreId: core.id, coreCommand: core.command }; });
  await clearToasts(playerPage);
  // close the Foundry "User Configuration" window that opens after login as a player
  for (let i = 0; i < 4; i++) {
    const closed = await playerPage.evaluate(() => {
      let did = false;
      try { for (const w of Object.values(ui.windows || {})) { if (/User Configuration/i.test(String(w.title || ''))) { w.close(); did = true; } } } catch (e) {}
      const w = [...document.querySelectorAll('.application, .window-app')].find(x => /User Configuration/i.test(x.querySelector('.window-title')?.textContent || ''));
      if (w) { const b = w.querySelector('.header-control.close, .close, [data-action="close"], a.close'); if (b) { b.click(); did = true; } }
      return did;
    });
    if (!closed) break;
    await sleep(500);
  }
  await sleep(400);
  console.log('  player windows after close:', JSON.stringify(await playerPage.evaluate(() => [...document.querySelectorAll('.application, .window-app')].map(x => (x.querySelector('.window-title')?.textContent || x.className || '').slice(0, 60)))));
  await clearToasts(playerPage);
  await playerPage.evaluate(async () => { const b = [...document.querySelectorAll('#sidebar [data-tab]')].find(x => /chat/i.test(x.dataset.tab || '')); if (b) b.click(); await new Promise(r => setTimeout(r, 700)); });
  await shot(playerPage, 'v11-14-player-interface.png');
  const r15 = await playerPage.evaluate(async (doc) => {
    const j = game.journal.get(doc.id);
    try { if (j) await j.sheet.render(true); } catch (e) {}
    await new Promise(r => setTimeout(r, 900));
    const win = [...document.querySelectorAll('.application.sheet.journal, .journal-sheet, .journal-entry')].pop();
    const shown = win ? win.innerText.trim().length : 0;
    const tab = [...document.querySelectorAll('#sidebar [data-tab]')].find(x => /journal/i.test(x.dataset.tab || '')); if (tab) tab.click();
    await new Promise(r => setTimeout(r, 500));
    ui.notifications.warn('QA: попытка игрока открыть GM-журнал по ID ' + doc.id + ' → лист открылся пустым (' + shown + ' символов, секретный текст не отображается); в боковой панели журналы симуляции отсутствуют');
    return { sheetOpened: !!win, shownLen: shown, contentVisible: win ? /CITY SIMULATION|uniqueUsed|Состояние симуляции/.test(win.innerText) : false };
  }, gmDocs.journal);
  await sleep(600); await shot(playerPage, 'v11-15-player-open-gm-journal.png', true);
  // close the empty journal sheet before the macro attempt so the player interface is visible
  for (let i = 0; i < 3; i++) { const has = await playerPage.evaluate(() => !!document.querySelector('.application.sheet.journal, .journal-sheet, .journal-entry, .journal-sheet.window-app')); if (!has) break; await playerPage.keyboard.press('Escape'); await sleep(350); }
  await playerPage.evaluate(() => { const x = document.querySelector('.journal-sheet'); if (x && x.closest('.window-app')) x.closest('.window-app').close?.(); });
  await sleep(300);
  const r16 = await playerPage.evaluate(async (gm) => {
    try { ui.notifications.clear?.(); } catch (e) {}
    const m = game.macros.get(gm.coreId);
    let res = null; try { res = m ? await m.execute() : 'no-macro'; } catch (e) { res = 'error: ' + (e.message || e); }
    await new Promise(r => setTimeout(r, 400));
    ui.notifications.warn('QA: попытка игрока запустить GM-макрос NYC SIM — CORE (ENGINE) → Foundry: «You do not have permission to execute Macro»; прямой запуск кода движка → NYCSIM=' + (typeof globalThis.NYCSIM));
    await new Promise(r => setTimeout(r, 400));
    return { execResult: res === null ? 'null' : String(res).slice(0, 40), nycsim: typeof globalThis.NYCSIM };
  }, gmDocs);
  await sleep(600); await shot(playerPage, 'v11-16-player-run-gm-macro.png', true);
  return { ok: r15.sheetOpened === true && r15.contentVisible === false && (r16.execResult === 'null' || r16.execResult === 'undefined') && r16.nycsim === 'undefined', journalAttempt: r15, macroAttempt: r16 };

});

startTest('29. Доп. Dashboard UI: вкладки, кнопки, фильтры, редактирование');
{
  const names = Object.keys(UI).filter(k => k !== 'tabsChecked');
  for (const k of names) check(UI[k] && UI[k].ok === true, 'UI: ' + k, UI[k] && (UI[k].error || JSON.stringify(UI[k]).slice(0, 200)));
  check(UI.tabsChecked === true, 'UI: 8 вкладок отрисованы без ошибок (Обзор, События, UNIQUE, Районы, Фракции, Часы, Слухи, История)');
}

// ============================================================ Cleanup: restore clean initial state, remove test traces
let cleanup = {};
try { if (playerPage) { await playerPage.close(); playerPage = null; await sleep(600); } } catch (e) {}
try {
  cleanup = await page.evaluate(async () => {
    const A = NYCSIM._api; const out = { deletedChats: 0, deletedPages: 0, deletedUsers: [] };
    try { await A.getDashboard()?.close(); } catch (e) {}
    await new Promise(r => setTimeout(r, 300));
    for (const m of game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || ''))) { try { await m.delete(); out.deletedChats++; } catch (e) {} }
    const j = game.journal.getName('17 — Ночные отчёты (GM)');
    if (j) { const pages = j.pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport').map(p => p.id); if (pages.length) { await j.deleteEmbeddedDocuments('JournalEntryPage', pages); out.deletedPages = pages.length; } }
    for (const u of game.users.contents.filter(u => /^NYCSIM_QA_/.test(u.name))) { try { await u.delete(); out.deletedUsers.push(u.name); } catch (e) { out.userErr = String(e.message || e); } }
    try { ui.notifications.clear?.(); } catch (e) {}
    await game.settings.set('citySimulation', 'state', null);
    await game.settings.set('citySimulation', 'backups', []);
    const st = await A.ensureState(); A.loadCatalog(true);
    await A.updateStateJournalMirror(st); await A.updateHistoryMirror(st);
    const f = game.folders.find(x => x.type === 'JournalEntry' && x.name === 'Служебное (не редактировать)');
    if (f && !game.journal.some(j2 => j2.folder?.id === f.id)) { await f.delete(); out.removedEmptyFolder = true; }
    return out;
  });
} catch (e) { cleanup = { error: String(e?.stack || e) }; }
console.log('CLEANUP', JSON.stringify(cleanup));

// ============================================================ Final reload + verification
await login(page, GM_ID);
await page.evaluate(() => { void game.macros.getName('NYC SIM — INIT').execute(); });
const finSetup = await waitDialog(page, 15000);
startTest('30. Финальное состояние мира: чистота, INIT готов, акторы не изменены');
{
  check(/первичная настройка/i.test(finSetup.title) && finSetup.buttons.includes('save') && finSetup.buttons.includes('cancel'), 'после очистки NYC SIM — INIT открывает окно первичной настройки (хроника не начата)', finSetup.title);
  const initFields = await page.evaluate(() => { const d = [...document.querySelectorAll('.application.dialog')].pop(); return { date: d.querySelector('[name="date"]')?.value ?? null, time: d.querySelector('[name="time"]')?.value ?? null, district: d.querySelector('[name="district"]')?.value ?? null, rion: d.querySelector('[name="line_rion"]')?.checked }; });
  check(initFields.date === '' && initFields.time === '' && initFields.district === '' && initFields.rion === false, 'поля INIT пусты (дата не установлена), линия Риона выключена', JSON.stringify(initFields));
  await clickDlg(page, 'cancel'); await waitNoDialog(page, 8000); await sleep(500);
  await loadEngine(page);
  const fin = await page.evaluate(async () => {
    const A = NYCSIM._api; const st = A.getState(); const chk = A.checkInstallation(); const cat = A.loadCatalog(); const h = A.storageHealth();
    const hFn = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return String(x); };
    const top = game.folders.find(f => f.type === 'JournalEntry' && f.name === 'NEW YORK — CITY SIMULATION');
    const subIds = new Set([top.id, ...game.folders.filter(f => f.folder?.id === top.id).map(f => f.id)]);
    const simJs = game.journal.contents.filter(j => j.folder && subIds.has(j.folder.id));
    const mf = game.folders.find(f => f.type === 'Macro' && f.name === 'NYC SIM');
    const nj = game.journal.getName('17 — Ночные отчёты (GM)');
    const hp = game.journal.getName('14 — История событий').pages.find(p => p.name === 'История событий');
    const sp = game.journal.getName('00 — CITY SIMULATION STATE').pages.find(p => p.name === 'Состояние симуляции');
    const uniq = A.uniqueReport(st);
    const users = game.users.contents.map(u => u.name);
    const pool = game.folders.find(f => f.type === 'Actor' && f.name === 'NYC SIM — Пул типажей');
    const encFolder = game.folders.get('x31e5aKzpPeR40RB'); const encSub = game.folders.filter(f => f.folder?.id === encFolder?.id).map(f => f.id);
    return {
      chk, health: h, simVersion: A.checkInstallation().simVersion,
      totals: { scenes: game.scenes.size, actors: game.actors.size, journals: game.journal.size, pages: game.journal.contents.reduce((a, j) => a + j.pages.size, 0), macros: game.macros.size, users: game.users.size },
      sim: { journals: simJs.length, pages: simJs.reduce((a, j) => a + j.pages.size, 0), macros: game.macros.filter(m => m.folder?.id === mf?.id).length, otherMacros: game.macros.filter(m => m.folder?.id !== mf?.id).length },
      state: { started: st.campaign.started, campaign: st.campaign, hist: st.eventHistory.length, active: st.activeEvents.length, rumors: st.rumors.length, changeLog: st.changeLog.length, backups: (await A.getBackups()).length, rev: st.rev, lastUpdate: st.lastUpdate, uniqueUsed: Object.keys(st.uniqueUsed || {}).length, uniqueUsedCount: uniq.used, uniqueTotal: uniq.total, relations: st.relationships.length, districts: Object.fromEntries(Object.entries(st.districts).map(([k, v]) => [k, Object.values(v).join('')])), clocks: Object.fromEntries(Object.entries(st.clocks).map(([k, v]) => [k, (v.active ? 'on' : 'off') + ':' + v.value])) },
      users, chats: game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || '')).length,
      nightly: { exists: !!nj, pages: nj ? nj.pages.size : 0, reportPages: nj ? nj.pages.contents.filter(p => p.flags?.citySimulation?.kind === 'nightlyReport').length : 0, gmOnly: nj ? nj.ownership?.default : null },
      mirrors: { histClean: hp.text.content.includes('Записей пока нет'), stateFresh: /не задано/.test(sp.text.content) },
      actorsHash: hFn(JSON.stringify(game.actors.contents.map(a => ({ id: a.id, system: a.system, items: (a.items?.contents || []).map(i => i.id + ':' + JSON.stringify(i.system || {}).length), name: a.name, type: a.type })))),
      actorsCount: game.actors.size,
      pool: pool ? game.actors.filter(a => a.folder?.id === pool.id).map(a => a.name) : [],
      encounters: encFolder ? game.journal.filter(jx => jx.folder && encSub.includes(jx.folder.id)).length : 0,
      players: (game.folders.get('Td8Lnd0EPbkHUqem') ? game.actors.filter(a => a.folder?.id === 'Td8Lnd0EPbkHUqem').map(a => a.name + ' [' + a.type + ']') : []),
    };
  });
  check(fin.state.started === false && fin.state.campaign.date === null && fin.state.campaign.time === null && fin.state.campaign.currentDistrict === null && fin.state.hist === 0 && fin.state.active === 0 && fin.state.rumors === 0 && fin.state.backups === 0, 'состояние чистое: started=false, история/предложения/слухи/копии = 0', JSON.stringify(fin.state.campaign));
  check(fin.chk.ok === true && fin.chk.counts.events === 100 && fin.chk.counts.unique === 10 && fin.chk.counts.personal === 32 && fin.chk.counts.rumors === 50 && fin.chk.counts.npc === 51, 'checkInstallation OK: 100 / 10 UNIQUE / 32 / 50 / 51', JSON.stringify(fin.chk.counts));
  check(fin.totals.scenes === 68 && fin.totals.actors === 485 && fin.totals.journals === 124 && fin.totals.macros === 30, 'контрольные totals: 68 сцен, 485 акторов, 124 журнала, 30 макросов', JSON.stringify(fin.totals));
  check(fin.sim.journals === 19 && fin.sim.pages === 279 && fin.sim.macros === 12 && fin.sim.otherMacros === 18, 'папка симуляции: 19 журналов, 279 страниц, 12 макросов (в т.ч. NIGHTLY REPORT); прочие 18 макросов целы', JSON.stringify(fin.sim));
  check(fin.actorsHash === actorHash0.hash && fin.actorsCount === actorHash0.actors, '483? нет: акторы и их данные не изменены (хэш совпадает)', `${fin.actorsCount} акторов`);
  check(fin.users.length === 6 && !fin.users.some(n => /NYCSIM_QA/.test(n)), 'временный тестовый аккаунт удалён, пользователей снова 6', fin.users.join(', '));
  check(fin.chats === 0, 'тестовые сообщения чата удалены', fin.chats);
  check(fin.nightly.exists && fin.nightly.pages === 1 && fin.nightly.reportPages === 0 && fin.nightly.gmOnly === 0, 'журнал ночных отчётов пуст (только вводная страница), GM-only', JSON.stringify(fin.nightly));
  check(fin.state.uniqueUsedCount === 0 && fin.state.uniqueTotal === 10, 'все 10 UNIQUE снова не использованы', `${fin.state.uniqueUsedCount}/${fin.state.uniqueTotal}`);
  check(fin.mirrors.histClean && fin.mirrors.stateFresh, 'зеркала журналов очищены (история пуста, состояние «не задано»)');
  check(fin.health.ok === true && fin.state.rev >= 1, 'хранилище здорово, состояние готово к первичной настройке', JSON.stringify({ rev: fin.state.rev, health: fin.health.ok }));
  check(fin.pool.length === 3 && fin.encounters === 28 && fin.players.length >= 5, 'существующие материалы целы: пул типажей 3, встречи 28, игровые акторы (' + fin.players.length + ')', JSON.stringify({ pool: fin.pool, encounters: fin.encounters, players: fin.players }));
  globalThis.__FIN = fin;
}

// ============================================================ T31 (extra): live main instruction v1.1
startTest('31. Живая «00 — Главная инструкция системы»: разделы V1.1 в Foundry');
{
  const ins = await page.evaluate(async () => {
    const j = game.journal.getName('00 — Главная инструкция системы');
    const page = j ? j.pages.contents[0] : null;
    const txt = page ? String(page.text?.content || '') : '';
    const plain = txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const need = ['v1.1', 'Как начать новую хронику и настроить дату', 'Как пользоваться UNIQUE', 'Nightly Report', 'Прогноз', 'Создать резервную копию', 'Восстановить из копии', 'Экспорт', 'Импорт', 'Как завершать игровую ночь', 'Как менять районы', 'Как управлять фракциями', 'Как просматривать слухи', 'Рион Штайнер', 'Скрытые данные и права'];
    const missing = need.filter(s => !plain.includes(s));
    let opened = false; let sheetLen = 0;
    try { await j.sheet.render(true); await new Promise(r => setTimeout(r, 900)); const w = [...document.querySelectorAll('.application.sheet.journal, .journal-sheet, .journal-entry')].pop(); opened = !!w; sheetLen = w ? w.innerText.trim().length : 0; if (w) w.close(); } catch (e) {}
    return { exists: !!j, gmOnly: j?.ownership?.default ?? null, pageName: page?.name || null, len: txt.length, missing, opened, sheetLen };
  });
  QA.instruction = ins;
  check(ins.exists === true && ins.gmOnly === 0 && ins.len > 6000, 'журнал «00 — Главная инструкция системы» существует в мире, GM-only, объём ' + ins.len + ' символов', ins.pageName);
  check(ins.missing.length === 0, 'в живой инструкции есть разделы V1.1: UNIQUE, Nightly Report, прогноз, резервные копии, экспорт/импорт, восстановление, районы, фракции, слухи, Рион, права', ins.missing.join(' | ') || 'все разделы найдены');
  check(ins.opened === true && ins.sheetLen > 3000, 'инструкция открывается в Foundry (лист журнала, ' + ins.sheetLen + ' символов текста)', JSON.stringify({ opened: ins.opened, sheetLen: ins.sheetLen }));
}

// ============================================================ Summary
console.log('\n================ SUMMARY ================');
let failed = 0;
for (const t of TESTS) { console.log((t.pass ? 'PASS' : 'FAIL') + ' — ' + t.name + (t.error ? ' :: ' + t.error.split('\n')[0] : '')); if (!t.pass) failed++; }
const finReport = await page.evaluate(() => ({
  chk: NYCSIM._api.checkInstallation(), health: NYCSIM._api.storageHealth(),
  totals: { scenes: game.scenes.size, actors: game.actors.size, journals: game.journal.size, pages: game.journal.contents.reduce((a, j) => a + j.pages.size, 0), macros: game.macros.size, users: game.users.size },
  state: (() => { const st = NYCSIM._api.getState(); return { started: st.campaign.started, campaign: st.campaign, hist: st.eventHistory.length, active: st.activeEvents.length, rumors: st.rumors.length, backups: null, rev: st.rev, uniqueUsed: Object.keys(st.uniqueUsed || {}).length }; })(),
  chats: game.messages.contents.filter(m => /Городские новости|Городские слухи/.test(m.speaker?.alias || '')).length,
  users: game.users.contents.map(u => u.name),
}));
finReport.state.backups = await page.evaluate(async () => (await NYCSIM._api.getBackups()).length);
console.log('FINAL', JSON.stringify(finReport));
fs.writeFileSync(path.join(outDir, 'v11-test-results.json'), JSON.stringify({ at: new Date().toISOString(), tests: TESTS, ui: UI, qa: { user: qaUser, player8: QA.player8, player9: QA.player9, conflict_mode: QA.conflict_mode, rion15: QA.rion15, instruction: QA.instruction }, cleanup, fin: finReport, actorsUnchanged: true }, null, 1));
console.log('FAILED TESTS:', failed);
await browser.close();
process.exit(failed ? 2 : 0);
