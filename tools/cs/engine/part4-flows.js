// -------------------------------------------------------------- flows ----
async function flowQuickEvent(st, opts = {}) {
  if (!requireStarted(st)) { if (!(await openSetup(st, { firstRun: true }))) return null; st = getState(); }
  const cat = loadCatalog();
  const res = await eligibleEvents(st, { mode: opts.mode || "quick", category: opts.category || null, character: opts.character || null, district: opts.district || null });
  if (!res.items.length) {
    const content = `${SIM_CSS}<div class="nycsim"><p>Для текущего района и состояния города нет подходящих событий. Попробовать другую категорию или запустить нейтральное городское происшествие?</p><p class="nycsim-muted">Район: ${esc(cat.districtById[res.district]?.name || res.district)} · Время: ${esc(PERIOD_NAMES[res.period])}</p></div>`;
    const choice = await dlg({ title: "Подходящих событий нет", content, width: 560, buttons: [
      { action: "neutral", label: "Предложить нейтральное происшествие", default: true, callback: () => "neutral" },
      { action: "other", label: "Другая категория", callback: () => "category" },
      { action: "cancel", label: "Закрыть", callback: () => null },
    ] });
    if (choice === "neutral") {
      const ctx = buildContext(st, { district: res.district });
      const rec = makeProposalData(st, pickNeutral(), ctx, "neutral"); rec.neutral = true; st.activeEvents.push(rec);
      await saveState(st, "neutral proposal"); await openProposal(st, rec, refreshDash);
      return rec;
    }
    if (choice === "category") return await flowCategory(st);
    return null;
  }
  const multi = opts.multi ? Math.max(1, opts.count || 3) : 1;
  if (multi > 1) {
    const out = await proposeEvents(st, { mode: opts.mode || "quick", category: opts.category || null, character: opts.character || null, district: res.district, count: multi, source: opts.source || "multi" });
    notify(`Создано предложений: ${out.proposals.length}. Они во вкладке «События».`);
    setDashTab("events"); refreshDash();
    return out.proposals;
  }
  const out = await proposeEvents(st, { mode: opts.mode || "quick", category: opts.category || null, character: opts.character || null, district: res.district, count: 1, source: opts.source || "quick" });
  if (!out.proposals.length) { notify("Подходящих событий не найдено.", "warn"); return null; }
  await openProposal(st, out.proposals[0], refreshDash);
  refreshDash();
  return out.proposals[0];
}
function rerollRecord(st, rec) {
  st.activeEvents = st.activeEvents.filter(a => a.uid !== rec.uid);
  return saveState(st, "reroll");
}
async function flowReroll(st, rec) {
  if (!rec) return;
  await rerollRecord(st, rec);
  const opts = { mode: rec.category === "personal" ? "personal" : "quick", category: rec.category === "personal" ? null : rec.category, character: rec.character, district: rec.district, count: 1, source: "reroll" };
  const out = await proposeEvents(st, opts);
  if (!out.proposals.length) { notify("Для пересоздания нет подходящих событий. Предложение удалено.", "warn"); refreshDash(); return; }
  notify("Предложение пересоздано.");
  await openProposal(st, out.proposals[0], refreshDash);
}

async function flowCategory(st) {
  if (!requireStarted(st)) { if (!(await openSetup(st, { firstRun: true }))) return; st = getState(); }
  const cats = Object.keys(CAT_NAMES).filter(k => k !== "personal").map(k => `<option value="${k}">${esc(CAT_NAMES[k])}</option>`).join("");
  const choice = await dlg({ title: "Событие по категории", content: `<div class="nycsim"><p>Выберите категорию. Район берётся текущий или подбирается подходящий.</p><p><select name="cat">${cats}</select></p></div>`, width: 480, buttons: confirmButtons("Сгенерировать", (root) => root.querySelector('[name="cat"]').value) });
  if (!choice) return;
  return await flowQuickEvent(st, { category: choice, source: "category" });
}
async function flowCharacter(st) {
  if (!requireStarted(st)) { if (!(await openSetup(st, { firstRun: true }))) return; st = getState(); }
  const cat = loadCatalog();
  const chars = cat.meta?.characters || {};
  const opts = Object.entries(chars).map(([id, c]) => `<option value="${id}">${esc(c.name)} — ${esc(c.line || "")}</option>`).join("");
  const content = `<div class="nycsim"><p>Выберите игрового персонажа для персонального события. События доступны только для активных сюжетных линий.</p><p><select name="char">${opts}</select></p>
  <p class="nycsim-muted">Если линия выключена, её можно включить здесь (кроме линии Риона — она включается только с согласия ГМ и при наличии Риона в игре).</p>
  <label><input type="checkbox" name="enable" checked> Включить линию, если она выключена (для Риона — подтверждаю согласие ГМ)</label></div>`;
  const choice = await dlg({ title: "Событие для игрового персонажа", content, width: 620, buttons: confirmButtons("Далее", (root) => ({ char: root.querySelector('[name="char"]').value, enable: !!root.querySelector('[name="enable"]').checked })) });
  if (!choice) return;
  const line = choice.char;
  if (!lineActive(st, line)) {
    if (!choice.enable) { notify("Линия этого персонажа выключена. Включите её в настройках или в окне выбора.", "warn"); return; }
    st.configuration.personalLines[line] = true; syncClocksWithLines(st); await saveState(st, "enable line " + line);
  }
  return await flowQuickEvent(st, { mode: "personal", character: line, source: "personal" });
}

// ------------------------------------------------------- Mode B: district ----
async function flowDistrictMode(st, districtId) {
  const cat = loadCatalog(); const d = cat.districtById[districtId];
  if (!d) { notify("Район не найден.", "error"); return; }
  st.campaign.currentDistrict = districtId; await saveState(st, "set current district");
  const ds = st.districts[districtId];
  const res = eligibleEvents(st, { mode: "quick", district: districtId });
  const recent = st.eventHistory.filter(h => h.district === districtId).slice(0, 5);
  const activeHere = st.activeEvents.filter(a => a.district === districtId);
  const relRumors = st.rumors.filter(r => (r.status === "active" || r.status === "confirmed") && (r.districts || []).includes(districtId));
  const npcs = cat.npcs.filter(n => (st.npcStates[n.name]?.location || n.location) === districtId);
  const factionsHere = (d.factions || []).map(fid => { const f = st.factions[fid]; return f ? `<span class="nycsim-pill">${esc(cat.factionById[fid]?.name || fid)} · влияние ${f.influence}, активность ${f.activity}, давление ${f.heat}</span>` : ""; }).join("");
  const statRows = STAT_ORDER.map(k => `<td>${esc(STAT_NAMES[k])}: <strong>${ds[k]}</strong></td>`).join("");
  const encFolder = d.encounters ? game.folders.find(f => f.type === "JournalEntry" && f.name === d.encounters) : null;
  const encList = encFolder ? game.journal.filter(j => j.folder?.id === encFolder.id).slice(0, 12).map(j => `<li>${esc(j.name)}</li>`).join("") : "";
  const chains = cat.events.filter(e => e.districts.includes(districtId)).flatMap(e => e.followUp || []).filter((v, i, a) => a.indexOf(v) === i).slice(0, 10);
  const content = `${SIM_CSS}<div class="nycsim">
    <h2>${esc(d.name)}</h2><p class="nycsim-muted">${esc(d.geo)}</p>
    <table class="nycsim-tbl"><tbody><tr>${statRows.slice(0, 4 * 50)}</tr></tbody></table>
    <table class="nycsim-tbl"><tbody><tr>${STAT_ORDER.slice(0, 4).map(k => `<td><strong>${esc(STAT_NAMES[k])}</strong>: ${ds[k]}/5</td>`).join("")}</tr><tr>${STAT_ORDER.slice(4).map(k => `<td><strong>${esc(STAT_NAMES[k])}</strong>: ${ds[k]}/5</td>`).join("")}</tr></tbody></table>
    <h3>Активные фракции</h3><p>${factionsHere || "—"}</p>
    <h3>Известные NPC (по состоянию симуляции)</h3>${npcs.length ? `<ul>${npcs.map(n => `<li>${esc(n.name)} — ${esc(STATUS_NAMES[st.npcStates[n.name]?.status || n.status] || "")}${n.role ? `, ${esc(n.role)}` : ""}</li>`).join("")}</ul>` : "<p>—</p>"}
    <h3>Недавние события района</h3>${recent.length ? `<ul>${recent.map(h => `<li>${esc(h.date)} ${esc(h.time)} — ${esc(h.eventId)} «${esc(h.title)}»: ${esc(h.outcomeName || h.status)}</li>`).join("")}</ul>` : "<p><em>В истории пока нет событий этого района.</em></p>"}
    <h3>Активные предложения и цепочки</h3>${activeHere.length ? `<ul>${activeHere.map(a => `<li>${esc(a.eventId)} «${esc(a.title)}» — ${esc(EVENT_STATUS_NAMES[a.status] || a.status)}</li>`).join("")}</ul>` : "<p>—</p>"}
    <p><strong>Возможные продолжения:</strong> ${esc(chains.join(", ") || "—")}</p>
    <h3>Слухи в районе</h3>${relRumors.length ? `<ul>${relRumors.map(r => { const rr = cat.rumorById[r.id]; return `<li>${esc(r.id)} (${esc(RUMOR_STATUS_NAMES[r.status])}): ${esc(rr?.text || "")}</li>`; }).join("")}</ul>` : "<p><em>Активных слухов нет.</em></p>"}
    <p><strong>Подходящих событий в каталоге сейчас:</strong> ${res.items.length}</p>
    ${encList ? `<h3>Готовые случайные встречи района (сохранены без изменений)</h3><ul>${encList}</ul>` : ""}
  </div>`;
  const choose = await dlg({ title: `События района: ${d.name}`, content, width: 760, buttons: [
    { action: "gen", label: "Предложить происшествие", default: true, callback: () => "gen" },
    { action: "edit", label: "Изменить показатели", callback: () => "edit" },
    { action: "profile", label: "Открыть профиль района", callback: () => "profile" },
    { action: "enc", label: "Готовые встречи", callback: () => "enc", disabled: !encFolder },
    { action: "close", label: "Закрыть", callback: () => null },
  ] });
  if (choose === "gen") { await flowQuickEvent(st, { district: districtId, source: "district" }); }
  else if (choose === "edit") { await openDistrictEdit(st, districtId); refreshDash(); }
  else if (choose === "profile") { await openJournalPage("district:" + districtId); }
  else if (choose === "enc" && encFolder) {
    const first = game.journal.find(j => j.folder?.id === encFolder.id);
    if (first) first.sheet.render(true);
  }
  refreshDash();
}

// ---------------------------------------------------- Mode C: advance time ----
async function flowAdvanceTime(st) {
  if (!requireStarted(st)) { if (!(await openSetup(st, { firstRun: true }))) return; st = getState(); }
  const content = `${SIM_CSS}<div class="nycsim"><p><strong>Текущее время:</strong> ${esc(campaignLabel(st))}</p>
  <p><select name="dur"><option value="30">30 минут</option><option value="60">1 час</option><option value="120">2 часа</option><option value="240">4 часа</option><option value="next">До следующей игровой ночи (до 18:00)</option><option value="custom">Произвольный промежуток (минуты)</option></select></p>
  <p><strong>Свои минуты:</strong> <input type="number" name="custom" min="1" max="4320" value="180"></p>
  <p class="nycsim-muted">Система предложит ограниченное число наиболее значимых off-screen происшествий (0–1 за час, 1–3 за 2–4 часа, 1–5 за ночь, 2–5 между ночами) с учётом настроек. Все они требуют одобрения ГМ.</p></div>`;
  const res = await dlg({ title: "Продвинуть городское время", content, width: 560, buttons: confirmButtons("Продвинуть и подготовить отчёт", (root) => ({ dur: root.querySelector('[name="dur"]').value, custom: Math.round(Number(root.querySelector('[name="custom"]').value) || 0) })) });
  if (!res || res.dur === "custom" && !(res.custom > 0)) { if (res) notify("Укажите положительное число минут.", "error"); return; }
  return await doAdvanceTime(st, res.dur, res.custom);
}
async function doAdvanceTime(st, dur, customMinutes) {
  const cat = loadCatalog();
  const minutes = dur === "next" ? minutesToNextNight(st.campaign) : dur === "custom" ? customMinutes : Number(dur);
  await backupState(`Перед продвижением времени на ${minutes} мин.`, st);
  const before = { date: st.campaign.date, time: st.campaign.time, night: st.campaign.nightIndex };
  const adv = advanceClock(st.campaign, minutes);
  const count = planOffscreenCount(st, minutes, adv.nightDelta);
  logChange(st, "advance", `Городское время продвинуто на ${minutes} мин.: ${before.date} ${before.time} (ночь №${before.night}) → ${st.campaign.date} ${st.campaign.time} (ночь №${st.campaign.nightIndex}).`);
  await saveState(st, "advance time");
  const proposals = [];
  const usedIds = new Set();
  for (let i = 0; i < count; i++) {
    const district = pick(cat.districts.map(d => d.id));
    const r = await eligibleEvents(st, { mode: "quick", district });
    const avail = r.items.filter(x => !usedIds.has(x.ev.id));
    const ev = weightedPick(avail, avail.reduce((a, x) => a + x.w, 0));
    if (!ev) continue;
    usedIds.add(ev.id);
    const wItem = avail.find(x => x.ev.id === ev.id);
    const rec = makeProposalData(st, ev, r.ctx, "offscreen", { weight: wItem?.w, total: avail.reduce((a, x) => a + x.w, 0) });
    rec.offscreen = true;
    st.activeEvents.push(rec); proposals.push(rec);
  }
  await saveStateAndMirror(st, "advance proposals");
  const rows = proposals.map(rec => { const ev = cat.eventById[rec.eventId]; return `<tr><td><strong>${esc(rec.eventId)} — ${esc(rec.title)}</strong><br><span class="nycsim-muted">${esc(CAT_NAMES[rec.category])} · ${esc(cat.districtById[rec.district]?.name || rec.district)}</span></td><td>${esc(ev?.hook || "")}</td></tr>`; }).join("");
  const report = `${SIM_CSS}<div class="nycsim"><h2>Отчёт о продвижении времени</h2>
  <p><strong>Было:</strong> ${esc(before.date)} ${esc(before.time)} (ночь №${esc(before.night)})<br><strong>Стало:</strong> ${esc(campaignLabel(st))}<br><strong>Прошло:</strong> ${esc(minutes)} мин. (смена ночей: ${esc(adv.nightDelta)})</p>
  <h3>Предложенные off-screen происшествия (${proposals.length})</h3>
  ${proposals.length ? `<table class="nycsim-tbl"><tbody><tr><th>Событие</th><th>Player Hook</th></tr>${rows}</tbody></table>` : "<p><em>За этот промежуток значимых городских изменений не предложено.</em></p>"}
  <p class="nycsim-muted">Время уже продвинуто (решение ГМ). Все происшествия имеют статус «Предложено ГМ» и не меняют мир до одобрения и разрешения исхода.</p></div>`;
  const act = await dlg({ title: "Продвижение времени: отчёт", content: report, width: 760, buttons: proposals.length ? [
    { action: "all", label: "Принять все предложения", default: true, callback: () => "all" },
    { action: "open", label: "Открыть панель (вкладка «События»)", callback: () => "open" },
    { action: "close", label: "Закрыть", callback: () => null },
  ] : [{ action: "close", label: "Закрыть", default: true, callback: () => null }] });
  if (act === "all") { for (const rec of proposals) rec.status = "approved"; await saveState(st, "accept offscreen"); notify(`Принято предложений: ${proposals.length}. Разрешите исходы во вкладке «События».`); }
  setDashTab("events"); refreshDash();
  return { before, minutes, adv, proposals };
}

// ------------------------------------------------------------- rumors ----
async function flowRumorNetwork(st) {
  if (!requireStarted(st)) { if (!(await openSetup(st, { firstRun: true }))) return; st = getState(); }
  const cat = loadCatalog(); const district = st.campaign.currentDistrict || pick(cat.districts.map(d => d.id));
  const r = pickRumorForContext(st, district);
  if (!r) { notify("Для текущего района и состояния города нет подходящих новых слухов. Смените район или лимит распространения.", "warn"); return; }
  const content = `${SIM_CSS}<div class="nycsim">
    <h2>${esc(r.id)} — ${esc(RUMOR_CAT_NAMES[r.cat])}</h2>
    <div class="nycsim-box"><strong>Текст для игрока:</strong><br>${esc(r.text)}</div>
    <p><strong>Источник:</strong> ${esc(r.source)} · <strong>Район распространения (текущий):</strong> ${esc(cat.districtById[district]?.name || district)}</p>
    <p><strong>Достоверность (только ГМ):</strong> ${esc(TRUTH_NAMES[r.truth])}</p>
    <p><strong>Сведения:</strong> ${esc(r.content)}</p>
    <p><strong>Причина распространения:</strong> ${esc(r.reason)}</p>
    <p><strong>Возможный эффект на район:</strong> ${esc(Object.entries(r.effect || {}).map(([k, v]) => `${STAT_NAMES[k] || k} ${v > 0 ? "+" : ""}${v}`).join(", ") || "—")}</p>
    <p><strong>Условие подтверждения:</strong> ${esc(r.confirm)}</p>
    <p class="nycsim-muted">Достоверность игрокам не показывается. Слух можно распространить в одном районе; по умолчанию не более ${esc(st.configuration.rumorSpreadLimit)} районов на один слух.</p>
  </div>`;
  const act = await dlg({ title: "NEW YORK — RUMOR NETWORK: новый слух", content, width: 700, buttons: [
    { action: "spread", label: `Распространить в районе: ${cat.districtById[district]?.name || district}`, default: true, callback: () => "spread" },
    { action: "publish", label: "Показать игрокам", callback: () => "publish" },
    { action: "other", label: "Выбрать другой район", callback: () => "other" },
    { action: "close", label: "Закрыть", callback: () => null },
  ] });
  if (act === "spread") { try { await spreadRumor(st, r.id, district); notify(`Слух ${r.id} распространён: ${cat.districtById[district]?.name || district}.`); } catch (e) { notify(e.message, "error"); } }
  if (act === "publish") await publishRumor(r);
  if (act === "other") await flowRumorSpread(st, r.id);
  refreshDash();
}
async function flowRumorSpread(st, rumorId) {
  const cat = loadCatalog(); const r = cat.rumorById[rumorId]; if (!r) return;
  const opts = r.districts.map(d => `<option value="${d}" ${st.campaign.currentDistrict === d ? "selected" : ""}>${esc(cat.districtById[d]?.name || d)}</option>`).join("");
  const res = await dlg({ title: `Распространить слух ${r.id}`, content: `<div class="nycsim"><div class="nycsim-box">${esc(r.text)}</div><p>Район распространения: <select name="district">${opts}</select></p><p class="nycsim-muted">Лимит: не более ${esc(st.configuration.rumorSpreadLimit)} активных районов на один слух.</p></div>`, width: 560, buttons: confirmButtons("Распространить", (root) => root.querySelector('[name="district"]').value) });
  if (!res) return;
  try { await spreadRumor(st, rumorId, res); notify(`Слух ${rumorId} распространён.`); } catch (e) { notify(e.message, "error"); }
  refreshDash();
}
async function flowRumorStatus(st, rumorId, status) {
  const cat = loadCatalog(); const r = cat.rumorById[rumorId]; if (!r) return;
  const label = { confirmed: "подтвердить", denied: "опровергнуть", inactive: "скрыть (снять из районов)" }[status] || status;
  const ok = await dlg({ title: "Изменение состояния слуха", content: `<div class="nycsim"><p>${esc(label[0].toUpperCase() + label.slice(1))} слух <strong>${esc(rumorId)}</strong>?</p><p class="nycsim-muted">${esc(r.text)}</p></div>`, width: 520, buttons: confirmButtons("Подтвердить", () => true) });
  if (!ok) return;
  await setRumorState(st, rumorId, status);
  if (status === "inactive") { const e = rumorEntry(st, rumorId); if (e) { e.districts = []; await saveState(st, "rumor inactive"); } }
  notify(`Слух ${rumorId}: ${RUMOR_STATUS_NAMES[status]}.`);
  refreshDash();
}

// ------------------------------------------------- backups / import / reset ----
async function flowBackup(st) {
  const res = await dlg({ title: "NYC SIM — BACKUP", content: `<div class="nycsim"><p>Создать резервную копию текущего состояния симуляции?</p><p>Метка: <input type="text" name="label" value="Ручная копия" style="width:70%"></p><p class="nycsim-muted">Хранятся последние 10 копий в постоянном хранилище мира (namespace citySimulation, ключ backups).</p></div>`, width: 520, buttons: confirmButtons("Создать копию", (root) => root.querySelector('[name="label"]').value || "Ручная копия") });
  if (!res) return;
  if (!requireGM()) return;
  const b = await backupState(res, st);
  notify(`Резервная копия создана: ${b?.label} (${b?.at}).`);
  refreshDash();
}
async function flowRestore(st) {
  const list = await getBackups();
  if (!list.length) { notify("Резервных копий пока нет.", "warn"); return; }
  const opts = list.map(b => `<option value="${b.id}">${esc(b.at.replace("T", " ").slice(0, 19))} — ${esc(b.label)}</option>`).join("");
  const id = await dlg({ title: "NYC SIM — RESTORE", content: `<div class="nycsim"><p>Выберите резервную копию для восстановления. Перед восстановлением текущее состояние будет сохранено автоматически.</p><p><select name="id">${opts}</select></p></div>`, width: 620, buttons: confirmButtons("Восстановить", (root) => root.querySelector('[name="id"]').value) });
  if (!id) return;
  const b = list.find(x => x.id === id);
  const ok = await dlg({ title: "Подтверждение восстановления", content: `<div class="nycsim"><p>Восстановить состояние из копии <strong>${esc(b?.label)}</strong> от ${esc(b?.at)}? Текущее состояние будет заменено.</p></div>`, width: 520, buttons: confirmButtons("Восстановить", () => true) });
  if (!ok) return;
  await restoreBackup(id);
  notify("Состояние восстановлено из резервной копии.");
  refreshDash();
}
function exportStateJson(st) {
  const payload = { system: "NYC_CITY_SIMULATION", simVersion: SIM_VERSION, schemaVersion: 1, exportedAt: nowIso(), state: st };
  const json = JSON.stringify(payload, null, 1);
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
  const fname = `nyc-city-sim-state-${stamp}.json`;
  try {
    if (typeof g.saveDataToFile === "function") g.saveDataToFile(json, "application/json", fname);
    else throw new Error("saveDataToFile missing");
  } catch (e) {
    const blob = new Blob([json], { type: "application/json" }); const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  return { fname, json };
}
function validateImport(obj) {
  if (!obj || typeof obj !== "object") throw new Error("Не JSON-объект.");
  const stt = obj.state || obj;
  if (!stt || Number(stt.version) !== 1) throw new Error("Неподдерживаемая версия схемы (нужна version: 1).");
  const cat = loadCatalog();
  for (const key of ["campaign", "districts", "factions", "clocks", "npcStates", "activeEvents", "eventHistory", "configuration"]) if (!(key in stt)) throw new Error("В состоянии нет раздела " + key);
  const missingD = cat.districts.filter(d => !stt.districts[d.id]).map(d => d.id);
  const missingF = cat.factions.filter(f => !stt.factions[f.id]).map(f => f.id);
  return { stt, missingD, missingF, counts: { events: stt.eventHistory?.length || 0, active: stt.activeEvents?.length || 0, rumors: stt.rumors?.length || 0, relations: stt.relationships?.length || 0 }, campaign: stt.campaign };
}
async function flowImport(st) {
  const raw = await dlg({ title: "Импорт JSON — вставьте данные", content: `<div class="nycsim"><p>Вставьте ранее экспортированный JSON состояния (или объект состояния). Далее будет показан предварительный просмотр.</p><textarea name="json" style="min-height:180px" placeholder='{"system":"NYC_CITY_SIMULATION",...}'></textarea></div>`, width: 680, buttons: confirmButtons("Проверить", (root) => root.querySelector('[name="json"]').value) });
  if (!raw || !raw.trim()) return;
  let v;
  try { v = await validateImport(JSON.parse(raw)); } catch (e) { notify("Импорт отклонён: " + e.message, "error"); return; }
  if (v.missingD.length || v.missingF.length) { notify(`В импорте не хватает районов/фракций: ${[...v.missingD, ...v.missingF].join(", ")}. Импорт отклонён.`, "error"); return; }
  const preview = `${SIM_CSS}<div class="nycsim"><h2>Предварительный просмотр импорта</h2>
  <p><strong>Кампания в импорте:</strong> ${esc(v.campaign?.date || "—")} ${esc(v.campaign?.time || "")}, ночь №${esc(v.campaign?.nightIndex ?? 0)}, район: ${esc(loadCatalog().districtById[v.campaign?.currentDistrict]?.name || v.campaign?.currentDistrict || "—")}</p>
  <p><strong>Записей истории:</strong> ${v.counts.events} · <strong>Активных/предложенных:</strong> ${v.counts.active} · <strong>Записей слухов:</strong> ${v.counts.rumors} · <strong>Связей:</strong> ${v.counts.relations}</p>
  <p><strong>Текущее состояние будет заменено.</strong> Перед заменой автоматически создаётся резервная копия.</p></div>`;
  const ok = await dlg({ title: "Импорт JSON — подтверждение", content: preview, width: 620, buttons: confirmButtons("Применить импорт", () => true) });
  if (!ok) return;
  await backupState("Перед импортом JSON", st);
  const stt = clone(v.stt);
  const base = buildInitialState();
  const merged = Object.assign(base, stt);
  merged.version = 1; merged.configuration = Object.assign({}, base.configuration, stt.configuration || {});
  merged.configuration.categoryWeights = Object.assign({}, base.configuration.categoryWeights, stt.configuration?.categoryWeights || {});
  merged.configuration.personalLines = Object.assign({}, base.configuration.personalLines, stt.configuration?.personalLines || {});
  syncClocksWithLines(merged);
  logChange(merged, "import", `Импорт JSON: состояние заменено данными из файла (кампания: ${merged.campaign?.date || "—"} ${merged.campaign?.time || ""}, ночь №${merged.campaign?.nightIndex ?? 0}).`);
  await saveStateAndMirror(merged, "import", { force: true });
  await updateHistoryMirror(merged);
  notify("Импорт применён. Состояние заменено.");
  refreshDash();
}
async function flowReset(st) {
  const warn = await dlg({ title: "СБРОС ВСЕХ ДАННЫХ СИМУЛЯЦИИ", content: `<div class="nycsim"><p><strong>Внимание!</strong> Будут сброшены состояние кампании, показатели районов и фракций, часы, история, слухи, отношения и настройки. Журналы, каталоги, макросы и акторы не удаляются.</p><p>Перед сбросом будет создана резервная копия.</p></div>`, width: 560, buttons: confirmButtons("Продолжить", () => true, { cancelLabel: "Отмена" }) });
  if (!warn) return;
  const typed = await dlg({ title: "Последнее подтверждение", content: `<div class="nycsim"><p>Чтобы подтвердить сброс, введите слово <strong>СБРОС</strong>.</p><p><input type="text" name="word" placeholder="СБРОС"></p></div>`, width: 480, buttons: confirmButtons("Сбросить", (root) => root.querySelector('[name="word"]').value.trim()) });
  if (!typed) return;
  if (typed.toUpperCase() !== "СБРОС") { notify("Слово введено неверно. Сброс отменён.", "warn"); return; }
  await backupState("Перед сбросом всех данных", st);
  const fresh = buildInitialState();
  await saveStateAndMirror(fresh, "reset", { force: true });
  await updateHistoryMirror(fresh);
  notify("Данные симуляции сброшены. Требуется первичная настройка.");
  refreshDash();
  await openSetup(getState(), { firstRun: true });
}

// --------------------------------------------------------------- settings ----
async function saveSettings(st, root) {
  const val = (n) => root.querySelector(`[name="cfg_${n}"]`)?.value;
  const chk = (n) => !!root.querySelector(`[name="cfg_${n}"]`)?.checked;
  const cfg = st.configuration;
  for (const c of CAT_ORDER) { const v = Number(val("w_" + c)); if (Number.isFinite(v) && v >= 0) cfg.categoryWeights[c] = v; }
  const num = (k, min, max, def) => { const v = Number(val(k)); return Number.isFinite(v) ? clamp(v, min, max) : def; };
  cfg.randomness = num("randomness", 0, 2, 1);
  cfg.cooldownNights = Math.round(num("cooldown", 0, 30, 3));
  cfg.rareCooldownNights = Math.round(num("rareCooldown", 0, 60, 6));
  cfg.maxPerHour = Math.round(num("maxPerHour", 0, 3, 1));
  cfg.maxPerEvening = Math.round(num("maxPerEvening", 1, 6, 3));
  cfg.maxPerNight = Math.round(num("maxPerNight", 1, 8, 5));
  cfg.maxBetweenNights = Math.round(num("maxBetweenNights", 2, 8, 5));
  cfg.factionActivity = num("factionActivity", 0, 2, 1);
  cfg.offscreenChance = num("offscreenChance", 0, 2, 1);
  cfg.rumorSpreadLimit = Math.round(num("rumorSpreadLimit", 1, 8, 2));
  cfg.autoApprove = chk("autoApprove"); cfg.manualGeneration = chk("manualGeneration"); cfg.offscreenReports = chk("offscreenReports");
  cfg.autoApplyConsequences = chk("autoApplyConsequences"); cfg.autoPersonalEvents = chk("autoPersonalEvents");
  for (const k of ["vasyan", "kid", "chmorg", "penislav", "rion"]) cfg.personalLines[k] = chk("line_" + k);
  syncClocksWithLines(st);
  logChange(st, "settings", "Настройки симуляции сохранены (веса категорий, cooldown, лимиты, личные линии, автономность).");
  await saveStateAndMirror(st, "settings");
  notify("Настройки сохранены.");
}
