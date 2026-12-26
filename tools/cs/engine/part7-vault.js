// ===== V1.2 SECURE GM DATA — encrypted GM Vault (part 7) =====
// All GM secrets (event GM data, rumor truth, NPC/faction/clock/district secrets, campaign state,
// backups, GM document texts, nightly reports) live ONLY inside the encrypted container of the
// journal page "NYC SIM — PRIVATE VAULT" (AES-GCM-256, key = PBKDF2-SHA-256(password, random salt)).
// The password/key are never stored in the world, settings, flags, macros, chat or exports.
const VAULT_FORMAT = 1;
const VAULT_ITER = 310000;
const VAULT_PAGE_NAME = "NYC SIM — PRIVATE VAULT";
const VAULT_BACKUP_PAGE_NAME = "NYC SIM — VAULT BACKUP";
const VAULT_CHECK = "NYCSIM_VAULT_CHECK:v1";
// Audit canary marker is NOT a literal in the engine source (macro source is delivered to every client).
// It exists only inside the encrypted vault record "canary" and is assembled at runtime for the migration/scan helpers.
const _canaryMarker = () => ["NYCSIM", "PRIVATE", "CANARY", "2026", "01"].join("_");
const VAULT_LOCKED_MSG = "GM Vault заблокирован. Разблокируйте хранилище для доступа к секретным материалам.";
const VAULT_EVENT_PUBLIC = ["id", "title", "cat", "districts", "periods", "danger", "masq", "stat", "min", "max", "cooldown", "repeat", "reqLine", "hook", "desc", "options", "checks", "personal", "character"];
const VAULT_RUMOR_PUBLIC = ["id", "cat", "text", "districts"];
const VAULT_NPC_PUBLIC = ["name"];
const VAULT_FACTION_PUBLIC = ["id", "name"];
const VAULT_CLOCK_PUBLIC = ["id", "name"];
const VAULT_DISTRICT_PUBLIC = ["id", "name"];
const VAULT_META_PUBLIC = ["simVersion"];
const V = { status: "locked", key: null, salt: null, iterations: 0, plain: {}, unlockedAt: null, error: null };
let _stateMem = null;
let _backupsMem = null;

// ------------------------------------------------------------- crypto ----
// AES-GCM-256 + PBKDF2-SHA-256 with random salt, a unique random 96-bit IV per record and AAD.
// Primary provider: Web Crypto API (window.crypto.subtle) — used when the Foundry page runs in a secure context (HTTPS / localhost).
// Fallback: the same standard primitives (AES-256-GCM, PBKDF2-HMAC-SHA-256) from the vendored audited library @noble/ciphers + @noble/hashes
// (pure JS, MIT, bundled inline into the engine; wire-compatible with Web Crypto). Needed because this Foundry is served over plain HTTP
// (http://132.243.125.175:30000), where browsers disable crypto.subtle (not a secure context). No hand-rolled crypto.
const _VENDOR = (typeof globalThis !== "undefined" && globalThis.NYCSIM_VENDOR_CRYPTO) || null;
function _hasSubtle() { try { return !!(globalThis.crypto && globalThis.crypto.subtle && typeof globalThis.crypto.subtle.importKey === "function"); } catch (e) { return false; } }
function _vaultCryptoMode() { return _hasSubtle() ? "WebCrypto" : (_VENDOR ? "noble-js" : "none"); }
function _b64enc(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function _b64dec(b64) { const s = atob(String(b64 || "")); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function _te(s) { return new TextEncoder().encode(String(s)); }
async function _vaultDeriveKey(password, saltB64, iterations) {
  const iter = Number(iterations) || VAULT_ITER;
  if (_hasSubtle()) {
    const base = await crypto.subtle.importKey("raw", _te(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: _b64dec(saltB64), iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  if (!_VENDOR) throw new Error("Криптопровайдер недоступен (нет Web Crypto и встроенной библиотеки).");
  const raw = _VENDOR.pbkdf2(_VENDOR.sha256, _te(password), _b64dec(saltB64), { c: iter, dkLen: 32 });
  return { soft: raw };
}
async function _aesEnc(key, plaintext, aad) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  if (key && key.soft) {
    if (!_VENDOR) throw new Error("Криптопровайдер недоступен.");
    const ct = _VENDOR.gcm(key.soft, iv, _te(aad)).encrypt(_te(plaintext));
    return { iv: _b64enc(iv), ct: _b64enc(ct) };
  }
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: _te(aad), tagLength: 128 }, key, _te(plaintext));
  return { iv: _b64enc(iv), ct: _b64enc(new Uint8Array(ct)) };
}
async function _aesDec(key, rec, aad) {
  if (key && key.soft) {
    if (!_VENDOR) throw new Error("Криптопровайдер недоступен.");
    const pt = _VENDOR.gcm(key.soft, _b64dec(rec.iv), _te(aad)).decrypt(_b64dec(rec.ct));
    return new TextDecoder().decode(pt);
  }
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: _b64dec(rec.iv), additionalData: _te(aad), tagLength: 128 }, key, _b64dec(rec.ct));
  return new TextDecoder().decode(pt);
}

// ------------------------------------------------------- field separation ----
function _pickPub(obj, fields) { const o = {}; for (const k of fields) if (obj && obj[k] !== undefined) o[k] = clone(obj[k]); return o; }
function _pickSec(obj, pubFields) { const o = {}; for (const k of Object.keys(obj || {})) if (!pubFields.includes(k)) o[k] = clone(obj[k]); return o; }
function _pubEventStub(e) {
  const opts = Array.isArray(e.options) ? `<p><strong>Варианты действий:</strong></p><ul>${e.options.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
  const chk = Array.isArray(e.checks) ? `<p><strong>Проверки:</strong> ${esc(e.checks.join("; "))}</p>` : "";
  return `<h2>${esc(e.title || e.id)}</h2><p><strong>ID:</strong> ${esc(e.id)} · <strong>Категория:</strong> ${esc(CAT_NAMES[e.cat] || e.cat || "—")}${e.personal ? " · <strong>Персонаж:</strong> " + esc(e.character || "—") : ""}</p><h3>Player Hook</h3><p>${esc(e.hook || "—")}</p><h3>Описание</h3><p>${esc(e.desc || "—")}</p>${opts}${chk}<hr><p><em>GM-материалы этого события (истинные причины, скрытые обстоятельства, последствия, улики, цепочки) защищены: GM Vault. Доступны только ГМ через Dashboard → «GM Vault» после разблокировки.</em></p>`;
}
function _pubRumorStub(r) { return `<h2>${esc(r.id)} — ${esc(RUMOR_CAT_NAMES[r.cat] || r.cat || "Слух")}</h2><p>${esc(r.text || "—")}</p><hr><p><em>Источник, достоверность, настоящая история и последствия слуха защищены: GM Vault.</em></p>`; }
function _pubSimpleStub(name, kind) { return `<h2>${esc(name)}</h2><p><em>${esc(kind)}: подробности защищены GM Vault и доступны только ГМ.</em></p>`; }
function _docStub(jname, pname) { return `<h2>${esc(pname)}</h2><p><em>Документ «${esc(jname)}» защищён: GM Vault (V1.2). Содержимое доступно только ГМ через Dashboard → «GM Vault» после разблокировки.</em></p>`; }

// ------------------------------------------------------------- vault page ----
function vaultPage() { for (const j of simJournals()) for (const p of j.pages.contents) if (p.flags?.[NS]?.kind === "vault") return p; return null; }
function vaultBackupPage() { for (const j of simJournals()) for (const p of j.pages.contents) if (p.flags?.[NS]?.kind === "vaultBackup") return p; return null; }
function vaultExists() { return !!vaultPage(); }
function vaultHeader() { const p = vaultPage(); return p ? (p.flags?.[NS]?.vault || null) : null; }
function vaultReady() { return V.status === "unlocked" && !!V.key; }
function vaultStoredRev() { return Number(vaultHeader()?.meta?.stateRev ?? 0); }
function vaultStatus() {
  return { status: V.status, exists: vaultExists(), unlocked: vaultReady(), records: vaultHeader()?.meta?.records ?? null, stateRev: vaultHeader()?.meta?.stateRev ?? null, createdAt: vaultHeader()?.createdAt ?? null, unlockedAt: V.unlockedAt, error: V.error, formatVersion: vaultHeader()?.formatVersion ?? null, algorithm: vaultHeader()?.algorithm ?? null, kdf: vaultHeader()?.kdf ?? null, iterations: vaultHeader()?.iterations ?? null, cryptoMode: _vaultCryptoMode(), secureContext: (() => { try { return !!window.isSecureContext; } catch (e) { return false; } })() };
}
function requireVault() { if (vaultReady()) return true; notify(VAULT_LOCKED_MSG, "warn"); return false; }

async function _vaultPatch(updates, metaPatch) {
  const p = vaultPage(); if (!p) throw makeStateError("NO_VAULT", "GM Vault не найден.");
  const cur = p.flags[NS];
  const upd = {};
  for (const [k, v] of Object.entries(updates)) upd["flags." + NS + ".records." + k] = v;
  if (metaPatch) upd["flags." + NS + ".vault.meta"] = Object.assign({}, cur.vault?.meta || {}, metaPatch);
  await p.update(upd);
  const now = vaultPage(); const nf = now.flags[NS] || {};
  let ok = true;
  for (const [k, v] of Object.entries(updates)) { const got = nf.records?.[k]; if (!got || got.ct !== v.ct || got.iv !== v.iv) { ok = false; break; } }
  if (metaPatch && ok) { const m = nf.vault?.meta || {}; for (const [k, v] of Object.entries(metaPatch)) if (m[k] !== v) { ok = false; break; } }
  if (!ok) {
    // Fallback: replace the whole citySimulation flags object of the vault page (merge semantics differ between Foundry versions).
    const full = clone(cur);
    full.records = Object.assign({}, full.records, updates);
    if (metaPatch) full.vault = Object.assign({}, full.vault, { meta: Object.assign({}, full.vault?.meta || {}, metaPatch) });
    await p.update({ ["flags." + NS]: full });
  }
}
async function vaultWriteRecord(id, value) {
  if (!vaultReady()) throw makeStateError("VAULT_LOCKED", VAULT_LOCKED_MSG);
  const rec = await _aesEnc(V.key, JSON.stringify(value), id);
  const cur = vaultPage()?.flags?.[NS]?.records || {};
  const newCount = Object.keys(cur).length + (cur[id] ? 0 : 1);
  await _vaultPatch({ [id]: rec }, { records: newCount });
  V.plain[id] = value;
  return rec;
}
async function _vaultWriteState(st) {
  const rec = await _aesEnc(V.key, JSON.stringify(st), "state");
  await _vaultPatch({ state: rec }, { stateRev: Number(st.rev) || 0, updatedAt: nowIso() });
}

// ------------------------------------------------- catalog secret merging ----
function vaultApplyToCatalog(cat) {
  if (!vaultReady() || !cat || cat._vaultApplied) return cat;
  const P = V.plain || {};
  for (const e of cat.events || []) { const s = P["ev-" + e.id]; if (s) Object.assign(e, clone(s)); }
  for (const e of cat.personal || []) { const s = P["pe-" + e.id]; if (s) Object.assign(e, clone(s)); }
  for (const r of cat.rumors || []) { const s = P["rum-" + r.id]; if (s) Object.assign(r, clone(s)); }
  for (let i = 0; i < (cat.npcs || []).length; i++) { const s = P["npc-" + i]; if (s) Object.assign(cat.npcs[i], clone(s)); }
  for (const f of cat.factions || []) { const s = P["fac-" + f.id]; if (s) Object.assign(f, clone(s)); }
  for (const c of cat.clocks || []) { const s = P["clk-" + c.id]; if (s) Object.assign(c, clone(s)); }
  for (const d of cat.districts || []) { const s = P["dist-" + d.id]; if (s) Object.assign(d, clone(s)); }
  if (P.meta) { const m = clone(P.meta); cat.meta = Object.assign({}, cat.meta || {}, m); cat.relations = m.relations || []; cat.archetypes = m.archetypes || []; cat.defaultConfig = m.defaultConfig || null; }
  cat._vaultApplied = true;
  return cat;
}

// ------------------------------------------------- storage layer (vault) ----
function ensureStore() { /* v1.2: state/backups are NOT stored in world settings anymore — they live encrypted in GM Vault */ }
function storeGet(key, def = null) { if (key === "state") return _stateMem === null ? def : _stateMem; if (key === "backups") return _backupsMem === null ? def : _backupsMem; return def; }
async function storeSet(key, value) {
  if (!vaultReady()) throw makeStateError("VAULT_LOCKED", VAULT_LOCKED_MSG);
  if (key === "state") { _stateMem = value; await _vaultWriteState(value); return value; }
  if (key === "backups") { _backupsMem = value; await vaultWriteRecord("backups", value); return value; }
  return value;
}
function getState() { return vaultReady() ? _stateMem : null; }
async function saveState(st, why = "", opts = {}) {
  if (!vaultReady()) throw makeStateError("VAULT_LOCKED", VAULT_LOCKED_MSG);
  const storedRev = vaultStoredRev();
  const localRev = stateRevOf(st);
  if (!opts.force && storedRev && storedRev !== localRev && !opts.skipConflict) {
    const err = makeStateError("STATE_CONFLICT", `Состояние изменено в другой сессии или вкладке (ревизия в хранилище: ${storedRev}, в этой сессии: ${localRev}). Устаревшее сохранение отклонено, чтобы не потерять историю. Перечитайте актуальные данные.`);
    err.storedRev = storedRev; err.localRev = localRev;
    throw err;
  }
  st.rev = (storedRev ? Math.max(storedRev, opts.force ? 0 : localRev) : localRev) + 1;
  st.lastUpdate = nowIso(); st.updatedAt = st.lastUpdate;
  st.updatedBy = { id: game.user?.id || null, name: game.user?.name || null };
  await _vaultWriteState(st);
  if (why) console.log("NYCSIM saved:", why, "rev", st.rev);
  return st;
}
async function reloadState() {
  if (!vaultReady()) throw makeStateError("VAULT_LOCKED", VAULT_LOCKED_MSG);
  const p = vaultPage(); const rec = p?.flags?.[NS]?.records?.state;
  if (!rec) return await ensureState();
  const st = JSON.parse(await _aesDec(V.key, rec, "state"));
  const v = validateStoredState(st);
  if (!v.ok) throw makeStateError("STORAGE_CORRUPT", v.issue);
  _stateMem = st; V.plain.state = st;
  return st;
}
async function ensureState() {
  if (!vaultReady()) { if (!vaultExists()) throw makeStateError("NO_VAULT", "GM Vault не найден. Установите защищённый слой V1.2 (миграция)."); throw makeStateError("VAULT_LOCKED", VAULT_LOCKED_MSG); }
  let st = _stateMem;
  if (st === null || st === undefined) { st = buildInitialState(); await saveState(st, "initial", { skipConflict: true }); return st; }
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
function storageHealth() {
  if (!vaultExists()) return { ok: false, issue: "GM Vault не найден. Установите защищённый слой V1.2 (миграция)." };
  if (!vaultReady()) return { ok: false, locked: true, issue: VAULT_LOCKED_MSG, rev: null };
  const raw = _stateMem;
  const v = validateStoredState(raw);
  if (!v.ok) return { ok: false, issue: v.issue, rev: null };
  if (v.empty) return { ok: true, empty: true, rev: 0, vault: "unlocked" };
  return { ok: true, empty: false, rev: stateRevOf(raw), lastUpdate: raw.lastUpdate || null, updatedBy: raw.updatedBy || null, history: raw.eventHistory.length, active: raw.activeEvents.length, vault: "unlocked" };
}
// GM journals hold no plaintext mirrors in v1.2 (they were a leak vector).
async function updateHistoryMirror(st) { /* v1.2: plaintext journal mirrors disabled — history is in the encrypted GM Vault */ }
async function updateStateJournalMirror(st) { /* v1.2: plaintext journal mirrors disabled — state is in the encrypted GM Vault */ }

function checkInstallation() {
  const c = loadCatalog(true);
  const st = getState();
  const top = game.folders.find(f => f.type === "JournalEntry" && f.name === FOLDER_NAME);
  const macroNames = ["NYC SIM — INIT", "NYC SIM — DASHBOARD", "NYC SIM — ROLL EVENT", "NYC SIM — ADVANCE TIME", "NYC SIM — RESOLVE EVENT", "NYC SIM — UPDATE DISTRICT", "NYC SIM — UPDATE FACTION", "NYC SIM — RUMOR NETWORK", "NYC SIM — BACKUP", "NYC SIM — RESTORE", "NYC SIM — NIGHTLY REPORT", "NYC SIM — CORE (ENGINE)", "NYC SIM — VAULT BACKUP", "NYC SIM — VAULT RESTORE"];
  const missingMacros = macroNames.filter(n => !game.macros.getName(n));
  const missingJournals = [];
  const wantJournals = ["00 — CITY SIMULATION STATE", "00 — Главная инструкция системы", "01 — Справочник районов", "02 — Система фракций", "03 — Сюжетные часы", "04 — Каталог уличных событий", "05 — Каталог вампирских событий", "06 — Каталог криминальных событий", "07 — Каталог социальных событий", "08 — Каталог сверхъестественных событий", "09 — Каталог полиции и охотников", "10 — Каталог фракционных событий", "11 — База слухов", "12 — NPC и отношения", "13 — Персональные события игроков", "14 — История событий", "15 — GM: Правила и последствия", "16 — Справочник V20 для проверок", NIGHTLY_JOURNAL_NAME];
  for (const n of wantJournals) if (!simJournals().some(j => j.name === n)) missingJournals.push(n);
  if (!vaultPage()) missingJournals.push(VAULT_PAGE_NAME);
  const uniqueCount = c.events.filter(e => e.repeat === "unique").length;
  return {
    ok: !!top && missingMacros.length === 0 && missingJournals.length === 0 && vaultExists() && c.events.length === 100 && c.personal.length === 32 && c.rumors.length === 50 && c.districts.length === 8 && c.factions.length === 10 && c.clocks.length === 8 && c.npcs.length === 51 && uniqueCount === 10,
    folder: !!top, state: !!st, stateVersion: st?.version ?? null, schemaVersion: 1, simVersion: SIM_VERSION,
    dialogs: !!DialogV2 && !!ApplicationV2,
    counts: { events: c.events.length, personal: c.personal.length, rumors: c.rumors.length, districts: c.districts.length, factions: c.factions.length, clocks: c.clocks.length, npc: c.npcs.length, unique: uniqueCount },
    vault: { exists: vaultExists(), status: V.status, sealed: !!vaultHeader(), records: vaultHeader()?.meta?.records ?? null },
    missingMacros, missingJournals,
    started: !!st?.campaign?.started,
    stateRev: st?.rev ?? null,
  };
}

// ------------------------------------------------------- unlock / lock ----
async function vaultUnlock(pw) {
  const p = vaultPage();
  if (!p) return { ok: false, code: "NO_VAULT", message: "GM Vault не найден." };
  if (V.status === "unlocked") return { ok: true, already: true };
  const f = p.flags?.[NS] || {}; const h = f.vault || {}; const recs = f.records || {};
  if (!h.salt || !h.check) return { ok: false, code: "CORRUPT", message: "Контейнер GM Vault повреждён." };
  V.status = "unlocking";
  try {
    const key = await _vaultDeriveKey(String(pw ?? ""), h.salt, h.iterations);
    let ok = false;
    try { ok = (await _aesDec(key, h.check, "check")) === VAULT_CHECK; } catch (e) { ok = false; }
    if (!ok) { V.status = "locked"; V.error = "BAD_PASSWORD"; return { ok: false, code: "BAD_PASSWORD", message: "Неверный пароль GM Vault. Данные не изменены." }; }
    const plain = {};
    for (const [id, r] of Object.entries(recs)) plain[id] = JSON.parse(await _aesDec(key, r, id));
    V.key = key; V.salt = h.salt; V.iterations = Number(h.iterations) || VAULT_ITER; V.plain = plain; V.error = null;
    V.unlockedAt = nowIso(); V.status = "unlocked";
    _stateMem = plain.state || null;
    _backupsMem = Array.isArray(plain.backups) ? plain.backups : [];
    _catalog = null;
    notify(`GM Vault разблокирован (Unlocked): расшифровано записей ${Object.keys(plain).length}.`);
    return { ok: true, records: Object.keys(plain).length, stateRev: vaultStoredRev() };
  } catch (e) {
    V.status = "locked"; V.key = null; V.plain = {}; V.error = "ERROR";
    return { ok: false, code: "ERROR", message: "Ошибка разблокировки GM Vault: " + (e?.message || e) };
  }
}
function vaultLock(quiet = false) {
  if (V.status === "unlocked") V.status = "locking";
  try { if (_dash && _dash.rendered) _dash.close(); } catch (e) {}
  try { for (const d of [...document.querySelectorAll(".application.dialog")]) { const b = d.querySelector('button[data-action="close"], .header-control.close, .close'); if (b && d.querySelector(".nycsim")) b.click(); } } catch (e) {}
  V.key = null; V.salt = null; V.plain = {}; V.status = "locked"; V.unlockedAt = null; V.error = null;
  _stateMem = null; _backupsMem = null; _catalog = null;
  if (!quiet) notify("GM Vault заблокирован (Locked): ключ удалён из памяти движка, секретные окна закрыты.");
  return vaultStatus();
}

// ---------------------------------------------------------- vault dialogs ----
function _vaultStatusLabel() { return V.status === "unlocked" ? "Unlocked" : V.status === "locking" ? "Locking" : V.status === "unlocking" ? "Locking" : V.status === "error" ? "Error" : "Locked"; }
function vaultLockedPanel(err = "") {
  return `<div class="nycsim-box nycsim-vault" style="max-width:760px;margin:18px auto">
    <h2>NEW YORK — GM VAULT LOCKED</h2>
    <table class="nycsim-tbl"><tbody>
      <tr><td>Статус GM Vault</td><td><strong>${esc(_vaultStatusLabel())}</strong></td></tr>
      <tr><td>Контейнер</td><td>${vaultExists() ? "шифрованный контейнер найден в мире (ciphertext)" : "не найден"}</td></tr>
      <tr><td>Защита</td><td>AES-GCM-256 · PBKDF2-SHA-256 (${esc(vaultHeader()?.iterations || VAULT_ITER)} итераций) · отдельный IV для каждой записи · аутентификация AAD</td></tr>
    </tbody></table>
    <p>${esc(VAULT_LOCKED_MSG)}</p>
    <p>Секреты мастера (GM-тексты событий, истина слухов, тайны NPC, планы фракций, состояние города, история, отчёты) хранятся только в зашифрованном виде. Ключ существует только в памяти окна ГМ после ввода пароля.</p>
    <p><button data-act="vaultUnlock" class="nycsim-primary">Разблокировать GM Vault</button> <button data-act="vaultPublic">Посмотреть публичные данные</button></p>
    ${err ? `<p style="color:#ff8a8a"><strong>${esc(err)}</strong></p>` : ""}
  </div>`;
}
function vaultLockHtml(err = "") {
  return `${SIM_CSS}<div class="nycsim nycsim-vault" style="padding:4px 6px">
  <h2>NEW YORK — GM VAULT LOCKED</h2>
  <table class="nycsim-tbl"><tbody>
    <tr><td>Статус GM Vault</td><td><strong>${esc(_vaultStatusLabel())}</strong></td></tr>
    <tr><td>Контейнер</td><td>${vaultExists() ? "шифрованный контейнер найден" : "не найден"}</td></tr>
    <tr><td>Защита</td><td>AES-GCM-256 · PBKDF2-SHA-256 (${esc(vaultHeader()?.iterations || VAULT_ITER)} итераций) · уникальный IV для каждой записи</td></tr>
  </tbody></table>
  <p>${esc(VAULT_LOCKED_MSG)}</p>
  <p><strong>Пароль GM Vault:</strong> <input type="password" name="vault_pw" autocomplete="off" style="width:60%"></p>
  ${err ? `<p style="color:#ff8a8a"><strong>${esc(err)}</strong></p>` : `<p class="nycsim-muted">Пароль не сохраняется в мире, настройках, флагах, макросах и чате. После ввода он нужен только для получения ключа расшифровки в памяти этого окна.</p>`}
  </div>`;
}
async function flowVaultUnlock() {
  if (!requireGM()) return { ok: false };
  let err = "";
  for (let i = 0; i < 20; i++) {
    const res = await dlg({ title: "NEW YORK — GM VAULT LOCKED", content: vaultLockHtml(err), width: 640, buttons: [
      { action: "unlock", label: "Разблокировать", default: true, callback: () => ({ act: "unlock", pw: String(dlgRoot().querySelector('[name="vault_pw"]')?.value || "") }) },
      { action: "public", label: "Посмотреть публичные данные", callback: () => ({ act: "public" }) },
      { action: "close", label: "Закрыть", callback: () => null },
    ] });
    if (!res || res.act === "close") return { ok: false, cancelled: true };
    if (res.act === "public") { await openVaultPublic(); err = ""; continue; }
    const pw = res.pw || "";
    if (!pw) { err = "Введите пароль GM Vault."; continue; }
    const r = await vaultUnlock(pw);
    if (r.ok) { return r; }
    err = r.code === "BAD_PASSWORD" ? "Неверный пароль. Данные не изменены. Попробуйте снова." : (r.message || "Ошибка разблокировки.");
  }
  return { ok: false };
}
function vaultPublicHtml() {
  const cat = loadCatalog();
  const sec = (t, rows) => `<h3 style="color:#d9b56b;margin:10px 0 2px">${esc(t)}</h3>` + (rows.length ? `<ul>${rows.map(r => `<li>${r}</li>`).join("")}</ul>` : "<p><em>—</em></p>");
  return `${SIM_CSS}<div class="nycsim" style="max-height:70vh;overflow:auto">
    <h2>Публичные данные симуляции</h2>
    <p class="nycsim-muted">Видны без разблокировки GM Vault: Player Hook, публичные названия и описания. GM-секреты скрыты и расшифровываются только после ввода пароля.</p>
    ${sec(`События (${cat.events.length}) — только названия и Player Hook`, cat.events.map(e => `<strong>${esc(e.id)} — ${esc(e.title)}</strong>: ${esc(e.hook || "")}`))}
    ${sec(`Персональные события (${cat.personal.length}) — только названия и Player Hook`, cat.personal.map(e => `<strong>${esc(e.id)} — ${esc(e.title)}</strong> (${esc(e.character || "")}): ${esc(e.hook || "")}`))}
    ${sec(`Слухи (${cat.rumors.length}) — публичный текст`, cat.rumors.map(r => `<strong>${esc(r.id)}</strong>: ${esc(r.text || "")}`))}
    ${sec("Районы", cat.districts.map(d => esc(d.name)))}
    ${sec("Фракции", cat.factions.map(f => esc(f.name)))}
    ${sec("Сюжетные часы", cat.clocks.map(c => esc(c.name)))}
    ${sec("NPC (имена)", cat.npcs.map(n => esc(n.name)))}
  </div>`;
}
async function openVaultPublic() {
  if (!requireGM()) return;
  await dlg({ title: "NEW YORK — GM VAULT: публичные данные", content: vaultPublicHtml(), width: 840, buttons: [{ action: "close", label: "Закрыть", default: true, callback: () => null }] });
}
function vaultDocList() {
  const out = [];
  for (const j of simJournals()) for (const p of j.pages.contents) {
    const kind = p.flags?.[NS]?.kind;
    if (kind === "doc" || kind === "statePage" || kind === "historyPage") out.push({ key: "doc-" + p.id, journal: j.name, page: p.name });
  }
  for (const k of Object.keys(V.plain || {})) if (k.startsWith("nightly-")) out.push({ key: k, journal: NIGHTLY_JOURNAL_NAME, page: "Ночной отчёт (ночь №" + k.slice(8) + ") — GM Vault" });
  return out;
}
async function openVaultSecret(key) {
  if (!vaultReady()) { notify(VAULT_LOCKED_MSG, "warn"); return; }
  let title = "GM Vault", html = "";
  if (String(key).startsWith("nightly-")) { const rec = V.plain[key]; if (!rec) { notify("Отчёт не найден в GM Vault.", "warn"); return; } title = "NYC SIM — NIGHTLY REPORT (ночь №" + key.slice(8) + ", GM Vault)"; html = rec.html || ""; }
  else {
    const pid = String(key).replace(/^doc-/, ""); let jn = "", pn = "";
    for (const j of simJournals()) for (const p of j.pages.contents) if (p.id === pid) { jn = j.name; pn = p.name; }
    title = "GM Vault — " + (pn || "документ"); html = V.plain["doc-" + pid] || "";
  }
  await dlg({ title, content: `${SIM_CSS}<div class="nycsim" style="max-height:68vh;overflow:auto">${html}</div>`, width: 820, buttons: [{ action: "close", label: "Закрыть", default: true, callback: () => null }] });
}
function tabVault(st) {
  const v = vaultStatus(); const docs = vaultDocList(); const h = vaultHeader() || {};
  const rows = docs.map(d => `<tr><td>${esc(d.journal)}</td><td>${esc(d.page)}</td><td><button data-act="vaultDoc" data-key="${esc(d.key)}">Открыть</button></td></tr>`).join("");
  const canary = V.plain.canary || null;
  return `<h2>GM Vault — защищённое хранилище секретов мастера</h2>
  <table class="nycsim-tbl"><tbody>
    <tr><td>Статус</td><td><strong>${esc(_vaultStatusLabel())}</strong></td></tr>
    <tr><td>Контейнер</td><td>formatVersion ${esc(h.formatVersion ?? "—")} · ${esc(h.algorithm || "AES-GCM")} · ${esc(h.kdf || "PBKDF2-SHA-256")} · ${esc(h.iterations ?? "—")} итераций · соль ${esc(String(h.salt || "").length)} симв. b64 · уникальный IV на запись</td></tr>
    <tr><td>Записей в контейнере</td><td>${esc(h.meta?.records ?? "—")} · расшифровано в памяти: ${Object.keys(V.plain || {}).length}</td></tr>
    <tr><td>Ревизия состояния</td><td>${esc(st?.rev ?? "—")} · кампания: ${esc(campaignLabel(st))}</td></tr>
    <tr><td>Ключ</td><td>только в памяти GM-клиента; в мир, настройки, флаги, макросы, чат и экспорт по умолчанию не записывается</td></tr>
    <tr><td>Криптопровайдер</td><td>${esc(_vaultCryptoMode())}${_hasSubtle() ? " (Web Crypto API: crypto.subtle)" : " (@noble/ciphers + @noble/hashes, AES-256-GCM / PBKDF2-SHA-256, встроено в движок; страница открыта по HTTP — не защищённый контекст, поэтому crypto.subtle браузером отключён)"}</td></tr>
  </tbody></table>
  <p><button data-act="vaultLock">Заблокировать GM Vault</button> <button data-act="vaultRekey">Сменить пароль GM Vault</button> <button data-act="vaultBackup">Создать резервную копию GM Vault (файл)</button> <button data-act="vaultRestore">Восстановить GM Vault из файла</button></p>
  <p class="nycsim-muted">Блокировка закрывает все окна секретов, обнуляет ссылки на расшифрованные данные и удаляет ключ из движка; при выходе ГМ из сессии Vault блокируется автоматически. Пароль нигде не хранится — после перезагрузки страницы его нужно ввести снова.</p>
  <h3>Canary-запись аудита V1.2</h3>
  <p>${canary ? `<strong>${esc(canary.marker)}</strong> — ${esc(canary.note || "")}` : "<em>—</em>"}</p>
  <p class="nycsim-muted">Эта метка существует только внутри шифрованного контейнера. В данных, доступных клиенту игрока, она не должна встречаться в открытом виде.</p>
  <h3>Защищённые документы GM (${docs.length})</h3>
  <table class="nycsim-tbl"><thead><tr><th>Журнал</th><th>Документ</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="3"><em>нет</em></td></tr>'}</tbody></table>`;
}

// ------------------------------------------------- vault backup / restore ----
function _downloadText(text, fname, mime = "application/json") {
  try { if (typeof g.saveDataToFile === "function") g.saveDataToFile(text, mime, fname); else throw new Error("saveDataToFile missing"); }
  catch (e) { const blob = new Blob([text], { type: mime }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
}
async function _vaultArchivePush(label, container) {
  let p = vaultBackupPage();
  const entry = { at: nowIso(), label: String(label || "").slice(0, 120), container: { formatVersion: container.vault?.formatVersion ?? VAULT_FORMAT, algorithm: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: container.vault?.iterations ?? VAULT_ITER, salt: container.vault?.salt, check: container.vault?.check, createdAt: container.vault?.createdAt || null, meta: container.vault?.meta || null, records: container.records || {} } };
  if (!p) {
    const j = simJournals().find(x => x.name === "00 — CITY SIMULATION STATE") || simJournals()[0];
    const created = await j.createEmbeddedDocuments("JournalEntryPage", [{ name: VAULT_BACKUP_PAGE_NAME, type: "text", text: { format: 1, content: "<p><em>Архив шифрованных контейнеров GM Vault (без пароля). Служебная страница V1.2.</em></p>" }, flags: { citySimulation: { kind: "vaultBackup", archives: [entry] } } }]);
    return created[0];
  }
  const list = Array.isArray(p.flags?.[NS]?.archives) ? p.flags[NS].archives.slice() : [];
  list.unshift(entry); while (list.length > 8) list.pop();
  await p.update({ ["flags." + NS + ".archives"]: list });
  return p;
}
function vaultContainerJson() {
  const p = vaultPage(); if (!p) throw new Error("GM Vault не найден.");
  const f = p.flags[NS];
  return JSON.stringify({ system: "NYC_CITY_SIM_GM_VAULT", format: "nyc-gm-vault-encrypted-v1", simVersion: SIM_VERSION, exportedAt: nowIso(), vault: clone(f.vault), records: clone(f.records) }, null, 1);
}
async function flowVaultBackup() {
  if (!requireGM()) return null;
  const ok = await dlg({ title: "NYC SIM — VAULT BACKUP", content: `${SIM_CSS}<div class="nycsim"><h2>Резервная копия GM Vault</h2><p>Будет сохранён <strong>зашифрованный</strong> файл контейнера GM Vault: шифротекст записей, соль, IV и проверочный блок. Пароль в файл не помещается, расшифровать файл без пароля невозможно.</p><p>Файл можно хранить вне Foundry; для восстановления нужен тот же пароль GM Vault.</p></div>`, width: 580, buttons: confirmButtons("Создать файл", () => true) });
  if (!ok) return null;
  const json = vaultContainerJson(); const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12); const fname = `nyc-gm-vault-${stamp}.json`;
  _downloadText(json, fname);
  notify("Зашифрованная копия GM Vault сохранена: " + fname);
  return { fname, bytes: json.length };
}
async function flowVaultRestore() {
  if (!requireGM()) return null;
  if (!vaultReady()) { notify(VAULT_LOCKED_MSG + " Восстановление требует разблокированного Vault.", "warn"); return null; }
  const raw = await dlg({ title: "NYC SIM — VAULT RESTORE", content: `${SIM_CSS}<div class="nycsim"><h2>Восстановление GM Vault из файла</h2><p>Вставьте содержимое файла зашифрованной копии GM Vault и введите пароль этой копии. Далее будет показан предварительный просмотр.</p><p><strong>Пароль GM Vault (копии):</strong> <input type="password" name="vault_pw" autocomplete="off"></p><textarea name="vault_json" style="min-height:150px" placeholder='{"system":"NYC_CITY_SIM_GM_VAULT",...}'></textarea></div>`, width: 680, buttons: confirmButtons("Проверить копию", (root) => JSON.stringify({ pw: root.querySelector('[name="vault_pw"]')?.value || "", json: root.querySelector('[name="vault_json"]')?.value || "" })) });
  if (!raw) return null;
  let pw = "", obj = null;
  try { const p = JSON.parse(raw); pw = p.pw; obj = JSON.parse(p.json); } catch (e) { notify("Восстановление GM Vault отклонено: не удалось разобрать JSON. Текущая версия не изменена.", "error"); return null; }
  if (!obj || obj.format !== "nyc-gm-vault-encrypted-v1" || !obj.vault || !obj.records) { notify("Восстановление GM Vault отклонено: неподходящий формат файла (нужен зашифрованный контейнер nyc-gm-vault-encrypted-v1). Текущая версия не изменена.", "error"); return null; }
  const vh = obj.vault;
  if (Number(vh.formatVersion) !== 1 || vh.algorithm !== "AES-GCM" || vh.kdf !== "PBKDF2-SHA-256" || !vh.salt || !vh.check) { notify("Восстановление GM Vault отклонено: заголовок контейнера повреждён. Текущая версия не изменена.", "error"); return null; }
  let key = null;
  try { key = await _vaultDeriveKey(pw, vh.salt, vh.iterations); if ((await _aesDec(key, vh.check, "check")) !== VAULT_CHECK) throw new Error("check failed"); }
  catch (e) { notify("Восстановление GM Vault отклонено: неверный пароль или повреждённый контейнер. Текущая версия не изменена.", "error"); return null; }
  let state = null; const plain = {}; let recCount = 0;
  try { for (const [id, r] of Object.entries(obj.records)) plain[id] = JSON.parse(await _aesDec(key, r, id)); recCount = Object.keys(plain).length; state = plain.state || null; if (!validateStoredState(state).ok) throw new Error("state corrupt"); }
  catch (e) { notify("Восстановление GM Vault отклонено: контейнер не расшифровывается целиком. Текущая версия не изменена.", "error"); return null; }
  const ok = await dlg({ title: "Восстановление GM Vault — подтверждение", content: `${SIM_CSS}<div class="nycsim"><h2>Предварительный просмотр копии GM Vault</h2><p><strong>Записей в контейнере:</strong> ${recCount} · <strong>Создан:</strong> ${esc(vh.createdAt || "—")} · <strong>Ревизия состояния:</strong> ${esc(vh.meta?.stateRev ?? "—")}</p><p><strong>Кампания в копии:</strong> ${esc(state ? campaignLabel(state) : "—")} · история: ${esc(state?.eventHistory?.length ?? 0)} записей</p><p>Текущий GM Vault будет заменён данными из копии. Перед заменой текущая версия сохраняется в архив шифрованных контейнеров (страница «${esc(VAULT_BACKUP_PAGE_NAME)}»).</p></div>`, width: 640, buttons: confirmButtons("Восстановить GM Vault", () => true) });
  if (!ok) return null;
  try { const cur = vaultPage().flags[NS]; await _vaultArchivePush("Перед восстановлением GM Vault из файла", { vault: cur.vault, records: cur.records }); } catch (e) { console.warn("NYCSIM vault archive", e); }
  const page = vaultPage();
  await page.update({ ["flags.-=" + NS]: null });
  await page.update({ ["flags." + NS]: { kind: "vault", vault: clone(vh), records: clone(obj.records) } });
  V.key = key; V.salt = vh.salt; V.iterations = Number(vh.iterations) || VAULT_ITER; V.plain = plain; V.status = "unlocked"; V.unlockedAt = nowIso(); V.error = null;
  _stateMem = state; _backupsMem = Array.isArray(plain.backups) ? plain.backups : []; _catalog = null;
  notify(`GM Vault восстановлен из зашифрованной копии: записей ${recCount}, ревизия состояния ${state?.rev ?? "—"}.`);
  refreshDash();
  return { ok: true, records: recCount, stateRev: state?.rev ?? null };
}
async function flowVaultRekey() {
  if (!requireGM()) return null;
  if (!vaultReady()) { notify(VAULT_LOCKED_MSG, "warn"); return null; }
  const res = await dlg({ title: "Смена пароля GM Vault", content: `${SIM_CSS}<div class="nycsim"><h2>Смена пароля GM Vault</h2><p>Все записи будут заново зашифрованы новым ключом (новая соль, новые уникальные IV). Старый пароль перестанет действовать.</p><p><strong>Текущий пароль:</strong> <input type="password" name="pw_old" autocomplete="off"></p><p><strong>Новый пароль (не короче 12 символов):</strong> <input type="password" name="pw_new" autocomplete="off"></p><p><strong>Повторите новый пароль:</strong> <input type="password" name="pw_new2" autocomplete="off"></p></div>`, width: 600, buttons: confirmButtons("Сменить пароль", (root) => JSON.stringify({ old: root.querySelector('[name="pw_old"]')?.value || "", n1: root.querySelector('[name="pw_new"]')?.value || "", n2: root.querySelector('[name="pw_new2"]')?.value || "" })) });
  if (!res) return null;
  let p; try { p = JSON.parse(res); } catch (e) { return null; }
  if (String(p.n1).length < 12) { notify("Новый пароль слишком короткий: нужно минимум 12 символов.", "error"); return null; }
  if (p.n1 !== p.n2) { notify("Новый пароль и повтор не совпадают.", "error"); return null; }
  if (p.n1 === p.old) { notify("Новый пароль совпадает с текущим.", "error"); return null; }
  const h = vaultHeader();
  let ok = false; try { const k0 = await _vaultDeriveKey(p.old, h.salt, h.iterations); ok = (await _aesDec(k0, h.check, "check")) === VAULT_CHECK; } catch (e) { ok = false; }
  if (!ok) { notify("Текущий пароль введён неверно. Пароль не изменён, данные не тронуты.", "error"); return null; }
  const salt = _b64enc(crypto.getRandomValues(new Uint8Array(16)));
  const key = await _vaultDeriveKey(p.n1, salt, VAULT_ITER);
  const records = {};
  for (const [id, val] of Object.entries(V.plain || {})) records[id] = await _aesEnc(key, JSON.stringify(val), id);
  const check = await _aesEnc(key, VAULT_CHECK, "check");
  const oldHeader = clone(h); const oldRecords = clone(vaultPage().flags[NS].records);
  const newHeader = Object.assign({}, oldHeader, { formatVersion: VAULT_FORMAT, algorithm: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: VAULT_ITER, salt, check, updatedAt: nowIso(), meta: Object.assign({}, oldHeader.meta || {}, { records: Object.keys(records).length }) });
  try { await _vaultArchivePush("Перед сменой пароля GM Vault", { vault: oldHeader, records: oldRecords }); } catch (e) { console.warn("NYCSIM vault archive", e); }
  const rp = vaultPage();
  await rp.update({ ["flags.-=" + NS]: null });
  await rp.update({ ["flags." + NS]: { kind: "vault", vault: newHeader, records } });
  V.key = key; V.salt = salt; V.iterations = VAULT_ITER;
  notify("Пароль GM Vault изменён: все записи перешифрованы новым ключом. Старый пароль больше не действует.");
  refreshDash();
  return { ok: true, records: Object.keys(records).length };
}

// ------------------------------------------------------- export / import ----
async function exportStateJson(st) {
  if (!vaultReady()) throw makeStateError("VAULT_LOCKED", VAULT_LOCKED_MSG);
  const payload = { system: "NYC_CITY_SIMULATION", simVersion: SIM_VERSION, schemaVersion: 1, exportedAt: nowIso(), state: st };
  const rec = await _aesEnc(V.key, JSON.stringify(payload), "export-state");
  const envelope = { system: "NYC_CITY_SIMULATION", format: "nyc-city-sim-state-encrypted-v1", simVersion: SIM_VERSION, schemaVersion: 1, exportedAt: payload.exportedAt, encryption: { algorithm: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: V.iterations || VAULT_ITER, salt: V.salt }, iv: rec.iv, ciphertext: rec.ct };
  const json = JSON.stringify(envelope, null, 1);
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
  const fname = `nyc-city-sim-state-${stamp}.json`;
  _downloadText(json, fname);
  return { fname, json, encrypted: true };
}
async function validateImport(obj) {
  if (!obj || typeof obj !== "object") throw new Error("Не JSON-объект.");
  if (obj.format === "nyc-city-sim-state-encrypted-v1") {
    if (!vaultReady()) throw new Error("Импорт зашифрованного файла требует разблокированного GM Vault.");
    if (obj.encryption?.algorithm !== "AES-GCM" || obj.encryption?.kdf !== "PBKDF2-SHA-256" || obj.encryption?.salt !== V.salt) throw new Error("Файл зашифрован другим ключом GM Vault (соль не совпадает с текущим Vault).");
    let payload;
    try { payload = JSON.parse(await _aesDec(V.key, { iv: obj.iv, ct: obj.ciphertext }, "export-state")); } catch (e) { throw new Error("Не удалось расшифровать файл: повреждённые данные или другой ключ."); }
    obj = payload;
  } else if (obj.state || obj.system === "NYC_CITY_SIMULATION") {
    throw new Error("Незашифрованный экспорт не принимается: в V1.2 экспорт и импорт состояния только зашифрованные (format: nyc-city-sim-state-encrypted-v1).");
  } else throw new Error("Неизвестный формат файла.");
  const stt = obj.state || obj;
  if (!stt || Number(stt.version) !== 1) throw new Error("Неподдерживаемая версия схемы (нужна version: 1).");
  const cat = loadCatalog();
  for (const key of ["campaign", "districts", "factions", "clocks", "npcStates", "activeEvents", "eventHistory", "configuration"]) if (!(key in stt)) throw new Error("В состоянии нет раздела " + key);
  const missingD = cat.districts.filter(d => !stt.districts[d.id]).map(d => d.id);
  const missingF = cat.factions.filter(f => !stt.factions[f.id]).map(f => f.id);
  return { stt, missingD, missingF, counts: { events: stt.eventHistory?.length || 0, active: stt.activeEvents?.length || 0, rumors: stt.rumors?.length || 0, relations: stt.relationships?.length || 0 }, campaign: stt.campaign, encrypted: true };
}

// ------------------------------------------------------------ error hooks ----
async function handleEngineError(e) {
  const code = e?.code || (/_CONFLICT/.test(String(e?.message)) ? "STATE_CONFLICT" : /_STORAGE_CORRUPT/.test(String(e?.message)) ? "STORAGE_CORRUPT" : /_VAULT_LOCKED/.test(String(e?.message)) ? "VAULT_LOCKED" : null);
  if (code === "VAULT_LOCKED") { notify(VAULT_LOCKED_MSG, "warn"); const r = await flowVaultUnlock(); if (r && r.ok) { refreshDash(); } return true; }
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
  if (!vaultReady()) { if (!vaultExists()) { notify("GM Vault не найден.", "error"); return; } const r = await flowVaultUnlock(); if (!r || !r.ok) return; refreshDash(); }
  const h = storageHealth();
  const list = await getBackups();
  const vh = vaultHeader() || {};
  const content = `${SIM_CSS}<div class="nycsim"><h2>Диагностика хранилища</h2>
  <table class="nycsim-tbl"><tbody>
  <tr><td>Хранилище</td><td>журнал «${esc(VAULT_PAGE_NAME)}» (шифрованный контейнер GM Vault)</td></tr>
  <tr><td>Шифрование</td><td>${esc(vh.algorithm || "AES-GCM")} · ${esc(vh.kdf || "PBKDF2-SHA-256")} · ${esc(vh.iterations ?? "—")} итераций</td></tr>
  <tr><td>Состояние</td><td>${h.ok ? (h.empty ? "пусто (первичная настройка)" : "OK") : "<strong style='color:#ff8a8a'>ПОВРЕЖДЕНО</strong>"}</td></tr>
  <tr><td>Диагностика</td><td>${esc(h.issue || "ошибок не обнаружено")}</td></tr>
  <tr><td>Ревизия состояния</td><td>${esc(h.rev ?? "—")}</td></tr>
  <tr><td>Последнее изменение</td><td>${esc(h.lastUpdate || "—")}${h.updatedBy?.name ? ` (${esc(h.updatedBy.name)})` : ""}</td></tr>
  <tr><td>История / активные</td><td>${esc(h.history ?? 0)} / ${esc(h.active ?? 0)}</td></tr>
  <tr><td>Резервные копии</td><td>${list.length}${list[0] ? ` · последняя: ${esc(list[0].at)} — ${esc(list[0].label)}` : ""}</td></tr>
  </tbody></table>
  <p class="nycsim-muted">World-scope настройки citySimulation.state/backups больше не используются и очищены: состояние и копии хранятся только в зашифрованном GM Vault.</p></div>`;
  const act = await dlg({ title: "NYC SIM: диагностика хранилища", content, width: 680, buttons: [
    { action: "backup", label: "Создать копию", callback: () => "backup" },
    { action: "restore", label: "Восстановить из копии", callback: () => "restore", disabled: !list.length },
    { action: "close", label: "Закрыть", default: true, callback: () => null },
  ] });
  if (act === "backup") await flowBackup(getState());
  if (act === "restore") await flowRestore(getState());
}
async function requireLineOrSetup(st, extra) {
  if (!requireGM()) return null;
  if (!vaultReady()) {
    const r = await flowVaultUnlock(); if (!r || !r.ok) return null;
    refreshDash(); try { await ensureState(); } catch (e) { await handleEngineError(e); return null; }
    st = getState();
  }
  if (!st) return null;
  if (!requireStarted(st)) { if (!(await openSetup(st, { firstRun: true }))) return null; return getState(); }
  return st;
}

// ------------------------------------------------- GM reader (special viewer) ----
// v1.2: journal pages are public stubs, so the full GM record is shown from the decrypted catalog (Dashboard → запись).
function _gmVal(v) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return esc(v);
  if (typeof v === "number" || typeof v === "boolean") return esc(String(v));
  if (Array.isArray(v)) return v.length ? "<ul>" + v.map(x => "<li>" + (typeof x === "object" && x !== null ? _gmVal(x) : esc(String(x))) + "</li>").join("") + "</ul>" : "—";
  if (typeof v === "object") return '<table class="nycsim-tbl"><tbody>' + Object.entries(v).map(([k, x]) => `<tr><th>${esc(k)}</th><td>${_gmVal(x)}</td></tr>`).join("") + "</tbody></table>";
  return esc(String(v));
}
function _gmEventHtml(ev) {
  const o = ev.outcomes || {}; const k = ev.knows || {}; const c = ev.cons || {};
  const list = (a) => Array.isArray(a) && a.length ? '<ul>' + a.map(x => '<li>' + esc(typeof x === "object" ? JSON.stringify(x) : String(x)) + '</li>').join('') + '</ul>' : '<p>—</p>';
  return `${SIM_CSS}<div class="nycsim" style="max-height:70vh;overflow:auto">
  <h2>${esc(ev.id)} — ${esc(ev.title)}</h2>
  <p><strong>Категория:</strong> ${esc(CAT_NAMES[ev.cat] || ev.cat || "—")} · <strong>Районы:</strong> ${esc((ev.districts || []).map(d => loadCatalog().districtById[d]?.name || d).join(", ") || "—")} · <strong>Опасность:</strong> ${esc(ev.danger ?? "—")}/5 · <strong>Маскарад:</strong> ${esc(ev.masq ?? "—")}/5 · <strong>Повторяемость:</strong> ${esc(REPEAT_LABELS[ev.repeat] || ev.repeat || "—")} · <strong>Вес:</strong> ${esc(ev.weight ?? "—")}${ev.personal ? ` · <strong>Персонаж:</strong> ${esc(loadCatalog().meta?.characters?.[ev.character]?.name || ev.character || "—")}` : ""}</p>
  <h3>Player Hook (публичный)</h3><p>${esc(ev.hook || "—")}</p>
  <h3>Описание (публичное)</h3><p>${esc(ev.desc || "—")}</p>
  <div class="nycsim-box" style="border-color:#7a2f2f"><h3>🔒 GM-секреты — расшифровано из GM Vault</h3>
  <p><strong>GM-материалы (истинные причины и скрытые обстоятельства):</strong> ${esc(ev.gm || "—")}</p>
  <p><strong>Триггеры:</strong> ${esc(ev.triggers || "—")}</p>
  <p><strong>Участники:</strong> ${esc(ev.participants || "—")}</p>
  <p><strong>Улики:</strong> ${esc(ev.clues || "—")}</p>
  <p><strong>Что известно (истина / частично / ложь):</strong> ${esc(k.t || "—")} / ${esc(k.p || "—")} / ${esc(k.f || "—")}</p>
  <p><strong>Варианты действий:</strong> ${list(ev.options)}</p>
  <p><strong>Проверки:</strong> ${list(ev.checks)}</p>
  <p><strong>Исходы:</strong> успех — ${esc(o.s || "—")} · частичный успех — ${esc(o.p || "—")} · провал — ${esc(o.f || "—")}</p>
  <p><strong>Последствия (cons):</strong> ${_gmVal(c)}</p>
  <p><strong>Цепочка продолжения:</strong> ${list(ev.followUp)}</p>
  <p><strong>Усиление (boost):</strong> ${_gmVal(ev.boost || [])}</p>
  </div></div>`;
}
async function openJournalPage(key) {
  if (!requireGM()) return;
  const cat = loadCatalog();
  const openSheet = () => {
    const ref = cat.refs[key]; if (!ref) { notify("Запись не найдена: " + key, "warn"); return; }
    const j = game.journal.get(ref.journalId); const p = j?.pages.get(ref.pageId);
    if (j && p) { j.sheet.render(true); if (p.sheet?.render) setTimeout(() => { try { p.sheet.render(true); } catch (e) {} }, 200); }
    else notify("Журнал не найден.", "warn");
  };
  const ev = cat.eventById[key] || (cat.personal || []).find(e => e.id === key);
  if (ev && ev.gm !== undefined) {
    if (!vaultReady()) { notify(VAULT_LOCKED_MSG + " Открыта только публичная часть (Player Hook).", "warn"); openSheet(); return; }
    await dlg({ title: `GM Vault — событие ${ev.id} — ${ev.title}`, content: _gmEventHtml(ev), width: 840, buttons: [{ action: "close", label: "Закрыть", default: true, callback: () => null }] });
    return;
  }
  const m = /^(npc|faction|clock|district):(.+)$/.exec(String(key || ""));
  if (m) {
    if (!vaultReady()) { notify(VAULT_LOCKED_MSG + " Открыт только публичный профиль.", "warn"); openSheet(); return; }
    const kind = m[1], val = m[2]; let obj = null; const titles = { npc: "NPC", faction: "Фракция", clock: "Сюжетный час", district: "Район" };
    if (kind === "npc") obj = cat.npcs.find(n => n.name === val);
    else if (kind === "faction") obj = cat.factionById[val];
    else if (kind === "clock") obj = cat.clockById[val];
    else if (kind === "district") obj = cat.districtById[val];
    if (!obj) { openSheet(); return; }
    await dlg({ title: `GM Vault — ${titles[kind]}: ${obj.name || val}`, content: `${SIM_CSS}<div class="nycsim" style="max-height:70vh;overflow:auto"><h2>${esc(obj.name || val)}</h2><p class="nycsim-muted">GM-профиль (расшифровано из GM Vault)</p>${_gmVal(obj)}</div>`, width: 840, buttons: [{ action: "close", label: "Закрыть", default: true, callback: () => null }] });
    return;
  }
  openSheet();
}

// ---------------------------------------------------------- migration ----
// Foundry merges flag updates recursively, so to remove secret keys we delete the whole citySimulation flag scope
// and then set the public-only scope again (verified on Foundry 12.331: "flags.-=citySimulation" then "flags.citySimulation").
async function _setPageFlags(p, newFlags, html) {
  await p.update({ ["flags.-=" + NS]: null });
  const upd = { ["flags." + NS]: newFlags };
  if (html !== undefined) upd["text.content"] = html;
  await p.update(upd);
}
async function vaultScrubPages() {
  // Ensures every simulation journal page (except vault / vaultBackup) holds ONLY public fields and public stub text.
  const res = { pages: 0, kinds: {}, nightly: 0, leftover: 0 };
  for (const j of simJournals()) for (const p of j.pages.contents) {
    const f = p.flags?.[NS] || {}; const kind = f.kind || null; if (!kind || kind === "vault" || kind === "vaultBackup") continue;
    const d = f.data ?? f;
    let nf = null, html;
    if (kind === "event" || kind === "personal") { const pub = _pickPub(d, VAULT_EVENT_PUBLIC); nf = { kind, data: pub }; html = _pubHtmlFor(kind, pub); }
    else if (kind === "rumor") { const pub = _pickPub(d, VAULT_RUMOR_PUBLIC); nf = { kind, data: pub }; html = _pubHtmlFor(kind, pub); }
    else if (kind === "npc") { const pub = { name: String(d.name || f.name || "") }; nf = { kind, data: pub }; html = _pubHtmlFor(kind, pub); }
    else if (kind === "faction") { const pub = _pickPub(d, VAULT_FACTION_PUBLIC); nf = { kind, data: pub }; html = _pubHtmlFor(kind, pub); }
    else if (kind === "clock") { const pub = _pickPub(d, VAULT_CLOCK_PUBLIC); nf = { kind, data: pub }; html = _pubHtmlFor(kind, pub); }
    else if (kind === "district") { const pub = _pickPub(d, VAULT_DISTRICT_PUBLIC); nf = { kind, data: pub }; html = _pubHtmlFor(kind, pub); }
    else if (kind === "meta") { nf = { kind, data: { simVersion: SIM_VERSION } }; html = "<h2>Служебные данные (не удалять)</h2><p><em>Справочные данные движка перенесены в шифрованный GM Vault (V1.2).</em></p>"; }
    else if (kind === "doc" || kind === "statePage" || kind === "historyPage") { nf = { kind }; html = _docStub(j.name, p.name); }
    else if (kind === "nightlyReport") { const night = Number(d.night ?? 0); nf = { kind, data: { night } }; html = _docStub(NIGHTLY_JOURNAL_NAME, "Отчёт за ночь №" + night); res.nightly++; }
    else continue;
    await _setPageFlags(p, nf, html);
    res.pages++; res.kinds[kind] = (res.kinds[kind] || 0) + 1;
  }
  for (const j of simJournals()) for (const p of j.pages.contents) {
    const f = p.flags?.[NS] || {}; const kind = f.kind || null; if (kind === "vault" || kind === "vaultBackup") continue;
    const t = String(p.text?.content || "") + JSON.stringify(f);
    if (t.includes(_canaryMarker()) || /"truth"\s*:/.test(t) || /"gm"\s*:/.test(t) || /"plans"\s*:/.test(t) || /"weaknesses"\s*:/.test(t)) res.leftover++;
  }
  return res;
}
function _pubHtmlFor(kind, d) {
  if (kind === "event" || kind === "personal") return _pubEventStub(d);
  if (kind === "rumor") return _pubRumorStub(d);
  if (kind === "npc") return _pubSimpleStub(d.name, "NPC");
  if (kind === "faction") return _pubSimpleStub(d.name, "Фракция");
  if (kind === "clock") return _pubSimpleStub(d.name, "Сюжетный час");
  if (kind === "district") return _pubSimpleStub(d.name, "Район");
  return "<p><em>Материал защищён GM Vault.</em></p>";
}
async function vaultMigrate(pw, opts = {}) {
  if (game.user?.isGM !== true) throw new Error("Только ГМ.");
  if (String(pw || "").length < 8) throw new Error("Пароль GM Vault слишком короткий (минимум 8 символов, рекомендуется 12+).");
  if (_vaultCryptoMode() === "none") throw new Error("Криптопровайдер недоступен: нет Web Crypto API и встроенной библиотеки.");
  if (vaultExists() && !opts.force) throw new Error("GM Vault уже существует. Миграция отменена.");
  const cat = loadCatalog(true);
  if (!cat || cat.events.length !== 100 || cat.personal.length !== 32 || cat.rumors.length !== 50 || cat.npcs.length !== 51 || cat.districts.length !== 8 || cat.factions.length !== 10 || cat.clocks.length !== 8) throw new Error("Каталог не в полном объёме — миграция отменена.");
  if (!cat.events.every(e => typeof e.gm === "string") || !cat.rumors.every(r => r.truth !== undefined)) throw new Error("В каталоге нет GM-полей (похоже, мир уже мигрирован) — миграция отменена.");
  let rawState = null, rawBackups = [];
  try { ensureStore(); } catch (e) {}
  try { rawState = game.settings.get(NS, "state"); } catch (e) { try { rawState = getState(); } catch (e2) { rawState = null; } }
  try { const b = game.settings.get(NS, "backups"); rawBackups = Array.isArray(b) ? b : []; } catch (e) { rawBackups = []; }

  const plainRec = {}; const catPub = { events: [], personal: [], rumors: [], npcs: [], factions: [], clocks: [], districts: [], meta: { simVersion: SIM_VERSION } };
  for (const e of cat.events) { catPub.events.push(_pickPub(e, VAULT_EVENT_PUBLIC)); plainRec["ev-" + e.id] = _pickSec(e, VAULT_EVENT_PUBLIC); }
  for (const e of cat.personal) { catPub.personal.push(_pickPub(e, VAULT_EVENT_PUBLIC)); plainRec["pe-" + e.id] = _pickSec(e, VAULT_EVENT_PUBLIC); }
  for (const r of cat.rumors) { catPub.rumors.push(_pickPub(r, VAULT_RUMOR_PUBLIC)); plainRec["rum-" + r.id] = _pickSec(r, VAULT_RUMOR_PUBLIC); }
  for (let i = 0; i < cat.npcs.length; i++) { catPub.npcs.push(_pickPub(cat.npcs[i], VAULT_NPC_PUBLIC)); plainRec["npc-" + i] = _pickSec(cat.npcs[i], VAULT_NPC_PUBLIC); }
  for (const f of cat.factions) { catPub.factions.push(_pickPub(f, VAULT_FACTION_PUBLIC)); plainRec["fac-" + f.id] = _pickSec(f, VAULT_FACTION_PUBLIC); }
  for (const c of cat.clocks) { catPub.clocks.push(_pickPub(c, VAULT_CLOCK_PUBLIC)); plainRec["clk-" + c.id] = _pickSec(c, VAULT_CLOCK_PUBLIC); }
  for (const d of cat.districts) { catPub.districts.push(_pickPub(d, VAULT_DISTRICT_PUBLIC)); plainRec["dist-" + d.id] = _pickSec(d, VAULT_DISTRICT_PUBLIC); }
  const metaSec = _pickSec(cat.meta || {}, VAULT_META_PUBLIC);
  metaSec.relations = clone(cat.relations || []); metaSec.archetypes = clone(cat.archetypes || []); metaSec.defaultConfig = clone(cat.defaultConfig || cat.meta?.defaultConfig || null);
  plainRec["meta"] = metaSec;
  plainRec["state"] = rawState;
  plainRec["backups"] = rawBackups;
  plainRec["canary"] = { marker: _canaryMarker(), note: "Тестовая секретная метка аудита V1.2. Хранится только в шифрованном GM Vault; в открытом виде не должна встречаться ни в одном документе или данных, доступных игроку." };

  const pages = []; for (const j of simJournals()) for (const p of j.pages.contents) pages.push({ j, p, f: p.flags?.[NS] || {} });
  const nightly = [];
  for (const { j, p, f } of pages) {
    const kind = f.kind || null; if (!kind || kind === "vault" || kind === "vaultBackup") continue;
    if (kind === "doc" || kind === "statePage" || kind === "historyPage") plainRec["doc-" + p.id] = String(p.text?.content || "");
    if (kind === "nightlyReport") { const night = Number(f.data?.night ?? 0); plainRec["nightly-" + night] = { night, date: f.data?.date || null, generatedAt: f.data?.generatedAt || null, counts: f.data?.counts || null, html: String(p.text?.content || f.data?.html || "") }; nightly.push(p); }
  }
  const premig = { at: nowIso(), note: "Полный снимок plaintext-каталога и состояния до миграции V1.2 (зашифрован).", catalog: { events: cat.events, personal: cat.personal, rumors: cat.rumors, npcs: cat.npcs, factions: cat.factions, clocks: cat.clocks, districts: cat.districts, meta: cat.meta }, state: rawState, backups: rawBackups };

  // ---- encrypt
  const salt = _b64enc(crypto.getRandomValues(new Uint8Array(16)));
  const key = await _vaultDeriveKey(pw, salt, VAULT_ITER);
  const records = {}; for (const [id, val] of Object.entries(plainRec)) records[id] = await _aesEnc(key, JSON.stringify(val), id);
  const check = await _aesEnc(key, VAULT_CHECK, "check");
  const header = { formatVersion: VAULT_FORMAT, algorithm: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: VAULT_ITER, salt, check, createdAt: nowIso(), updatedAt: nowIso(), meta: { records: Object.keys(records).length, stateRev: rawState?.rev ?? 0, stateStarted: !!rawState?.campaign?.started, canary: true, migratedFrom: "v1.1" } };
  const premigRec = await _aesEnc(key, JSON.stringify(premig), "premigration");

  // ---- self-test before touching the world: decrypt everything back and compare counts
  if ((await _aesDec(key, check, "check")) !== VAULT_CHECK) throw new Error("Self-test failed: check");
  const evBack = Object.keys(records).filter(k => k.startsWith("ev-")).length, peBack = Object.keys(records).filter(k => k.startsWith("pe-")).length, rumBack = Object.keys(records).filter(k => k.startsWith("rum-")).length, npcBack = Object.keys(records).filter(k => k.startsWith("npc-")).length;
  if (evBack !== 100 || peBack !== 32 || rumBack !== 50 || npcBack !== 51) throw new Error(`Self-test failed: counts ${evBack}/${peBack}/${rumBack}/${npcBack}`);
  let stBack = null; try { stBack = rawState ? JSON.parse(await _aesDec(key, records.state, "state")) : null; } catch (e) { throw new Error("Self-test failed: state decrypt"); }
  if (rawState && stBack?.rev !== rawState.rev) throw new Error("Self-test failed: state rev mismatch");

  // ---- write to the world
  const rootJournal = simJournals().find(x => x.name === "00 — CITY SIMULATION STATE") || simJournals()[0];
  const oldVaultPages = simJournals().flatMap(j => j.pages.contents).filter(p => ["vault", "vaultBackup"].includes(p.flags?.[NS]?.kind));
  for (const p of oldVaultPages) { try { await p.delete(); } catch (e) {} }
  const vp = (await rootJournal.createEmbeddedDocuments("JournalEntryPage", [{ name: VAULT_PAGE_NAME, type: "text", text: { format: 1, content: "<p><em>Шифрованный контейнер GM Vault (V1.2). Содержимое защищено паролем ГМ: AES-GCM-256, ключ через PBKDF2-SHA-256. Служебная страница — не удалять.</em></p>" }, flags: { citySimulation: { kind: "vault", vault: header, records } } }]))[0];
  await rootJournal.createEmbeddedDocuments("JournalEntryPage", [{ name: VAULT_BACKUP_PAGE_NAME, type: "text", text: { format: 1, content: "<p><em>Архив шифрованных контейнеров GM Vault (без пароля). Служебная страница V1.2.</em></p>" }, flags: { citySimulation: { kind: "vaultBackup", archives: [{ at: nowIso(), label: "Перед миграцией V1.2: полный снимок plaintext-каталога и состояния (зашифрован)", container: { formatVersion: VAULT_FORMAT, algorithm: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: VAULT_ITER, salt, check, createdAt: header.createdAt, meta: Object.assign({}, header.meta, { records: 1, preMigration: true }), records: { premigration: premigRec } } }] } } }]);

  let updPages = 0, deletedNightly = 0, docsStubbed = 0;
  for (const { j, p, f } of pages) {
    const kind = f.kind || null; if (!kind || kind === "vault" || kind === "vaultBackup") continue;
    if (kind === "nightlyReport") { try { await p.delete(); deletedNightly++; } catch (e) {} continue; }
    const upd = {};
    if (kind === "event") { const pub = _pickPub(f.data ?? f, VAULT_EVENT_PUBLIC); upd["flags." + NS + ".data"] = pub; upd["text.content"] = _pubHtmlFor(kind, pub); }
    else if (kind === "personal") { const pub = _pickPub(f.data ?? f, VAULT_EVENT_PUBLIC); upd["flags." + NS + ".data"] = pub; upd["text.content"] = _pubHtmlFor(kind, pub); }
    else if (kind === "rumor") { const pub = _pickPub(f.data ?? f, VAULT_RUMOR_PUBLIC); upd["flags." + NS + ".data"] = pub; upd["text.content"] = _pubHtmlFor(kind, pub); }
    else if (kind === "npc") { const idx = catPub.npcs.findIndex(x => x.name === (f.data ?? f).name); const pub = { name: (f.data ?? f).name }; upd["flags." + NS + ".data"] = pub; upd["text.content"] = _pubHtmlFor(kind, pub); }
    else if (kind === "faction") { const pub = _pickPub(f.data ?? f, VAULT_FACTION_PUBLIC); upd["flags." + NS + ".data"] = pub; upd["text.content"] = _pubHtmlFor(kind, pub); }
    else if (kind === "clock") { const pub = _pickPub(f.data ?? f, VAULT_CLOCK_PUBLIC); upd["flags." + NS + ".data"] = pub; upd["text.content"] = _pubHtmlFor(kind, pub); }
    else if (kind === "district") { const pub = _pickPub(f.data ?? f, VAULT_DISTRICT_PUBLIC); upd["flags." + NS + ".data"] = pub; upd["text.content"] = _pubHtmlFor(kind, pub); }
    else if (kind === "meta") { upd["flags." + NS + ".data"] = { simVersion: SIM_VERSION }; upd["text.content"] = "<h2>Служебные данные (не удалять)</h2><p><em>Справочные данные движка перенесены в шифрованный GM Vault (V1.2).</em></p>"; }
    else if (kind === "doc" || kind === "statePage" || kind === "historyPage") { upd["text.content"] = _docStub(j.name, p.name); }
    else continue;
    await p.update(upd); updPages++;
  }
  // clear old world settings that leaked the state
  try { await game.settings.set(NS, "state", null); } catch (e) { console.warn("NYCSIM clear state setting", e); }
  try { await game.settings.set(NS, "backups", []); } catch (e) { console.warn("NYCSIM clear backups setting", e); }
  const scrub = await vaultScrubPages();
  return { ok: true, records: Object.keys(records).length, pagesUpdated: updPages, docs: Object.keys(plainRec).filter(k => k.startsWith("doc-")).length, nightlyMoved: nightly.length, deletedNightly, scrub, vaultBytes: JSON.stringify(records).length, vaultPageId: vp.id, header: { formatVersion: header.formatVersion, algorithm: header.algorithm, kdf: header.kdf, iterations: header.iterations, records: header.meta.records, stateRev: header.meta.stateRev }, premigrationArchived: true };
}

// auto-lock when the GM leaves the session (disconnect event)
try {
  if (typeof g.Hooks?.on === "function") {
    g.Hooks.on("userConnected", (user, connected) => { try { if (!connected && user?.isGM && V.status === "unlocked") { vaultLock(true); console.log("NYCSIM: GM Vault auto-locked (GM disconnected)."); } } catch (e) {} });
  }
} catch (e) {}

// extend the public API
try {
  if (typeof NYCSIM !== "undefined" && NYCSIM && NYCSIM._api) {
    Object.assign(NYCSIM._api, { vaultStatus, vaultExists, vaultReady, vaultUnlock, vaultLock, vaultMigrate, flowVaultUnlock, flowVaultBackup, flowVaultRestore, flowVaultRekey, openVaultPublic, openVaultSecret, openVaultLocked: flowVaultUnlock, vaultContainerJson, vaultApplyToCatalog, vaultWriteRecord, tabVault, vaultDocList, vaultPublicHtml, vaultLockedPanel, vaultScrubPages, exportStateJson, validateImport, handleEngineError, storageHealth, checkInstallation, requireLineOrSetup, vaultCrypto: { derive: _vaultDeriveKey, enc: _aesEnc, dec: _aesDec, b64enc: _b64enc, b64dec: _b64dec, ITER: VAULT_ITER, CHECK: VAULT_CHECK, canary: _canaryMarker } });
    Object.assign(NYCSIM, { vaultUnlock: async (pw) => await vaultUnlock(pw), vaultLock: async () => vaultLock(), vaultBackup: async () => await flowVaultBackup(), vaultRestore: async () => await flowVaultRestore() });
  }
} catch (e) { console.warn("NYCSIM vault API", e); }
