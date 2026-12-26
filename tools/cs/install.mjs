// Installs NEW YORK — CITY SIMULATION into the live Foundry world as GM Сисяндупала.
// Idempotent: updates our journals/macros/state in place, does not touch existing world content.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from './render.mjs';
import { EVENTS, PERSONAL_EVENTS, RUMORS } from './catalog.mjs';
import {
  SIM_VERSION, DISTRICTS, FACTIONS, CLOCKS, NPC_ROSTER, ARCHETYPES, RELATIONS_INITIAL, DEFAULT_CONFIG,
  CHARACTERS, CATEGORIES, FOLDER_NAME, SUBFOLDERS, NPC_STATUS_NAMES, FACTION_NAMES,
} from './core-data.mjs';
const NIGHTLY_JOURNAL_NAME = '17 — Ночные отчёты (GM)';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(root, 'work/cs-src');
fs.mkdirSync(outDir, { recursive: true });
const engineSource = fs.readFileSync(path.join(outDir, 'engine.js'), 'utf8');

const BOOT = (name, call) => `// ${name}
(async () => {
  try {
    if (!game.user?.isGM) { ui.notifications.error("NYC SIM: макрос доступен только ГМ."); return; }
    const core = game.macros.getName("NYC SIM — CORE (ENGINE)");
    if (!core) { ui.notifications.error("NYC SIM: не найден служебный макрос NYC SIM — CORE (ENGINE)."); return; }
    if (!globalThis.NYCSIM || globalThis.NYCSIM.version !== "${SIM_VERSION}") {
      const fn = new Function("return (async () => {" + core.command + "\\n})()");
      await fn();
    }
    if (!game.user?.isGM) return;
    await globalThis.NYCSIM.${call};
  } catch (e) { console.error("NYC SIM", e); if (globalThis.NYCSIM?.reportError) { try { await globalThis.NYCSIM.reportError(e); return; } catch (_) {} } ui.notifications.error("NYC SIM: " + (e?.message ?? e)); }
})();`;

const MACROS = [
  ['NYC SIM — INIT', 'init()', 'icons/svg/gear.svg'],
  ['NYC SIM — DASHBOARD', 'openDashboard()', 'icons/svg/window.svg'],
  ['NYC SIM — ROLL EVENT', 'rollEvent()', 'icons/svg/d20-grey.svg'],
  ['NYC SIM — ADVANCE TIME', 'advanceTime()', 'icons/svg/clockwork.svg'],
  ['NYC SIM — RESOLVE EVENT', 'resolveEvent()', 'icons/svg/checklist.svg'],
  ['NYC SIM — UPDATE DISTRICT', 'updateDistrict()', 'icons/svg/map.svg'],
  ['NYC SIM — UPDATE FACTION', 'updateFaction()', 'icons/svg/hierarchy.svg'],
  ['NYC SIM — RUMOR NETWORK', 'rumorNetwork()', 'icons/svg/eye.svg'],
  ['NYC SIM — BACKUP', 'backup()', 'icons/svg/save.svg'],
  ['NYC SIM — RESTORE', 'restore()', 'icons/svg/undo.svg'],
  ['NYC SIM — NIGHTLY REPORT', 'nightlyReport()', 'icons/svg/book.svg'],
];

function npcPageHtml(n) {
  return `<h2>${R.esc(n.name)}</h2><p><strong>Фракция:</strong> ${R.esc(FACTION_NAMES[n.faction] || '—')} · <strong>Роль:</strong> ${R.esc(n.role || '—')} · <strong>Стартовая локация:</strong> ${R.esc(DISTRICTS.find(d => d.id === n.location)?.name || '—')} · <strong>Стартовый статус:</strong> ${R.esc(NPC_STATUS_NAMES[n.status] || n.status)}</p><h3>Связи</h3><p>${R.esc((n.links || []).join(', ') || '—')}</p><h3>Активные планы</h3><p>${R.esc(n.plans || '—')}</p><p><em>Статус и локация меняются только ГМ через панель (вкладка «NPC») с подтверждением; Actor не изменяется.</em></p>`;
}

function buildPayload() {
  const sub = { state: null, refs: null, catalogs: null };
  const journals = [];
  const J = (subKey, name, pages) => journals.push({ sub: subKey, name, pages });

  J('state', '00 — CITY SIMULATION STATE', [
    { name: 'Состояние симуляции', html: R.configSummaryHtml(), flags: { kind: 'statePage' } },
    { name: 'Служебные данные (не удалять)', html: '<h2>Служебные данные</h2><p>Здесь хранятся стартовые справочные данные для движка: линии персонажей, отношения, пул типажей и конфигурация по умолчанию. Не удаляйте и не переименовывайте эту страницу.</p>', flags: { kind: 'meta', data: { relations: RELATIONS_INITIAL, archetypes: ARCHETYPES, defaultConfig: DEFAULT_CONFIG, characters: Object.fromEntries(CHARACTERS.map(c => [c.id, { name: c.name, actorName: c.actorName, line: c.line, kind: c.kind, directions: c.directions }])), simVersion: SIM_VERSION } } },
  ]);
  J('state', '00 — Главная инструкция системы', [{ name: 'Главная инструкция', html: R.mainInstructionHtml(), flags: { kind: 'doc' } }]);
  J('state', '15 — GM: Правила и последствия', [{ name: 'GM: правила и последствия', html: R.gmRulesHtml(), flags: { kind: 'doc' } }]);
  J('state', '16 — Справочник V20 для проверок', [{ name: 'Справочник V20', html: R.v20Html(), flags: { kind: 'doc' } }]);

  J('refs', '01 — Справочник районов', [
    { name: 'Обзор районов', html: R.districtsOverviewHtml(), flags: { kind: 'doc' } },
    ...DISTRICTS.map(d => ({ name: d.name, html: R.districtHtml(d), flags: { kind: 'district', data: d } })),
  ]);
  J('refs', '02 — Система фракций', [
    { name: 'Обзор фракций', html: R.factionsOverviewHtml(), flags: { kind: 'doc' } },
    ...FACTIONS.map(f => ({ name: f.name, html: R.factionHtml(f), flags: { kind: 'faction', data: f } })),
  ]);
  J('refs', '03 — Сюжетные часы', [
    { name: 'Обзор часов', html: R.clocksOverviewHtml(), flags: { kind: 'doc' } },
    ...CLOCKS.map(c => ({ name: c.name, html: R.clockHtml(c), flags: { kind: 'clock', data: c } })),
  ]);
  for (const cat of CATEGORIES) {
    const list = EVENTS.filter(e => e.cat === cat.id);
    J('catalogs', cat.journal, [
      { name: 'Обзор категории', html: `<h2>${R.esc(cat.name)}</h2><p>Событий: ${list.length}. У каждого события есть ID, условия, участники, Player Hook, GM-информация, проверки V20, варианты действий, исходы и последствия.</p><ul>${list.map(e => `<li><strong>${R.esc(e.id)}</strong> — ${R.esc(e.title)}</li>`).join('')}</ul>`, flags: { kind: 'doc' } },
      ...list.map(e => ({ name: `${e.id} — ${e.title}`, html: R.eventHtml(e), flags: { kind: 'event', data: e } })),
    ]);
  }
  J('refs', '11 — База слухов', [
    { name: 'Обзор слухов', html: R.rumorsOverviewHtml(), flags: { kind: 'doc' } },
    ...RUMORS.map(r => ({ name: `${r.id} — ${R.RUMOR_CAT_NAMES[r.cat]}`, html: R.rumorHtml(r), flags: { kind: 'rumor', data: r } })),
  ]);
  J('refs', '12 — NPC и отношения', [
    { name: 'Обзор NPC и отношений', html: R.npcOverviewHtml(), flags: { kind: 'doc' } },
    ...NPC_ROSTER.map(n => ({ name: n.name, html: npcPageHtml(n), flags: { kind: 'npc', data: n } })),
  ]);
  J('refs', '13 — Персональные события игроков', [
    { name: 'Обзор персональных событий', html: R.personalOverviewHtml(), flags: { kind: 'doc' } },
    ...PERSONAL_EVENTS.map(e => ({ name: `${e.id} — ${e.title}`, html: R.personalHtml(e), flags: { kind: 'personal', data: e } })),
  ]);
  J('refs', '14 — История событий', [{ name: 'История событий', html: R.historyIntroHtml(), flags: { kind: 'historyPage' } }]);
  J('state', NIGHTLY_JOURNAL_NAME, [{ name: 'О ночных отчётах (только ГМ)', html: '<h2>Ночные отчёты (только ГМ)</h2><p>Здесь хранятся отчёты за завершённые игровые ночи. Отчёт создаётся макросом <strong>NYC SIM — NIGHTLY REPORT</strong> или кнопкой «Отчёт за ночь» в Dashboard. Повторное открытие отчёта за ту же ночь показывает существующую запись и не создаёт дубликат. Журнал GM-only: игроки не видят его содержимое.</p>', flags: { kind: 'doc' } }]);

  const initialState = {
    version: 1, rev: 0, updatedAt: null, updatedBy: null,
    campaign: { date: null, time: null, nightIndex: 0, currentDistrict: null, started: false },
    districts: Object.fromEntries(DISTRICTS.map(d => [d.id, { ...d.stats }])),
    factions: Object.fromEntries(FACTIONS.map(f => [f.id, JSON.parse(JSON.stringify(f.initial))])),
    clocks: Object.fromEntries(CLOCKS.map(c => [c.id, { value: c.value, active: !!c.active }])),
    npcStates: Object.fromEntries(NPC_ROSTER.map(n => [n.name, { status: n.status || 'active', location: n.location || null, lastEvent: null, note: '' }])),
    relationships: JSON.parse(JSON.stringify(RELATIONS_INITIAL)),
    activeEvents: [], eventHistory: [], rumors: [], investigations: [], cooldowns: {}, uniqueUsed: {},
    changeLog: [], configuration: JSON.parse(JSON.stringify(DEFAULT_CONFIG)), lastUpdate: null,
  };
  const macros = [
    { name: 'NYC SIM — CORE (ENGINE)', command: engineSource, img: 'icons/svg/gears.svg' },
    ...MACROS.map(([name, call, img]) => ({ name, command: BOOT(name, call), img })),
  ];
  const meta = { simVersion: SIM_VERSION, folderName: FOLDER_NAME, installedAt: new Date().toISOString() };
  return { folderName: FOLDER_NAME, subfolders: SUBFOLDERS, macroFolder: 'NYC SIM', journals, macros, initialState, meta, archetypes: ARCHETYPES.filter(a => a.create) };
}

const payload = buildPayload();
console.log('payload journals', payload.journals.length, 'pages', payload.journals.reduce((a, j) => a + j.pages.length, 0), 'macros', payload.macros.length, 'size', JSON.stringify(payload).length);

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
page.on('console', m => { if (/error/i.test(m.type())) console.log('PAGE ERR', m.text().slice(0, 400)); });
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
await page.evaluate(() => { const sel = document.querySelector('select[name="userid"]'); sel.value = 'WNj5Mv29EjUwMEKH'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 2500));
console.log('logged in as', await page.evaluate(() => game.user.name), 'isGM', await page.evaluate(() => game.user.isGM));

const result = await page.evaluate(async (pl) => {
  const out = { folders: {}, journals: {}, macros: [], actors: [], errors: [] };
  const ensureFolder = async (name, type, parentId = null) => {
    let f = game.folders.find(x => x.type === type && x.name === name && (x.folder?.id ?? null) === parentId);
    if (!f) f = await Folder.create({ name, type, folder: parentId, color: '#b08a45' });
    out.folders[name] = f.id; return f;
  };
  try {
    const top = await ensureFolder(pl.folderName, 'JournalEntry', null);
    const subs = {};
    for (const [k, n] of Object.entries(pl.subfolders)) subs[k] = (await ensureFolder(n, 'JournalEntry', top.id)).id;
    for (const j of pl.journals) {
      const folderId = subs[j.sub];
      let entry = game.journal.find(x => x.name === j.name && x.folder?.id === folderId);
      if (!entry) entry = await JournalEntry.create({ name: j.name, folder: folderId, ownership: { default: 0 }, flags: { citySimulation: { sim: true } } });
      else if ((entry.ownership?.default ?? 0) !== 0) await entry.update({ ownership: { default: 0 } });
      const names = new Set(j.pages.map(p => p.name));
      const toCreate = [];
      for (const p of j.pages) {
        const ex = entry.pages.find(pp => pp.name === p.name);
        const data = { name: p.name, type: 'text', text: { content: p.html, format: 1 }, flags: { citySimulation: p.flags } };
        if (ex) await ex.update({ name: p.name, 'text.content': p.html, 'text.format': 1, flags: { citySimulation: p.flags } });
        else toCreate.push(data);
      }
      if (toCreate.length) { for (let i = 0; i < toCreate.length; i += 25) await entry.createEmbeddedDocuments('JournalEntryPage', toCreate.slice(i, i + 25)); }
      const toDelete = entry.pages.contents.filter(pp => !names.has(pp.name)).map(pp => pp.id);
      if (toDelete.length) await entry.deleteEmbeddedDocuments('JournalEntryPage', toDelete);
      out.journals[j.name] = { id: entry.id, pages: j.pages.length };
    }
    const macroFolder = await ensureFolder(pl.macroFolder, 'Macro', null);
    for (const m of pl.macros) {
      let ex = game.macros.find(x => x.name === m.name);
      const data = { name: m.name, type: 'script', scope: 'global', command: m.command, folder: macroFolder.id, ownership: { default: 0 }, img: m.img };
      if (ex) await ex.update(data); else ex = await Macro.create(data);
      out.macros.push({ name: m.name, id: ex.id });
    }
    // archetype pool actors
    const topNpc = game.folders.find(f => f.type === 'Actor' && f.name === 'NPC' && !f.folder);
    const randFolder = game.folders.find(f => f.type === 'Actor' && f.name === 'Random asspull' && f.folder?.id === topNpc?.id);
    if (randFolder) {
      const pool = await ensureFolder('NYC SIM — Пул типажей', 'Actor', randFolder.id);
      const srcActor = game.actors.find(a => a.name === 'Прохожий' && a.folder?.name === 'Горожане') || game.actors.find(a => a.name === 'Прохожий');
      for (const arch of pl.archetypes) {
        if (game.actors.some(a => a.name === arch.name)) continue;
        if (!srcActor) { out.errors.push('no source actor for clone'); continue; }
        const src = srcActor.toObject();
        delete src._id; delete src.flags; src.folder = pool.id; src.name = arch.name; src.img = arch.img;
        src.ownership = { default: 0 };
        src.prototypeToken = src.prototypeToken || {}; src.prototypeToken.name = arch.name;
        src.prototypeToken.texture = Object.assign({}, src.prototypeToken.texture || {}, { src: arch.img });
        const created = await Actor.create(src);
        out.actors.push({ name: arch.name, id: created.id });
      }
    }
    // persistent world-scoped store (Foundry v12: game.world is read-only, so use game.settings namespace citySimulation)
    const reg = (key, def) => { try { game.settings.register('citySimulation', key, { scope: 'world', config: false, type: Object, default: def }); } catch (e) {} };
    reg('state', null); reg('backups', []);
    let cur = null; try { cur = game.settings.get('citySimulation', 'state'); } catch (e) {}
    if (!cur || cur.version !== 1) { await game.settings.set('citySimulation', 'state', pl.initialState); cur = game.settings.get('citySimulation', 'state'); }
    out.stateSet = !!cur && cur.version === 1;
    out.stateKeys = cur ? Object.keys(cur) : [];
  } catch (e) { out.errors.push(String(e?.stack || e)); }
  return out;
}, payload);

fs.writeFileSync(path.join(outDir, 'install-result.json'), JSON.stringify(result, null, 1));
console.log('INSTALL RESULT', JSON.stringify({ journals: Object.keys(result.journals).length, macros: result.macros.length, actors: result.actors, stateSet: result.stateSet, errors: result.errors }, null, 1));

// second pass on journal page flags used update() with raw flag objects; nothing else to do here.
// run INIT check (no dialog): evaluate engine and call checkInstallation
const chk = await page.evaluate(async () => {
  try {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    if (!core) return { error: 'no core macro' };
    if (!globalThis.NYCSIM) { const fn = new Function('return (async () => {' + core.command + '\n})()'); await fn(); }
    const c = globalThis.NYCSIM._api.checkInstallation();
    return c;
  } catch (e) { return { error: String(e?.stack || e) }; }
});
console.log('CHECK', JSON.stringify(chk, null, 1));
await browser.close();
