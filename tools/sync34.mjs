// Bring the live Foundry state (audit/live34/*.json) into build/world-v3 for 3.4.0.
//  - folders: all live folders (three new ones, parent/sort changes)
//  - actors:   every actor whose document differs + actors created on live (Пенислав),
//              embedded items written back as separate LevelDB keys
//  - actors deleted on live (тяжёлая мама, ганс ланда) are removed from the build
//  - scenes:   the five scenes edited on live (region behaviours, token deltas)
//  - settings: module configuration, Token Varianst settings, monks-enhanced-journal settings
// The deliberately removed scenes (Tom Cartos set, "void") stay removed; nothing is
// deleted unless the live world no longer has it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = path.resolve(ROOT, '..', 'audit/live34');
const BUILD = path.join(ROOT, 'build/world-v3');
const DATA = path.join(BUILD, 'data');

const load = (name) => JSON.parse(fs.readFileSync(path.join(LIVE, `${name}.json`), 'utf8')).docs;

const withDb = async (dir, fn) => {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  try { return await fn(db); } finally { await db.close(); }
};
const put = (db, key, obj) => db.put(key, Buffer.from(JSON.stringify(obj)));
const scan = async (dir) => {
  const out = [];
  await withDb(dir, async (db) => { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); });
  return out;
};

const log = [];
const EMBED = { actor: ['items'], scene: ['tokens', 'walls', 'lights', 'notes', 'tiles', 'sounds', 'drawings', 'regions', 'templates'] };

// ---------------------------------------------------------------- folders
const liveFolders = load('Folder');
await withDb(path.join(DATA, 'folders'), async (db) => { for (const f of liveFolders) await put(db, `!folders!${f._id}`, f); });
log.push(`folders written: ${liveFolders.length} (new: ${liveFolders.filter(f => !['23s6RoMikCaPGoBr'].includes(f._id)).length})`);

// ---------------------------------------------------------------- actors
const liveActors = load('Actor');
const buildActorKeys = new Set((await scan(path.join(DATA, 'actors'))).map(([k]) => k));
const buildActorIds = new Set([...buildActorKeys].filter(k => /^![a-zA-Z]+![^.]+$/.test(k)).map(k => k.split('!')[2]));
const liveActorIds = new Set(liveActors.map(a => a._id));

const removed = [...buildActorIds].filter(id => !liveActorIds.has(id));
const added = [...liveActorIds].filter(id => !buildActorIds.has(id));

// which actors actually differ (cheap deep compare on the stored payload)
const storedActors = new Map((await scan(path.join(DATA, 'actors'))).filter(([k]) => !k.includes('.')).map(([, v]) => [v._id, v]));
const changed = liveActors.filter(a => {
  const b = storedActors.get(a._id);
  if (!b) return true;
  const strip = (o) => { const c = { ...o }; delete c._stats; delete c.items; return JSON.stringify(c); };
  return strip(a) !== strip(b);
});

const actorDb = path.join(DATA, 'actors');
await withDb(actorDb, async (db) => {
  for (const a of changed) {
    const doc = { ...a };
    delete doc.items;
    await put(db, `!actors!${a._id}`, doc);
    const keep = new Set();
    for (const it of a.items ?? []) {
      const key = `!actors.items!${a._id}.${it._id}`;
      keep.add(key);
      await put(db, key, it);
    }
    // drop item keys of this actor that the live document no longer has
    const existing = [];
    for await (const [k] of db.iterator({ gte: Buffer.from(`!actors.items!${a._id}.`), lt: Buffer.from(`!actors.items!${a._id}/`) })) existing.push(k.toString('utf8'));
    for (const k of existing) if (!keep.has(k)) await db.del(k);
  }
  for (const id of removed) {
    await db.del(`!actors!${id}`);
    const keys = [];
    for await (const [k] of db.iterator({ gte: Buffer.from(`!actors.items!${id}.`), lt: Buffer.from(`!actors.items!${id}/`) })) keys.push(k.toString('utf8'));
    for (const k of keys) await db.del(k);
    log.push(`removed actor ${id} (${storedActors.get(id)?.name}) with ${keys.length} items`);
  }
});
log.push(`actors: live=${liveActors.length} changed=${changed.length} added=${added.length} removed=${removed.length}`);
log.push(`added: ${added.map(id => liveActors.find(a => a._id === id).name).join(', ')}`);

// ---------------------------------------------------------------- scenes
const liveScenes = load('Scene');
const sceneDb = path.join(DATA, 'scenes');
const storedScenes = new Map((await scan(sceneDb)).filter(([k]) => !k.includes('.')).map(([, v]) => [v._id, v]));
const sceneChanges = [];
await withDb(sceneDb, async (db) => {
  for (const s of liveScenes) {
    const b = storedScenes.get(s._id);
    if (!b) continue;                                    // "void" stays deleted on purpose
    const diff = [];
    for (const [k, v] of Object.entries(s)) {
      if (k === '_stats' || EMBED.scene.includes(k)) continue;
      if (JSON.stringify(v) !== JSON.stringify(b[k])) diff.push(k);
    }
    for (const name of EMBED.scene) {
      const liveList = s[name] ?? [];
      const oldKeys = [];
      for await (const [k] of db.iterator({ gte: Buffer.from(`!scenes.${name}!${s._id}.`), lt: Buffer.from(`!scenes.${name}!${s._id}/`) })) oldKeys.push(k.toString('utf8'));
      const old = new Map([]);
      for (const k of oldKeys) { const v = JSON.parse((await db.get(k)).toString('utf8')); old.set(v._id, JSON.stringify(v)); }
      for (const d of liveList) {
        const key = `!scenes.${name}!${s._id}.${d._id}`;
        if (old.get(d._id) === JSON.stringify(d)) continue;
        await put(db, key, d);
        diff.push(`${name}[${d._id}]`);
      }
      for (const [id] of old) if (!liveList.some(d => d._id === id)) { await db.del(`!scenes.${name}!${s._id}.${id}`); diff.push(`-${name}[${id}]`); }
    }
    const base = { ...s };
    for (const name of EMBED.scene) delete base[name];
    delete base._stats;
    await put(db, `!scenes!${s._id}`, base);
    if (diff.length) sceneChanges.push({ name: s.name, id: s._id, diffs: diff.length });
  }
});
log.push(`scenes updated: ${JSON.stringify(sceneChanges)}`);

// ---------------------------------------------------------------- settings
const liveSettings = load('Setting');
const buildSettings = new Map((await scan(path.join(DATA, 'settings'))).filter(([k]) => !k.includes('.')).map(([, v]) => [v._id, v]));
const byKey = new Map([...buildSettings.values()].map(s => [s.key, s]));
const parseVal = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
const S = (key) => liveSettings.find(s => s.key === key);

await withDb(path.join(DATA, 'settings'), async (db) => {
  // module configuration: live list is the user's reality; required modules of the release stay on
  const liveMc = parseVal(S('core.moduleConfiguration').value);
  const buildMc = parseVal(byKey.get('core.moduleConfiguration').value);
  const required = ['goldwater-assets', 'token-variants', 'fxmaster', 'lib-wrapper', 'ru-ru', 'dice-so-nice', 'token-animation-tools'];
  const merged = { ...buildMc, ...liveMc };
  // modules that only exist in the old build list and are not required stay as they were
  for (const id of required) merged[id] = true;
  for (const id of ['babele', 'dice-calculator', 'disciplines-vtm-v20']) if (buildMc[id] !== undefined && liveMc[id] === undefined) merged[id] = buildMc[id];
  const mcDoc = byKey.get('core.moduleConfiguration');
  await put(db, `!settings!${mcDoc._id}`, { ...mcDoc, value: JSON.stringify(merged) });

  // Token Variant Art: live search paths, minus machine-specific and unshipped folders
  const liveTva = parseVal(S('token-variants.settings').value);
  const buildTva = parseVal(byKey.get('token-variants.settings').value);
  const paths = liveTva.searchPaths.filter(p => !/^[A-Za-z]:\\/.test(p.text) && !/caeora/.test(p.text));
  const tvaMerged = { ...buildTva, ...liveTva, searchPaths: paths };
  delete tvaMerged.debug;
  await put(db, `!settings!${byKey.get('token-variants.settings')._id}`, { ...byKey.get('token-variants.settings'), value: JSON.stringify(tvaMerged) });
  log.push(`TVA searchPaths: ${JSON.stringify(paths.map(p => p.text))}`);

  for (const key of ['token-variants.debug', 'monks-enhanced-journal.loot-name', 'monks-enhanced-journal.rolling-module']) {
    const live = S(key);
    if (!live) continue;
    const existing = byKey.get(key);
    const doc = existing ? { ...existing, value: live.value } : { ...live };
    delete doc._stats;
    await put(db, `!settings!${doc._id}`, doc);
  }
});

fs.writeFileSync(path.resolve(ROOT, '..', 'audit/sync34.log'), log.join('\n') + '\n');
console.log(log.join('\n'));
