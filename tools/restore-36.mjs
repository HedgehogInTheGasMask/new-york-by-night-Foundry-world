// Restore 3.6.0 NPC data: take the intact local world (source) and fill the
// disciplines / notes content of the 3.5.0 build (target) without replacing
// whole actor documents and without touching attributes, clans or items that
// already have content.
//
//  node tools/restore-36.mjs <srcWorldDir> <tgtWorldDir> [--apply]
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const [srcDir, tgtDir, mode] = process.argv.slice(2);
const APPLY = mode === '--apply';
if (!srcDir || !tgtDir) throw new Error('usage: restore-36.mjs <src> <tgt> [--apply]');

async function readDb(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const actors = new Map();
  const items = new Map();
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8');
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    let doc;
    try { doc = JSON.parse(text); } catch { continue; }
    let m = key.match(/^!actors!([^.]+)$/);
    if (m) { actors.set(m[1], { key, doc }); continue; }
    m = key.match(/^!actors\.items!([^.]+)\.(.+)$/);
    if (m) {
      if (!items.has(m[1])) items.set(m[1], new Map());
      items.get(m[1]).set(m[2], { key, doc });
    }
  }
  await db.close();
  return { actors, items };
}

const src = await readDb(path.join(srcDir, 'actors'));
const tgt = await readDb(path.join(tgtDir, 'actors'));

const norm = (s) => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"'`]/g, '').replace(/\s+/g, ' ').trim();
const filled = (v) => (typeof v === 'string' ? v.trim().length > 0 : v != null && typeof v === 'object' && JSON.stringify(v) !== '{}' && JSON.stringify(v) !== '[]');

// disciplines and notes live in actor items: disciplines as Power items, and the
// Notes tab reads the Feature items (merits, flaws, backgrounds) plus the text fields.
const NOTES_TYPES = new Set(['wod.types.merit', 'wod.types.flaw', 'wod.types.background',
  'wod.types.bloodbound', 'wod.types.othertraits']);
const DISC_TYPES = new Set(['wod.types.discipline', 'wod.types.disciplinepower',
  'wod.types.disciplinepath', 'wod.types.disciplinepathpower', 'wod.types.ritual']);

const itemType = (doc) => doc?.system?.type ?? doc?.type ?? '';

const report = {
  apply: APPLY,
  srcActors: src.actors.size,
  tgtActors: tgt.actors.size,
  matched: 0,
  unmatchedTarget: [],
  unmatchedSource: [],
  actorsTouched: 0,
  itemsAdded: 0,
  itemsFilledText: 0,
  actorFieldsFilled: 0,
  addedByType: {},
  filledByType: {},
  actors: [],
};

const srcByName = new Map();
for (const [id, a] of src.actors) {
  const key = norm(a.doc.name);
  if (!srcByName.has(key)) srcByName.set(key, []);
  srcByName.get(key).push(id);
}

for (const [tid, t] of tgt.actors) {
  // match by _id, then by normalised name only when unambiguous
  let sid = src.actors.has(tid) ? tid : null;
  if (!sid) {
    const cand = srcByName.get(norm(t.doc.name)) ?? [];
    if (cand.length === 1) sid = cand[0];
  }
  if (!sid) { report.unmatchedTarget.push({ id: tid, name: t.doc.name }); continue; }
  report.matched++;

  const srcItems = src.items.get(sid) ?? new Map();
  const tgtItems = tgt.items.get(tid) ?? new Map();
  const tgtByNameType = new Map();
  for (const [iid, it] of tgtItems) tgtByNameType.set(`${norm(it.doc.name)}|${itemType(it.doc)}`, iid);

  const changes = { name: t.doc.name, id: tid, added: [], filled: [], actorFields: [] };

  // 1. add items the target lost (by _id, then by name+type to avoid duplicates)
  for (const [iid, it] of srcItems) {
    if (tgtItems.has(iid)) continue;
    const sig = `${norm(it.doc.name)}|${itemType(it.doc)}`;
    if (tgtByNameType.has(sig)) continue;
    const type = itemType(it.doc);
    changes.added.push({ id: iid, name: it.doc.name, type });
    report.itemsAdded++;
    report.addedByType[type] = (report.addedByType[type] || 0) + 1;
    if (APPLY) {
      tgtItems.set(iid, it);
      tgtByNameType.set(sig, iid);
    }
  }

  // 2. fill blank text inside existing items (description/details/summary)
  for (const [iid, it] of srcItems) {
    const tw = tgtItems.get(iid);
    if (!tw) continue;
    for (const field of ['description', 'details', 'summary', 'notes']) {
      const sv = it.doc.system?.[field];
      const tv = tw.doc.system?.[field];
      if (filled(sv) && !filled(tv)) {
        const type = itemType(it.doc);
        changes.filled.push({ id: iid, name: it.doc.name, field, type });
        report.itemsFilledText++;
        report.filledByType[type] = (report.filledByType[type] || 0) + 1;
        if (APPLY) tw.doc.system = { ...tw.doc.system, [field]: sv };
      }
    }
  }

  // 3. fill blank actor text fields (notes, background biography, custom)
  for (const field of ['notes', 'background', 'custom', 'appearance', 'roleplaytip', 'history']) {
    const sv = src.actors.get(sid).doc.system?.[field];
    const tv = t.doc.system?.[field];
    if (filled(sv) && !filled(tv)) {
      changes.actorFields.push(field);
      report.actorFieldsFilled++;
      if (APPLY) t.doc.system = { ...t.doc.system, [field]: sv };
    }
  }

  if (changes.added.length || changes.filled.length || changes.actorFields.length) {
    report.actorsTouched++;
    report.actors.push(changes);
  }
}

for (const [id, a] of src.actors) if (!tgt.actors.has(id)) {
  const cand = [...tgt.actors.values()].some((x) => norm(x.doc.name) === norm(a.doc.name));
  if (!cand) report.unmatchedSource.push({ id, name: a.doc.name, folder: a.doc.folder ?? null });
}

fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync(`audit/restore-36${APPLY ? '-applied' : '-dryrun'}.json`, JSON.stringify(report, null, 2));
const { actors, ...summary } = report;
console.log(JSON.stringify({ ...summary, sample: actors.slice(0, 10) }, null, 2));
