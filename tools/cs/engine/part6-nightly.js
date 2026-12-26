// ------------------------------------------------ V1.1: forecast, nightly report, unique control, storage diagnostics ----

// ---- Next night forecast (read-only: never changes state, never creates proposals) ----
function nextNightStart(campaign) {
  const cc = clone(campaign || {});
  if (!cc.date || !cc.time) return null;
  const mins = minutesToNextNight(cc);
  const adv = advanceClock(cc, mins);
  return { campaign: cc, minutes: mins, adv };
}
function forecastNextNight(st) {
  const cat = loadCatalog();
  const items = [];
  const nn = requireStarted(st) ? nextNightStart(st.campaign) : null;
  const sim = clone(st);
  if (nn) sim.campaign = nn.campaign;
  const district = sim.campaign.currentDistrict || pick(cat.districts.map(d => d.id));
  const ctxPeriod = nn ? "evening" : periodOf(sim.campaign.time || "22:00");
  // Use evening context of the simulated next night
  const baseCtx = buildContext(sim, { district });
  const ctx = Object.assign({}, baseCtx, { period: ctxPeriod, time: nn ? nn.campaign.time : sim.campaign.time, district, night: sim.campaign.nightIndex || 0 });
  const list = [];
  for (const ev of [...cat.events, ...cat.personal.filter(pe => lineActive(sim, pe.character))]) {
    const el2 = eventEligibility(ev, ctx, {});
    if (!el2.ok) continue;
    const w = eventWeight(ev, ctx, {});
    if (w > 0) list.push({ ev, w });
  }
  list.sort((a, b) => b.w - a.w);
  const maxW = list[0]?.w || 1;
  const chanceLabel = (w) => (w / maxW >= 0.7 ? "высокая" : w / maxW >= 0.35 ? "средняя" : "низкая");
  const dName = cat.districtById[district]?.name || district;
  const eventItems = list.slice(0, 3).map(x => ({
    kind: "event", id: x.ev.id, title: `${x.ev.id} — ${x.ev.title}`,
    text: `Возможное направление: «${x.ev.title}» (${CAT_NAMES[x.ev.cat] || x.ev.cat}, район «${dName}», вероятность ${chanceLabel(x.w)}). ${x.ev.hook || ""}`,
  }));
  // State-driven directions
  const stateItems = [];
  const clockDirs = cat.clocks.map(c => { const cl = sim.clocks[c.id]; return cl && cl.active ? { c, v: cl.value } : null; }).filter(Boolean).sort((a, b) => b.v - a.v);
  for (const { c, v } of clockDirs.slice(0, 2)) {
    if (v >= 3) {
      const next = c.stages.find(s => v < s.to) || c.stages[c.stages.length - 1];
      stateItems.push({ kind: "clock", id: "clock:" + c.id, title: `Часы «${c.name}» (${v}/6)`, text: `Часы «${c.name}» близки к следующей стадии (${next.name}): ${next.text} Это прогноз, а не запуск события.` });
    }
  }
  const fd = cat.factions.map(f => ({ f, fs: sim.factions[f.id] })).filter(x => x.fs).sort((a, b) => (b.fs.activity + b.fs.heat) - (a.fs.activity + a.fs.heat));
  if (fd.length && fd[0].fs.activity + fd[0].fs.heat >= 6) {
    const { f, fs } = fd[0];
    const plan = (f.plans || [])[0];
    stateItems.push({ kind: "faction", id: "faction:" + f.id, title: `Фракция «${f.name}»`, text: `Фракция «${f.name}» проявляет активность (активность ${fs.activity}, внешнее давление ${fs.heat}) и может перейти к плану «${plan?.name || "свои действия"}».` });
  }
  const dd = cat.districts.map(d => ({ d, ds: sim.districts[d.id] })).filter(x => x.ds);
  const hottest = dd.sort((a, b) => (b.ds.tension + b.ds.masquerade + b.ds.crim) - (a.ds.tension + a.ds.masquerade + a.ds.crim))[0];
  if (hottest && hottest.ds.tension + hottest.ds.masquerade >= 7) {
    stateItems.push({ kind: "district", id: "district:" + hottest.d.id, title: `Район «${hottest.d.name}»`, text: `В районе «${hottest.d.name}» высоки напряжённость (${hottest.ds.tension}) и риск Маскарада (${hottest.ds.masquerade}): вероятны проверки, слухи и внимание охотников.` });
  }
  const all = [...eventItems, ...stateItems];
  for (const x of all) { if (items.length >= 5) break; if (!items.some(i => i.title === x.title)) items.push(x); }
  return {
    generatedAt: nowIso(), readOnly: true, district, districtName: dName,
    nextCampaign: nn ? nn.campaign : null, minutesToNextNight: nn ? nn.minutes : null,
    items: items.slice(0, 5), candidates: list.length,
  };
}
async function flowForecast(st) {
  if (!requireGM()) return null;
  const before = JSON.stringify(st);
  const fc = forecastNextNight(st);
  // Guarantee read-only behaviour
  if (JSON.stringify(getState()) !== JSON.stringify(st)) throw new Error("Прогноз не должен изменять состояние.");
  const nextLabel = fc.nextCampaign ? `${fc.nextCampaign.date} ${fc.nextCampaign.time} (ночь №${fc.nextCampaign.nightIndex})` : "не задано (требуется настройка хроники)";
  const content = `${SIM_CSS}<div class="nycsim">
    <h2>Прогноз следующей ночи</h2>
    <p><strong>Следующая ночь:</strong> ${esc(nextLabel)} · <strong>Район:</strong> ${esc(fc.districtName)}</p>
    <p class="nycsim-muted">Это прогноз возможных направлений развития города (3–5 вариантов). Он не запускает события и не изменяет состояние мира.</p>
    <ol>${fc.items.map(i => `<li><strong>${esc(i.title)}</strong><br>${esc(i.text)}</li>`).join("")}</ol>
    ${fc.items.length < 3 ? `<p class="nycsim-muted">Подходящих направлений найдено ${fc.items.length}; при необходимости используйте нейтральное происшествие.</p>` : ""}
  </div>`;
  await dlg({ title: "Прогноз следующей ночи", content, width: 720, buttons: [{ action: "close", label: "Закрыть", default: true, callback: () => null }] });
  return fc;
}

// ---- Nightly report (GM-only journal entry, one per night, no duplicates) ----
function nightlyJournal() {
  let j = game.journal.find(x => x.name === NIGHTLY_JOURNAL_NAME);
  if (j) return j;
  return null;
}
async function ensureNightlyJournal() {
  let j = nightlyJournal();
  if (j) return j;
  const top = game.folders.find(f => f.type === "JournalEntry" && f.name === FOLDER_NAME);
  const parent = top || null;
  j = await JournalEntry.create({ name: NIGHTLY_JOURNAL_NAME, folder: parent?.id || null, ownership: { default: 0 }, flags: { citySimulation: { sim: true } } });
  await j.createEmbeddedDocuments("JournalEntryPage", [{ name: "О ночных отчётах (только ГМ)", type: "text", text: { format: 1, content: "<h2>Ночные отчёты (только ГМ)</h2><p>Здесь хранятся отчёты за завершённые игровые ночи. Отчёт создаётся макросом <strong>NYC SIM — NIGHTLY REPORT</strong> или кнопкой «Отчёт за ночь» в Dashboard. Повторное открытие отчёта за ту же ночь показывает существующую запись и не создаёт дубликат. Журнал GM-only: игроки не видят его содержимое.</p>" }, flags: { citySimulation: { kind: "doc" } } }]);
  return j;
}
function findNightlyPage(night) {
  for (const j of simJournals()) {
    if (j.name !== NIGHTLY_JOURNAL_NAME) continue;
    for (const p of j.pages.contents) {
      const f = p.flags?.[NS];
      if (f?.kind === "nightlyReport" && Number(f.data?.night) === Number(night)) return p;
    }
  }
  const j = nightlyJournal();
  if (j) { const p = j.pages.find(pp => pp.name.startsWith(`Отчёт за ночь №${night} `) || pp.name === `Отчёт за ночь №${night}`); if (p) return p; }
  return null;
}
function ulOrNone(arr, empty = "—") { return arr && arr.length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p><em>${esc(empty)}</em></p>`; }
function buildNightlyReport(st, night) {
  const cat = loadCatalog();
  const N = Number(night);
  const hist = (st.eventHistory || []).filter(h => Number(h.night) === N);
  const resolved = hist.filter(h => h.status === "resolved");
  const deferred = hist.filter(h => h.status === "deferred");
  const rejected = hist.filter(h => h.status === "rejected");
  const uniqueResets = hist.filter(h => h.status === "uniqueReset");
  const accepted = hist.filter(h => h.status === "resolved" || h.wasAccepted);
  const active = st.activeEvents || [];
  const pending = active.filter(a => ["proposed", "approved", "active"].includes(a.status));
  const log = (st.changeLog || []).filter(l => Number(l.night) === N);
  const logType = (...types) => log.filter(l => types.includes(l.type));
  const consequenceRows = [];
  for (const h of resolved) for (const a of (h.applied || [])) consequenceRows.push({ kind: "event", text: `[${h.eventId} ${h.title}] ${a}` });
  for (const l of logType("district", "faction", "clock", "npc")) consequenceRows.push({ kind: l.type, text: l.text });
  const districtChanges = [];
  for (const h of resolved) for (const a of (h.applied || [])) if (/^Район «/.test(a)) districtChanges.push(`${h.eventId}: ${a}`);
  for (const l of logType("district")) districtChanges.push(l.text);
  const factionChanges = [];
  for (const h of resolved) for (const a of (h.applied || [])) if (!/^Район «|^Часы «|^Отношения /.test(a)) factionChanges.push(`${h.eventId}: ${a}`);
  for (const l of logType("faction")) factionChanges.push(l.text);
  const clockChanges = [];
  for (const h of resolved) for (const a of (h.applied || [])) if (/^Часы «/.test(a)) clockChanges.push(`${h.eventId}: ${a}`);
  for (const l of logType("clock")) clockChanges.push(l.text);
  const newRumors = [];
  for (const r of st.rumors || []) {
    if (r.since && Number(r.since.night) === N) {
      const def = cat.rumorById[r.id];
      newRumors.push(`${r.id} — «${def?.text || r.id}» (районы: ${(r.districts || []).map(d => cat.districtById[d]?.name || d).join(", ") || "—"}; статус: ${RUMOR_STATUS_NAMES[r.status] || r.status})`);
    }
  }
  const spreadRumors = logType("rumor").map(l => l.text);
  const npcChanges = logType("npc").map(l => l.text);
  const uniqueOps = logType("unique").map(l => l.text).concat(uniqueResets.map(h => `${h.eventId}: ${h.summary || "сброс UNIQUE"}`));
  const date = (Number(st.campaign.nightIndex) === N && st.campaign.date) ? st.campaign.date : (hist[0]?.date || log[0]?.date || "—");
  const fc = forecastNextNight(st);
  const sec = (title, arr, empty) => `<h3 style="color:#d9b56b;margin:10px 0 2px">${esc(title)}</h3>${ulOrNone(arr, empty)}`;
  const fmtEvent = (h) => `${h.eventId} — ${h.title}${h.district ? ` (${cat.districtById[h.district]?.name || h.district})` : ""}${h.outcomeName ? `; исход: ${h.outcomeName}` : ""}${h.summary ? `; итог: ${h.summary}` : ""}`;
  const html = `<h2>Ночной отчёт — ночь №${N} (${esc(date)})</h2>
<p><strong>Сформирован:</strong> ${esc(nowIso())} · <strong>Текущее время хроники:</strong> ${esc(campaignLabel(st))} · <strong>Только для ГМ</strong></p>
${sec("1. Принятые события", accepted.map(fmtEvent), "Принятых событий за эту ночь нет.")}
${sec("2. Разрешённые события", resolved.map(h => `${fmtEvent(h)}${h.applied?.length ? `; применено: ${h.applied.join("; ")}` : ""}`), "Разрешённых событий за эту ночь нет.")}
${sec("3. Отложенные и отклонённые", [...deferred.map(h => `ОТЛОЖЕНО: ${fmtEvent(h)}`), ...rejected.map(h => `ОТКЛОНЕНО: ${fmtEvent(h)}`)], "Отложенных и отклонённых событий нет.")}
${sec("4. Применённые последствия", consequenceRows.map(c => c.text), "Последствий не применялось.")}
${sec("5. Изменения показателей районов", districtChanges, "Показатели районов не менялись.")}
${sec("6. Изменения активности фракций", factionChanges, "Показатели фракций не менялись.")}
${sec("7. Продвижение сюжетных часов", clockChanges, "Сюжетные часы не менялись.")}
${sec("8. Появившиеся слухи", newRumors, "Новых слухов не появилось.")}
${sec("9. Распространение слухов", spreadRumors, "Слухи не распространялись.")}
${sec("10. Новые статусы NPC", npcChanges, "Статусы NPC не менялись.")}
${uniqueOps.length ? sec("10a. Операции с UNIQUE", uniqueOps, "—") : ""}
${sec("11. Ожидают разрешения", pending.map(a => `${a.eventId} — ${a.title} (${EVENT_STATUS_NAMES[a.status] || a.status}; район: ${cat.districtById[a.district]?.name || a.district || "—"})`), "Нет событий, ожидающих разрешения.")}
${sec("12. Что может появиться следующей ночью (прогноз)", fc.items.map(i => `${i.title} — ${i.text}`), "Прогноз не дал направлений.")}
<p><em>Отчёт сформирован NYC SIM v${SIM_VERSION}. Прогноз не запускает события; все изменения применяются только решением ГМ.</em></p>`;
  return {
    night: N, date, generatedAt: nowIso(), simVersion: SIM_VERSION, html,
    counts: { accepted: accepted.length, resolved: resolved.length, deferred: deferred.length, rejected: rejected.length, consequences: consequenceRows.length, district: districtChanges.length, faction: factionChanges.length, clock: clockChanges.length, newRumors: newRumors.length, spread: spreadRumors.length, npc: npcChanges.length, pending: pending.length, forecast: fc.items.length, unique: uniqueOps.length },
  };
}
async function showNightlyDialog(page, existing, reportHtml) {
  const html = reportHtml || (vaultReady() ? "" : `<p><em>Текст отчёта хранится только в шифрованном GM Vault. Разблокируйте Vault, чтобы открыть отчёт.</em></p>`);
  const content = `${SIM_CSS}<div class="nycsim">
    <p class="nycsim-muted">${existing ? "Отчёт за эту ночь уже существует — показана сохранённая запись (дубликат не создан)." : "Отчёт сохранён в журнале «" + esc(NIGHTLY_JOURNAL_NAME) + "» как пустая оболочка; полный текст (12 разделов) — только в шифрованном GM Vault."}</p>
    ${html}
  </div>`;
  const act = await dlg({ title: "NYC SIM — NIGHTLY REPORT", content, width: 780, buttons: [
    { action: "open", label: "Открыть в GM Vault", callback: () => "open" },
    { action: "close", label: "Закрыть", default: true, callback: () => null },
  ] });
  if (act === "open") {
    // v1.2: the report text is stored only in the encrypted GM Vault; the journal page is an empty shell.
    const night = page?.flags?.[NS]?.data?.night;
    if (night != null) await openVaultSecret("nightly-" + night);
  }
}
async function flowNightlyReport(st, nightArg = null) {
  if (!requireGM()) return null;
  if (!requireStarted(st)) { notify("NYC SIM: сначала задайте дату хроники в INIT — отчёт строится по игровой ночи.", "warn"); return null; }
  const night = nightArg != null && Number.isFinite(Number(nightArg)) ? Number(nightArg) : Number(st.campaign.nightIndex || 0);
  const existing = findNightlyPage(night);
  if (existing) {
    const rec = vaultReady() ? (V.plain["nightly-" + night] || null) : null;
    await showNightlyDialog(existing, true, rec?.html || null);
    return { existing: true, night, pageId: existing.id };
  }
  const report = buildNightlyReport(st, night);
  const j = await ensureNightlyJournal();
  // v1.2: full report (12 sections) is stored encrypted in GM Vault; journal page = shell without plaintext.
  await vaultWriteRecord("nightly-" + night, { night, date: report.date, generatedAt: report.generatedAt, counts: report.counts, html: report.html });
  const created = await j.createEmbeddedDocuments("JournalEntryPage", [{
    name: `Отчёт за ночь №${night} — ${report.date}`, type: "text", text: { format: 1, content: _docStub(NIGHTLY_JOURNAL_NAME, `Отчёт за ночь №${night} — ${report.date}`) },
    flags: { citySimulation: { kind: "nightlyReport", data: { night } } },
  }]);
  const page = created[0];
  await showNightlyDialog(page, false, report.html);
  return { existing: false, night, pageId: page.id, report };
}

// ---- UNIQUE reset (manual GM decision, confirmed and recorded in history) ----
async function flowResetUnique(st, evId) {
  if (!requireGM()) return false;
  const cat = loadCatalog(); const ev = cat.eventById[evId];
  if (!ev || ev.repeat !== "unique") { notify("Событие не относится к типу UNIQUE.", "warn"); return false; }
  const used = st.uniqueUsed?.[evId];
  const inProcess = st.activeEvents.some(a => a.eventId === evId);
  if (!used && !inProcess) { notify(`UNIQUE ${evId} не использовано — сбрасывать нечего.`, "warn"); return false; }
  const uInfo = used ? `Событие было завершено: ночь №${used.night ?? "—"}, дата ${used.date || "—"} (${used.at || "—"}).` : "Событие сейчас предложено/в работе и ещё не израсходовано.";
  const ok = await dlg({
    title: `Сброс UNIQUE: ${evId}`, width: 600,
    content: `<div class="nycsim"><p><strong>Разрешить повторное появление уникального события ${esc(evId)} «${esc(ev.title)}»?</strong></p><p>${esc(uInfo)}</p><p class="nycsim-muted">После сброса событие снова сможет быть предложено генератором. Это ручное решение ГМ. Операция будет записана в историю событий и в журнал изменений.</p></div>`,
    buttons: [
      { action: "ok", label: "Сбросить UNIQUE", default: true, callback: () => true },
      { action: "cancel", label: "Отмена", callback: () => null },
    ],
  });
  if (!ok) return false;
  if (st.uniqueUsed) delete st.uniqueUsed[evId];
  logChange(st, "unique", `UNIQUE ${evId} «${ev.title}»: ручной сброс статуса использованного события. Событие снова доступно для генерации.`);
  st.eventHistory.unshift({
    uid: uid("evt"), eventId: evId, title: ev.title, category: ev.cat, personal: false, character: null,
    district: st.campaign.currentDistrict || null, date: st.campaign.date || "—", time: st.campaign.time || "—", night: st.campaign.nightIndex || 0,
    status: "uniqueReset", outcome: null, outcomeName: "Сброс UNIQUE",
    summary: `ГМ вручную сбросил статус UNIQUE: событие «${ev.title}» снова доступно для генерации.`,
    applied: ["UNIQUE: статус использованного события сброшен"], closedAt: nowIso(), source: "unique-reset", repeat: "unique",
  });
  if (st.eventHistory.length > 500) st.eventHistory.length = 500;
  await saveStateAndMirror(st, "unique reset");
  await updateHistoryMirror(st);
  notify(`UNIQUE ${evId}: статус сброшен, событие снова доступно. Операция записана в историю.`);
  refreshDash();
  return true;
}

// ---- Neutral incident (direct button) ----
async function flowNeutralProposal(st) {
  if (!requireGM()) return null;
  if (!requireStarted(st)) { if (!(await openSetup(st, { firstRun: true }))) return null; st = getState(); }
  const ctx = buildContext(st, {});
  const rec = makeProposalData(st, pickNeutral(), ctx, "neutral");
  rec.neutral = true;
  st.activeEvents.push(rec);
  await saveState(st, "neutral proposal");
  await openProposal(st, rec, refreshDash);
  refreshDash();
  return rec;
}

// ---- Storage error handling ----
async function storageErrorDialog(detail) {
  const list = await getBackups();
  const last = list[0];
  const content = `${SIM_CSS}<div class="nycsim">
    <h2>Повреждение хранилища состояния</h2>
    <p><strong>Диагностика:</strong> ${esc(detail || "Состояние симуляции повреждено или имеет несовместимый формат.")}</p>
    <p>Автоматический сброс <strong>не выполнен</strong>: состояние сохранено как есть, чтобы можно было восстановиться. Выберите резервную копию для восстановления.</p>
    <p><strong>Резервных копий:</strong> ${list.length}${last ? ` · последняя: ${esc(last.at)} — ${esc(last.label)}` : ""}</p>
  </div>`;
  const buttons = [];
  if (last) buttons.push({ action: "restore", label: "Восстановить последнюю копию", default: true, callback: () => "restore" });
  buttons.push({ action: "close", label: "Закрыть", default: !last, callback: () => null });
  const act = await dlg({ title: "NYC SIM: повреждение хранилища", content, width: 660, buttons });
  if (act === "restore" && last) {
    try { await restoreBackup(last.id); notify("Состояние восстановлено из последней резервной копии."); refreshDash(); }
    catch (e) { notify("Восстановление не удалось: " + (e?.message || e), "error"); }
  }
}
async function handleEngineError(e) {
  const code = e?.code || (/_CONFLICT/.test(String(e?.message)) ? "STATE_CONFLICT" : /_STORAGE_CORRUPT/.test(String(e?.message)) ? "STORAGE_CORRUPT" : null);
  if (code === "STATE_CONFLICT") {
    const content = `${SIM_CSS}<div class="nycsim"><h2>Конфликт версий состояния</h2><p>${esc(e.detail || e.message)}</p><p>Другая сессия ГМ уже сохранила более новое состояние. Устаревшее сохранение отклонено — история событий не потеряна. Перечитайте актуальные данные, чтобы продолжить.</p></div>`;
    const act = await dlg({ title: "NYC SIM: конфликт версий состояния", content, width: 620, buttons: [
      { action: "reload", label: "Перечитать актуальные данные", default: true, callback: () => "reload" },
      { action: "cancel", label: "Закрыть", callback: () => null },
    ] });
    if (act === "reload") { try { await reloadState(); notify("Актуальное состояние перечитано из хранилища."); refreshDash(); } catch (e2) { await handleEngineError(e2); } }
    return true;
  }
  if (code === "STORAGE_CORRUPT") { await storageErrorDialog(e.detail || e.message); return true; }
  console.error("NYCSIM", e);
  notify("NYC SIM: " + (e?.message || e), "error");
  return false;
}
async function flowStorageHealth() {
  const h = storageHealth();
  const list = await getBackups();
  const content = `${SIM_CSS}<div class="nycsim"><h2>Диагностика хранилища</h2>
  <table class="nycsim-tbl"><tbody>
  <tr><td>Хранилище</td><td>game.settings, namespace «${esc(NS)}», scope world, config: false</td></tr>
  <tr><td>Состояние</td><td>${h.ok ? (h.empty ? "пусто (первичная настройка)" : "OK") : "<strong style='color:#ff8a8a'>ПОВРЕЖДЕНО</strong>"}</td></tr>
  <tr><td>Диагностика</td><td>${esc(h.issue || "ошибок не обнаружено")}</td></tr>
  <tr><td>Ревизия состояния</td><td>${esc(h.rev ?? "—")}</td></tr>
  <tr><td>Последнее изменение</td><td>${esc(h.lastUpdate || "—")}${h.updatedBy?.name ? ` (${esc(h.updatedBy.name)})` : ""}</td></tr>
  <tr><td>История / активные</td><td>${esc(h.history ?? 0)} / ${esc(h.active ?? 0)}</td></tr>
  <tr><td>Резервные копии</td><td>${list.length}${list[0] ? ` · последняя: ${esc(list[0].at)} — ${esc(list[0].label)}` : ""}</td></tr>
  </tbody></table>
  <p class="nycsim-muted">Настройки имеют scope world и config:false — обычным игрокам они не показываются в меню настроек, изменять их может только ГМ.</p></div>`;
  const act = await dlg({ title: "NYC SIM: диагностика хранилища", content, width: 680, buttons: [
    { action: "backup", label: "Создать копию", callback: () => "backup" },
    { action: "restore", label: "Восстановить из копии", callback: () => "restore", disabled: !list.length },
    { action: "close", label: "Закрыть", default: true, callback: () => null },
  ] });
  if (act === "backup") await flowBackup(getState());
  if (act === "restore") await flowRestore(getState());
}
