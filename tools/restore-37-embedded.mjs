// Build 3.7.0 (fixed): published 3.6.0 base with the real embedded-collection reference arrays back.
//
// Foundry 12 stores a parent document's embedded children in separate LevelDB keys
// (!actors.items!<actorId>.<itemId>) and keeps only an ARRAY OF ID STRINGS in the parent document
// (doc.items = ["id1", "id2", ...]).  EmbeddedCollectionField.expandEmbedded() maps every element of
// that array through LevelDatabase.formatKey() and loads the child by that key, so an array of full
// documents (or a missing array) produces an empty collection: no disciplines, no notes, no scene
// walls, no journal pages.
//
// The 3.4.0 slimming pass deleted those arrays from actors, journal, playlists and scenes as
// "duplicates".  This script puts them back:
//   * for documents that still exist in the installed local world, the original order is reused;
//   * for documents that only exist in the release (new NPCs), the order is rebuilt from the `sort`
//     field of the embedded children.
// Nothing else in any document is changed.
//
//   node tools/restore-37-embedded.mjs [--apply]
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const APPLY = process.argv.includes('--apply');
const SRC = path.resolve('build/world-v36');
const OUT = path.resolve('build/world-v37');
const LIVE_ROOT = 'C:/Users/user1/AppData/Local/FoundryVTT/Data/worlds/goldwater-cuckold/data';
const LIVE_ACTORS = 'C:/Users/user1/AppData/Local/Temp/gwlive/actors';
const LIVE_OTHER = 'C:/Users/user1/AppData/Local/Temp/gwlive/live';
const VERSION = '3.7.0';

const EMBED = {
  actors: ['items', 'effects'],
  journal: ['pages'],
  playlists: ['sounds'],
  scenes: ['tokens', 'walls', 'lights', 'notes', 'tiles', 'sounds', 'drawings', 'regions', 'templates'],
  items: ['effects'],
};

async function readCollection(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const docs = new Map();       // parent id -> { key, doc }
  const children = new Map();   // `${collection}.${parentId}.${field}` -> Map(childId -> childDoc)
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8');
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    let doc; try { doc = JSON.parse(text); } catch { continue; }
    let m = key.match(/^!([a-z]+)!([^.]+)$/);
    if (m) { docs.set(m[2], { key, doc }); continue; }
    m = key.match(/^!([a-z]+)\.([a-z]+)!([^.]+)\.(.+)$/);
    if (m) {
      const kk = `${m[1]}.${m[3]}.${m[2]}`;
      if (!children.has(kk)) children.set(kk, new Map());
      children.get(kk).set(m[4], doc);
    }
  }
  return { db, docs, children };
}

if (APPLY) {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(SRC, OUT, { recursive: true });
  fs.rmSync(path.join(OUT, 'data', 'LOCK'), { force: true });
}

const report = { apply: APPLY, version: VERSION, collections: {} };

for (const [col, fields] of Object.entries(EMBED)) {
  const outDir = path.join(APPLY ? OUT : SRC, 'data', col);
  if (!fs.existsSync(outDir)) continue;
  const liveDir = col === 'actors' ? LIVE_ACTORS : path.join(LIVE_OTHER, col);
  const live = fs.existsSync(liveDir) ? await readCollection(liveDir) : { docs: new Map(), children: new Map() };
  const { db, docs, children } = await readCollection(outDir);

  const stats = { documents: docs.size, liveMatched: 0, rebuilt: 0, fields: {}, totalIds: 0, unresolved: [], liveSetMismatch: [] };
  const batch = [];

  for (const [id, { key, doc }] of docs) {
    let touched = false;
    for (const field of fields) {
      const kids = children.get(`${col}.${id}.${field}`) ?? new Map();
      const liveDoc = live.docs.get(id)?.doc;
      const liveArr = Array.isArray(liveDoc?.[field]) && liveDoc[field].every(x => typeof x === 'string') && liveDoc[field].length
        ? liveDoc[field]
        : null;
      const kidIds = [...kids.keys()];
      let ids;
      let source;
      if (liveArr && liveArr.length === kidIds.length && liveArr.every(x => kids.has(x))) {
        ids = liveArr.slice();
        source = 'live-order';
        stats.liveMatched++;
      } else {
        ids = kidIds
          .slice()
          .sort((a, b) => (kids.get(a).sort ?? 0) - (kids.get(b).sort ?? 0) || String(a).localeCompare(String(b)));
        source = 'sort-order';
        stats.rebuilt++;
        if (liveArr) stats.liveSetMismatch.push({ id, name: doc.name, field, live: liveArr.length, keys: kidIds.length });
      }
      stats.fields[field] = (stats.fields[field] ?? 0) + 1;
      stats.totalIds += ids.length;
      for (const childId of ids) if (!kids.has(childId)) stats.unresolved.push({ id, name: doc.name, field, childId });
      if (JSON.stringify(doc[field]) !== JSON.stringify(ids)) { doc[field] = ids; touched = true; }
    }
    if (touched) {
      batch.push({ type: 'put', key, value: JSON.stringify(doc) });
      if (APPLY && batch.length >= 25) { await db.batch(batch.splice(0)); }
    }
  }
  if (APPLY && batch.length) await db.batch(batch.splice(0));
  await db.close();
  await live.db?.close?.();
  stats.byField = stats.fields; delete stats.fields;
  report.collections[col] = stats;
}

if (APPLY) {
  const wj = path.join(OUT, 'world.json');
  const desc = JSON.parse(fs.readFileSync(wj, 'utf8'));
  desc.version = VERSION;
  desc.compatibility = { ...(desc.compatibility || {}), minimum: '12', verified: '12.331' };
  delete desc.lastPlayed; delete desc.playtime;
  fs.writeFileSync(wj, JSON.stringify(desc, null, 2) + '\n');
  report.worldJson = { version: desc.version, id: desc.id };
}

fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync(path.resolve(`audit/restore-37-embedded${APPLY ? '' : '-dryrun'}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
