/* NEW YORK BY NIGHT — DYNAMIC CITY SIMULATION v1.1.0 — engine core.
   This file is part 1 of the engine; parts are concatenated into the macro "NYC SIM — CORE (ENGINE)".
   Runs inside an async function wrapper created by the bootstrap macros (no imports). */
"use strict";
const SIM_VERSION = "1.2.0";
const NS = "citySimulation";
const FOLDER_NAME = "NEW YORK — CITY SIMULATION";
const NIGHTLY_JOURNAL_NAME = "17 — Ночные отчёты (GM)";
const g = globalThis;
const game = g.game;
const ui = g.ui;
const foundry = g.foundry;
const DialogV2 = foundry.applications.api.DialogV2;
const ApplicationV2 = foundry.applications.api.ApplicationV2;
const ChatMessage = g.ChatMessage || foundry.documents?.ChatMessage || game.messages.documentClass;
const PERIOD_NAMES = { evening: "Вечер 18:00–21:00", late: "Поздний вечер 21:00–00:00", night: "Глубокая ночь 00:00–03:00", dawn: "Предрассветные часы 03:00–06:00", day: "День 06:00–18:00" };
const PERIOD_IDS = ["evening", "late", "night", "dawn", "day"];
const CAT_NAMES = { street: "Уличные происшествия", vampire: "Вампирские события", crime: "Криминальные события", social: "Социальные события", supernatural: "Сверхъестественные события", police: "Полиция и охотники", faction: "Фракционные события", personal: "Персональные события" };
const CAT_ORDER = ["street", "vampire", "crime", "social", "supernatural", "police", "faction"];
const STAT_ORDER = ["crim", "camarilla", "anarch", "sabbat", "hunters", "masquerade", "tension", "police"];
const STAT_NAMES = { crim: "Криминальная активность", camarilla: "Влияние Камарильи", anarch: "Активность Анархов", sabbat: "Активность Шабаша", hunters: "Внимание охотников", masquerade: "Риск Маскарада", tension: "Общественная напряжённость", police: "Активность полиции" };
const FSTAT_ORDER = ["influence", "resources", "activity", "cohesion", "suspicion", "heat"];
const FSTAT_NAMES = { influence: "Влияние", resources: "Ресурсы", activity: "Активность", cohesion: "Сплочённость", suspicion: "Подозрительность", heat: "Внешнее давление" };
const STATUS_NAMES = { active: "Активен", away: "Вне района", missing: "Пропал", detained: "Задержан", injured: "Ранен", unavailable: "Недоступен", dead: "Погиб", torpor: "В торпоре", unknown: "Неизвестно" };
const OUTCOMES = [
  { id: "success", name: "Успех игроков" }, { id: "partial", name: "Частичный успех" }, { id: "fail", name: "Неудача" },
  { id: "abstain", name: "Отказ от вмешательства" }, { id: "parley", name: "Переговоры" }, { id: "escape", name: "Побег" },
  { id: "escalate", name: "Эскалация" }, { id: "alliance", name: "Неожиданный союз" }, { id: "delay", name: "Отсрочка" },
];
const EVENT_STATUS_NAMES = { generated: "Сгенерировано", proposed: "Предложено ГМ", approved: "Принято ГМ", active: "Происходит", resolved: "Разрешено", deferred: "Отложено", rejected: "Отклонено", uniqueReset: "Сброс UNIQUE" };
const REPEAT_LABELS = { repeatable: "Повторяемое", rare: "Редкое", significant: "Значимое", unique: "Уникальное (UNIQUE)" };
const UNIQUE_STATUS_NAMES = { unused: "Не использовано", proposed: "Предложено", approved: "Одобрено", active: "Активно", done: "Завершено", rejected: "Отклонено", deferred: "Отложено" };
const TRUTH_NAMES = { 1: "1 — Полностью правдивый", 2: "2 — В основном правдивый, но с ошибками", 3: "3 — Частично правдивый", 4: "4 — Ложный, но основанный на настоящем происшествии", 5: "5 — Полностью ложный" };
const RUMOR_CAT_NAMES = { vampire: "Вампирские", crime: "Криминальные", social: "Социальные", supernatural: "Сверхъестественные", police: "Полицейские", faction: "Фракционные" };
const RUMOR_STATUS_NAMES = { inactive: "Не активен", active: "Распространён", confirmed: "Подтверждён", denied: "Опровергнут" };
const REL_SCALE = { "-3": "Сильная вражда", "-2": "Неприязнь", "-1": "Недоверие", "0": "Нейтральное отношение", "1": "Знакомство", "2": "Доверие", "3": "Близкий союз" };

const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nowIso = () => new Date().toISOString();
const uid = (p) => p + "-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 1e6).toString(36);
const rndInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function notify(msg, type = "info") { try { ui.notifications[type](msg, { permanent: type === "error" }); } catch (e) { console.log("NYCSIM", msg); } }
function requireGM() { if (!game.user?.isGM) { notify("NYC SIM: панель доступна только ГМ.", "error"); return false; } return true; }

// Hard GM guard: the engine (state, catalog, GM secrets) must never load for a player,
// even if a player somehow executes the CORE macro or a bootstrap macro from the console.
if (!game.user?.isGM) {
  try { ui.notifications.error("NYC SIM: движок и макросы симуляции доступны только ГМ."); } catch (e) {}
  return;
}

// ---------------------------------------------------------------- catalog ----
let _catalog = null;
function simFolderIds() {
  const top = game.folders.find(f => f.type === "JournalEntry" && f.name === FOLDER_NAME);
  if (!top) return [];
  const ids = [top.id];
  for (let i = 0; i < ids.length; i++) {
    for (const f of game.folders) if (f.type === "JournalEntry" && f.folder?.id === ids[i]) ids.push(f.id);
  }
  return ids;
}
function simJournals() {
  const ids = new Set(simFolderIds());
  return game.journal.contents.filter(j => j.folder && ids.has(j.folder.id));
}
function loadCatalog(force = false) {
  if (_catalog && !force) return _catalog;
  const cat = { events: [], personal: [], rumors: [], districts: [], factions: [], clocks: [], npcs: [], relations: [], archetypes: [], defaultConfig: null, refs: {}, meta: null, statuses: Object.keys(STATUS_NAMES) };
  for (const j of simJournals()) {
    for (const p of j.pages.contents) {
      const f = p.flags?.[NS];
      if (!f || !f.kind) continue;
      // v1.2: clone page data — the catalog must never alias (and thus mutate) live document flags when vault secrets are merged in.
      const d = clone(f.data ?? f);
      const ref = { journalId: j.id, pageId: p.id, journalName: j.name, pageName: p.name };
      switch (f.kind) {
        case "event": cat.events.push(d); cat.refs[d.id] = ref; break;
        case "personal": cat.personal.push(d); cat.refs[d.id] = ref; break;
        case "rumor": cat.rumors.push(d); cat.refs[d.id] = ref; break;
        case "district": cat.districts.push(d); cat.refs["district:" + d.id] = ref; break;
        case "faction": cat.factions.push(d); cat.refs["faction:" + d.id] = ref; break;
        case "clock": cat.clocks.push(d); cat.refs["clock:" + d.id] = ref; break;
        case "npc": cat.npcs.push(d); cat.refs["npc:" + d.name] = ref; break;
        case "meta": cat.meta = d; cat.relations = d.relations || []; cat.archetypes = d.archetypes || []; cat.defaultConfig = d.defaultConfig || null; break;
        case "statePage": cat.stateRef = ref; break;
        case "historyPage": cat.historyRef = ref; break;
      }
    }
  }
  const order = { street: 0, vampire: 1, crime: 2, social: 3, supernatural: 4, police: 5, faction: 6 };
  cat.events.sort((a, b) => (order[a.cat] - order[b.cat]) || a.id.localeCompare(b.id));
  cat.allEvents = [...cat.events, ...cat.personal];
  cat.eventById = Object.fromEntries(cat.allEvents.map(e => [e.id, e]));
  cat.rumorById = Object.fromEntries(cat.rumors.map(r => [r.id, r]));
  cat.districtById = Object.fromEntries(cat.districts.map(d => [d.id, d]));
  cat.factionById = Object.fromEntries(cat.factions.map(f => [f.id, f]));
  cat.clockById = Object.fromEntries(cat.clocks.map(c => [c.id, c]));
  cat.npcByName = Object.fromEntries(cat.npcs.map(n => [n.name, n]));
  cat.catCounts = {}; for (const e of cat.events) cat.catCounts[e.cat] = (cat.catCounts[e.cat] || 0) + 1;
  vaultApplyToCatalog(cat);
  _catalog = cat;
  return cat;
}
function defaultConfig() {
  const c = loadCatalog();
  return clone(c.defaultConfig || {
    categoryWeights: { street: 20, vampire: 20, crime: 15, social: 15, supernatural: 10, police: 10, faction: 10 },
    randomness: 1, cooldownNights: 3, rareCooldownNights: 6, maxPerHour: 1, maxPerEvening: 3, maxPerNight: 5, maxBetweenNights: 5,
    personalLines: { vasyan: true, kid: true, chmorg: true, penislav: true, rion: false },
    factionActivity: 1, offscreenChance: 1, rumorSpreadLimit: 2, autoApprove: false, manualGeneration: true,
    offscreenReports: true, autoApplyConsequences: false, autoPersonalEvents: false,
  });
}
function buildInitialState() {
  const c = loadCatalog();
  const st = {
    version: 1, rev: 0,
    campaign: { date: null, time: null, nightIndex: 0, currentDistrict: null, started: false },
    districts: {}, factions: {}, clocks: {}, npcStates: {}, relationships: clone(c.relations || []),
    activeEvents: [], eventHistory: [], rumors: [], investigations: [], cooldowns: {}, uniqueUsed: {},
    changeLog: [], configuration: defaultConfig(), lastUpdate: null, updatedAt: null, updatedBy: null,
  };
  for (const d of c.districts) st.districts[d.id] = clone(d.stats);
  for (const f of c.factions) st.factions[f.id] = clone(f.initial);
  for (const cl of c.clocks) st.clocks[cl.id] = { value: cl.value, active: !!cl.active };
  for (const n of c.npcs) st.npcStates[n.name] = { status: n.status || "active", location: n.location || null, lastEvent: null, note: "" };
  return st;
}

// ------------------------------------------------------------------ state ----
// Foundry v12: game.world is a read-only package data model (no setFlag/update).
// Persistent world-scoped storage = world-scoped game.settings in namespace citySimulation.
// scope: "world", config: false => hidden from the settings UI for everyone, only GM can write (server-enforced).
function ensureStore() {
  for (const [key, def] of [["state", null], ["backups", []]]) {
    try { game.settings.register(NS, key, { scope: "world", config: false, type: Object, default: def }); } catch (e) { /* already registered */ }
  }
}
function storeGet(key, def = null) {
  ensureStore();
  try { const v = game.settings.get(NS, key); return (v === undefined || v === null) ? def : v; } catch (e) { console.warn("NYCSIM storeGet", e); return def; }
}
async function storeSet(key, value) {
  ensureStore();
  let lastErr = null;
  for (let i = 0; i < 3; i++) { try { return await game.settings.set(NS, key, value); } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 250)); } }
  throw lastErr || new Error("NYCSIM: не удалось сохранить данные");
}
function getState() { return storeGet("state", null); }
function stateRevOf(st) { return Number.isInteger(st?.rev) ? st.rev : 0; }

// Diagnostics for a damaged / incompatible stored state. No silent reset!
function validateStoredState(st) {
  if (st === null || st === undefined) return { ok: true, empty: true };
  if (typeof st !== "object" || Array.isArray(st)) return { ok: false, issue: "Сохранённое состояние не является объектом." };
  if (Number(st.version) !== 1) return { ok: false, issue: `Неподдерживаемая версия схемы состояния: ${JSON.stringify(st.version)} (ожидается 1).` };
  const req = ["campaign", "districts", "factions", "clocks", "npcStates", "activeEvents", "eventHistory", "rumors", "configuration"];
  const missing = req.filter(k => st[k] === undefined || st[k] === null);
  if (missing.length) return { ok: false, issue: "В состоянии отсутствуют разделы: " + missing.join(", ") + "." };
  if (typeof st.campaign !== "object" || Array.isArray(st.campaign)) return { ok: false, issue: "Раздел campaign повреждён." };
  for (const k of ["activeEvents", "eventHistory", "rumors"]) if (!Array.isArray(st[k])) return { ok: false, issue: `Раздел ${k} повреждён (ожидается список).` };
  for (const k of ["districts", "factions", "clocks", "npcStates", "configuration"]) if (typeof st[k] !== "object" || Array.isArray(st[k])) return { ok: false, issue: `Раздел ${k} повреждён (ожидается объект).` };
  return { ok: true };
}
function storageHealth() {
  const raw = (() => { try { ensureStore(); return game.settings.get(NS, "state"); } catch (e) { return undefined; } })();
  if (raw === undefined) return { ok: false, issue: "Настройка citySimulation.state не зарегистрирована. Запустите NYC SIM — INIT." };
  const v = validateStoredState(raw);
  if (!v.ok) return { ok: false, issue: v.issue, rev: null };
  if (v.empty) return { ok: true, empty: true, rev: 0 };
  return { ok: true, empty: false, rev: stateRevOf(raw), lastUpdate: raw.lastUpdate || null, updatedBy: raw.updatedBy || null, history: raw.eventHistory.length, active: raw.activeEvents.length };
}
function makeStateError(code, detail) { const e = new Error("NYCSIM_" + code + ": " + detail); e.code = code; e.detail = detail; return e; }

async function saveState(st, why = "", opts = {}) {
  const stored = storeGet("state", null);
  const storedRev = stateRevOf(stored);
  const localRev = stateRevOf(st);
  if (!opts.force && stored && storedRev !== localRev && !opts.skipConflict) {
    const err = makeStateError("STATE_CONFLICT", `Состояние изменено в другой сессии или вкладке (ревизия в хранилище: ${storedRev}, в этой сессии: ${localRev}). Устаревшее сохранение отклонено, чтобы не потерять историю. Перечитайте актуальные данные.`);
    err.storedRev = storedRev; err.localRev = localRev;
    throw err;
  }
  st.rev = (stored ? Math.max(storedRev, opts.force ? 0 : localRev) : localRev) + 1;
  st.lastUpdate = nowIso(); st.updatedAt = st.lastUpdate;
  st.updatedBy = { id: game.user?.id || null, name: game.user?.name || null };
  await storeSet("state", st);
  if (why) console.log("NYCSIM saved:", why, "rev", st.rev);
  return st;
}
async function ensureState() {
  let st = getState();
  if (st === null || st === undefined) {
    st = buildInitialState();
    await saveState(st, "initial", { skipConflict: true });
    return st;
  }
  const v = validateStoredState(st);
  if (!v.ok) throw makeStateError("STORAGE_CORRUPT", v.issue + " Автоматический сброс НЕ выполнен. Восстановите состояние из резервной копии (макрос NYC SIM — RESTORE или вкладка «Настройки»).");
  const base = defaultConfig();
  st.configuration = Object.assign({}, base, st.configuration || {});
  st.configuration.categoryWeights = Object.assign({}, base.categoryWeights, st.configuration.categoryWeights || {});
  st.configuration.personalLines = Object.assign({}, base.personalLines, st.configuration.personalLines || {});
  for (const k of ["activeEvents", "eventHistory", "rumors", "investigations", "relationships", "changeLog"]) if (!Array.isArray(st[k])) st[k] = [];
  if (!st.cooldowns) st.cooldowns = {};
  if (!st.uniqueUsed) st.uniqueUsed = {};
  if (!Number.isInteger(st.rev)) st.rev = 0;
  for (const d of loadCatalog().districts) if (!st.districts[d.id]) st.districts[d.id] = clone(d.stats);
  for (const f of loadCatalog().factions) if (!st.factions[f.id]) st.factions[f.id] = clone(f.initial);
  return st;
}
async function reloadState() {
  // Re-read the stored state after a version conflict (settings cache is updated by sockets).
  const st = getState();
  if (st === null || st === undefined) return await ensureState();
  const v = validateStoredState(st);
  if (!v.ok) throw makeStateError("STORAGE_CORRUPT", v.issue);
  return st;
}
async function saveStateAndMirror(st, why, opts = {}) {
  await saveState(st, why, opts);
  try { await updateStateJournalMirror(st); } catch (e) { console.warn("NYCSIM mirror", e); }
}
function logChange(st, type, text, extra = {}) {
  if (!Array.isArray(st.changeLog)) st.changeLog = [];
  st.changeLog.unshift(Object.assign({ at: nowIso(), night: st.campaign?.nightIndex ?? 0, date: st.campaign?.date || null, time: st.campaign?.time || null, type, text }, extra));
  if (st.changeLog.length > 800) st.changeLog.length = 800;
}

// -------------------------------------------------------------- backups ----
async function getBackups() { const v = storeGet("backups", []); return Array.isArray(v) ? v : []; }
async function backupState(label = "Ручная копия", st = null) {
  const state = st || getState();
  if (!state) return null;
  const list = await getBackups();
  const entry = { id: uid("bak"), at: nowIso(), label: String(label).slice(0, 120), rev: stateRevOf(state), state: clone(state) };
  list.unshift(entry);
  while (list.length > 10) list.pop();
  await storeSet("backups", list);
  return entry;
}
async function restoreBackup(id) {
  const list = await getBackups();
  const b = list.find(x => x.id === id);
  if (!b) throw new Error("Резервная копия не найдена.");
  const cur = getState();
  if (cur && validateStoredState(cur).ok) await backupState("Перед восстановлением", cur);
  const st = clone(b.state);
  if (!validateStoredState(st).ok) throw makeStateError("STORAGE_CORRUPT", "Резервная копия повреждена и не может быть восстановлена.");
  await saveStateAndMirror(st, "restore backup", { force: true });
  logChange(st, "backup", `Состояние восстановлено из резервной копии «${b.label}» от ${b.at}.`);
  await saveStateAndMirror(st, "restore backup log", { skipConflict: true });
  return st;
}

// ------------------------------------------------------------ time helpers ----
function minutesOf(t) { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || "00:00")); return m ? (Number(m[1]) % 24) * 60 + Number(m[2]) : 0; }
function periodOf(t) { const m = minutesOf(t); if (m >= 1080) return "evening"; if (m >= 1260) return "late"; if (m < 180) return "night"; if (m < 360) return "dawn"; return "day"; }
function pad2(n) { return String(n).padStart(2, "0"); }
function fmtTime(mins) { const m = ((mins % 1440) + 1440) % 1440; return pad2(Math.floor(m / 60)) + ":" + pad2(m % 60); }
function dateToDays(d) { if (!d) return null; const p = String(d).split("-").map(Number); return Math.floor(Date.UTC(p[0], (p[1] || 1) - 1, p[2] || 1) / 86400000); }
function daysToDate(days) { const dt = new Date(days * 86400000); return dt.getUTCFullYear() + "-" + pad2(dt.getUTCMonth() + 1) + "-" + pad2(dt.getUTCDate()); }
function nightOfAbs(absMin) { return Math.floor((absMin + 360) / 1440); }
function absOf(date, time) { return (dateToDays(date) ?? dateToDays("2000-01-01")) * 1440 + minutesOf(time); }
function advanceClock(campaign, minutes) {
  const startAbs = absOf(campaign.date, campaign.time);
  const endAbs = startAbs + Math.round(minutes);
  const dayDelta = nightOfAbs(endAbs) - nightOfAbs(startAbs);
  campaign.date = daysToDate(Math.floor(endAbs / 1440));
  campaign.time = fmtTime(endAbs % 1440);
  campaign.nightIndex = Math.max(0, (campaign.nightIndex || 0) + dayDelta);
  return { dayDelta, nightDelta: dayDelta, minutes: Math.round(minutes) };
}
function minutesToNextNight(campaign) {
  const abs = absOf(campaign.date, campaign.time);
  const m = minutesOf(campaign.time);
  let target = abs - m + 18 * 60;
  if (m >= 18 * 60) target += 1440;
  if (m < 18 * 60 && m >= 0) target = abs - m + 18 * 60;
  return Math.max(1, target - abs);
}
function campaignLabel(st) {
  const c = st.campaign;
  if (!c.date || !c.time) return "не задано (требуется первичная настройка)";
  return `${c.date} ${c.time} (${PERIOD_NAMES[periodOf(c.time)] || "—"}), ночь №${c.nightIndex}`;
}

// ------------------------------------------------------------- init check ----
function checkInstallation() {
  const c = loadCatalog(true);
  const st = getState();
  const top = game.folders.find(f => f.type === "JournalEntry" && f.name === FOLDER_NAME);
  const macroNames = ["NYC SIM — INIT", "NYC SIM — DASHBOARD", "NYC SIM — ROLL EVENT", "NYC SIM — ADVANCE TIME", "NYC SIM — RESOLVE EVENT", "NYC SIM — UPDATE DISTRICT", "NYC SIM — UPDATE FACTION", "NYC SIM — RUMOR NETWORK", "NYC SIM — BACKUP", "NYC SIM — RESTORE", "NYC SIM — NIGHTLY REPORT", "NYC SIM — CORE (ENGINE)"];
  const missingMacros = macroNames.filter(n => !game.macros.getName(n));
  const missingJournals = [];
  const wantJournals = ["00 — CITY SIMULATION STATE", "00 — Главная инструкция системы", "01 — Справочник районов", "02 — Система фракций", "03 — Сюжетные часы", "04 — Каталог уличных событий", "05 — Каталог вампирских событий", "06 — Каталог криминальных событий", "07 — Каталог социальных событий", "08 — Каталог сверхъестественных событий", "09 — Каталог полиции и охотников", "10 — Каталог фракционных событий", "11 — База слухов", "12 — NPC и отношения", "13 — Персональные события игроков", "14 — История событий", "15 — GM: Правила и последствия", "16 — Справочник V20 для проверок", NIGHTLY_JOURNAL_NAME];
  for (const n of wantJournals) if (!simJournals().some(j => j.name === n)) missingJournals.push(n);
  const uniqueCount = c.events.filter(e => e.repeat === "unique").length;
  return {
    ok: !!top && !!st && missingMacros.length === 0 && missingJournals.length === 0 && c.events.length === 100 && c.personal.length >= 25 && c.rumors.length === 50 && c.districts.length === 8 && c.factions.length === 10 && c.clocks.length === 8 && uniqueCount > 0,
    folder: !!top, state: !!st, stateVersion: st?.version ?? null, schemaVersion: 1, simVersion: SIM_VERSION,
    dialogs: !!DialogV2 && !!ApplicationV2,
    counts: { events: c.events.length, personal: c.personal.length, rumors: c.rumors.length, districts: c.districts.length, factions: c.factions.length, clocks: c.clocks.length, npc: c.npcs.length, unique: uniqueCount },
    missingMacros, missingJournals,
    started: !!st?.campaign?.started,
    stateRev: st?.rev ?? null,
  };
}
