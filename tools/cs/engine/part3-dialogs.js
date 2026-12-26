// ------------------------------------------------------------- UI helpers ----
async function dlg({ title, content, buttons, width = 660, height = null, render = null }) {
  const vw = Number(g.innerWidth) || 1440;
  const w = Math.max(360, Math.min(width, vw - 48));
  const opts = { window: { title, resizable: true }, position: { width: w }, content: `<div class="nycsim-dlg">${content}</div>`, buttons, modal: true, rejectClose: false };
  // DialogV2 v12 resolves `null` from a button callback as the action string (null ?? action) — e.g. clicking «Отмена»
  // would resolve to "cancel" (truthy!) and could be treated as confirmation. Normalise null/undefined results to false.
  opts.buttons = (buttons || []).map(b => (typeof b.callback === "function") ? Object.assign({}, b, { callback: async (...args) => { const r = await b.callback(...args); return (r === null || r === undefined) ? false : r; } }) : b);
  if (height) opts.position.height = height;
  if (typeof render === "function") opts.render = render;
  return await DialogV2.wait(opts);
}
function dlgRoot() { const all = document.querySelectorAll(".nycsim-dlg"); return all.length ? all[all.length - 1] : document; }
function dlgVal(name, def = "") { const el = dlgRoot().querySelector(`[name="${name}"]`); return el ? el.value : def; }
function dlgChecked(name) { const el = dlgRoot().querySelector(`[name="${name}"]`); return el ? !!el.checked : false; }
function confirmButtons(okLabel, onOk, extra = {}) {
  return [
    { action: "ok", label: okLabel, default: true, callback: () => onOk(dlgRoot()) },
    { action: "cancel", label: extra.cancelLabel || "Отмена", callback: () => null },
  ];
}
const SIM_CSS = `<style>.nycsim{font-size:13px;line-height:1.35;color:#e8e2d4}.nycsim h2{font-size:18px;margin:6px 0;border-bottom:1px solid #6b5a3a}.nycsim h3{font-size:14px;margin:10px 0 4px;color:#d9b56b}.nycsim table.nycsim-tbl{width:100%;border-collapse:collapse;margin:6px 0}.nycsim table.nycsim-tbl th,.nycsim table.nycsim-tbl td{border:1px solid #5e5138;padding:3px 5px;text-align:left;vertical-align:top}.nycsim table.nycsim-tbl th{background:rgba(176,138,69,.18)}.nycsim button{display:inline-block;width:auto;flex:none;margin:2px 3px;padding:4px 9px;line-height:1.2;cursor:pointer}.nycsim-dlg{max-height:72vh;overflow-y:auto;overflow-x:hidden;padding-right:6px}.nycsim .nycsim-tabs{display:flex;flex-wrap:wrap;gap:3px;margin-bottom:8px;border-bottom:1px solid #6b5a3a;padding-bottom:6px}.nycsim .nycsim-tab.active{background:#7a5f2c;color:#fff;font-weight:bold}.nycsim .nycsim-box{border:1px solid #7a6a4f;border-left:4px solid #b08a45;padding:6px 10px;margin:6px 0;background:rgba(176,138,69,.08)}.nycsim input[type=number]{width:64px}.nycsim select,.nycsim input[type=text],.nycsim input[type=date],.nycsim input[type=time]{width:auto;max-width:100%}.nycsim textarea{width:100%;min-height:70px;resize:vertical}.nycsim .nycsim-muted{opacity:.75;font-size:12px}.nycsim .nycsim-bar{display:inline-block;height:9px;background:#b08a45;vertical-align:middle;border-radius:2px}.nycsim .nycsim-pill{display:inline-block;padding:1px 6px;border:1px solid #7a6a4f;border-radius:8px;font-size:11px;margin:1px 2px}.nycsim .nycsim-row{margin:3px 0}.nycsim label{display:inline-flex;align-items:center;gap:4px;margin:2px 10px 2px 0}.application.dialog .window-content{overflow-x:hidden}.application.dialog .form-footer{flex-wrap:wrap;justify-content:flex-end;gap:4px}.application.dialog .form-footer button{flex:0 1 auto;width:auto;min-width:0;padding:5px 10px;font-size:12px}</style>`;

// -------------------------------------------------------------- setup ----
function isValidIsoDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d && y >= 1900 && y <= 2100;
}
function setupReadRaw(root, cat) {
  const val = (n) => String(root.querySelector(`[name="${n}"]`)?.value ?? "").trim();
  const chk2 = (n) => !!root.querySelector(`[name="${n}"]`)?.checked;
  return {
    date: val("date"), time: val("time").slice(0, 5), district: root.querySelector('[name="district"]')?.value || "",
    nightRaw: val("night"), maxRaw: val("maxPerNight"), randomRaw: val("randomness"),
    lines: { vasyan: chk2("line_vasyan"), kid: chk2("line_kid"), chmorg: chk2("line_chmorg"), penislav: chk2("line_penislav"), rion: chk2("line_rion") },
    autoApprove: chk2("autoApprove"), manualGeneration: chk2("manualGeneration"), offscreenReports: chk2("offscreenReports"),
    autoApplyConsequences: chk2("autoApplyConsequences"), autoPersonalEvents: chk2("autoPersonalEvents"),
  };
}
function setupValidateRaw(r, cat) {
  const errs = {};
  if (!r.date) errs.date = "Укажите дату хроники.";
  else if (!isValidIsoDate(r.date)) errs.date = "Некорректная дата. Нужен формат ГГГГ-ММ-ДД (год 1900–2100).";
  if (!r.time) errs.time = "Укажите внутриигровое время.";
  else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) errs.time = "Некорректное время. Нужен формат ЧЧ:ММ (00:00–23:59).";
  if (!r.district) errs.district = "Выберите текущий район.";
  else if (!cat.districtById[r.district]) errs.district = "Район не найден в справочнике.";
  if (r.nightRaw === "") errs.night = "Укажите номер игровой ночи.";
  else { const n = Number(r.nightRaw); if (!Number.isInteger(n) || n < 0 || n > 9999) errs.night = "Номер ночи: целое число от 0 до 9999."; }
  if (r.maxRaw === "") errs.maxPerNight = "Укажите максимум происшествий за ночь.";
  else { const n = Number(r.maxRaw); if (!Number.isInteger(n) || n < 1 || n > 8) errs.maxPerNight = "Максимум происшествий: целое число от 1 до 8."; }
  if (r.randomRaw === "") errs.randomness = "Укажите силу случайности (0–2).";
  else { const n = Number(r.randomRaw); if (!Number.isFinite(n) || n < 0 || n > 2) errs.randomness = "Сила случайности: число от 0 до 2."; }
  return errs;
}
function setupPreviewHtml(r, errs, cat) {
  const lineNames = Object.entries(r.lines).filter(([, v]) => v).map(([k]) => cat.meta?.characters?.[k]?.name || k).join(", ") || "нет";
  const errList = Object.entries(errs);
  return `<strong>Предварительный просмотр конфигурации</strong>
  <table class="nycsim-tbl"><tbody>
  <tr><td>Дата хроники</td><td>${esc(r.date || "—")}</td><td>Время</td><td>${esc(r.time || "—")}${/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? ` (${esc(PERIOD_NAMES[periodOf(r.time)])})` : ""}</td></tr>
  <tr><td>Текущий район</td><td>${esc(cat.districtById[r.district]?.name || "—")}</td><td>Игровая ночь</td><td>${esc(r.nightRaw || "—")}</td></tr>
  <tr><td>Максимум за ночь</td><td>${esc(r.maxRaw || "—")}</td><td>Сила случайности</td><td>${esc(r.randomRaw || "—")}</td></tr>
  <tr><td>Активные линии</td><td colspan="3">${esc(lineNames)}</td></tr>
  <tr><td>Автономность</td><td colspan="3">${r.autoApprove ? "автосимуляция без одобрения ГМ" : "решения принимает ГМ"}; ${r.manualGeneration ? "ручная генерация" : "автогенерация"}; ${r.offscreenReports ? "отчёты off-screen" : "без отчётов off-screen"}</td></tr>
  </tbody></table>
  ${errList.length ? `<div style="color:#ff8a8a">Проверьте поля: ${errList.map(([, v]) => esc(v)).join(" ")}</div>` : `<div class="nycsim-muted">Все обязательные поля заполнены корректно. Нажмите «Сохранить».</div>`}`;
}
function setupShowErrors(root, errs) {
  for (const el of root.querySelectorAll(".nycsim-field-err")) {
    const key = el.dataset.err; el.textContent = errs[key] || "";
  }
  for (const inp of root.querySelectorAll("[name]")) {
    const key = inp.getAttribute("name"); inp.classList.toggle("nycsim-invalid", !!errs[key]);
  }
  if (Object.keys(errs).length) {
    const first = root.querySelector(".nycsim-invalid");
    try { first?.scrollIntoView({ block: "center" }); } catch (e) {}
    try { first?.focus(); } catch (e) {}
  }
}

async function openInitStatus(st) {
  const cat = loadCatalog(); const c = st.campaign; const cfg = st.configuration;
  const activeLines = Object.entries(cfg.personalLines || {}).filter(([, v]) => v).map(([k]) => cat.meta?.characters?.[k]?.name || k).join(", ") || "нет";
  const content = `${SIM_CSS}<div class="nycsim">
    <h2>Симуляция уже запущена</h2>
    <p>Повторный запуск INIT не изменяет состояние, историю, события, слухи и показатели районов.</p>
    <table class="nycsim-tbl"><tbody>
    <tr><td><strong>Текущая дата</strong></td><td>${esc(c.date || "—")}</td><td><strong>Время</strong></td><td>${esc(c.time || "—")} ${c.time ? `(${esc(PERIOD_NAMES[periodOf(c.time)])})` : ""}</td></tr>
    <tr><td><strong>Текущий район</strong></td><td>${esc(cat.districtById[c.currentDistrict]?.name || "не выбран")}</td><td><strong>Номер ночи</strong></td><td>№${esc(c.nightIndex ?? 0)}</td></tr>
    <tr><td><strong>Активные линии</strong></td><td colspan="3">${esc(activeLines)}</td></tr>
    <tr><td><strong>Версия состояния</strong></td><td>rev ${esc(stateRevOf(st))}</td><td><strong>Последнее сохранение</strong></td><td>${esc(st.lastUpdate || "—")}</td></tr>
    <tr><td><strong>История / предложения / слухи</strong></td><td colspan="3">${st.eventHistory.length} / ${st.activeEvents.length} / ${st.rumors.length}</td></tr>
    </tbody></table>
    <p class="nycsim-muted">Перенастройка меняет только дату, время, район, номер ночи и параметры настройки. Перед изменением создаётся резервная копия. История, события, слухи и показатели сохраняются.</p>
  </div>`;
  const act = await dlg({ title: "NYC SIM — INIT: система уже запущена", content, width: 720, buttons: [
    { action: "dash", label: "Открыть Dashboard", default: true, callback: () => "dash" },
    { action: "reconfig", label: "Перенастройка…", callback: () => "reconfig" },
    { action: "cancel", label: "Закрыть", callback: () => null },
  ] });
  if (act === "dash") { await openDashboard("overview"); return true; }
  if (act === "reconfig") {
    const ok = await dlg({ title: "Подтверждение перенастройки", content: `<div class="nycsim"><p>Начать перенастройку даты, времени, района и номера ночи?</p><p class="nycsim-muted">История событий (${st.eventHistory.length}), активные предложения (${st.activeEvents.length}), слухи (${st.rumors.length}) и показатели районов и фракций НЕ удаляются. Перед изменением будет создана резервная копия.</p></div>`, width: 560, buttons: confirmButtons("Перейти к перенастройке", () => true) });
    if (!ok) return false;
    return await openSetup(st, { reconfig: true });
  }
  return false;
}

async function openSetup(st, opts = {}) {
  if (st.campaign?.started && !opts.reconfig) return await openInitStatus(st);
  const cat = loadCatalog(); const c = st.campaign; const cfg = st.configuration;
  const firstRun = !st.campaign?.started;
  const dRow = (id) => `<option value="${id}" ${c.currentDistrict === id ? "selected" : ""}>${esc(cat.districtById[id]?.name || id)}</option>`;
  const chk = (name, val) => `<input type="checkbox" name="${name}" ${val ? "checked" : ""}>`;
  const errBox = (f) => `<div class="nycsim-field-err" data-err="${f}"></div>`;
  const initNight = firstRun ? (Number(c.nightIndex) || 1) : Number(c.nightIndex ?? 0);
  const content = `${SIM_CSS}
  <style>.nycsim .nycsim-invalid{border:2px solid #e05252 !important;box-shadow:0 0 4px rgba(224,82,82,.6)}.nycsim .nycsim-field-err{color:#ff8a8a;font-size:12px;min-height:0;margin-top:2px}.nycsim .nycsim-field-err:empty{display:none}.nycsim .nycsim-preview{border:1px solid #7a6a4f;border-left:4px solid #b08a45;padding:6px 10px;margin:8px 0;background:rgba(176,138,69,.08)}</style>
  <div class="nycsim">
  <p>${firstRun ? "Заполните начальные параметры симуляции. Начальная дата не задаётся автоматически: хроника — Нью-Йорк начала 2000-х, но дату и время выбирает ГМ. До сохранения настройки генерация событий не запускается." : "Перенастройка текущей хроники. История, события, слухи и показатели районов сохраняются. Перед изменением будет создана резервная копия."}</p>
  <table class="nycsim-tbl"><tbody>
  <tr><td><strong>Начальная игровая дата *</strong></td><td><input type="date" name="date" value="${esc(c.date || "")}"> <span class="nycsim-muted">ГГГГ-ММ-ДД, например 2000-01-14</span>${errBox("date")}</td></tr>
  <tr><td><strong>Внутриигровое время *</strong></td><td><input type="time" name="time" value="${esc(c.time || "")}"> <span class="nycsim-muted">ЧЧ:ММ, 18:00 = начало ночи</span>${errBox("time")}</td></tr>
  <tr><td><strong>Текущий район *</strong></td><td><select name="district"><option value="">— выбрать —</option>${cat.districts.map(d => dRow(d.id)).join("")}</select>${errBox("district")}</td></tr>
  <tr><td><strong>Текущая игровая ночь *</strong></td><td><input type="number" name="night" min="0" max="9999" step="1" value="${initNight}"> <span class="nycsim-muted">целое число; 1 = первая ночь хроники</span>${errBox("night")}</td></tr>
  <tr><td><strong>Максимум происшествий за ночь *</strong></td><td><input type="number" name="maxPerNight" min="1" max="8" step="1" value="${Number(cfg.maxPerNight) || 5}"> <span class="nycsim-muted">от 1 до 8</span>${errBox("maxPerNight")}</td></tr>
  <tr><td><strong>Сила случайности (0–2)</strong></td><td><input type="number" name="randomness" min="0" max="2" step="0.25" value="${Number(cfg.randomness ?? 1)}"> <span class="nycsim-muted">1 — обычная; 0 — почти равновероятно; 2 — выраженные веса</span>${errBox("randomness")}</td></tr>
  </tbody></table>
  <h3>Личные сюжетные линии (персональные события)</h3>
  <div>${["vasyan", "kid", "chmorg", "penislav"].map(k => `<label>${chk("line_" + k, cfg.personalLines?.[k])} ${esc(cat.meta?.characters?.[k]?.name || k)}</label>`).join("")}<label>${chk("line_rion", cfg.personalLines?.rion)} Рион Штайнер (только с согласия ГМ и при наличии Риона в игре)</label></div>
  <h3>Автономность и отчёты</h3>
  <div><label>${chk("autoApprove", cfg.autoApprove)} Автоматическая симуляция без одобрения ГМ (не рекомендуется)</label>
  <label>${chk("manualGeneration", cfg.manualGeneration)} Ручная генерация</label>
  <label>${chk("offscreenReports", cfg.offscreenReports)} Отчёты об off-screen событиях</label>
  <label>${chk("autoApplyConsequences", cfg.autoApplyConsequences)} Автоматически применять последствия (не рекомендуется)</label>
  <label>${chk("autoPersonalEvents", cfg.autoPersonalEvents)} Случайные личные события для активных линий</label></div>
  <div class="nycsim-preview" id="nyc-init-preview"></div>
  <p class="nycsim-muted">Начальные показатели районов (2–3) и фракций — условная игровая абстракция. Их можно изменить во вкладках «Районы» и «Фракции». Поля со * обязательны: при ошибке окно не закроется, введённые значения сохранятся.</p>
  </div>`;
  const res = await dlg({
    title: firstRun ? "NEW YORK — CITY SIMULATION: первичная настройка" : "Перенастройка симуляции", content, width: 760,
    render: (event, element) => {
      const root = element.querySelector(".nycsim-dlg") || element;
      const upd = () => {
        const raw = setupReadRaw(root, cat); const errs = setupValidateRaw(raw, cat);
        const pv = root.querySelector("#nyc-init-preview"); if (pv) pv.innerHTML = setupPreviewHtml(raw, errs, cat);
      };
      root.querySelectorAll("input,select").forEach(el => { el.addEventListener("input", upd); el.addEventListener("change", upd); });
      upd();
    },
    buttons: [
      { action: "save", label: "Сохранить", default: true, callback: () => {
        const root = dlgRoot();
        const raw = setupReadRaw(root, cat);
        const errs = setupValidateRaw(raw, cat);
        setupShowErrors(root, errs);
        const pv = root.querySelector("#nyc-init-preview"); if (pv) pv.innerHTML = setupPreviewHtml(raw, errs, cat);
        if (Object.keys(errs).length) {
          notify("NYC SIM: проверьте выделенные поля. Настройка не сохранена.", "error");
          return new Promise(() => {}); // never resolves: DialogV2 stays open, all entered values are kept
        }
        return {
          date: raw.date, time: raw.time, district: raw.district, night: Number(raw.nightRaw),
          maxPerNight: clamp(Number(raw.maxRaw), 1, 8), randomness: clamp(Number(raw.randomRaw), 0, 2),
          lines: raw.lines, autoApprove: raw.autoApprove, manualGeneration: raw.manualGeneration, offscreenReports: raw.offscreenReports,
          autoApplyConsequences: raw.autoApplyConsequences, autoPersonalEvents: raw.autoPersonalEvents,
        };
      } },
      { action: "cancel", label: "Отмена", callback: () => null },
    ],
  });
  if (!res) return false; // Cancel: close without any state change
  const wasStarted = !!st.campaign.started;
  if (wasStarted) await backupState("Перед перенастройкой", st);
  st.campaign.date = res.date; st.campaign.time = res.time; st.campaign.currentDistrict = res.district; st.campaign.nightIndex = Math.max(0, res.night); st.campaign.started = true;
  Object.assign(st.configuration, { personalLines: res.lines, autoApprove: res.autoApprove, manualGeneration: res.manualGeneration, offscreenReports: res.offscreenReports, autoApplyConsequences: res.autoApplyConsequences, autoPersonalEvents: res.autoPersonalEvents, maxPerNight: res.maxPerNight, randomness: res.randomness });
  syncClocksWithLines(st);
  const dName = cat.districtById[res.district]?.name || res.district;
  logChange(st, "setup", wasStarted ? `Перенастройка: ${res.date} ${res.time}, район «${dName}», ночь №${res.night}.` : `Хроника инициализирована: ${res.date} ${res.time}, район «${dName}», ночь №${res.night}.`);
  await saveStateAndMirror(st, wasStarted ? "reconfigure" : "setup");
  if (wasStarted) { notify("NYC SIM: перенастройка сохранена. История, события, слухи и показатели сохранены."); refreshDash(); }
  else { notify("NYC SIM: система успешно инициализирована. Конфигурация сохранена."); await openDashboard("overview"); }
  return true;
}

// ------------------------------------------------------- player hook ----
async function publishPlayerHook(record) {
  const cat = loadCatalog(); const ev = cat.eventById[record.eventId] || (record.neutral ? NEUTRAL_EVENT : null);
  const hook = (record.hook && record.hook.trim()) ? record.hook : (ev?.hook || "");
  const title = record.title || ev?.title || "Городское происшествие";
  const html = `<div style="border:1px solid #7a6a4f;border-left:4px solid #b08a45;padding:8px 12px;background:rgba(176,138,69,.08)"><h3 style="margin:0 0 4px">${esc(title)}</h3><p style="margin:0">${esc(hook)}</p></div>`;
  // Public message only: title + Player Hook. No GM description, true nature, danger, checks, outcomes, consequences or names.
  const msg = await ChatMessage.create({ content: html, speaker: { alias: "Городские новости" }, whisper: [], blind: false });
  notify("Player Hook опубликован в чат (только название и Player Hook, без GM-секретов).");
  return msg;
}
async function publishRumor(r) {
  const html = `<div style="border:1px solid #7a6a4f;border-left:4px solid #b08a45;padding:8px 12px;background:rgba(176,138,69,.08)"><p style="margin:0"><em>Слух:</em> ${esc(r.text)}</p></div>`;
  const msg = await ChatMessage.create({ content: html, speaker: { alias: "Городские слухи" }, whisper: [], blind: false });
  notify("Текст слуха опубликован в чат (без достоверности и GM-сведений).");
  return msg;
}

// --------------------------------------------------------- proposal view ----
function proposalCard(rec, ev, compact = false) {
  const cat = loadCatalog();
  const dName = cat.districtById[rec.district]?.name || rec.district || "—";
  const e = ev || {};
  const isUnique = (e.repeat || rec.repeat) === "unique";
  if (compact) return `<table class="nycsim-tbl"><tbody><tr><td><strong>${esc(rec.eventId)} — ${esc(rec.title)}</strong>${isUnique ? ' <span class="nycsim-pill" style="border-color:#d9b56b;color:#d9b56b">UNIQUE</span>' : ""}<br><span class="nycsim-muted">${esc(CAT_NAMES[rec.category] || rec.category)} · ${esc(dName)} · ${esc(rec.date)} ${esc(rec.time)} · статус: ${esc(EVENT_STATUS_NAMES[rec.status] || rec.status)}${rec.reason ? ` · причина: ${esc(String(rec.reason).slice(0, 140))}…` : ""}</span></td><td>${rec.status === "proposed" ? `<button data-act="accept" data-uid="${rec.uid}">Принять</button><button data-act="defer" data-uid="${rec.uid}">Отложить</button><button data-act="reject" data-uid="${rec.uid}">Отклонить</button>` : ""}${["approved", "active", "proposed"].includes(rec.status) ? `<button data-act="resolve" data-uid="${rec.uid}">Исход</button>` : ""}<button data-act="view" data-uid="${rec.uid}">Открыть</button></td></tr></tbody></table>`;
  const st = getState();
  const uStatus = isUnique ? uniqueStatus(st, rec.eventId) : null;
  const related = Array.isArray(rec.related) ? rec.related : [];
  const tech = Array.isArray(rec.reasonTech) ? rec.reasonTech : [];
  const reason = rec.reason || "Причина генерации не записана (предложение создано в старой версии).";
  return `${SIM_CSS}<div class="nycsim">
    <h2>${esc(rec.eventId)} — ${esc(rec.title)}</h2>
    <p><strong>Категория:</strong> ${esc(CAT_NAMES[rec.category] || rec.category)} · <strong>Где:</strong> ${esc(dName)} · <strong>Время:</strong> ${esc(rec.date)} ${esc(rec.time)} (${esc(PERIOD_NAMES[periodOf(rec.time)])}) · <strong>Ночь:</strong> ${esc(rec.night)}</p>
    <p><strong>Повторяемость:</strong> ${esc(REPEAT_LABELS[e.repeat || rec.repeat] || e.repeat || "—")} · <strong>Опасность:</strong> ${esc(e.danger ?? rec.danger ?? 0)}/5 · <strong>Риск Маскарада:</strong> ${esc(e.masq ?? rec.masq ?? 0)}/5${isUnique ? ` · <strong>UNIQUE:</strong> ${esc(uStatus?.label || "")}` : ""}</p>
    ${e.participants ? `<p><strong>Кто участвует:</strong> ${esc(e.participants)}</p>` : ""}
    <div class="nycsim-box"><strong>Player Hook (можно показать игрокам):</strong><br>${esc(e.hook || "")}</div>
    ${e.desc ? `<h3>Что произошло (игровая завязка)</h3><p>${esc(e.desc)}</p>` : ""}
    ${e.gm ? `<h3>Информация для ГМ: настоящая ситуация</h3><p>${esc(e.gm)}</p>` : ""}
    <div class="nycsim-box"><h3 style="margin-top:0">Причина генерации</h3><p style="margin:0">${esc(reason)}</p></div>
    <h3>Связь с предыдущими действиями игроков</h3>
    ${related.length ? `<ul>${related.map(r => `<li><strong>${esc(r.eventId)} — ${esc(r.title)}</strong> (${esc(r.date || "—")} ${esc(r.time || "")}, ночь №${esc(r.night ?? "—")}, ${esc(r.status || "—")}): ${esc(r.why)}</li>`).join("")}</ul>` : `<p><em>Прямых связей с прошлыми событиями не найдено: событие вызвано текущим состоянием города.</em></p>`}
    <h3>Что произойдёт при игнорировании</h3><p>${esc(rec.ignoreText || (e.neutral ? "Ничего: нейтральное происшествие не меняет город." : `Если не вмешиваться: ${e.outcomes?.f || "ситуация ухудшится"}${e.cons ? ` Последствия: ${changeText(st, e.cons).join(", ") || "—"}.` : ""}`))}</p>
    ${e.knows ? `<h3>Что знают NPC</h3><ul><li><strong>Достоверно:</strong> ${esc(e.knows.t)}</li><li><strong>Частично:</strong> ${esc(e.knows.p)}</li><li><strong>Ложно:</strong> ${esc(e.knows.f)}</li></ul>` : ""}
    <h3>Варианты разрешения</h3>
    ${e.options ? `<ul>${e.options.map(o => `<li>${esc(o)}</li>`).join("")}</ul>` : "<p>—</p>"}
    ${e.checks ? `<h3>Проверки V20</h3><ul>${e.checks.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
    ${e.outcomes ? `<h3>Возможные исходы</h3><ul><li><strong>Успех:</strong> ${esc(e.outcomes.s)}</li><li><strong>Частичный успех:</strong> ${esc(e.outcomes.p)}</li><li><strong>Неудача:</strong> ${esc(e.outcomes.f)}</li></ul>` : ""}
    <details><summary><strong>Технические формулы генерации (скрыто по умолчанию)</strong></summary><ul>${tech.map(t => `<li>${esc(t)}</li>`).join("") || "<li>—</li>"}</ul></details>
    <p><strong>Статус:</strong> ${esc(EVENT_STATUS_NAMES[rec.status] || rec.status)}${rec.source ? ` · <strong>Источник:</strong> ${esc(rec.source)}` : ""}${rec.wasAccepted ? " · принято ГМ" : ""}</p>
  </div>`;
}

async function setRecordStatus(st, rec, status) {
  if (!rec) return;
  if (status === "approved" || status === "active") {
    rec.wasAccepted = true;
    if (!rec.approvedAt) rec.approvedAt = nowIso();
    if (rec.repeat === "unique" || loadCatalog().eventById[rec.eventId]?.repeat === "unique") {
      // Note: a proposal / approval does NOT consume a unique event. It is consumed only on a resolved outcome.
      logChange(st, "unique", `UNIQUE ${rec.eventId} «${rec.title}»: статус «${EVENT_STATUS_NAMES[status]}» (событие ещё не израсходовано).`);
    }
  }
  if (status === "deferred" || status === "rejected") {
    rec.status = status; rec.closedAt = nowIso();
    if (status === "deferred") rec.deferredAt = rec.closedAt; else rec.rejectedAt = rec.closedAt;
    st.activeEvents = st.activeEvents.filter(a => a.uid !== rec.uid);
    st.eventHistory.unshift(clone(rec)); if (st.eventHistory.length > 500) st.eventHistory.length = 500;
    logChange(st, "event", `Событие ${rec.eventId} «${rec.title}»: статус «${EVENT_STATUS_NAMES[status]}».`);
    await saveStateAndMirror(st, "status " + status);
  } else {
    rec.status = status;
    logChange(st, "event", `Событие ${rec.eventId} «${rec.title}»: статус «${EVENT_STATUS_NAMES[status] || status}».`);
    await saveState(st, "status " + status);
  }
}
async function openProposal(st, rec, refresh) {
  const cat = loadCatalog(); const ev = cat.eventById[rec.eventId] || null;
  const buttons = [
    { action: "accept", label: "Принять", callback: async () => { await setRecordStatus(st, rec, "approved"); notify("Событие принято (статус «Принято ГМ»)."); } },
    { action: "active", label: "Запустить (активно)", callback: async () => { await setRecordStatus(st, rec, "active"); notify("Событие идёт (статус «Происходит»)."); } },
    { action: "resolve", label: "Разрешить исход", callback: async () => { if (rec.status === "proposed") await setRecordStatus(st, rec, "approved"); await openResolve(st, rec); } },
    { action: "edit", label: "Редактировать", callback: async () => { await openEditProposal(st, rec); } },
    { action: "continue", label: "Создать продолжение", callback: async () => { await openContinueDialog(st, rec); } },
    { action: "defer", label: "Отложить", callback: async () => { await setRecordStatus(st, rec, "deferred"); notify("Событие отложено."); } },
    { action: "reject", label: "Отклонить", callback: async () => { await setRecordStatus(st, rec, "rejected"); notify("Событие отклонено."); } },
    { action: "publish", label: "Показать игрокам", callback: async () => { await publishPlayerHook(rec); } },
    { action: "open", label: "Открыть полную запись", callback: async () => { await openJournalPage(rec.eventId); } },
    { action: "close", label: "Закрыть", default: true, callback: () => null },
  ];
  const r = await dlg({ title: `Предложение события: ${rec.eventId} — ${rec.title}`, content: proposalCard(rec, ev), buttons, width: 760 });
  if (refresh) refresh();
  return r;
}
async function openEditProposal(st, rec) {
  const cat = loadCatalog(); const ev = cat.eventById[rec.eventId] || {};
  const content = `<div class="nycsim"><table class="nycsim-tbl"><tbody>
  <tr><td>Название</td><td><input type="text" name="title" value="${esc(rec.title)}" style="width:95%"></td></tr>
  <tr><td>Player Hook (публичный)</td><td><textarea name="hook">${esc(ev.hook || rec.hook || "")}</textarea></td></tr>
  <tr><td>Краткое описание / завязка</td><td><textarea name="desc">${esc(ev.desc || "")}</textarea></td></tr>
  <tr><td>GM-заметка для этого запуска</td><td><textarea name="gmn">${esc(rec.gmNote || "")}</textarea></td></tr>
  </tbody></table><p class="nycsim-muted">Правки относятся только к этому предложению; каталог не изменяется.</p></div>`;
  const res = await dlg({ title: `Редактирование: ${rec.eventId}`, content, width: 640, buttons: confirmButtons("Сохранить", (root) => ({
    title: root.querySelector('[name="title"]').value.trim() || rec.title,
    hook: root.querySelector('[name="hook"]').value,
    desc: root.querySelector('[name="desc"]').value,
    gmNote: root.querySelector('[name="gmn"]').value,
  })) });
  if (!res) return;
  rec.title = res.title; rec.hook = res.hook; rec.descOverride = res.desc; rec.gmNote = res.gmNote;
  await saveState(st, "edit proposal");
  notify("Предложение отредактировано.");
}
async function openContinueDialog(st, rec) {
  const cat = loadCatalog();
  const targets = (rec.followUp || []).filter(id => cat.eventById[id]);
  const opts = `<option value="">— выбрать событие —</option>` + (targets.length ? `<optgroup label="Связанные события">${targets.map(id => `<option value="${id}">${id} — ${esc(cat.eventById[id].title)}</option>`).join("")}</optgroup>` : "") + `<optgroup label="Все события">${cat.events.map(e => `<option value="${e.id}">${e.id} — ${esc(e.title)}</option>`).join("")}</optgroup>`;
  const res = await dlg({ title: "Создать продолжение", content: `<div class="nycsim"><p>Выберите событие-продолжение. Оно будет создано как новое предложение в текущем районе и времени.</p><select name="target">${opts}</select></div>`, width: 560, buttons: confirmButtons("Создать предложение", (root) => root.querySelector('[name="target"]').value) });
  if (!res) return;
  const ev = cat.eventById[res]; if (!ev) { notify("Событие не найдено.", "warn"); return; }
  const ctx = buildContext(st, { district: rec.district });
  const nr = makeProposalData(st, ev, ctx, "followup");
  nr.followUpOf = rec.eventId;
  st.activeEvents.push(nr);
  await saveState(st, "followup proposal");
  notify(`Создано предложение продолжения: ${ev.id} — ${ev.title}`);
  await openProposal(st, nr);
}

// ---------------------------------------------------------- resolve view ----
async function openResolve(st, rec) {
  if (!rec) { notify("Нет активных или принятых событий для разрешения.", "warn"); return; }
  const cat = loadCatalog(); const ev = cat.eventById[rec.eventId] || (rec.neutral ? NEUTRAL_EVENT : null);
  const rows = summarizeCons(ev, rec);
  const outcomeOpts = OUTCOMES.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join("");
  const consRows = rows.length ? rows.map(r => `<tr><td><input type="checkbox" data-cons="${esc(r.key)}" checked></td><td>${esc(r.label)}</td><td><input type="number" data-consval="${esc(r.key)}" value="${r.value}" step="1"></td></tr>`).join("") : `<tr><td colspan="3"><em>У события нет автоматических изменений — итог фиксируется только в истории.</em></td></tr>`;
  const defaultSummary = (ev?.outcomes ? `${ev.outcomes.s}` : "");
  const content = `${SIM_CSS}<div class="nycsim">
    <h2>${esc(rec.eventId)} — ${esc(rec.title)}</h2>
    <p class="nycsim-muted">Район: ${esc(cat.districtById[rec.district]?.name || rec.district)} · Время: ${esc(rec.date)} ${esc(rec.time)} · Статус: ${esc(EVENT_STATUS_NAMES[rec.status] || rec.status)}</p>
    ${ev?.repeat === "unique" ? `<p class="nycsim-box"><strong>UNIQUE:</strong> после применения исхода событие ${esc(rec.eventId)} будет помечено как использованное (uniqueUsed) и больше не появится без ручного сброса ГМ на вкладке «UNIQUE».</p>` : ""}
    <p><strong>Исход события</strong><br><select name="outcome">${outcomeOpts}</select></p>
    <p><strong>Итог для истории</strong><br><textarea name="summary" placeholder="${esc(defaultSummary)}">${esc(rec.summary || "")}</textarea></p>
    <p><label><input type="checkbox" name="apply" checked> Применить последствия к состоянию мира</label></p>
    <h3>Последствия (можно исключить или изменить число)</h3>
    <table class="nycsim-tbl"><tbody><tr><th>Применить</th><th>Показатель</th><th>Изменение</th></tr>${consRows}</tbody></table>
    <p class="nycsim-muted">Перед применением автоматически создаётся резервная копия. Здоровье, кровь, Сила воли, PPEC, AP, Парадокс, опыт и инвентарь персонажей не изменяются.</p>
  </div>`;
  const res = await dlg({
    title: `Разрешение исхода: ${rec.eventId}`, content, width: 720,
    buttons: [
      { action: "apply", label: "Применить исход", default: true, callback: () => {
        const root = dlgRoot();
        const outcome = root.querySelector('[name="outcome"]')?.value || "success";
        let summary = root.querySelector('[name="summary"]')?.value || "";
        if (!summary.trim() && ev?.outcomes) summary = ev.outcomes[outcome === "success" ? "s" : outcome === "partial" ? "p" : outcome === "fail" ? "f" : "s"] || "";
        const apply = !!root.querySelector('[name="apply"]')?.checked;
        const changes = buildChangesFromRows(rows, root);
        return { outcome, summary, apply, changes };
      } },
      { action: "cancel", label: "Отмена", callback: () => null },
    ],
  });
  if (!res) return;
  const applied = await resolveEventRecord(st, rec, res);
  notify(`Исход записан. Применено изменений: ${applied.length}.`);
}

// ------------------------------------------------------ district/faction ----
async function openDistrictEdit(st, districtId) {
  const cat = loadCatalog(); const d = cat.districtById[districtId]; const cur = st.districts[districtId];
  const rows = STAT_ORDER.map(k => `<tr><td>${esc(STAT_NAMES[k])}</td><td><input type="number" name="${k}" min="0" max="5" value="${cur[k]}"></td></tr>`).join("");
  const res = await dlg({ title: `Изменение района: ${d.name}`, content: `<div class="nycsim"><p>Значения 0–5. Перед применением потребуется подтверждение.</p><table class="nycsim-tbl"><tbody>${rows}</tbody></table></div>`, width: 560, buttons: confirmButtons("Далее", (root) => { const o = {}; for (const k of STAT_ORDER) o[k] = clamp(Math.round(Number(root.querySelector(`[name="${k}"]`).value) || 0), 0, 5); return o; }) });
  if (!res) return;
  const changed = STAT_ORDER.filter(k => res[k] !== cur[k]);
  if (!changed.length) { notify("Значения не изменились."); return; }
  const ok = await dlg({ title: "Подтверждение изменений района", content: `<div class="nycsim"><p>Применить изменения района <strong>${esc(d.name)}</strong>?</p><ul>${changed.map(k => `<li>${esc(STAT_NAMES[k])}: ${cur[k]} → <strong>${res[k]}</strong></li>`).join("")}</ul></div>`, width: 520, buttons: confirmButtons("Применить", () => true) });
  if (!ok) return;
  await backupState(`Перед изменением района ${d.name}`, st);
  Object.assign(st.districts[districtId], res);
  logChange(st, "district", `Район «${d.name}»: ${changed.map(k => `${STAT_NAMES[k]} ${cur[k]} → ${res[k]}`).join("; ")}.`, { district: districtId });
  await saveStateAndMirror(st, "district update");
  notify(`Район «${d.name}» обновлён.`);
}
async function openFactionEdit(st, factionId) {
  const cat = loadCatalog(); const f = cat.factionById[factionId]; const cur = st.factions[factionId];
  const rows = FSTAT_ORDER.map(k => `<tr><td>${esc(FSTAT_NAMES[k])}</td><td><input type="number" name="${k}" min="0" max="5" value="${cur[k]}"></td></tr>`).join("");
  const res = await dlg({ title: `Изменение фракции: ${f.name}`, content: `<div class="nycsim"><p>Значения 0–5.</p><table class="nycsim-tbl"><tbody>${rows}</tbody></table></div>`, width: 520, buttons: confirmButtons("Далее", (root) => { const o = {}; for (const k of FSTAT_ORDER) o[k] = clamp(Math.round(Number(root.querySelector(`[name="${k}"]`).value) || 0), 0, 5); return o; }) });
  if (!res) return;
  const changed = FSTAT_ORDER.filter(k => res[k] !== cur[k]);
  if (!changed.length) { notify("Значения не изменились."); return; }
  const ok = await dlg({ title: "Подтверждение изменений фракции", content: `<div class="nycsim"><p>Применить изменения фракции <strong>${esc(f.name)}</strong>?</p><ul>${changed.map(k => `<li>${esc(FSTAT_NAMES[k])}: ${cur[k]} → <strong>${res[k]}</strong></li>`).join("")}</ul></div>`, width: 520, buttons: confirmButtons("Применить", () => true) });
  if (!ok) return;
  await backupState(`Перед изменением фракции ${f.name}`, st);
  Object.assign(st.factions[factionId], res);
  logChange(st, "faction", `Фракция «${f.name}»: ${changed.map(k => `${FSTAT_NAMES[k]} ${cur[k]} → ${res[k]}`).join("; ")}.`, { faction: factionId });
  await saveStateAndMirror(st, "faction update");
  notify(`Фракция «${f.name}» обновлена.`);
}
async function openClockEdit(st, clockId) {
  const cat = loadCatalog(); const c = cat.clockById[clockId]; const cur = st.clocks[clockId];
  const extra = clockId === "rion" ? `<p class="nycsim-muted">Часы «Проблема Риона» активны только при согласии ГМ и наличии Риона в игре (личная линия Риона).</p>` : "";
  const res = await dlg({ title: `Сюжетные часы: ${c.name}`, content: `<div class="nycsim"><p>Шкала 0–6.</p>${extra}<p><strong>Значение:</strong> <input type="number" name="value" min="0" max="6" value="${cur.value}"></p><p><label><input type="checkbox" name="active" ${cur.active ? "checked" : ""}> Часы активны</label></p></div>`, width: 500, buttons: confirmButtons("Далее", (root) => ({ value: clamp(Math.round(Number(root.querySelector('[name="value"]').value) || 0), 0, 6), active: !!root.querySelector('[name="active"]').checked })) });
  if (!res) return;
  if (res.value === cur.value && res.active === cur.active) { notify("Значения не изменились."); return; }
  const ok = await dlg({ title: "Подтверждение изменений часов", content: `<div class="nycsim"><p>Изменить часы <strong>${esc(c.name)}</strong> с ${cur.value} на <strong>${res.value}</strong>${res.active !== cur.active ? `, активность: ${cur.active ? "вкл" : "выкл"} → ${res.active ? "вкл" : "выкл"}` : ""}?</p></div>`, width: 500, buttons: confirmButtons("Применить", () => true) });
  if (!ok) return;
  await backupState(`Перед изменением часов ${c.name}`, st);
  const prevValue = cur.value; const prevActive = cur.active;
  cur.value = res.value; cur.active = res.active;
  if (clockId === "rion") st.configuration.personalLines.rion = res.active;
  logChange(st, "clock", `Часы «${c.name}»: значение ${prevValue} → ${res.value}${prevActive !== res.active ? `, активность: ${prevActive ? "вкл" : "выкл"} → ${res.active ? "вкл" : "выкл"}` : ""}.`, { clock: clockId });
  let fullMsg = null;
  if (res.value === 6 && prevValue < 6) {
    const endStage = c.stages.find(s => s.to === 6 && s.from === 6);
    fullMsg = `Часы «${c.name}» достигли 6: ${endStage?.name || "крупное событие"}. ${endStage?.text || ""} Дальнейший рост остановлен до решения ГМ.`;
    logChange(st, "clock", fullMsg, { clock: clockId });
  }
  await saveStateAndMirror(st, "clock update");
  notify(`Часы «${c.name}» обновлены.`);
  if (fullMsg) notify("NYC SIM: " + fullMsg, "warn");
}

// ---------------------------------------------------------------- NPC ----
async function openNpcEdit(st, name) {
  const cat = loadCatalog(); const n = cat.npcByName[name]; const cur = st.npcStates[name] || { status: "active", location: null, note: "", lastEvent: null };
  const stOpts = Object.entries(STATUS_NAMES).map(([k, v]) => `<option value="${k}" ${cur.status === k ? "selected" : ""}>${esc(v)}</option>`).join("");
  const locOpts = `<option value="">— не указано —</option>` + cat.districts.map(d => `<option value="${d.id}" ${cur.location === d.id ? "selected" : ""}>${esc(d.name)}</option>`).join("");
  const content = `<div class="nycsim"><p><strong>${esc(name)}</strong> · ${esc(n?.role || "")}</p><p class="nycsim-muted">Изменяется только статус в состоянии симуляции. Actor и токены не изменяются.</p>
  <table class="nycsim-tbl"><tbody>
  <tr><td>Состояние</td><td><select name="status">${stOpts}</select></td></tr>
  <tr><td>Последняя известная локация</td><td><select name="location">${locOpts}</select></td></tr>
  <tr><td>Заметка ГМ</td><td><textarea name="note">${esc(cur.note || "")}</textarea></td></tr>
  </tbody></table></div>`;
  const res = await dlg({ title: `NPC: ${name}`, content, width: 560, buttons: confirmButtons("Далее", (root) => ({ status: root.querySelector('[name="status"]').value, location: root.querySelector('[name="location"]').value || null, note: root.querySelector('[name="note"]').value })) });
  if (!res) return;
  const ok = await dlg({ title: "Подтверждение", content: `<div class="nycsim"><p>Изменить состояние NPC <strong>${esc(name)}</strong>: «${esc(STATUS_NAMES[cur.status] || cur.status)}» → «<strong>${esc(STATUS_NAMES[res.status])}</strong>»?</p></div>`, width: 500, buttons: confirmButtons("Применить", () => true) });
  if (!ok) return;
  await backupState(`Перед изменением NPC ${name}`, st);
  st.npcStates[name] = Object.assign({}, cur, res);
  logChange(st, "npc", `NPC «${name}»: статус «${STATUS_NAMES[cur.status] || cur.status}» → «${STATUS_NAMES[res.status] || res.status}»${res.location !== cur.location ? `, локация: ${cat.districtById[cur.location]?.name || "—"} → ${cat.districtById[res.location]?.name || "—"}` : ""}.`, { npc: name });
  await saveStateAndMirror(st, "npc update");
  notify(`Состояние NPC «${name}» обновлено.`);
}
async function openRelationEdit(st, idx) {
  const cat = loadCatalog();
  const isNew = idx == null || idx < 0;
  const rel = isNew ? { a: "", b: "", type: "знакомство", value: 0, note: "" } : st.relationships[idx];
  if (!rel) return;
  const names = Array.from(new Set([...cat.npcs.map(n => n.name), ...st.relationships.flatMap(r => [r.a, r.b])])).sort();
  const nameOpts = names.map(n => `<option value="${esc(n)}" ${rel.a === n ? "selected" : ""}>${esc(n)}</option>`).join("");
  const nameOptsB = names.map(n => `<option value="${esc(n)}" ${rel.b === n ? "selected" : ""}>${esc(n)}</option>`).join("");
  const typeOpts = ["дружба", "вражда", "страх", "долг", "подчинение", "торговое сотрудничество", "политический союз", "скрытое наблюдение", "личное соперничество", "знакомство", "нейтральное отношение"].map(t => `<option ${rel.type === t ? "selected" : ""}>${esc(t)}</option>`).join("");
  const valOpts = Object.entries(REL_SCALE).map(([v, n]) => `<option value="${v}" ${Number(rel.value) === Number(v) ? "selected" : ""}>${v} — ${esc(n)}</option>`).join("");
  const content = `<div class="nycsim"><p>${isNew ? "Новая связь" : "Изменение связи"}. Реальные отношения меняются только при событии или решении ГМ; отношения игровых персонажей не меняются без согласия игроков и мастера.</p>
  <table class="nycsim-tbl"><tbody>
  <tr><td>Кто</td><td><select name="a">${isNew ? '<option value="">— выбрать —</option>' : ""}${nameOpts}</select></td></tr>
  <tr><td>С кем</td><td><select name="b">${isNew ? '<option value="">— выбрать —</option>' : ""}${nameOptsB}</select></td></tr>
  <tr><td>Тип</td><td><select name="type">${typeOpts}</select></td></tr>
  <tr><td>Значение</td><td><select name="value">${valOpts}</select></td></tr>
  <tr><td>Комментарий</td><td><input type="text" name="note" value="${esc(rel.note || "")}" style="width:95%"></td></tr>
  </tbody></table></div>`;
  const res = await dlg({ title: isNew ? "Добавить связь" : "Изменить связь", content, width: 560, buttons: confirmButtons("Далее", (root) => ({ a: root.querySelector('[name="a"]').value, b: root.querySelector('[name="b"]').value, type: root.querySelector('[name="type"]').value, value: Number(root.querySelector('[name="value"]').value), note: root.querySelector('[name="note"]').value })) });
  if (!res) return;
  if (!res.a || !res.b || res.a === res.b) { notify("Выберите двух разных участников.", "error"); return; }
  const ok = await dlg({ title: "Подтверждение", content: `<div class="nycsim"><p>${isNew ? "Добавить" : "Изменить"} связь: <strong>${esc(res.a)} ↔ ${esc(res.b)}</strong>, ${esc(res.type)}, ${res.value > 0 ? "+" : ""}${res.value}?</p></div>`, width: 500, buttons: confirmButtons("Применить", () => true) });
  if (!ok) return;
  await backupState(`Перед изменением связи ${res.a} ↔ ${res.b}`, st);
  if (isNew) st.relationships.push(res); else st.relationships[idx] = res;
  logChange(st, "npc", `Связь ${isNew ? "добавлена" : "изменена"}: ${res.a} ↔ ${res.b}, ${res.type}, ${res.value > 0 ? "+" : ""}${res.value}.`);
  await saveStateAndMirror(st, "relation update");
  notify("Связь сохранена.");
}
async function openRelationDelete(st, idx) {
  const rel = st.relationships[idx]; if (!rel) return;
  const ok = await dlg({ title: "Удалить связь?", content: `<div class="nycsim"><p>Удалить связь <strong>${esc(rel.a)} ↔ ${esc(rel.b)}</strong> (${esc(rel.type)}). Продолжить?</p></div>`, width: 480, buttons: confirmButtons("Удалить", () => true) });
  if (!ok) return;
  await backupState("Перед удалением связи", st);
  st.relationships.splice(idx, 1);
  logChange(st, "npc", `Связь удалена: ${rel.a} ↔ ${rel.b} (${rel.type}).`);
  await saveStateAndMirror(st, "relation delete");
  notify("Связь удалена.");
}
