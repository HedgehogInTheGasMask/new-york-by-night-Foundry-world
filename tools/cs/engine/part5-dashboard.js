// ------------------------------------------------------------- dashboard ----
const TABS = [
  ["overview", "Обзор города"], ["events", "Случайные события"], ["unique", "UNIQUE"], ["districts", "Районы"], ["factions", "Фракции"], ["clocks", "Сюжетные часы"],
  ["npc", "NPC"], ["rumors", "Слухи"], ["history", "История"], ["settings", "Настройки"], ["vault", "GM Vault"],
];
let _dash = null;
let _dashTab = "overview";
const _rumorFilter = { status: "all", cat: "all", district: "all" };
const _histFilter = { district: "all", category: "all", status: "all", outcome: "all", character: "all", q: "", dateFrom: "", dateTo: "" };
const _evFilter = { repeat: "all", status: "all" };
let _uniqueFilter = "all";
const _npcFilter = { q: "", status: "all", faction: "all" };
function setDashTab(t) { _dashTab = t; }
function refreshDash() { try { if (_dash && _dash.rendered) _dash.render(); } catch (e) { console.warn("NYCSIM refresh", e); } }
function avgStat(st, key) { const vals = Object.values(st.districts).map(d => d[key] ?? 0); return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) : 0; }
function bar(v, max = 5) { const w = Math.round((Number(v) / max) * 90); return `<span class="nycsim-bar" style="width:${w}px"></span> <strong>${esc(v)}</strong>/${max}`; }

function tabOverview(st) {
  const cat = loadCatalog(); const c = st.campaign;
  const activeClocks = Object.entries(st.clocks).filter(([, v]) => v.active).length;
  const pending = st.activeEvents.filter(a => a.status === "proposed" || a.status === "approved").length;
  const chains = st.activeEvents.length;
  const uniq = uniqueReport(st);
  return `${!c.started ? `<div class="nycsim-box"><strong>Требуется первичная настройка.</strong> Генерация событий не запускается до выбора даты, времени и района. <button data-act="setup">Открыть окно настройки</button></div>` : ""}
  <h2>Обзор города</h2>
  <table class="nycsim-tbl"><tbody>
  <tr><td><strong>Игровая дата</strong></td><td>${esc(c.date || "—")}</td><td><strong>Внутриигровое время</strong></td><td>${esc(c.time || "—")} ${c.time ? `(${esc(PERIOD_NAMES[periodOf(c.time)])})` : ""}</td></tr>
  <tr><td><strong>Текущая игровая ночь</strong></td><td>№${esc(c.nightIndex ?? 0)}</td><td><strong>Текущий район</strong></td><td>${esc(cat.districtById[c.currentDistrict]?.name || "не выбран")}</td></tr>
  <tr><td><strong>Общий риск Маскарада</strong></td><td>${bar(Math.round(avgStat(st, "masquerade")), 5)}</td><td><strong>Активность Шабаша</strong></td><td>${bar(Math.round(avgStat(st, "sabbat")), 5)}</td></tr>
  <tr><td><strong>Влияние Камарильи</strong></td><td>${bar(Math.round(avgStat(st, "camarilla")), 5)}</td><td><strong>Активность Анархов</strong></td><td>${bar(Math.round(avgStat(st, "anarch")), 5)}</td></tr>
  <tr><td><strong>Активные сюжетные цепочки (события в работе)</strong></td><td>${chains}</td><td><strong>Ожидают решения ГМ</strong></td><td>${pending}</td></tr>
  <tr><td><strong>Активные часы</strong></td><td>${activeClocks} / ${Object.keys(st.clocks).length}</td><td><strong>Записей в истории</strong></td><td>${st.eventHistory.length}</td></tr>
  <tr><td><strong>UNIQUE использовано</strong></td><td>${uniq.used} из ${uniq.total}</td><td><strong>Версия состояния</strong></td><td>rev ${esc(stateRevOf(st))}</td></tr>
  </tbody></table>
  <h3>Часы (кратко)</h3>
  <table class="nycsim-tbl"><tbody>${Object.entries(st.clocks).map(([id, cl]) => `<tr><td>${esc(cat.clockById[id]?.name || id)}</td><td>${cl.active ? bar(cl.value, 6) : '<span class="nycsim-muted">выключены</span>'}</td></tr>`).join("")}</tbody></table>
  <h3>Быстрые действия</h3>
  <div><button data-act="gen">Сгенерировать событие</button><button data-act="genMulti">3 варианта</button><button data-act="neutral">Нейтральное происшествие</button><button data-act="advance">Продвинуть городское время</button><button data-act="rumorGen">Слух для текущего района</button><button data-act="genCharacter">Событие для персонажа</button><button data-act="forecast">Прогноз следующей ночи</button><button data-act="nightly">Отчёт за ночь (Nightly Report)</button><button data-act="setup">Настройка даты и района</button></div>
  <p class="nycsim-muted">Система предлагает события и последствия, окончательное решение принимает ГМ. Автоматическая симуляция без одобрения выключена по умолчанию. Прогноз следующей ночи и отчёт за ночь состояние мира не меняют.</p>`;
}

function tabEvents(st) {
  const cat = loadCatalog();
  const res = requireStarted(st) ? eligibleEvents(st, { mode: "quick" }) : { items: [], district: st.campaign.currentDistrict, period: periodOf(st.campaign.time || "22:00") };
  const fl = _evFilter;
  const list = st.activeEvents.filter(a => {
    const ev = cat.eventById[a.eventId];
    const rep = ev?.repeat || a.repeat || "repeatable";
    if (fl.repeat !== "all" && rep !== fl.repeat) return false;
    if (fl.status !== "all" && a.status !== fl.status) return false;
    return true;
  });
  const rows = list.map(rec => proposalCard(rec, cat.eventById[rec.eventId], true)).join("");
  const uniq = uniqueReport(st);
  const repSel = ["all", "repeatable", "rare", "significant", "unique"].map(k => `<option value="${k}" ${fl.repeat === k ? "selected" : ""}>${k === "all" ? "все типы" : esc(REPEAT_LABELS[k])}</option>`).join("");
  const stSel = ["all", "proposed", "approved", "active"].map(k => `<option value="${k}" ${fl.status === k ? "selected" : ""}>${k === "all" ? "все статусы" : esc(EVENT_STATUS_NAMES[k])}</option>`).join("");
  return `<h2>Случайные события</h2>
  <div><button data-act="gen">Сгенерировать событие</button><button data-act="genMulti">Сгенерировать несколько вариантов</button><button data-act="genCategory">Событие по категории</button><button data-act="genCharacter">Событие для игрового персонажа</button><button data-act="genDistrict">Событие по району</button><button data-act="neutral">Нейтральное происшествие</button><button data-act="advance">Продвинуть городское время</button><button data-act="forecast">Прогноз следующей ночи</button><button data-act="nightly">Отчёт за ночь</button><button data-act="rumorGen">Слух для текущего района</button></div>
  <p class="nycsim-muted">Текущий район: ${esc(cat.districtById[st.campaign.currentDistrict]?.name || "—")} · Время: ${esc(st.campaign.time || "—")} (${esc(PERIOD_NAMES[res.period])}) · Подходящих событий в каталоге: ${res.items.length} · Активных линий: ${Object.entries(st.configuration.personalLines || {}).filter(([, v]) => v).map(([k]) => k).join(", ") || "нет"}</p>
  <p>Фильтрация предложений: <select data-act="evFilter" data-key="repeat">${repSel}</select> <select data-act="evFilter" data-key="status">${stSel}</select> <span class="nycsim-muted">UNIQUE использовано: ${uniq.used} из ${uniq.total} (вкладка «UNIQUE»)</span></p>
  <h3>Ожидают решения ГМ (${list.length} из ${st.activeEvents.length})</h3>
  ${rows || '<p><em>Предложений пока нет или они скрыты фильтром. Нажмите «Сгенерировать событие», «Нейтральное происшествие» или «Продвинуть городское время».</em></p>'}
  <p class="nycsim-muted">Жизненный цикл: предложено → принято → происходит → разрешено; отложено и отклонено уходят в историю. Простое предложение не меняет состояние мира. Уникальное событие расходуется только после применения исхода.</p>`;
}

function tabUnique(st) {
  const rep = uniqueReport(st);
  const inWork = rep.list.filter(x => ["proposed", "approved", "active"].includes(x.status)).length;
  const fl = _uniqueFilter;
  const list = rep.list.filter(x => fl === "all" || (fl === "used" && x.status === "done") || (fl === "unused" && x.status !== "done"));
  const rows = list.map(x => `<tr><td><strong>${esc(x.id)}</strong></td><td>${esc(x.title)}<br><span class="nycsim-muted">${esc(CAT_NAMES[x.cat] || x.cat)}</span></td><td>${x.reqLine ? `Линия «${esc(loadCatalog().meta?.characters?.[x.reqLine]?.name || x.reqLine)}»${x.blockedLine ? `<br><span class="nycsim-muted">${esc(x.blockedLine)}</span>` : ""}` : "—"}</td><td><span class="nycsim-pill"${x.status === "done" ? ' style="border-color:#d9b56b;color:#d9b56b"' : ""}>${esc(x.statusLabel)}</span>${x.at ? `<br><span class="nycsim-muted">${esc(String(x.at).replace("T", " ").slice(0, 16))}${x.night != null ? `, ночь №${esc(x.night)}` : ""}</span>` : ""}</td><td>${(x.status === "done" || ["proposed", "approved", "active"].includes(x.status)) ? `<button data-act="uniqueReset" data-id="${esc(x.id)}">Сбросить UNIQUE</button>` : ""}<button data-act="openPage" data-key="${esc(x.id)}">Запись</button></td></tr>`).join("");
  const log = (st.changeLog || []).filter(l => l.type === "unique").slice(0, 12).map(l => `<li>${esc(String(l.at).replace("T", " ").slice(0, 16))} (ночь №${esc(l.night)}): ${esc(l.text)}</li>`).join("");
  return `<h2>UNIQUE — уникальные события</h2>
  <p><strong>Счётчик использованных UNIQUE:</strong> ${rep.used} из ${rep.total} · <strong>Не использовано:</strong> ${rep.unused} · <strong>Предложено / одобрено / активно:</strong> ${inWork}</p>
  <p class="nycsim-muted">UNIQUE-событие может произойти только один раз за всю хронику. Предложение и одобрение НЕ расходуют его: статус «Завершено» ставится только после применения исхода. Повторный запуск — только ручным сбросом ГМ с подтверждением; каждая операция записывается в историю.</p>
  <p>Фильтр UNIQUE: <select data-act="uniqueFilter"><option value="all" ${fl === "all" ? "selected" : ""}>все уникальные</option><option value="unused" ${fl === "unused" ? "selected" : ""}>не использованные</option><option value="used" ${fl === "used" ? "selected" : ""}>использованные</option></select> <span class="nycsim-muted">Показано: ${list.length} из ${rep.total}</span></p>
  <table class="nycsim-tbl"><tbody><tr><th>ID</th><th>Событие</th><th>Условие линии</th><th>Статус</th><th>Действия</th></tr>${rows || '<tr><td colspan="5"><em>Нет событий по фильтру.</em></td></tr>'}</tbody></table>
  <h3>Журнал операций UNIQUE</h3>${log ? `<ul>${log}</ul>` : "<p><em>Операций пока не было.</em></p>"}
  <p class="nycsim-muted">Сброс UNIQUE дополнительно фиксируется в общей истории событий со статусом «Сброс UNIQUE».</p>`;
}

function tabDistricts(st) {
  const cat = loadCatalog();
  const head = STAT_ORDER.map(k => `<th>${esc(STAT_NAMES[k])}</th>`).join("");
  const rows = cat.districts.map(d => { const ds = st.districts[d.id]; return `<tr><td><strong>${esc(d.name)}</strong></td>${STAT_ORDER.map(k => `<td>${ds[k]}</td>`).join("")}<td><button data-act="districtMode" data-id="${d.id}">События района</button><button data-act="districtEdit" data-id="${d.id}">Изменить</button><button data-act="openPage" data-key="district:${d.id}">Профиль</button></td></tr>`; }).join("");
  return `<h2>Районы</h2><p class="nycsim-muted">Показатели 0–5. Изменения вносятся ГМ вручную с подтверждением. Начальные значения (2–3) — условная игровая абстракция.</p>
  <table class="nycsim-tbl"><tbody><tr><th>Район</th>${head}<th>Действия</th></tr>${rows}</tbody></table>`;
}

function tabFactions(st) {
  const cat = loadCatalog();
  const head = FSTAT_ORDER.map(k => `<th>${esc(FSTAT_NAMES[k])}</th>`).join("");
  const rows = cat.factions.map(f => { const fs = st.factions[f.id]; const terr = Object.entries(fs.territory || {}).filter(([, v]) => v >= 3).map(([d, v]) => `${cat.districtById[d]?.name || d} ${v}`).join(", "); return `<tr><td><strong>${esc(f.name)}</strong></td>${FSTAT_ORDER.map(k => `<td>${fs[k]}</td>`).join("")}<td>${esc(terr || "—")}<br><span class="nycsim-muted">Планы: ${esc(f.plans.map(p => `${p.name} (${p.priority})`).join("; "))}</span></td><td><button data-act="factionEdit" data-id="${f.id}">Изменить</button><button data-act="openPage" data-key="faction:${f.id}">Профиль</button></td></tr>`; }).join("");
  const relRows = st.relationships.map((r, i) => `<tr><td>${esc(r.a)}</td><td>${esc(r.b)}</td><td>${esc(r.type)}</td><td>${r.value > 0 ? "+" : ""}${r.value} — ${esc(REL_SCALE[String(clamp(r.value, -3, 3))] || "")}</td><td>${esc(r.note || "")}</td><td><button data-act="relationEdit" data-idx="${i}">Изменить</button><button data-act="relationDelete" data-idx="${i}">Удалить</button></td></tr>`).join("");
  return `<h2>Фракции</h2><p class="nycsim-muted">Показатели 0–5. Скрытые планы не запускаются автоматически: у каждого плана есть условие, приоритет, таймер и блокировка (см. профиль фракции).</p>
  <table class="nycsim-tbl"><tbody><tr><th>Фракция</th>${head}<th>Территории и планы</th><th>Действия</th></tr>${rows}</tbody></table>
  <h3>Активные отношения и граф связей</h3>
  <table class="nycsim-tbl"><tbody><tr><th>Кто</th><th>С кем</th><th>Тип</th><th>Значение (−3…+3)</th><th>Комментарий</th><th></th></tr>${relRows || '<tr><td colspan="6"><em>Связей нет.</em></td></tr>'}</tbody></table>
  <div><button data-act="relationAdd">Добавить связь</button></div>`;
}

function tabClocks(st) {
  const cat = loadCatalog();
  const blocks = cat.clocks.map(c => { const cl = st.clocks[c.id]; const next = c.stages.find(s => cl.value < s.to) || c.stages[c.stages.length - 1]; const end = c.stages[c.stages.length - 1]; return `<div class="nycsim-box"><strong>${esc(c.name)}</strong> — ${cl.active ? bar(cl.value, 6) : '<span class="nycsim-muted">выключены (требуется согласие ГМ)</span>'} <button data-act="clockEdit" data-id="${c.id}">Изменить</button> <button data-act="openPage" data-key="clock:${c.id}">Подробно</button>
  <div class="nycsim-muted">${esc(c.desc)}</div>
  <div><strong>Что увеличивает:</strong> ${esc((c.grow || [])[0] || "—")}</div>
  <div><strong>Следующая стадия (${esc(next.name)}):</strong> ${esc(next.text)}</div>
  <div><strong>При заполнении (6):</strong> ${esc(end.text)}</div></div>`; }).join("");
  return `<h2>Сюжетные часы</h2><p class="nycsim-muted">Шкала 0–6. Часы не изменяются без одобрения мастера; события лишь предлагают изменения.</p>${blocks}`;
}

function tabNpc(st) {
  const cat = loadCatalog();
  const fl = _npcFilter;
  const q = String(fl.q || "").toLowerCase();
  const list = cat.npcs.filter(n => {
    const s = st.npcStates[n.name] || {};
    if (fl.status !== "all" && (s.status || n.status) !== fl.status) return false;
    if (fl.faction !== "all" && n.faction !== fl.faction) return false;
    if (q && !(`${n.name} ${n.role || ""} ${n.plans || ""} ${(n.links || []).join(" ")} ${s.note || ""} ${s.lastEvent || ""}`.toLowerCase().includes(q))) return false;
    return true;
  });
  const recentFor = (name) => (st.eventHistory || []).filter(h => `${h.title || ""} ${h.participants || ""} ${h.summary || ""}`.includes(name)).slice(0, 2).map(h => `${h.date} ${h.time || ""} · ${h.eventId} — ${h.outcomeName || EVENT_STATUS_NAMES[h.status] || h.status}`);
  const statusSel = ["all", ...Object.keys(STATUS_NAMES)].map(k => `<option value="${k}" ${fl.status === k ? "selected" : ""}>${k === "all" ? "все статусы" : esc(STATUS_NAMES[k])}</option>`).join("");
  const facSel = [`<option value="all" ${fl.faction === "all" ? "selected" : ""}>все фракции</option>`].concat(cat.factions.map(f => `<option value="${f.id}" ${fl.faction === f.id ? "selected" : ""}>${esc(f.name)}</option>`)).join("");
  const rows = list.map(n => {
    const s = st.npcStates[n.name] || {};
    const rec = recentFor(n.name);
    return `<tr><td><strong>${esc(n.name)}</strong><br><span class="nycsim-muted">${esc(cat.factionById[n.faction]?.name || "—")}</span></td><td>${esc(STATUS_NAMES[s.status] || s.status || "—")}</td><td>${esc(cat.districtById[s.location || n.location]?.name || "—")}</td><td>${esc(n.role || "")}</td><td>${esc((n.links || []).join(", ") || "—")}</td><td>${esc(n.plans || "—")}</td><td>${esc(s.lastEvent || "—")}${rec.length ? `<br><span class="nycsim-muted">${rec.map(esc).join("<br>")}</span>` : ""}</td><td><button data-act="npcEdit" data-name="${esc(n.name)}">Изменить</button></td></tr>`;
  }).join("");
  return `<h2>NPC</h2><p class="nycsim-muted">Панель меняет только состояние в симуляции (статус, локация, заметка). Actor и токены не изменяются и не перемещаются без подтверждения ГМ.</p>
  <p>Поиск: <input type="text" data-act="npcFilter" data-key="q" value="${esc(fl.q)}" placeholder="имя, роль, план, связь, заметка"> <select data-act="npcFilter" data-key="status">${statusSel}</select> <select data-act="npcFilter" data-key="faction">${facSel}</select> <button data-act="npcClear">Сбросить фильтры</button></p>
  <p class="nycsim-muted">Показано: ${list.length} из ${cat.npcs.length}. Поиск применяется по Enter или после выхода из поля.</p>
  <table class="nycsim-tbl"><tbody><tr><th>Имя</th><th>Состояние</th><th>Последняя локация</th><th>Роль</th><th>Связи</th><th>Активные планы</th><th>Последнее событие / история</th><th></th></tr>${rows || '<tr><td colspan="8"><em>Нет NPC по фильтру.</em></td></tr>'}</tbody></table>`;
}

function tabRumors(st) {
  const cat = loadCatalog();
  const cf = st.configuration;
  const fl = _rumorFilter;
  const statusSel = ["all", "inactive", "active", "confirmed", "denied"].map(k => `<option value="${k}" ${fl.status === k ? "selected" : ""}>${k === "all" ? "все статусы" : esc(RUMOR_STATUS_NAMES[k])}</option>`).join("");
  const catSel = ["all", "vampire", "crime", "social", "supernatural", "police", "faction"].map(k => `<option value="${k}" ${fl.cat === k ? "selected" : ""}>${k === "all" ? "все категории" : esc(RUMOR_CAT_NAMES[k])}</option>`).join("");
  const distSel = [`<option value="all" ${fl.district === "all" ? "selected" : ""}>все районы</option>`].concat(cat.districts.map(d => `<option value="${d.id}" ${fl.district === d.id ? "selected" : ""}>${esc(d.name)}</option>`)).join("");
  const list = cat.rumors.filter(r => {
    const e = rumorEntry(st, r.id); const status = e?.status || "inactive";
    if (fl.status !== "all" && status !== fl.status) return false;
    if (fl.cat !== "all" && r.cat !== fl.cat) return false;
    if (fl.district !== "all" && !r.districts.includes(fl.district)) return false;
    return true;
  });
  const rows = list.map(r => {
    const e = rumorEntry(st, r.id); const status = e?.status || "inactive";
    const ds = (e?.districts || []).map(d => cat.districtById[d]?.name || d).join(", ") || "—";
    return `<tr><td><strong>${esc(r.id)}</strong><br><span class="nycsim-muted">${esc(RUMOR_CAT_NAMES[r.cat])}</span></td><td>${esc(r.text)}<br><span class="nycsim-muted">Источник: ${esc(r.source)} · Районы: ${esc(ds)}</span></td><td>${esc(TRUTH_NAMES[r.truth])}<br><span class="nycsim-muted">${esc(r.content)}</span></td><td>${esc(RUMOR_STATUS_NAMES[status] || status)}</td><td><button data-act="rumorSpread" data-id="${r.id}">Распространить</button><button data-act="rumorConfirm" data-id="${r.id}">Подтвердить</button><button data-act="rumorDeny" data-id="${r.id}">Опровергнуть</button><button data-act="rumorHide" data-id="${r.id}">Скрыть</button><button data-act="rumorPublish" data-id="${r.id}">Показать игрокам</button></td></tr>`;
  }).join("");
  return `<h2>Слухи: NEW YORK — RUMOR NETWORK</h2>
  <div><button data-act="rumorGen">Сгенерировать слух для текущего района</button></div>
  <p>Фильтры: <select data-act="rumorFilter" data-key="status">${statusSel}</select> <select data-act="rumorFilter" data-key="cat">${catSel}</select> <select data-act="rumorFilter" data-key="district">${distSel}</select></p>
  <p class="nycsim-muted">Достоверность видна только ГМ и никогда не публикуется. Лимит распространения: не более ${esc(cf.rumorSpreadLimit)} районов на слух. Показано: ${list.length} из ${cat.rumors.length}.</p>
  <table class="nycsim-tbl"><tbody><tr><th>ID</th><th>Текст и источник</th><th>Достоверность (ГМ)</th><th>Статус</th><th>Действия</th></tr>${rows}</tbody></table>`;
}

function tabHistory(st) {
  const cat = loadCatalog(); const f = _histFilter;
  const distSel = [`<option value="all">все районы</option>`].concat(cat.districts.map(d => `<option value="${d.id}" ${f.district === d.id ? "selected" : ""}>${esc(d.name)}</option>`)).join("");
  const catSel = ["all", ...CAT_ORDER, "personal"].map(k => `<option value="${k}" ${f.category === k ? "selected" : ""}>${k === "all" ? "все категории" : esc(CAT_NAMES[k] || k)}</option>`).join("");
  const statusSel = ["all", "resolved", "deferred", "rejected", "uniqueReset"].map(k => `<option value="${k}" ${f.status === k ? "selected" : ""}>${k === "all" ? "все статусы" : esc(EVENT_STATUS_NAMES[k] || k)}</option>`).join("");
  const outSel = ["all", ...OUTCOMES.map(o => o.id)].map(k => `<option value="${k}" ${f.outcome === k ? "selected" : ""}>${k === "all" ? "любой исход" : esc(OUTCOMES.find(o => o.id === k)?.name || k)}</option>`).join("");
  const charSel = ["all", ...Object.keys(cat.meta?.characters || {})].map(k => `<option value="${k}" ${f.character === k ? "selected" : ""}>${k === "all" ? "все персонажи" : esc(cat.meta?.characters?.[k]?.name || k)}</option>`).join("");
  const rows = st.eventHistory.filter(h => {
    if (f.district !== "all" && h.district !== f.district) return false;
    if (f.category !== "all" && h.category !== f.category) return false;
    if (f.status !== "all" && h.status !== f.status) return false;
    if (f.outcome !== "all" && h.outcome !== f.outcome) return false;
    if (f.character !== "all" && h.character !== f.character) return false;
    if (f.dateFrom && String(h.date || "") < f.dateFrom) return false;
    if (f.dateTo && String(h.date || "") > f.dateTo) return false;
    if (f.q && !(`${h.eventId} ${h.title} ${h.summary || ""} ${h.participants || ""}`.toLowerCase().includes(f.q.toLowerCase()))) return false;
    return true;
  }).slice(0, 150).map(h => `<tr><td>${esc(h.date)} ${esc(h.time)}<br><span class="nycsim-muted">ночь №${esc(h.night)}</span></td><td><strong>${esc(h.eventId)} — ${esc(h.title)}</strong><br><span class="nycsim-muted">${esc(CAT_NAMES[h.category] || h.category)}${h.repeat === "unique" ? " · UNIQUE" : ""}${h.character ? ` · ${esc(cat.meta?.characters?.[h.character]?.name || h.character)}` : ""}</span></td><td>${esc(cat.districtById[h.district]?.name || h.district || "—")}</td><td>${esc(h.outcomeName || EVENT_STATUS_NAMES[h.status] || h.status || "—")}</td><td>${esc(h.summary || "")}${h.applied?.length ? `<br><span class="nycsim-muted">${esc(h.applied.join("; "))}</span>` : ""}</td><td>${h.eventId && cat.refs[h.eventId] ? `<button data-act="openPage" data-key="${esc(h.eventId)}">Запись</button>` : ""}</td></tr>`).join("");
  return `<h2>История событий</h2>
  <p>Фильтры: район <select data-act="histFilter" data-key="district">${distSel}</select> категория <select data-act="histFilter" data-key="category">${catSel}</select> статус <select data-act="histFilter" data-key="status">${statusSel}</select> исход <select data-act="histFilter" data-key="outcome">${outSel}</select> персонаж <select data-act="histFilter" data-key="character">${charSel}</select> даты <input type="date" data-act="histFilter" data-key="dateFrom" value="${esc(f.dateFrom)}"> — <input type="date" data-act="histFilter" data-key="dateTo" value="${esc(f.dateTo)}"> <input type="text" data-act="histFilter" data-key="q" value="${esc(f.q)}" placeholder="поиск по ID, названию, итогу"> <button data-act="histClear">Сбросить фильтры</button></p>
  <p class="nycsim-muted">Всего записей: ${st.eventHistory.length}. Показано: до 150. Для каждого события хранятся ID, дата, время, ночь, район, статус, участники, итог, последствия и связанные события. Записи «Сброс UNIQUE» фиксируют ручной сброс уникальных событий.</p>
  <table class="nycsim-tbl"><tbody><tr><th>Дата и время</th><th>Событие</th><th>Район</th><th>Исход / статус</th><th>Итог и последствия</th><th></th></tr>${rows || '<tr><td colspan="6"><em>Записей по фильтру нет.</em></td></tr>'}</tbody></table>`;
}

function tabSettings(st) {
  const c = st.configuration;
  const wRows = CAT_ORDER.map(k => `<tr><td>${esc(CAT_NAMES[k])}</td><td><input type="number" name="cfg_w_${k}" min="0" max="100" value="${Number(c.categoryWeights[k] ?? 0)}"></td></tr>`).join("");
  const lines = st.configuration.personalLines || {};
  const lineChk = ["vasyan", "kid", "chmorg", "penislav", "rion"].map(k => `<label><input type="checkbox" name="cfg_line_${k}" ${lines[k] ? "checked" : ""}> ${esc(loadCatalog().meta?.characters?.[k]?.name || k)}</label>`).join("");
  const ck = (n, v) => `<input type="checkbox" name="cfg_${n}" ${v ? "checked" : ""}>`;
  const health = storageHealth();
  return `<h2>Настройки симуляции</h2>
  <p class="nycsim-muted">Состояние: rev ${esc(health.rev ?? "—")}${health.empty ? " (пусто)" : health.ok ? " · OK" : " · ПОВРЕЖДЕНО"} · последнее изменение: ${esc(health.lastUpdate || "—")}${health.updatedBy?.name ? ` (${esc(health.updatedBy.name)})` : ""} · хранилище: шифрованный GM Vault (журнал «NYC SIM — PRIVATE VAULT»: AES-GCM-256 + PBKDF2-SHA-256, ключ только в памяти ГМ) · <button data-act="storageHealth">Диагностика хранилища</button> <button data-act="tab" data-tab="unique">Вкладка UNIQUE</button></p>
  <table class="nycsim-tbl"><tbody>
  <tr><th colspan="3">Веса категорий (пропорционально числу событий: 20/20/15/15/10/10/10)</th></tr>${wRows}
  <tr><td>Сила случайности (0–2)</td><td><input type="number" name="cfg_randomness" min="0" max="2" step="0.25" value="${Number(c.randomness ?? 1)}"></td><td class="nycsim-muted">1 — обычная; 0 — почти равновероятно; 2 — выраженные веса</td></tr>
  <tr><td>Cooldown повторов обычных событий (ночей)</td><td><input type="number" name="cfg_cooldown" min="0" max="30" value="${Number(c.cooldownNights ?? 3)}"></td><td class="nycsim-muted">по умолчанию 3 игровые ночи</td></tr>
  <tr><td>Cooldown редких/значимых (ночей)</td><td><input type="number" name="cfg_rareCooldown" min="0" max="60" value="${Number(c.rareCooldownNights ?? 6)}"></td><td></td></tr>
  <tr><td>Максимум происшествий за час (0–1 по умолчанию)</td><td><input type="number" name="cfg_maxPerHour" min="0" max="3" value="${Number(c.maxPerHour ?? 1)}"></td><td class="nycsim-muted">шанс off-screen события за 30–60 минут</td></tr>
  <tr><td>Максимум за 2–4 часа</td><td><input type="number" name="cfg_maxPerEvening" min="1" max="6" value="${Number(c.maxPerEvening ?? 3)}"></td><td></td></tr>
  <tr><td>Максимум происшествий за ночь</td><td><input type="number" name="cfg_maxPerNight" min="1" max="8" value="${Number(c.maxPerNight ?? 5)}"></td><td></td></tr>
  <tr><td>Между ночами (2–5 по умолчанию)</td><td><input type="number" name="cfg_maxBetweenNights" min="2" max="8" value="${Number(c.maxBetweenNights ?? 5)}"></td><td></td></tr>
  <tr><td>Активность фракций (множитель 0–2)</td><td><input type="number" name="cfg_factionActivity" min="0" max="2" step="0.25" value="${Number(c.factionActivity ?? 1)}"></td><td class="nycsim-muted">влияет на вес событий фракций и полиции/охотников</td></tr>
  <tr><td>Вероятность off-screen событий (0–2)</td><td><input type="number" name="cfg_offscreenChance" min="0" max="2" step="0.25" value="${Number(c.offscreenChance ?? 1)}"></td><td></td></tr>
  <tr><td>Лимит распространения слуха (районов)</td><td><input type="number" name="cfg_rumorSpreadLimit" min="1" max="8" value="${Number(c.rumorSpreadLimit ?? 2)}"></td><td></td></tr>
  </tbody></table>
  <h3>Персональные линии</h3><div>${lineChk}</div>
  <p class="nycsim-muted">Линия Риона включается только с согласия ГМ и при наличии Риона в игре. Личные события не запускаются автоматически, если соответствующая линия выключена.</p>
  <h3>Автономность</h3>
  <div><label>${ck("autoApprove", c.autoApprove)} Автоматическая симуляция без одобрения ГМ</label><label>${ck("manualGeneration", c.manualGeneration)} Ручная генерация</label><label>${ck("offscreenReports", c.offscreenReports)} Отчёты об off-screen событиях</label><label>${ck("autoApplyConsequences", c.autoApplyConsequences)} Автоматически применять последствия</label><label>${ck("autoPersonalEvents", c.autoPersonalEvents)} Случайные личные события для активных линий</label></div>
  <div><button data-act="settingsSave">Сохранить настройки</button><button data-act="setup">Дата, время, район (первичная настройка)</button></div>
  <h3>Резервные копии, экспорт и импорт</h3>
  <div><button data-act="backup">Создать резервную копию</button><button data-act="restore">Восстановить из копии</button><button data-act="export">Экспорт JSON</button><button data-act="import">Импорт JSON</button><button data-act="reset">Сброс всех данных…</button><button data-act="forecast">Прогноз следующей ночи</button><button data-act="nightly">Отчёт за ночь</button></div>
  <p class="nycsim-muted">Автоматический снимок создаётся перед применением исхода, продвижением времени, изменением районов/фракций/часов/NPC/связей, перенастройкой, импортом и восстановлением. Хранятся 10 последних копий. Импорт JSON показывает предварительный просмотр и требует подтверждения; без подтверждения кампания не заменяется. При конфликте версий (вторая сессия ГМ) устаревшее сохранение отклоняется, история не теряется.</p>`;
}

class SimDashboard extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "nycsim-dashboard",
    classes: ["nycsim-app"],
    window: { title: "NEW YORK — CITY SIMULATION CONTROL CENTER", resizable: true },
    position: { width: 1080, height: 780 },
  };
  async _renderHTML() {
    const st = getState();
    const div = document.createElement("div");
    div.className = "nycsim";
    div.style.cssText = "height:100%;overflow:auto;padding:8px 10px;box-sizing:border-box";
    if (!vaultReady()) {
      div.innerHTML = SIM_CSS + vaultLockedPanel();
      // The locked panel keeps its own buttons working (Разблокировать / Посмотреть публичные данные) and blocks any other GM action.
      div.addEventListener("click", (ev) => { const b = ev.target.closest("[data-act]"); if (!b || b.tagName === "SELECT" || b.tagName === "INPUT") return; ev.preventDefault(); ev.stopPropagation(); this._act(b, div).catch((e) => { console.error("NYCSIM locked action", e); }); });
      return div;
    }
    if (!st) { div.innerHTML = SIM_CSS + `<div class="nycsim-box"><strong>Хранилище не найдено.</strong> Запустите макрос «NYC SIM — INIT».</div>`; return div; }
    const v = validateStoredState(st);
    if (!v.ok) { div.innerHTML = SIM_CSS + `<div class="nycsim-box"><strong>Хранилище повреждено.</strong> ${esc(v.issue)} Автоматический сброс не выполнен. <button data-act="storageHealth">Диагностика и восстановление</button></div>`; return div; }
    const tab = TABS.some(t => t[0] === _dashTab) ? _dashTab : "overview";
    let body = "";
    try {
      body = tab === "overview" ? tabOverview(st) : tab === "events" ? tabEvents(st) : tab === "unique" ? tabUnique(st) : tab === "districts" ? tabDistricts(st) : tab === "factions" ? tabFactions(st) : tab === "clocks" ? tabClocks(st) : tab === "npc" ? tabNpc(st) : tab === "rumors" ? tabRumors(st) : tab === "history" ? tabHistory(st) : tab === "vault" ? tabVault(st) : tabSettings(st);
    } catch (e) { console.error("NYCSIM tab render", e); body = `<div class="nycsim-box">Ошибка отрисовки вкладки: ${esc(e.message)}</div>`; }
    const tabsHtml = TABS.map(([k, n]) => `<button class="nycsim-tab ${k === tab ? "active" : ""}" data-act="tab" data-tab="${k}">${esc(n)}</button>`).join("");
    div.innerHTML = `${SIM_CSS}<div class="nycsim-tabs">${tabsHtml}</div>${body}`;
    const onErr = (e) => { console.error("NYCSIM action", e); handleEngineError(e); };
    div.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-act]"); if (!b || b.tagName === "SELECT" || b.tagName === "INPUT") return;
      ev.preventDefault(); ev.stopPropagation();
      this._act(b, div).catch(onErr);
    });
    div.addEventListener("change", (ev) => {
      const b = ev.target.closest("select[data-act], input[data-act]"); if (!b) return;
      this._act(b, div).catch(onErr);
    });
    return div;
  }
  _replaceHTML(result, content) { content.replaceChildren(result); }
  async _act(el, root) {
    if (!requireGM()) return;
    const act0 = el.dataset.act;
    if (act0 === "vaultLock") { vaultLock(); return; }
    if (!vaultReady()) {
      if (act0 === "vaultUnlock") { const r = await flowVaultUnlock(); if (r && r.ok) { try { await ensureState(); } catch (e) { await handleEngineError(e); return; } } refreshDash(); return; }
      if (act0 === "vaultPublic") { await openVaultPublic(); return; }
      notify(VAULT_LOCKED_MSG, "warn"); return;
    }
    const st = getState(); if (!st) { notify("Хранилище не найдено. Запустите NYC SIM — INIT.", "error"); return; }
    const act = el.dataset.act; const id = el.dataset.id; const key = el.dataset.key; const uidx = el.dataset.uid; const idx = el.dataset.idx != null ? Number(el.dataset.idx) : null; const nm = el.dataset.name;
    const rec = uidx ? st.activeEvents.find(a => a.uid === uidx) : null;
    const cat = loadCatalog();
    switch (act) {
      case "tab": setDashTab(el.dataset.tab); break;
      case "vaultDoc": if (key) await openVaultSecret(key); break;
      case "vaultBackup": await flowVaultBackup(); break;
      case "vaultRestore": await flowVaultRestore(); break;
      case "vaultRekey": await flowVaultRekey(); break;
      case "setup": await openSetup(st, { firstRun: !st.campaign.started }); break;
      case "gen": await flowQuickEvent(st, { source: "dashboard" }); break;
      case "genMulti": await flowQuickEvent(st, { multi: true, count: 3, source: "multi" }); break;
      case "genCategory": await flowCategory(st); break;
      case "genCharacter": await flowCharacter(st); break;
      case "neutral": await flowNeutralProposal(getState()); break;
      case "forecast": await flowForecast(getState()); break;
      case "nightly": await flowNightlyReport(getState()); break;
      case "genDistrict": {
        const opts = cat.districts.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join("");
        const choice = await dlg({ title: "Событие по району", content: `<div class="nycsim"><p>Выберите район — откроется профиль района, активные фракции, NPC, недавние события, слухи и подходящие происшествия.</p><select name="d">${opts}</select></div>`, width: 520, buttons: confirmButtons("Открыть район", (r) => r.querySelector('[name="d"]').value) });
        if (choice) await flowDistrictMode(st, choice);
        break;
      }
      case "advance": await flowAdvanceTime(st); break;
      case "rumorGen": await flowRumorNetwork(st); break;
      case "accept": if (rec) { await setRecordStatus(st, rec, "approved"); notify("Событие принято."); } break;
      case "active": if (rec) { await setRecordStatus(st, rec, "active"); notify("Событие запущено (происходит)."); } break;
      case "defer": if (rec) { await setRecordStatus(st, rec, "deferred"); notify("Событие отложено (в историю)."); } break;
      case "reject": if (rec) { await setRecordStatus(st, rec, "rejected"); notify("Событие отклонено (в историю)."); } break;
      case "reroll": if (rec) { await flowReroll(st, rec); } break;
      case "resolve": if (rec) { if (rec.status === "proposed") await setRecordStatus(st, rec, "approved"); await openResolve(st, rec); } break;
      case "view": if (rec) await openProposal(st, rec, refreshDash); break;
      case "publish": if (rec) await publishPlayerHook(rec); break;
      case "continue": if (rec) await openContinueDialog(st, rec); break;
      case "districtEdit": if (id) await openDistrictEdit(st, id); break;
      case "districtMode": if (id) await flowDistrictMode(st, id); break;
      case "factionEdit": if (id) await openFactionEdit(st, id); break;
      case "clockEdit": if (id) await openClockEdit(st, id); break;
      case "npcEdit": if (nm) await openNpcEdit(st, nm); break;
      case "relationEdit": if (idx != null) await openRelationEdit(st, idx); break;
      case "relationAdd": await openRelationEdit(st, -1); break;
      case "relationDelete": if (idx != null) await openRelationDelete(st, idx); break;
      case "openPage": if (key) await openJournalPage(key); break;
      case "rumorSpread": if (id) await flowRumorSpread(st, id); break;
      case "rumorConfirm": if (id) await flowRumorStatus(st, id, "confirmed"); break;
      case "rumorDeny": if (id) await flowRumorStatus(st, id, "denied"); break;
      case "rumorHide": if (id) await flowRumorStatus(st, id, "inactive"); break;
      case "rumorPublish": if (id) { const r = cat.rumorById[id]; if (r) await publishRumor(r); } break;
      case "rumorFilter": if (key) { _rumorFilter[key] = el.value; } break;
      case "histFilter": if (key) { _histFilter[key] = el.value; } break;
      case "histClear": Object.assign(_histFilter, { district: "all", category: "all", status: "all", outcome: "all", character: "all", q: "", dateFrom: "", dateTo: "" }); break;
      case "evFilter": if (key) { _evFilter[key] = el.value; } break;
      case "uniqueFilter": _uniqueFilter = el.value || "all"; break;
      case "uniqueReset": if (id) await flowResetUnique(getState(), id); break;
      case "npcFilter": if (key) { _npcFilter[key] = el.value; } break;
      case "npcClear": Object.assign(_npcFilter, { q: "", status: "all", faction: "all" }); break;
      case "storageHealth": await flowStorageHealth(); break;
      case "settingsSave": await saveSettings(st, root); break;
      case "backup": await flowBackup(getState()); break;
      case "restore": await flowRestore(getState()); break;
      case "export": { const x = await exportStateJson(getState()); notify("Зашифрованный экспорт JSON: " + x.fname); break; }
      case "import": await flowImport(getState()); break;
      case "reset": await flowReset(getState()); break;
      default: notify("Неизвестное действие: " + act, "warn");
    }
    this.render();
  }
}

async function openDashboard(tab = null) {
  if (!requireGM()) return null;
  if (!vaultReady()) {
    if (!vaultExists()) { notify("NYC SIM: GM Vault не найден. Установите защищённый слой V1.2.", "error"); return null; }
    if (tab) setDashTab(tab);
    if (!_dash) { _dash = new SimDashboard(); await _dash.render({ force: true }); }
    else { if (!_dash.rendered) await _dash.render({ force: true }); else _dash.render(); try { _dash.bringToTop(); } catch (e) {} }
    const r = await flowVaultUnlock();
    if (!r || !r.ok) { refreshDash(); return _dash; }
    try { await ensureState(); } catch (e) { await handleEngineError(e); return _dash; }
    _dash.render(); return _dash;
  }
  try { await ensureState(); } catch (e) { await handleEngineError(e); return null; }
  if (tab) setDashTab(tab);
  const st = getState();
  if (!st.campaign.started) {
    const ok = await openSetup(st, { firstRun: true });
    if (!ok) notify("Настройка не завершена: генерация событий недоступна до выбора даты, времени и района.", "warn");
  }
  if (!_dash) { _dash = new SimDashboard(); await _dash.render({ force: true }); }
  else { if (!_dash.rendered) await _dash.render({ force: true }); else _dash.render(); try { _dash.bringToTop(); } catch (e) {} }
  return _dash;
}

// --------------------------------------------------------------- API ----
async function initSystem() {
  let st;
  if (!vaultReady()) {
    if (!vaultExists()) { notify("NYC SIM: GM Vault не найден. Установите защищённый слой V1.2.", "error"); return { ok: false, error: "NO_VAULT" }; }
    const r = await flowVaultUnlock(); if (!r || !r.ok) return { ok: false, error: "VAULT_LOCKED" };
  }
  try { st = await ensureState(); } catch (e) { await handleEngineError(e); return { ok: false, error: e?.message || String(e) }; }
  const chk = checkInstallation();
  if (!chk.ok) {
    notify(`NYC SIM INIT: проверка не пройдена. Журналы: отсутствуют ${chk.missingJournals.length}; макросы: отсутствуют ${chk.missingMacros.length}; события: ${chk.counts.events}; слухи: ${chk.counts.rumors}.`, "error");
    console.warn("NYCSIM INIT", chk);
    return chk;
  }
  notify(`NYC SIM INIT v${SIM_VERSION}: OK. Схема v1 (rev ${chk.stateRev ?? "—"}), событий ${chk.counts.events}, уникальных ${chk.counts.unique}, персональных ${chk.counts.personal}, слухов ${chk.counts.rumors}, районов ${chk.counts.districts}, фракций ${chk.counts.factions}, часов ${chk.counts.clocks}.`);
  if (!st.campaign.started) { await openSetup(st, { firstRun: true }); }
  else { await openSetup(st, {}); } // status window: current date/time/district/night + Dashboard + reconfiguration with confirmation
  return chk;
}
async function requireLineOrSetup(st, extra) { if (!requireGM()) return null; if (!requireStarted(st)) { if (!(await openSetup(st, { firstRun: true }))) return null; return getState(); } return st; }

const NYCSIM = {
  version: SIM_VERSION,
  init: async () => { if (!requireGM()) return { ok: false, error: "GM only" }; return await initSystem(); },
  openDashboard: async () => { if (!requireGM()) return null; return await openDashboard(); },
  rollEvent: async () => { if (!requireGM()) return; const st = await requireLineOrSetup(getState()); if (st) await flowQuickEvent(st, { source: "macro" }); },
  advanceTime: async () => { if (!requireGM()) return; const st = await requireLineOrSetup(getState()); if (st) await flowAdvanceTime(st); },
  resolveEvent: async (uidArg = null) => {
    if (!requireGM()) return;
    const st = await ensureState(); await requireLineOrSetup(st);
    const rec = uidArg ? findRecord(getState(), uidArg) : (getState().activeEvents.find(a => a.status === "approved" || a.status === "active") || getState().activeEvents.find(a => a.status === "proposed") || getState().activeEvents[0]);
    if (!rec) { notify("Нет событий для разрешения. Сначала сгенерируйте событие.", "warn"); return; }
    if (rec.status === "proposed") await setRecordStatus(getState(), rec, "approved");
    await openResolve(getState(), rec); refreshDash();
  },
  updateDistrict: async (districtId = null) => {
    if (!requireGM()) return;
    const st = await ensureState(); const cat = loadCatalog();
    if (!districtId) {
      const opts = cat.districts.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join("");
      districtId = await dlg({ title: "NYC SIM — UPDATE DISTRICT", content: `<div class="nycsim"><p>Выберите район для изменения показателей:</p><select name="d">${opts}</select></div>`, width: 480, buttons: confirmButtons("Далее", (r) => r.querySelector('[name="d"]').value) });
      if (!districtId) return;
    }
    await openDistrictEdit(st, districtId); refreshDash();
  },
  updateFaction: async (factionId = null) => {
    if (!requireGM()) return;
    const st = await ensureState(); const cat = loadCatalog();
    if (!factionId) {
      const opts = cat.factions.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join("");
      factionId = await dlg({ title: "NYC SIM — UPDATE FACTION", content: `<div class="nycsim"><p>Выберите фракцию для изменения показателей:</p><select name="f">${opts}</select></div>`, width: 480, buttons: confirmButtons("Далее", (r) => r.querySelector('[name="f"]').value) });
      if (!factionId) return;
    }
    await openFactionEdit(st, factionId); refreshDash();
  },
  rumorNetwork: async () => { if (!requireGM()) return; const st = await requireLineOrSetup(getState()); if (st) await flowRumorNetwork(st); },
  backup: async () => { if (!requireGM()) return; const st = await ensureState(); await flowBackup(st); },
  restore: async () => { if (!requireGM()) return; const st = await ensureState(); await flowRestore(st); },
  nightlyReport: async (night = null) => { if (!requireGM()) return null; const st = await ensureState(); return await flowNightlyReport(st, night); },
  forecast: async () => { if (!requireGM()) return null; return await flowForecast(await ensureState()); },
  resetUnique: async (evId) => { if (!requireGM()) return false; return await flowResetUnique(await ensureState(), evId); },
  storageHealth: async () => { if (!requireGM()) return null; await flowStorageHealth(); },
  reportError: async (e) => { if (game.user?.isGM) await handleEngineError(e); },
  _api: {
    getState, ensureState, reloadState, saveState, saveStateAndMirror, loadCatalog, defaultConfig, buildInitialState, checkInstallation,
    validateStoredState, storageHealth, stateRevOf, logChange,
    eligibleEvents, proposeEvents, resolveEventRecord, applyConsequences, eventWeight, eventEligibility, buildContext, explainEvent,
    advanceClock, minutesToNextNight, planOffscreenCount, pickRumorForContext, spreadRumor, setRumorState, rumorStatus, rumorEntry,
    uniqueStatus, uniqueReport, forecastNextNight, nextNightStart, buildNightlyReport, flowNightlyReport, findNightlyPage, flowForecast, flowResetUnique, flowNeutralProposal,
    handleEngineError, storageErrorDialog, flowStorageHealth,
    backupState, restoreBackup, getBackups, validateImport, exportStateJson, publishPlayerHook, publishRumor,
    openSetup, openInitStatus, openResolve, openProposal, openDashboard, openEditProposal, flowQuickEvent, flowCategory, flowCharacter,
    flowDistrictMode, flowAdvanceTime, flowRumorNetwork, flowRumorSpread, flowBackup, flowRestore, flowImport, flowReset,
    flowReroll, saveSettings, setRecordStatus, makeProposalData, summarizeCons, buildChangesFromRows, lineActive, syncClocksWithLines,
    updateHistoryMirror, updateStateJournalMirror, refreshDash, setDashTab, getDashboard: () => _dash, NEUTRAL_EVENT, NEUTRAL_EVENTS, pickNeutral, OUTCOMES,
    NIGHTLY_JOURNAL_NAME, NIGHTLY_JOURNAL_NAME_ALIAS: NIGHTLY_JOURNAL_NAME,
  },
};
globalThis.NYCSIM = NYCSIM;
