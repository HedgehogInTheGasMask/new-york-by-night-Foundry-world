// Measure how much character content (disciplines + Notes tab) a world actor DB carries.
//  node tools/analyze-37.mjs <label>=<actorsDbDir> [...]
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const DISC = new Set(['wod.types.discipline', 'wod.types.disciplinepower', 'wod.types.disciplinepath',
  'wod.types.disciplinepathpower', 'wod.types.ritual']);
const NOTES = new Set(['wod.types.merit', 'wod.types.flaw', 'wod.types.background',
  'wod.types.bloodbound', 'wod.types.othertraits']);
const isFilled = (v) => (typeof v === 'string' ? v.replace(/<[^>]*>/g, '').trim().length > 0
  : v != null && typeof v === 'object' && ['{}', '[]'].includes(JSON.stringify(v)) === false);

async function readDb(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const actors = new Map();
  const items = new Map(); // parentId -> Map(itemId -> doc)
  let keys = 0, itemsTotal = 0;
  for await (const [k, v] of db.iterator()) {
    keys++;
    const key = k.toString('utf8');
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    let doc; try { doc = JSON.parse(text); } catch { continue; }
    let m = key.match(/^!actors!([^.]+)$/);
    if (m) { actors.set(m[1], doc); continue; }
    m = key.match(/^!actors\.items!([^.]+)\.(.+)$/);
    if (m) {
      if (!items.has(m[1])) items.set(m[1], new Map());
      items.get(m[1]).set(m[2], doc);
      itemsTotal++;
    }
  }
  await db.close();
  return { actors, items, keys, itemsTotal };
}

function metrics(db) {
  const types = {};
  const itemTypes = {};
  let withDisc = 0, withNotesItems = 0, withNotesText = 0, discItems = 0, noteItems = 0, actorsWithItems = 0;
  const perActor = {};
  for (const [id, a] of db.actors) {
    types[a.type] = (types[a.type] || 0) + 1;
    const its = db.items.get(id) ?? new Map();
    if (its.size) actorsWithItems++;
    let d = 0, n = 0;
    for (const it of its.values()) {
      const t = it?.system?.type ?? it?.type ?? '';
      itemTypes[t] = (itemTypes[t] || 0) + 1;
      if (DISC.has(t)) d++;
      if (NOTES.has(t)) n++;
    }
    const s = a.system || {};
    const textFilled = ['notes', 'background', 'biography', 'description'].filter((f) => isFilled(s[f])).length;
    if (d) withDisc++;
    if (n) withNotesItems++;
    if (textFilled) withNotesText++;
    discItems += d; noteItems += n;
    perActor[id] = { name: a.name, type: a.type, items: its.size, disc: d, notes: n, textFilled };
  }
  return {
    actors: db.actors.size, keys: db.keys, itemsTotal: db.itemsTotal,
    types, itemTypes, withDisc, withNotesItems, withNotesText, discItems, noteItems, actorsWithItems,
    perActor,
  };
}

const args = process.argv.slice(2).map((a) => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)]; });
const data = {};
for (const [label, dir] of args) {
  const db = await readDb(dir);
  const m = metrics(db);
  data[label] = m;
  const { perActor, itemTypes, ...summary } = m;
  console.log(label, JSON.stringify(summary));
}
fs.mkdirSync(path.resolve('audit'), { recursive: true });
fs.writeFileSync(path.resolve('audit/analyze-37.json'), JSON.stringify(data, null, 2));

// pairwise diff on shared actor ids
for (let i = 1; i < args.length; i++) {
  const [la] = args[0], [lb] = args[i];
  const A = data[la].perActor, B = data[lb].perActor;
  const shared = Object.keys(A).filter((id) => B[id]);
  const onlyA = Object.keys(A).filter((id) => !B[id]).length;
  const onlyB = Object.keys(B).filter((id) => !A[id]).length;
  const diff = shared.filter((id) => A[id].disc !== B[id].disc || A[id].notes !== B[id].notes || A[id].items !== B[id].items);
  console.log(`diff ${la} vs ${lb}: shared ${shared.length}, onlyIn${la} ${onlyA}, onlyIn${lb} ${onlyB}, differingActors ${diff.length}`, JSON.stringify(diff.slice(0, 8).map((id) => ({ id, a: A[id], b: B[id] }))));
}
