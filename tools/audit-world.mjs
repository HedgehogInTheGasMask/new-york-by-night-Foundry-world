#!/usr/bin/env node
// Technical audit of the Goldwater cuckold world build.
//
//   node tools/audit-world.mjs [worldDir] [--module <dir>] [--json <file>] [--quiet]
//
// Defaults: build/world-v3 (the working copy that becomes the release) and build/goldwater-assets.
// Read-only: nothing in the world is changed. Every check is wrapped, so one broken file cannot
// abort the run. Exit code is 1 when at least one ERROR is found, 0 otherwise.
//
// Report sections: structure, JSON/manifest metadata, resource references, actors and tokens,
// scenes, duplicate files, summary. Findings are ERROR (must fix), WARNING (check by hand),
// INFO (state of the world).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ClassicLevel } from 'classic-level';

// ---------------------------------------------------------------- arguments
const args = process.argv.slice(2);
const VALUE_FLAGS = new Set(['--json', '--module']);
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (VALUE_FLAGS.has(args[i])) { i++; continue; }
  if (args[i].startsWith('--')) continue;
  positional.push(args[i]);
}
const opt = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};
const ROOT = process.cwd();
const WORLD = path.resolve(positional[0] ?? 'build/world-v3');
const MODULE = path.resolve(opt('module', path.join(ROOT, 'build/goldwater-assets')));
const JSON_OUT = opt('json', null);
const QUIET = args.includes('--quiet');

const PREFIX_WORLD = 'worlds/';
const PREFIX_MODULE = 'modules/goldwater-assets/';
const SYSTEM_PREFIX = 'systems/';
const CORE_PREFIXES = ['icons/', 'ui/', 'fonts/', 'templates/', 'scripts/', 'styles/', 'sounds/'];

// ---------------------------------------------------------------- reporting
const findings = [];
const add = (level, area, message, extra = {}) => findings.push({ level, area, message, ...extra });
const error = (a, m, e) => add('ERROR', a, m, e);
const warn = (a, m, e) => add('WARNING', a, m, e);
const info = (a, m, e) => add('INFO', a, m, e);

// ---------------------------------------------------------------- helpers
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/') || '.';
const exists = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

const walk = (dir, out = []) => {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
};

let linksChecked = 0;
const externalRefs = new Set();

// Resolve a Foundry asset path to a file in the build. Returns 'ok' | 'missing' | 'external'.
const resolveRef = (src) => {
  if (!src || typeof src !== 'string') return 'empty';
  if (/^(https?:)?\/\//i.test(src)) return 'external';
  if (CORE_PREFIXES.some(p => src.startsWith(p))) return 'external';
  if (src.startsWith(SYSTEM_PREFIX)) { externalRefs.add(src.split('/')[0] + '/' + (src.split('/')[1] ?? '')); return 'external'; }
  let p = null;
  const s = decode(src);
  if (s.startsWith(PREFIX_WORLD)) p = path.join(WORLD, s.slice(PREFIX_WORLD.length).replace(/^goldwater-cuckold\//, ''));
  else if (s.startsWith(PREFIX_MODULE)) p = path.join(MODULE, s.slice(PREFIX_MODULE.length));
  else if (s.startsWith('assets/')) { p = path.join(WORLD, s); if (!exists(p)) p = path.join(MODULE, s); }
  else if (/^[A-Za-z]:[\\/]/.test(s)) return 'external';
  else return 'unknown';
  return exists(p) ? 'ok' : 'missing';
};

const pathOf = (src) => {
  const s = decode(src);
  if (s.startsWith(PREFIX_WORLD)) return path.join(WORLD, s.slice(PREFIX_WORLD.length).replace(/^goldwater-cuckold\//, ''));
  if (s.startsWith(PREFIX_MODULE)) return path.join(MODULE, s.slice(PREFIX_MODULE.length));
  if (s.startsWith('assets/')) return path.join(WORLD, s);
  return null;
};

const readCollection = async (dir) => {
  const docs = [], embedded = new Map(), raw = [];
  let db;
  try {
    db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
    await db.open();
    for await (const [k, v] of db.iterator()) {
      const key = k.toString('utf8');
      raw.push(key);
      let doc;
      try { doc = JSON.parse(v.toString('utf8')); } catch (e) { error('json', `${rel(dir)}: нечитаемое значение по ключу ${key}`, { detail: e.message }); continue; }
      const m = /^!([a-zA-Z]+)(?:\.([a-zA-Z]+))?!([^.]+)/.exec(key);
      if (!m) continue;
      if (!m[2]) docs.push(doc);
      else {
        if (!embedded.has(m[2])) embedded.set(m[2], []);
        embedded.get(m[2]).push(doc);
      }
    }
  } catch (e) {
    error('json', `${rel(dir)}: не удалось открыть LevelDB`, { detail: e.code ?? e.message });
  } finally {
    if (db) { try { await db.close(); } catch { /* ignore */ } }
  }
  return { docs, embedded, raw };
};

// ---------------------------------------------------------------- 1. structure
const worldJsonPath = path.join(WORLD, 'world.json');
let world = null;
let documents = 0;
if (!exists(worldJsonPath)) error('структура', `нет ${rel(worldJsonPath)} — Foundry не увидит мир`);
else {
  try {
    world = JSON.parse(fs.readFileSync(worldJsonPath, 'utf8'));
  } catch (e) {
    error('структура', 'world.json не является корректным JSON', { detail: e.message });
  }
}
if (!isDir(path.join(WORLD, 'data'))) error('структура', 'нет каталога data/ (документы мира)');
if (!isDir(path.join(WORLD, 'packs'))) error('структура', 'нет каталога packs/ (компендиумы)');
if (!isDir(path.join(WORLD, 'assets'))) warn('структура', 'нет каталога assets/ — мир ссылается только на модуль ассетов');

if (world) {
  for (const key of ['id', 'title', 'system', 'version', 'coreVersion', 'systemVersion', 'packs', 'relationships']) {
    if (world[key] === undefined) error('manifest', `world.json: отсутствует поле ${key}`);
  }
  if (world.id !== path.basename(WORLD) && world.id !== 'goldwater-cuckold') warn('manifest', `world.json: id «${world.id}» не совпадает с именем каталога`);
  if (!/^\d+\.\d+\.\d+$/.test(world.version ?? '')) error('manifest', `world.json: версия «${world.version}» не в формате X.Y.Z`);
  for (const pack of world.packs ?? []) {
    if (!isDir(path.join(WORLD, pack.path ?? ''))) error('структура', `pack «${pack.name}»: нет каталога ${pack.path}`);
  }
  const requires = world.relationships?.requires ?? [];
  for (const r of requires) if (!r.id || !r.type) error('manifest', `relationships.requires: запись без id/type`);
  for (const m of requires) if (m.id === 'goldwater-assets' && !m.manifest) warn('manifest', 'goldwater-assets без manifest — Foundry не подскажет установку');
  // release metadata next to the build
  const distDir = path.join(ROOT, 'dist', `v${world.version}`);
  if (isDir(distDir)) {
    const distManifest = path.join(distDir, 'world.json');
    if (!exists(distManifest)) error('manifest', `dist/v${world.version}/world.json отсутствует`);
    else {
      try {
        const dj = JSON.parse(fs.readFileSync(distManifest, 'utf8'));
        if (dj.version !== world.version) error('manifest', `расхождение версий: мир ${world.version}, релиз ${dj.version}`);
        if (!dj.manifest || !dj.download) error('manifest', 'релизный world.json без manifest/download');
      } catch (e) { error('manifest', `dist/v${world.version}/world.json: ${e.message}`); }
    }
    for (const f of ['module.json', 'fxmaster.json']) {
      const p = path.join(distDir, f);
      if (!exists(p)) continue;
      try { JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { error('manifest', `${f}: ${e.message}`); }
    }
  } else warn('manifest', `нет каталога dist/v${world.version} — версия ещё не упакована`);
}

// ---------------------------------------------------------------- 2. collections
const COLLECTIONS = ['actors', 'items', 'journal', 'macros', 'messages', 'playlists', 'scenes', 'settings', 'tables', 'users', 'cards', 'combats', 'folders'];
const data = {};
for (const col of COLLECTIONS) {
  const dir = path.join(WORLD, 'data', col);
  if (!isDir(dir)) { if (['actors', 'scenes', 'folders'].includes(col)) error('структура', `нет коллекции data/${col}`); continue; }
  const res = await readCollection(dir);
  data[col] = res;
  documents += res.docs.length + [...res.embedded.values()].reduce((s, l) => s + l.length, 0);
}
// a collection that could not be read must not stop the run: report it and keep going with empty data
for (const col of COLLECTIONS) if (!data[col]) data[col] = { docs: [], embedded: new Map(), raw: [] };
const actors = data.actors.docs;
const scenes = data.scenes?.docs ?? [];
const folders = data.folders?.docs ?? [];
const settings = data.settings?.docs ?? [];

// pack document counts (a pack that fails to open is a real problem)
const packCounts = {};
for (const pack of world?.packs ?? []) {
  const dir = path.join(WORLD, pack.path ?? '');
  if (!isDir(dir)) continue;
  const res = await readCollection(dir);
  packCounts[pack.name] = res.docs.length;
  if (!res.docs.length && !res.raw.length) error('packs', `компендиум «${pack.name}» пуст или нечитаем`);
  documents += res.docs.length;
}

// ---------------------------------------------------------------- 3. actors and tokens
let variantEntries = 0, actorsWithVariants = 0;
const portraitAsVariant = [];
const actorFolderChain = (() => {
  const byId = new Map(folders.map(f => [f._id, f]));
  return (id) => { const out = []; let f = byId.get(id); let guard = 0; while (f && guard++ < 20) { out.unshift(f.name); f = f.folder ? byId.get(f.folder) : null; } return out.join(' > '); };
})();
const checkRef = (area, label, src, { level = 'ERROR' } = {}) => {
  if (!src) { add(level, area, `${label}: пустой путь к изображению`); return; }
  linksChecked++;
  const r = resolveRef(src);
  if (r === 'missing') add(level, area, `${label}: файл не найден — ${src}`);
  else if (r === 'unknown') add('WARNING', area, `${label}: путь не относится к миру или модулю — ${src}`);
};

for (const a of actors) {
  const label = `${a.name ?? a._id} (${actorFolderChain(a.folder) || 'без папки'})`;
  if (!a.img) error('актёры', `${label}: нет Actor Portrait`);
  checkRef('актёры', `${label}: Actor Portrait`, a.img);
  const token = a.prototypeToken?.texture?.src;
  if (!token) error('актёры', `${label}: нет Prototype Token`);
  checkRef('актёры', `${label}: Prototype Token`, token);
  const variants = a.flags?.['token-variants']?.variants ?? [];
  if (!Array.isArray(variants)) { error('актёры', `${label}: flags.token-variants.variants не массив`); continue; }
  if (variants.length) { actorsWithVariants++; variantEntries += variants.length; }
  const seen = new Set(), seenHash = new Set();
  for (const v of variants) {
    if (!v || typeof v !== 'object' || !v.imgSrc) { error('актёры', `${label}: вариант без imgSrc`); continue; }
    checkRef('актёры', `${label}: вариант ${path.basename(decode(v.imgSrc))}`, v.imgSrc);
    const key = (pathOf(v.imgSrc) ?? v.imgSrc).toLowerCase();
    if (seen.has(key)) error('актёры', `${label}: вариант указан дважды — ${v.imgSrc}`);
    seen.add(key);
    if (a.img && pathOf(v.imgSrc) && pathOf(a.img) && path.resolve(pathOf(v.imgSrc)) === path.resolve(pathOf(a.img))) {
      portraitAsVariant.push(label);
    }
    const p = pathOf(v.imgSrc);
    if (p && exists(p)) {
      const h = sha256(p);
      if (seenHash.has(h)) warn('актёры', `${label}: два варианта указывают на одинаковые файлы`);
      seenHash.add(h);
    }
  }
}
for (const item of data.items?.docs ?? []) if (item.img) checkRef('предметы', `Item «${item.name}»`, item.img);
if (portraitAsVariant.length) {
  warn('актёры', `Actor Portrait одновременно указан как вариант токена у ${portraitAsVariant.length} персонажей ` +
    `(для Птенцов и Brute Squad это сделано намеренно: у них портрет — это их же токен). Первые: ${portraitAsVariant.slice(0, 5).join('; ')}`);
}

// ---------------------------------------------------------------- 4. scenes
const sceneIds = new Set(scenes.map(s => s._id));
const emb = (scene, name) => data.scenes?.embedded.get(name)?.filter(x => (scene[name] ? true : true)) ?? [];
for (const s of scenes) {
  const area = `сцены: ${s.name ?? s._id}`;
  if (s.background?.src) checkRef(area, 'фон', s.background.src);
  else if (!s.background?.color) warn(area, 'сцена без фона и без цвета');
}

// embedded documents are kept under !scenes.<name>!<sceneId>.<docId>; walk the keys so every
// tile, note and sound is attributed to its own scene
let tilesChecked = 0, notesChecked = 0, soundsChecked = 0;
for (const name of ['tiles', 'notes', 'sounds']) {
  for (const k of data.scenes.raw) {
    const m = new RegExp(`^!scenes\\.${name}!([^.]+)\\.(.+)$`).exec(k);
    if (!m) continue;
    // find the parsed document by id
    const doc = (data.scenes.embedded.get(name) ?? []).find(d => d._id === m[2]);
    if (!doc) continue;
    const sceneName = scenes.find(s => s._id === m[1])?.name ?? m[1];
    if (name === 'tiles') { tilesChecked++; if (doc.texture?.src) checkRef(`сцены: ${sceneName}`, `плитка ${doc._id}`, doc.texture.src); }
    if (name === 'notes') { notesChecked++; if (doc.icon && !doc.icon.startsWith('icons/')) checkRef(`сцены: ${sceneName}`, `заметка ${doc._id}`, doc.icon); }
    if (name === 'sounds') { soundsChecked++; if (doc.path) checkRef(`сцены: ${sceneName}`, `звук ${doc._id}`, doc.path); }
  }
}

// teleport regions: system.destination is "Scene.<sceneId>.Region.<regionId>".
// A missing scene or region there is a broken staircase, exactly what 3.3.0 fixed for the mansion.
const regionIdsByScene = new Map();
for (const k of data.scenes.raw) {
  const m = /^!scenes\.regions!([^.]+)\.(.+)$/.exec(k);
  if (!m) continue;
  if (!regionIdsByScene.has(m[1])) regionIdsByScene.set(m[1], new Set());
  regionIdsByScene.get(m[1]).add(m[2]);
}
let teleports = 0;
for (const k of data.scenes.raw) {
  const m = /^!scenes\.regions!([^.]+)\.(.+)$/.exec(k);
  if (!m) continue;
  const region = (data.scenes.embedded.get('regions') ?? []).find(d => d._id === m[2]);
  const sceneName = scenes.find(s => s._id === m[1])?.name ?? m[1];
  for (const b of region?.behaviors ?? []) {
    if (b.type !== 'teleportToken') continue;
    teleports++;
    const dest = b.system?.destination;
    if (typeof dest !== 'string' || !dest) { error('сцены', `${sceneName}: переход ${region.name ?? region._id} без destination`); continue; }
    let d;
    try { d = foundryReference(dest); } catch { d = null; }
    if (!d) { warn('сцены', `${sceneName}: переход ${region.name ?? region._id} — неразборчивый destination «${dest}»`); continue; }
    if (!sceneIds.has(d.sceneId)) { error('сцены', `${sceneName}: переход ${region.name ?? region._id} ведёт в отсутствующую сцену ${d.sceneId}`); continue; }
    if (!regionIdsByScene.get(d.sceneId)?.has(d.regionId)) {
      error('сцены', `${sceneName}: переход ${region.name ?? region._id} ведёт в отсутствующую область ${d.regionId} сцены «${scenes.find(s => s._id === d.sceneId)?.name}»`);
    }
  }
}
info('сцены', `переходов между сценами проверено: ${teleports}`);
function foundryReference(value) {
  const m = /^Scene\.([A-Za-z0-9]{16})\.Region\.([A-Za-z0-9]{16})$/.exec(value);
  return m ? { sceneId: m[1], regionId: m[2] } : null;
}
// mansion folder sanity
const mansionScenes = scenes.filter(s => /особняк/i.test(s.name ?? ''));
if (!mansionScenes.length) warn('сцены', 'не найдено ни одной сцены «Заброшенный особняк»');
else info('сцены', `сцены особняка: ${mansionScenes.map(s => s.name).join(', ')}`);

// ---------------------------------------------------------------- 5. playlists, journals
for (const p of data.playlists?.docs ?? []) {
  for (const snd of data.playlists.embedded.get('sounds') ?? []) {
    if (!data.playlists.raw.some(k => k.startsWith(`!playlists.sounds!${p._id}.`))) continue;
    if (snd.path) checkRef(`плейлист «${p.name}»`, `звук ${snd.name ?? snd._id}`, snd.path);
  }
}
for (const j of data.journal?.docs ?? []) {
  if (j.src) checkRef(`журнал «${j.name}»`, 'src', j.src);
}

// ---------------------------------------------------------------- 6. settings sanity
const settingKeys = new Set(settings.map(s => s.key));
for (const required of ['core.moduleConfiguration', 'core.compendiumConfiguration']) {
  if (!settingKeys.has(required)) warn('настройки', `нет настройки ${required}`);
}
const mcDoc = settings.find(s => s.key === 'core.moduleConfiguration');
if (mcDoc) {
  try {
    const mc = JSON.parse(mcDoc.value);
    for (const dep of world?.relationships?.requires ?? []) {
      if (mc[dep.id] === false) error('настройки', `обязательный модуль ${dep.id} выключен в core.moduleConfiguration`);
    }
  } catch (e) { error('настройки', `core.moduleConfiguration: ${e.message}`); }
}
const tvaDoc = settings.find(s => s.key === 'token-variants.settings');
if (tvaDoc) {
  try {
    const tva = JSON.parse(tvaDoc.value);
    if (!Array.isArray(tva.searchPaths)) error('настройки', 'token-variants.settings: searchPaths не массив');
    for (const p of tva.searchPaths ?? []) if (/^[A-Za-z]:[\\/]/.test(p.text ?? '')) warn('настройки', `TVA: абсолютный локальный путь ${p.text}`);
  } catch (e) { error('настройки', `token-variants.settings: ${e.message}`); }
}

// ---------------------------------------------------------------- 7. duplicate files
const hashes = new Map();
let filesChecked = 0, projectBytes = 0;
const hashRoots = [[WORLD, 'world'], [MODULE, 'module']];
for (const [root, label] of hashRoots) {
  if (!isDir(root)) continue;
  for (const file of walk(root)) {
    const r = rel(file);
    if (r.includes('/data/') || r.includes('/packs/') || /node_modules|\.git\//.test(r)) continue;
    let size;
    try { size = fs.statSync(file).size; } catch { continue; }
    filesChecked++;
    projectBytes += size;
    if (size === 0) { warn('файлы', `пустой файл ${r}`); continue; }
    let h;
    try { h = sha256(file); } catch (e) { warn('файлы', `не удалось прочитать ${r}`, { detail: e.message }); continue; }
    if (!hashes.has(h)) hashes.set(h, []);
    hashes.get(h).push({ file: r, size, label });
  }
}
const duplicateGroups = [...hashes.entries()].filter(([, list]) => list.length > 1)
  .map(([hash, list]) => ({ hash, files: list.map(x => x.file), size: list[0].size, waste: list[0].size * (list.length - 1) }))
  .sort((a, b) => b.waste - a.waste);
const reclaimable = duplicateGroups.reduce((s, g) => s + g.waste, 0);
for (const g of duplicateGroups.slice(0, 10)) {
  info('дубликаты', `${g.files.length} копии по ${(g.size / 1024).toFixed(0)} КБ: ${g.files.join(' = ')}`);
}

// ---------------------------------------------------------------- 8. summary
const counts = findings.reduce((m, f) => (m[f.level] = (m[f.level] ?? 0) + 1, m), { ERROR: 0, WARNING: 0, INFO: 0 });
const summary = {
  world: rel(WORLD),
  version: world?.version ?? null,
  actors: actors.length,
  scenes: scenes.length,
  folders: folders.length,
  documents,
  packs: packCounts,
  actorsWithVariants,
  variantEntries,
  filesChecked,
  linksChecked,
  externalRefs: [...externalRefs],
  errors: counts.ERROR,
  warnings: counts.WARNING,
  infos: counts.INFO,
  duplicateGroups: duplicateGroups.length,
  duplicateFiles: duplicateGroups.reduce((s, g) => s + g.files.length, 0),
  reclaimableBytes: reclaimable,
  projectBytes,
};

if (!QUIET) {
  const head = (t) => `\n${'─'.repeat(72)}\n${t}\n${'─'.repeat(72)}`;
  console.log(head(`АУДИТ МИРА ${rel(WORLD)}${world ? ` (версия ${world.version})` : ''}`));
  for (const level of ['ERROR', 'WARNING', 'INFO']) {
    const list = findings.filter(f => f.level === level);
    if (!list.length) continue;
    console.log(`\n${level} — ${list.length}`);
    for (const f of list) console.log(`  [${f.area}] ${f.message}${f.detail ? ` — ${f.detail}` : ''}`);
  }
  console.log(head('ДУБЛИКАТЫ (SHA-256)'));
  if (!duplicateGroups.length) console.log('  идентичных файлов не найдено');
  else for (const g of duplicateGroups) {
    console.log(`  ${g.files.length} копии, ${(g.size / 1024).toFixed(0)} КБ каждая, можно освободить ${(g.waste / 1048576).toFixed(2)} МБ:`);
    for (const f of g.files) console.log(`     ${f}`);
  }
  console.log(head('ИТОГО'));
  console.log(`  версия                 ${summary.version ?? '—'}`);
  console.log(`  актёров                ${summary.actors} (с вариантами ${summary.actorsWithVariants}, записей ${summary.variantEntries})`);
  console.log(`  сцен / папок           ${summary.scenes} / ${summary.folders}`);
  console.log(`  JSON-документов        ${summary.documents}`);
  console.log(`  файлов проверено       ${summary.filesChecked}`);
  console.log(`  ссылок проверено       ${summary.linksChecked}`);
  console.log(`  ERROR / WARNING / INFO ${summary.errors} / ${summary.warnings} / ${summary.infos}`);
  console.log(`  дубликатов             ${summary.duplicateGroups} групп (${summary.duplicateFiles} файлов)`);
  console.log(`  можно освободить       ${(summary.reclaimableBytes / 1048576).toFixed(1)} МБ`);
  console.log(`  размер проекта         ${(summary.projectBytes / 1048576).toFixed(1)} МБ`);
  console.log(errorsSummary(summary.errors));
}
function errorsSummary(n) { return n ? `\n  => ${n} ошибок: сборку публиковать нельзя, пока они не исправлены` : '\n  => ошибок нет'; }

if (JSON_OUT) {
  fs.writeFileSync(path.resolve(JSON_OUT), JSON.stringify({ summary, findings, duplicateGroups }, null, 2));
  if (!QUIET) console.log(`\n  отчёт сохранён: ${JSON_OUT}`);
}
process.exitCode = summary.errors ? 1 : 0;

// ---------------------------------------------------------------- hashing
function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
