// ------------------------------------------------------- generation core ----
const LINE_CLOCK = { rion: "rion", chmorg: "chmorgSire", penislav: "penislavPast", kid: "kidStanding", vasyan: null };

function lineActive(st, lineId) {
  if (!lineId) return true;
  const cfg = st.configuration;
  if (!cfg.personalLines?.[lineId]) return false;
  const cl = LINE_CLOCK[lineId];
  if (cl && st.clocks?.[cl] && st.clocks[cl].active === false) return false;
  return true;
}
function syncClocksWithLines(st) {
  const lines = st.configuration.personalLines || {};
  for (const [line, clockId] of Object.entries(LINE_CLOCK)) {
    if (clockId && st.clocks[clockId]) st.clocks[clockId].active = !!lines[line];
  }
}
function requireStarted(st) { return !!(st.campaign?.started && st.campaign?.date && st.campaign?.time); }

function buildContext(st, opts = {}) {
  const cat = loadCatalog();
  const cfg = st.configuration;
  const timeStr = st.campaign.time || "22:00";
  const period = periodOf(timeStr);
  let district = opts.district || st.campaign.currentDistrict || null;
  if (!district || !st.districts[district]) district = pick(cat.districts.map(d => d.id));
  return { st, cfg, period, district, time: timeStr, date: st.campaign.date || "—", night: st.campaign.nightIndex || 0, cat };
}

function eventBlockedByDeadNpc(ev, st, cat) {
  const dead = Object.entries(st.npcStates || {}).filter(([, v]) => v.status === "dead").map(([k]) => k);
  if (!dead.length) return null;
  const text = [ev.title, ev.desc, ev.gm, ev.participants].join(" ");
  return dead.find(n => text.includes(n)) || null;
}

function eventEligibility(ev, ctx, opts = {}) {
  const { st, cfg, period, district, night, cat } = ctx;
  if (ev.personal) {
    if (opts.mode === "personal") {
      if (opts.character && ev.character !== opts.character) return { ok: false, why: "другой персонаж" };
      if (!lineActive(st, ev.character)) return { ok: false, why: "личная линия выключена" };
    } else {
      if (opts.category && opts.category !== "personal") return { ok: false, why: "персональное" };
      if (!lineActive(st, ev.character)) return { ok: false, why: "личная линия выключена" };
    }
  } else if (opts.category && ev.cat !== opts.category) return { ok: false, why: "категория" };
  if (opts.mode === "personal" && !ev.personal) return { ok: false, why: "не персональное" };
  if (ev.reqLine && !lineActive(st, ev.reqLine)) return { ok: false, why: "нужна линия " + ev.reqLine };
  if (ev.cat === "police" || ev.cat === "faction") { /* допускаются в любой линии */ }
  if (ev.periods && !ev.periods.includes(period)) return { ok: false, why: "время суток" };
  if (ev.districts && !ev.districts.includes(district)) return { ok: false, why: "район" };
  if (ev.stat && st.districts[district]) {
    const v = st.districts[district][ev.stat];
    if (ev.min != null && v < ev.min) return { ok: false, why: "низкий показатель " + ev.stat };
    if (ev.max != null && v > ev.max) return { ok: false, why: "высокий показатель " + ev.stat };
  }
  if (ev.reqClock) for (const [k, min] of Object.entries(ev.reqClock)) if ((st.clocks?.[k]?.value ?? 0) < min) return { ok: false, why: "часы " + k };
  if (ev.forbidClock) for (const [k, min] of Object.entries(ev.forbidClock)) if ((st.clocks?.[k]?.value ?? 0) >= min) return { ok: false, why: "запрет часов " + k };
  const dead = eventBlockedByDeadNpc(ev, st, cat);
  if (dead) return { ok: false, why: "NPC погиб: " + dead };
  // anti-repeat
  const cd = st.cooldowns?.[ev.id];
  if (ev.repeat === "unique") {
    if (st.uniqueUsed?.[ev.id]) return { ok: false, why: "уникальное уже использовано" };
    if (st.activeEvents.some(a => a.eventId === ev.id)) return { ok: false, why: "уникальное уже предложено" };
  } else if (ev.repeat === "significant") {
    if (st.activeEvents.some(a => a.eventId === ev.id && !["resolved", "rejected", "deferred"].includes(a.status))) return { ok: false, why: "значимое уже активно" };
    if (cd && night - cd.lastNight < Math.max(ev.cooldown || 0, cfg.rareCooldownNights || 6)) return { ok: false, why: "cooldown значимого" };
  } else {
    const cdN = ev.personal ? (ev.cooldown || 3) : (ev.repeat === "rare" ? Math.max(ev.cooldown || 6, cfg.rareCooldownNights || 6) : Math.max(ev.cooldown || 3, cfg.cooldownNights || 3));
    if (cd && night - cd.lastNight < cdN) return { ok: false, why: "cooldown" };
  }
  return { ok: true };
}

function eventWeight(ev, ctx, opts = {}) {
  const { st, cfg, district, cat } = ctx;
  const ds = st.districts[district] || {};
  const catCount = cat.catCounts[ev.cat] || 1;
  const cfgW = Number(cfg.categoryWeights?.[ev.cat] ?? catCount);
  let w = (ev.weight || 1) * Math.max(0.0001, cfgW / catCount);
  if (ev.personal) {
    w *= opts.mode === "personal" ? 1 : 0.35;
  }
  for (const b of ev.boost || []) {
    if (b.stat && (ds[b.stat] ?? 0) >= b.min) w *= b.mult;
    if (b.clock && (st.clocks?.[b.clock]?.value ?? 0) >= b.min) w *= b.mult;
    if (b.line && lineActive(st, b.line)) w *= b.mult;
  }
  // automatic modifiers from world state
  const fa = Number(cfg.factionActivity ?? 1);
  if (ev.cat === "police") {
    w *= 1 + Math.max(0, (ds.hunters ?? 2) - 2) * 0.15 * fa + Math.max(0, (ds.masquerade ?? 2) - 2) * 0.1 * fa;
  }
  if (ev.cat === "supernatural" && (ds.masquerade ?? 2) >= 4) w *= 1.25;
  if (ev.cat === "vampire" && (ds.sabbat ?? 2) >= 3) w *= 1 + ((ds.sabbat ?? 2) - 2) * 0.08 * fa;
  if (ev.cat === "faction") {
    const activeF = Object.values(st.factions || {}).reduce((a, f) => a + (f.activity || 0), 0) / 10;
    w *= 1 + Math.max(0, activeF - 2) * (ev.cat === "faction" ? 0.12 : 0.04) * fa;
  }
  if (ev.cat === "street" && (ds.tension ?? 2) >= 4) w *= 1.15;
  if (ev.cat === "crime" && (ds.crim ?? 2) >= 4) w *= 1 + ((ds.crim ?? 2) - 3) * 0.12 * fa;
  const exact = 1 + Math.max(0, cfg.offscreenChance ?? 1) * 0; // reserved
  const r = Number(cfg.randomness ?? 1);
  const exp = r <= 0 ? 0.25 : r;
  return Math.pow(Math.max(0.0001, w * exact), exp);
}

// Returns weighted eligible events for the context. Never returns forbidden events to fill a roll.
function eligibleEvents(st, opts = {}) {
  const ctx = buildContext(st, opts);
  const cat = ctx.cat;
  const pool = opts.mode === "personal" || opts.category === "personal" ? cat.personal : (opts.category ? cat.events.filter(e => e.cat === opts.category) : [...cat.events, ...cat.personal.filter(pe => lineActive(st, pe.character))]);
  const items = [];
  for (const ev of pool) {
    const el = eventEligibility(ev, ctx, opts);
    if (!el.ok) continue;
    const w = eventWeight(ev, ctx, opts);
    if (!(w > 0)) continue;
    items.push({ ev, w });
  }
  const total = items.reduce((a, x) => a + x.w, 0);
  return { ctx, items, total, district: ctx.district, period: ctx.period };
}

// UNIQUE lifecycle: unused -> proposed -> approved -> active -> done (uniqueUsed). Rejected/deferred do not consume the event.
function uniqueStatus(st, ev) {
  const id = ev.id || ev;
  if (st.uniqueUsed?.[id]) {
    const u = st.uniqueUsed[id];
    return { code: "done", label: UNIQUE_STATUS_NAMES.done, at: (u && u.at) || null, night: (u && u.night != null) ? u.night : null, date: (u && u.date) || null };
  }
  const active = st.activeEvents.find(a => a.eventId === id);
  if (active) return { code: active.status || "proposed", label: UNIQUE_STATUS_NAMES[active.status || "proposed"] || active.status };
  const hist = (st.eventHistory || []).find(h => h.eventId === id && (h.status === "rejected" || h.status === "deferred"));
  if (hist) return { code: hist.status, label: UNIQUE_STATUS_NAMES[hist.status] || hist.status, at: hist.closedAt || null };
  return { code: "unused", label: UNIQUE_STATUS_NAMES.unused };
}
function uniqueReport(st) {
  const cat = loadCatalog();
  const list = cat.events.filter(e => e.repeat === "unique").map(e => {
    const s = uniqueStatus(st, e);
    const blockedLine = e.reqLine && !lineActive(st, e.reqLine) ? `требуется линия «${cat.meta?.characters?.[e.reqLine]?.name || e.reqLine}» (выключена)` : null;
    return { id: e.id, title: e.title, cat: e.cat, reqLine: e.reqLine || null, blockedLine, status: s.code, statusLabel: s.label, at: s.at || null, night: s.night ?? null };
  });
  return { total: list.length, used: list.filter(x => x.status === "done").length, unused: list.filter(x => x.status === "unused").length, list };
}

function weightedPick(items, total, exclude = new Set()) {
  const list = items.filter(x => !exclude.has(x.ev.id));
  const sum = list.reduce((a, x) => a + x.w, 0);
  if (!list.length || sum <= 0) return null;
  let r = Math.random() * sum;
  for (const x of list) { r -= x.w; if (r <= 0) return x.ev; }
  return list[list.length - 1].ev;
}

const NEUTRAL_EVENTS = [
  { id: "NY-NEUTRAL-1", title: "Разговор незнакомцев", cat: "street", weight: 1,
    hook: "На углу двое незнакомцев тихо спорят о чём-то бытовом: кто-то не вернул долг или потерял ключи. Они не обращают внимания на прохожих.",
    desc: "Ночной город живёт своей жизнью: у витрины два человека выясняют отношения, рядом спокойно идёт прохожий с собакой. Ничего сверхъестественного не происходит.",
    participants: "Случайные прохожие (типажи пула).",
    options: ["Пройти мимо и осмотреться.", "Прислушаться к разговору.", "Вмешаться или помочь."],
    checks: ["Восприятие + Осознанность (сл. 5)"],
    outcomes: { s: "Удалось заметить полезную городскую мелочь (адрес, имя, слух).", p: "Разговор не дал ничего важного.", f: "Вмешательство привлекло лишнее внимание." } },
  { id: "NY-NEUTRAL-2", title: "Посетитель с необычной просьбой", cat: "street", weight: 1,
    hook: "В заведение заходит посетитель и просит об одолжении: проводить его до машины, вспомнить имя или одолжить телефон.",
    desc: "Обычный смертный с необычной, но безобидной просьбой. Он нервничает, но не опасен.",
    participants: "Посетитель (типаж «Прохожий»).",
    options: ["Выслушать и помочь.", "Вежливо отказать.", "Задать пару вопросов о городе."],
    checks: ["Общение + Эмпатия (сл. 5)"],
    outcomes: { s: "Посетитель благодарен и делится городской сплетней.", p: "Просьба выполнена частично.", f: "Посетитель уходит обиженным." } },
  { id: "NY-NEUTRAL-3", title: "Незначительная неисправность", cat: "street", weight: 1,
    hook: "Мигает фонарь, глохнет музыкальный автомат или ломается кофемашина. Мелочь, которая задерживает на пару минут.",
    desc: "Бытовая неисправность без скрытого смысла. Можно помочь, починить или просто переждать.",
    participants: "Персонал и посетители (типажи).",
    options: ["Осмотреть и починить.", "Подождать, пока всё наладится.", "Использовать задержку для разговора."],
    checks: ["Интеллект + Ремонт (сл. 5)"],
    outcomes: { s: "Неисправность устранена, персонал благодарен.", p: "Проблема временно решена.", f: "Раздражение и потеря времени." } },
  { id: "NY-NEUTRAL-4", title: "Потерянная вещь", cat: "street", weight: 1,
    hook: "На скамейке или у стойки забыта вещь: зонт, сумка или кошелёк. Хозяина рядом нет.",
    desc: "Кто-то потерял обычную вещь. Внутри нет ничего сверхъестественного — только бытовые мелочи.",
    participants: "Владелец не рядом; возможен прохожий (типаж).",
    options: ["Попытаться найти хозяина.", "Передать персоналу.", "Оставить как есть."],
    checks: ["Восприятие + Осознанность (сл. 5)"],
    outcomes: { s: "Хозяин найден и благодарен.", p: "Вещь передана персоналу.", f: "Вещь исчезает вместе с прохожим." } },
  { id: "NY-NEUTRAL-5", title: "Случайный слух", cat: "street", weight: 1,
    hook: "Кто-то обмолвился о городской мелочи: перекрыли улицу, открылся новый бар, сменился управляющий.",
    desc: "Безобидная городская новость. Она не подтверждена и не меняет расстановку сил.",
    participants: "Прохожие и персонал (типажи).",
    options: ["Запомнить и проверить позже.", "Расспросить подробнее.", "Пропустить мимо ушей."],
    checks: ["Общение + Уличное знание (сл. 5)"],
    outcomes: { s: "Удалось узнать полезную бытовую деталь района.", p: "Слух смутный.", f: "Слух оказался пустой болтовнёй." } },
  { id: "NY-NEUTRAL-6", title: "Маленький социальный конфликт", cat: "street", weight: 1,
    hook: "В очереди или у барной стойки вспыхивает мелкая ссора: кто-то кого-то толкнул или не так посмотрел.",
    desc: "Обычная людская стычка без оружия и без вампиров. Она быстро затихает или перерастает в перепалку.",
    participants: "Посетители (типажи «Горожане»).",
    options: ["Разнять спорщиков.", "Наблюдать со стороны.", "Уйти, пока не началось."],
    checks: ["Общение + Убеждение (сл. 5)", "Восприятие + Эмпатия (сл. 5)"],
    outcomes: { s: "Конфликт погашен без последствий.", p: "Ссора затихает сама.", f: "Персонажей запомнили как участников." } },
];
for (const n of NEUTRAL_EVENTS) {
  Object.assign(n, { districts: ["les", "eastvillage", "midtown", "morningside", "greenwich", "industrial", "brooklyn", "staten"], periods: ["evening", "late", "night", "dawn", "day"], danger: 0, masq: 0, stat: null, min: 0, max: 5, cooldown: 0, repeat: "repeatable", boost: [], followUp: [], triggers: "Подходящих событий не нашлось; ГМ выбрал нейтральное происшествие.", gm: "Нейтральное городское происшествие для паузы или заполнения тихой ночи. Не меняет состояние города и не повышает риск Маскарада; можно использовать для атмосферы, небольших разговоров и планирования.", knows: { t: "В районе спокойно.", p: "Жители обсуждают обычные новости.", f: "Кто-то говорит, что «затишье перед бурей»." }, cons: { d: {}, f: {}, c: {}, rel: [], rep: "" }, clues: "—" });
  n.neutral = true;
}
const NEUTRAL_EVENT = NEUTRAL_EVENTS[0];
function pickNeutral() { return pick(NEUTRAL_EVENTS); }
const _OLD_NEUTRAL_EVENT = {
  id: "NY-NEUTRAL", title: "Нейтральное городское происшествие", cat: "street", weight: 1,
  districts: ["les", "eastvillage", "midtown", "morningside", "greenwich", "industrial", "brooklyn", "staten"],
  periods: ["evening", "late", "night", "dawn", "day"], danger: 0, masq: 0, stat: null, min: 0, max: 5, cooldown: 0, repeat: "repeatable",
  boost: [], followUp: [], triggers: "Подходящих событий не нашлось; ГМ выбрал нейтральное происшествие.",
  participants: "Случайные прохожие (типажи пула).",
  hook: "На улице всё идёт своим чередом: прохожие спешат по делам, где-то играет радио, ночной город живёт обычной жизнью.",
  desc: "Ничего крупного не происходит: шум машин, свет витрин, разговоры на углу. Есть время осмотреться и заняться своими делами.",
  gm: "Нейтральное городское происшествие для паузы или заполнения тихой ночи. Не меняет состояние города; можно использовать для атмосферы, небольших разговоров и планирования.",
  knows: { t: "В районе спокойно.", p: "Жители обсуждают обычные новости.", f: "Кто-то говорит, что «затишье перед бурей»." },
  options: ["Осмотреться и собрать слухи.", "Заняться личными делами.", "Проверить знакомых и контакты."],
  checks: ["Восприятие + Осознанность (сл. 5)"],
  outcomes: { s: "Тихая ночь, персонажи могут заняться своими делами.", p: "Небольшая бытовая помеха или неожиданная встреча.", f: "Мелкая неприятность (штраф, ссора, потеря времени)." },
  cons: { d: {}, f: {}, c: {}, rel: [], rep: "" }, clues: "—"
};

function changeText(st, ch) {
  const parts = [];
  for (const [k, v] of Object.entries(ch.d || {})) if (v) parts.push(`${STAT_NAMES[k] || k} ${v > 0 ? "+" : ""}${v}`);
  for (const [fid, stats] of Object.entries(ch.f || {})) for (const [k, v] of Object.entries(stats || {})) if (v) parts.push(`${loadCatalog().factionById[fid]?.name || fid}: ${FSTAT_NAMES[k] || k} ${v > 0 ? "+" : ""}${v}`);
  for (const [cid, v] of Object.entries(ch.c || {})) if (v) parts.push(`Часы «${loadCatalog().clockById[cid]?.name || cid}» ${v > 0 ? "+" : ""}${v}`);
  return parts;
}
function explainEvent(st, ev, ctx, weightInfo = {}) {
  const cat = loadCatalog();
  const ds = st.districts[ctx.district] || {};
  const dName = cat.districtById[ctx.district]?.name || ctx.district;
  const reasons = [];
  reasons.push(`район «${dName}», время «${PERIOD_NAMES[ctx.period] || ctx.period}»`);
  if (ev.neutral) {
    reasons.push("подходящих событий каталога для текущей обстановки не нашлось, ГМ выбрал нейтральное происшествие");
  } else {
    if (ev.stat) {
      const v = ds[ev.stat] ?? 0;
      reasons.push(`${STAT_NAMES[ev.stat] || ev.stat} района равна ${v} (условие ${ev.min ?? 0}–${ev.max ?? 5})`);
    }
    for (const b of ev.boost || []) {
      if (b.stat && (ds[b.stat] ?? 0) >= b.min) reasons.push(`${STAT_NAMES[b.stat] || b.stat} ${ds[b.stat]} (порог ${b.min}) усиливает вероятность ×${b.mult}`);
      if (b.clock && (st.clocks?.[b.clock]?.value ?? 0) >= b.min) reasons.push(`часы «${cat.clockById[b.clock]?.name || b.clock}» на значении ${st.clocks[b.clock].value} (порог ${b.min}) усиливают вероятность ×${b.mult}`);
      if (b.line && lineActive(st, b.line)) reasons.push(`личная линия «${cat.meta?.characters?.[b.line]?.name || b.line}» активна (×${b.mult})`);
    }
    if (ev.reqLine) reasons.push(`требуется активная линия «${cat.meta?.characters?.[ev.reqLine]?.name || ev.reqLine}»`);
    if (ev.repeat === "unique") reasons.push("событие типа UNIQUE ещё не использовано в хронике");
    const cd = st.cooldowns?.[ev.id];
    if (cd) reasons.push(`прошлое появление было в ночь №${cd.lastNight}, cooldown выдержан`);
  }
  // links with previous events / active lines
  const related = [];
  const evText = `${ev.title} ${ev.participants || ""} ${(ev.triggers || "")}`;
  for (const h of (st.eventHistory || []).slice(0, 12)) {
    let why = null;
    if ((ev.followUp || []).includes(h.eventId)) why = "продолжение ранее произошедшего события";
    else if (h.followUp?.includes(ev.id)) why = "связано с будущим продолжением";
    else if (h.district === ctx.district && h.category === ev.cat) why = "недавнее событие той же категории в этом районе";
    else if (h.title && evText.includes(h.title)) why = "упоминается в завязке";
    if (why) related.push({ eventId: h.eventId, title: h.title, date: h.date, time: h.time, night: h.night, status: h.outcomeName || h.status, why });
    if (related.length >= 4) break;
  }
  for (const a of st.activeEvents || []) {
    if (a.district === ctx.district && (ev.followUp || []).includes(a.eventId) && !related.some(r => r.eventId === a.eventId)) related.push({ eventId: a.eventId, title: a.title, date: a.date, time: a.time, night: a.night, status: EVENT_STATUS_NAMES[a.status] || a.status, why: "активное предложение-продолжение" });
    if (related.length >= 5) break;
  }
  const consList = changeText(st, ev.cons || {});
  const ignoreText = ev.neutral ? "Если не вмешиваться, ничего не произойдёт: город живёт обычной ночной жизнью." : `Если не вмешиваться: ${ev.outcomes?.f || "ситуация ухудшится"}${consList.length ? ` Вероятные последствия: ${consList.join(", ")}.` : ""}`;
  const reason = ev.neutral
    ? `Событие ${ev.id} «${ev.title}» предложено как нейтральное: ${reasons.join("; ")}.`
    : `Событие ${ev.id} «${ev.title}» предложено, поскольку ${reasons.join("; ")}${related.length ? `; в истории есть связанные события: ${related.map(r => r.eventId).join(", ")}` : "; прямых связей с прошлыми событиями не найдено"}.`;
  const tech = [
    `Базовый вес события: ${ev.weight ?? 1}`,
    `Вес категории в настройках: ${st.configuration?.categoryWeights?.[ev.cat] ?? (cat.catCounts[ev.cat] || 1)} (событий категории: ${cat.catCounts[ev.cat] || 1})`,
    `Личные линии: ${Object.entries(st.configuration?.personalLines || {}).filter(([, v]) => v).map(([k]) => k).join(", ") || "нет"}`,
    `Сила случайности: ${st.configuration?.randomness ?? 1}; активность фракций: ${st.configuration?.factionActivity ?? 1}`,
    `Показатели района: ${STAT_ORDER.map(k => `${k}=${ds[k] ?? 0}`).join(", ")}`,
    weightInfo.weight != null ? `Итоговый вес при генерации: ${Number(weightInfo.weight).toFixed(3)}${weightInfo.total ? ` из общей суммы ${Number(weightInfo.total).toFixed(3)}` : ""}` : null,
  ].filter(Boolean);
  return { reason, related, ignoreText, tech };
}
function makeProposalData(st, ev, ctx, source, weightInfo = {}) {
  const district = ctx.district;
  const ex = explainEvent(st, ev, ctx, weightInfo);
  return {
    uid: uid("evt"), eventId: ev.id, title: ev.title, category: ev.cat, personal: !!ev.personal, character: ev.character || null,
    district, date: st.campaign.date, time: st.campaign.time, night: st.campaign.nightIndex,
    status: "proposed", source: source || "quick", outcome: null, summary: "", applied: null, followUp: ev.followUp || [],
    repeat: ev.repeat || "repeatable", danger: ev.danger ?? 0, masq: ev.masq ?? 0, neutral: !!ev.neutral,
    reason: ex.reason, related: ex.related, ignoreText: ex.ignoreText, reasonTech: ex.tech,
    createdAt: nowIso(),
  };
}
async function proposeEvents(st, opts = {}) {
  const count = Math.max(1, opts.count || 1);
  const { items, total, ctx } = eligibleEvents(st, opts);
  const proposals = [];
  if (!items.length) {
    if (opts.allowNeutral) {
      const rec = makeProposalData(st, pickNeutral(), ctx, opts.source || "neutral");
      rec.neutral = true; st.activeEvents.push(rec); proposals.push(rec);
    }
    return { proposals, none: !proposals.length, ctx, items: [] };
  }
  const excluded = new Set();
  for (let i = 0; i < count; i++) {
    const ev = weightedPick(items, total, excluded);
    if (!ev) break;
    excluded.add(ev.id);
    const wItem = items.find(x => x.ev.id === ev.id);
    const rec = makeProposalData(st, ev, ctx, opts.source || "quick", { weight: wItem?.w, total });
    st.activeEvents.push(rec);
    proposals.push(rec);
  }
  await saveState(st, "propose");
  return { proposals, none: false, ctx, items };
}

// ---------------------------------------------------------- consequences ----
function applyConsequences(st, ev, record, chosen = {}, alerts = null) {
  const applied = [];
  const changes = chosen.changes || (ev && ev.cons) || {};
  const ds = st.districts[record.district];
  for (const [k, v] of Object.entries(changes.d || {})) {
    const n = Number(v) || 0; if (!n || !ds || !(k in ds)) continue;
    const before = ds[k]; ds[k] = clamp(before + n, 0, 5);
    if (ds[k] !== before) applied.push(`Район «${loadCatalog().districtById[record.district]?.name || record.district}»: ${STAT_NAMES[k]} ${before} → ${ds[k]}`);
  }
  for (const [fid, stats] of Object.entries(changes.f || {})) {
    const f = st.factions[fid]; if (!f) continue;
    for (const [k, v] of Object.entries(stats || {})) {
      const n = Number(v) || 0; if (!n || !(k in f)) continue;
      const before = f[k]; f[k] = clamp(before + n, 0, 5);
      if (f[k] !== before) applied.push(`${loadCatalog().factionById[fid]?.name || fid}: ${FSTAT_NAMES[k]} ${before} → ${f[k]}`);
    }
  }
  for (const [cid, v] of Object.entries(changes.c || {})) {
    const cl = st.clocks[cid]; const n = Number(v) || 0;
    if (!cl || !n) continue;
    if (!cl.active) { if (alerts) alerts.push(`Часы «${loadCatalog().clockById[cid]?.name || cid}» выключены — изменение ${n > 0 ? "+" : ""}${n} не применено (требуется активация ГМ).`); continue; }
    const before = cl.value; cl.value = clamp(before + n, 0, 6);
    if (cl.value !== before) {
      const cdef = loadCatalog().clockById[cid];
      const endStage = cdef?.stages?.find(s => s.to === 6 && s.from === 6);
      let line = `Часы «${cdef?.name || cid}»: ${before} → ${cl.value}`;
      if (cl.value === 6 && before < 6 && endStage) line += ` — ЗАПОЛНЕНЫ: ${endStage.name}. ${endStage.text}`;
      applied.push(line);
      if (cl.value === 6 && before < 6 && alerts && endStage) alerts.push(`Часы «${cdef?.name || cid}» достигли 6: ${endStage.name}. ${endStage.text} Дальнейший рост остановлен до решения ГМ.`);
    }
  }
  for (const r of changes.rel || []) {
    const [a, b, dv, note] = r; const n = Number(dv) || 0; if (!a || !b || !n) continue;
    let rel = st.relationships.find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    if (!rel) { rel = { a, b, type: "знакомство", value: 0, note: "" }; st.relationships.push(rel); }
    const before = rel.value; rel.value = clamp((rel.value || 0) + n, -3, 3);
    if (note) rel.note = note;
    if (rel.value !== before) applied.push(`Отношения ${a} ↔ ${b}: ${before} → ${rel.value}${note ? " (" + note + ")" : ""}`);
  }
  // NPC lastEvent for named NPCs
  const cat = loadCatalog();
  const text = [record.title, ev?.participants, ev?.desc].join(" ");
  for (const n of cat.npcs) {
    if (st.npcStates[n.name] && text.includes(n.name)) st.npcStates[n.name].lastEvent = `${record.date} ${record.time}: ${record.title}`;
  }
  return applied;
}

async function resolveEventRecord(st, record, payload) {
  const cat = loadCatalog();
  const ev = record.neutral ? NEUTRAL_EVENT : (cat.eventById[record.eventId] || null);
  const isNeutral = !!record.neutral || /^NY-NEUTRAL/.test(String(record.eventId || ""));
  await backupState(`Перед исходом: ${record.eventId} ${record.title}`, st);
  const alerts = [];
  const applied = payload.apply ? applyConsequences(st, ev, record, payload.changes ? { changes: payload.changes } : {}, alerts) : [];
  record.status = "resolved";
  record.outcome = payload.outcome || "success";
  record.outcomeName = OUTCOMES.find(o => o.id === record.outcome)?.name || payload.outcome;
  record.summary = payload.summary || "";
  record.applied = applied;
  record.clockAlerts = alerts;
  record.resolvedAt = nowIso();
  st.activeEvents = st.activeEvents.filter(a => a.uid !== record.uid);
  if (!isNeutral && record.eventId) {
    st.cooldowns[record.eventId] = { lastNight: record.night, lastDate: record.date };
    if (ev?.repeat === "unique") {
      st.uniqueUsed[record.eventId] = { at: nowIso(), night: record.night, date: record.date, uid: record.uid, title: record.title };
      record.uniqueConsumed = true;
      logChange(st, "unique", `UNIQUE ${record.eventId} «${record.title}» использовано (ночь №${record.night}) и больше не появится без ручного сброса ГМ.`);
    }
  }
  for (const a of applied) logChange(st, "consequence", `${record.eventId} «${record.title}»: ${a}`);
  if (alerts.length) for (const a of alerts) logChange(st, "clock", a, { eventId: record.eventId });
  st.eventHistory.unshift(clone(record));
  if (st.eventHistory.length > 500) st.eventHistory.length = 500;
  await saveStateAndMirror(st, "resolve");
  await updateHistoryMirror(st);
  if (alerts.length) notify("NYC SIM: " + alerts.join(" "), "warn");
  return applied;
}

function findRecord(st, uidOrEvent) {
  return st.activeEvents.find(a => a.uid === uidOrEvent) || st.activeEvents.find(a => a.eventId === uidOrEvent) || st.activeEvents[0] || null;
}
function summarizeCons(ev, rec) {
  const cons = ev?.cons || { d: {}, f: {}, c: {}, rel: [] };
  const rows = [];
  for (const [k, v] of Object.entries(cons.d || {})) if (v) rows.push({ key: "d:" + k, label: `Район: ${STAT_NAMES[k] || k}`, value: v });
  for (const [fid, stats] of Object.entries(cons.f || {})) for (const [k, v] of Object.entries(stats || {})) if (v) rows.push({ key: `f:${fid}:${k}`, label: `${loadCatalog().factionById[fid]?.name || fid}: ${FSTAT_NAMES[k] || k}`, value: v });
  for (const [cid, v] of Object.entries(cons.c || {})) if (v) rows.push({ key: "c:" + cid, label: `Часы: ${loadCatalog().clockById[cid]?.name || cid}`, value: v });
  for (const r of cons.rel || []) if (r && r[2]) rows.push({ key: "rel:" + r[0] + "|" + r[1] + "|" + (r[3] || ""), label: `Отношения: ${r[0]} ↔ ${r[1]}`, value: Number(r[2]) });
  return rows;
}
function buildChangesFromRows(rows, root) {
  const changes = { d: {}, f: {}, c: {}, rel: [] };
  for (const r of rows) {
    const el = root.querySelector(`[data-cons="${CSS.escape(r.key)}"]`);
    if (!el || !el.checked) continue;
    const n = Number(root.querySelector(`[data-consval="${CSS.escape(r.key)}"]`)?.value ?? r.value) || 0;
    if (!n) continue;
    const [kind, a, b] = r.key.split(":");
    if (kind === "d") changes.d[a] = n;
    else if (kind === "f") { changes.f[a] = changes.f[a] || {}; changes.f[a][b] = n; }
    else if (kind === "c") changes.c[a] = n;
    else if (kind === "rel") { const [x, y, note] = a.split("|"); changes.rel.push([x, y, n, note || ""]); }
  }
  return changes;
}

// --------------------------------------------------------------- rumors ----
function rumorEntry(st, id) { return st.rumors.find(r => r.id === id) || null; }
function rumorStatus(st, id) { return rumorEntry(st, id)?.status || "inactive"; }
function rumorDistrictActive(st, id, district) { const e = rumorEntry(st, id); return !!e && (e.status === "active" || e.status === "confirmed") && (e.districts || []).includes(district); }
async function spreadRumor(st, id, district) {
  const cfg = st.configuration; const limit = Math.max(1, Number(cfg.rumorSpreadLimit) || 2);
  const cat = loadCatalog(); const r = cat.rumorById[id]; if (!r) throw new Error("Слух не найден: " + id);
  if (!district || !st.districts[district]) throw new Error("Не выбран район.");
  if (!r.districts.includes(district)) throw new Error(`Слух ${id} не распространяется в этом районе.`);
  let e = rumorEntry(st, id);
  if (!e) { e = { id, status: "inactive", districts: [], since: null, confirmedAt: null }; st.rumors.push(e); }
  if (e.districts.includes(district)) return e;
  if (e.districts.length >= limit) throw new Error(`Лимит распространения: не более ${limit} районов на один слух. Уберите слух из другого района или увеличьте лимит в настройках.`);
  const firstForRumor = e.districts.length === 0;
  e.districts.push(district);
  e.status = "active";
  if (!e.since || e.since.night !== st.campaign.nightIndex) e.lastSpread = { date: st.campaign.date, time: st.campaign.time, night: st.campaign.nightIndex };
  if (firstForRumor) e.since = { date: st.campaign.date, time: st.campaign.time, night: st.campaign.nightIndex };
  const eff = r.effect || {}; const ds = st.districts[district];
  const appliedEff = [];
  for (const [k, v] of Object.entries(eff)) if (ds && k in ds) { const before = ds[k]; ds[k] = clamp(ds[k] + (Number(v) || 0), 0, 5); if (ds[k] !== before) appliedEff.push(`${STAT_NAMES[k] || k} ${before} → ${ds[k]}`); }
  logChange(st, "rumor", `Слух ${id} распространён в районе «${cat.districtById[district]?.name || district}»${appliedEff.length ? ` (${appliedEff.join(", ")})` : ""}.`, { rumorId: id, district });
  await saveState(st, "rumor spread");
  return e;
}
async function setRumorState(st, id, status, district = null) {
  let e = rumorEntry(st, id);
  if (!e) { e = { id, status: "inactive", districts: [], since: null }; st.rumors.push(e); }
  e.status = status;
  if (status === "inactive" || status === "denied") { if (district) e.districts = e.districts.filter(d => d !== district); else e.districts = []; }
  if (status === "denied") e.deniedAt = nowIso();
  if (status === "confirmed") { e.confirmedAt = nowIso(); if (district && !e.districts.includes(district)) e.districts.push(district); }
  logChange(st, "rumor", `Слух ${id}: статус изменён на «${RUMOR_STATUS_NAMES[status] || status}».`, { rumorId: id });
  await saveState(st, "rumor status");
  return e;
}
function pickRumorForContext(st, district) {
  const cat = loadCatalog(); const cfg = st.configuration;
  const ds = st.districts[district] || {};
  const limit = Math.max(1, Number(cfg.rumorSpreadLimit) || 2);
  const ranked = [];
  for (const r of cat.rumors) {
    if (!r.districts.includes(district)) continue;
    const e = rumorEntry(st, r.id);
    if (e && (e.status === "confirmed" || e.status === "denied")) continue;
    if (e && e.districts.includes(district)) continue;
    if (e && e.districts.length >= limit) continue;
    let w = 1;
    const src = `${r.source} ${r.reason} ${r.content}`.toLowerCase();
    if (r.cat === "police" && (ds.police >= 3 || ds.hunters >= 3)) w *= 1.6;
    if (r.cat === "vampire" && (ds.camarilla >= 3 || ds.sabbat >= 3 || ds.anarch >= 3)) w *= 1.4;
    if (r.cat === "crime" && ds.crim >= 3) w *= 1.5;
    if (r.cat === "faction" && (ds.anarch >= 3 || ds.camarilla >= 3 || ds.sabbat >= 3)) w *= 1.4;
    if (r.cat === "supernatural" && ds.masquerade >= 3) w *= 1.5;
    if (r.id === "R-050" && !lineActive(st, "rion")) continue;
    if (/прогенитор|лабораторн|ppec/i.test(src) && !lineActive(st, "rion")) continue;
    ranked.push({ r, w });
  }
  return weightedPick(ranked.map(x => ({ ev: x.r, w: x.w })), ranked.reduce((a, x) => a + x.w, 0));
}

// ------------------------------------------------------------ time mode C ----
function planOffscreenCount(st, minutes, nightDelta) {
  const cfg = st.configuration;
  if (nightDelta >= 1) return rndInt(2, Math.max(2, Math.min(5, cfg.maxBetweenNights ?? 5)));
  if (minutes <= 60) {
    const chance = Math.max(0, Math.min(1, Number(cfg.offscreenChance ?? 1) / 2 * (cfg.maxPerHour ?? 1)));
    return Math.random() < chance ? 1 : 0;
  }
  if (minutes <= 240) return rndInt(1, Math.max(1, Math.min(3, cfg.maxPerEvening ?? 3)));
  if (minutes <= 540) return rndInt(1, Math.max(1, Math.min(4, cfg.maxPerNight ?? 5)));
  return rndInt(1, Math.max(1, Math.min(5, cfg.maxPerNight ?? 5)));
}

// --------------------------------------------------------- journal mirrors ----
function findPageByRef(ref) {
  if (!ref) return null;
  const j = game.journal.get(ref.journalId); return j?.pages.get(ref.pageId) || null;
}
const HISTORY_MIRROR_START = '<div id="nycsim-history-mirror">';
async function updateHistoryMirror(st) {
  const cat = loadCatalog(); const page = findPageByRef(cat.historyRef); if (!page) return;
  const rows = st.eventHistory.slice(0, 40).map(h => `<tr><td>${esc(h.date)} ${esc(h.time)}</td><td>${esc(h.eventId)} — ${esc(h.title)}</td><td>${esc(cat.districtById[h.district]?.name || h.district || "—")}</td><td>${esc(h.outcomeName || h.outcome || h.status)}</td><td>${esc(h.summary || "")}</td></tr>`).join("");
  const block = `<div id="nycsim-history-mirror"><h3>Последние записи истории</h3>${rows ? `<table border="1" cellspacing="0" cellpadding="4"><tbody><tr><th>Дата и время</th><th>Событие</th><th>Район</th><th>Исход</th><th>Итог</th></tr>${rows}</tbody></table>` : "<p><em>Записей пока нет.</em></p>"}</div>`;
  let html = page.text?.content || "";
  if (html.includes(HISTORY_MIRROR_START)) html = html.slice(0, html.indexOf(HISTORY_MIRROR_START)) + block;
  else html += block;
  await page.update({ "text.content": html });
}
async function updateStateJournalMirror(st) {
  const cat = loadCatalog(); const page = findPageByRef(cat.stateRef); if (!page) return;
  const ev = st.eventHistory.length, act = st.activeEvents.length, rum = st.rumors.filter(r => r.status === "active" || r.status === "confirmed").length;
  const html = `<p><strong>Последнее сохранение:</strong> ${esc(st.lastUpdate || "—")}</p><p><strong>Кампания:</strong> ${esc(campaignLabel(st))}. <strong>Текущий район:</strong> ${esc(cat.districtById[st.campaign.currentDistrict]?.name || "не выбран")}.</p><p><strong>Событий в истории:</strong> ${ev}. <strong>Активных/предложенных:</strong> ${act}. <strong>Слухов распространено/подтверждено:</strong> ${rum}. <strong>Резервных копий:</strong> ${(await getBackups()).length}.</p><p><em>Полное состояние хранится в постоянном хранилище мира: world-scoped настройка Foundry (namespace citySimulation, ключ state); резервные копии — ключ backups.</em></p>`;
  let base = page.text?.content || "";
  const startMark = '<div id="nycsim-state-mirror">';
  const block = startMark + html + "</div>";
  if (base.includes(startMark)) base = base.slice(0, base.indexOf(startMark)) + block; else base += block;
  await page.update({ "text.content": base });
}
async function openJournalPage(key) {
  const cat = loadCatalog(); const ref = cat.refs[key]; if (!ref) { notify("Запись не найдена: " + key, "warn"); return; }
  const j = game.journal.get(ref.journalId); const p = j?.pages.get(ref.pageId);
  if (j && p) { j.sheet.render(true); if (p.sheet?.render) setTimeout(() => { try { p.sheet.render(true); } catch (e) {} }, 200); }
  else notify("Журнал не найден.", "warn");
}
