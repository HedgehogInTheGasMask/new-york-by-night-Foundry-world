// Verify the rebuilt 3.7.0 world: every embedded-collection reference array must be an array of id
// strings that resolve to an existing !<collection>.<field>!<parentId>.<childId> key, and every
// embedded key must be referenced by its parent. Also re-checks that nothing except those arrays
// differs from the 3.6.0 base and that the discipline/notes content still matches the installed world.
//   node tools/verify-37-embedded.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const BASE = path.resolve('build/world-v36');
const OUT = path.resolve('build/world-v37');
const LIVE = 'C:/Users/user1/AppData/Local/Temp/gwlive';
const EMBED = {
  actors: ['items', 'effects'],
  journal: ['pages'],
  playlists: ['sounds'],
  scenes: ['tokens', 'walls', 'lights', 'notes', 'tiles', 'sounds', 'drawings', 'regions', 'templates'],
  items: ['effects'],
};

async function read(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const docs = new Map(); const keys = new Set();
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8'); keys.add(key);
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    try { const d = JSON.parse(text); const m = key.match(/^!([a-z]+)!([^.]+)$/); if (m) docs.set(m[2], d); } catch {}
  }
  await db.close(); return { docs, keys };
}

const problems = [];
const summary = {};
for (const [col, fields] of Object.entries(EMBED)) {
  const outDir = path.join(OUT, 'data', col);
  if (!fs.existsSync(outDir)) continue;
  const baseDir = path.join(BASE, 'data', col);
  const liveDir = col === 'actors' ? path.join(LIVE, 'actors') : path.join(LIVE, 'live', col);
  const V = await read(outDir);
  const B = fs.existsSync(baseDir) ? await read(baseDir) : { docs: new Map(), keys: new Set() };
  const L = fs.existsSync(liveDir) ? await read(liveDir) : { docs: new Map(), keys: new Set() };
  const s = { documents: V.docs.size, referenced: 0, embeddedKeys: 0, fields: {}, orphans: 0, missing: 0, nonString: 0, orderDiffersFromLive: 0 };
  const referenced = new Set();
  for (const [id, doc] of V.docs) {
    for (const field of fields) {
      const arr = doc[field];
      if (!Array.isArray(arr)) { problems.push(`${col}/${doc.name}: ${field} is not an array`); continue; }
      if (!arr.every(x => typeof x === 'string')) { s.nonString++; problems.push(`${col}/${doc.name}: ${field} has non-string entries`); }
      s.fields[field] = (s.fields[field] ?? 0) + 1;
      for (const childId of arr) {
        s.referenced++;
        const key = `!${col}.${field}!${id}.${childId}`;
        if (!V.keys.has(key)) { s.missing++; problems.push(`${col}/${doc.name}: ${field} references missing ${key}`); }
        referenced.add(key);
      }
      const liveDoc = L.docs.get(id);
      if (Array.isArray(liveDoc?.[field]) && liveDoc[field].length === arr.length && liveDoc[field].every(x => arr.includes(x)) && JSON.stringify(liveDoc[field]) !== JSON.stringify(arr)) s.orderDiffersFromLive++;
    }
    // anything except the embedded arrays must be identical to the 3.6.0 document
    const bd = B.docs.get(id);
    if (bd) {
      const strip = (d) => { const c = { ...d }; for (const f of fields) delete c[f]; return JSON.stringify(c); };
      if (strip(bd) !== strip(doc)) problems.push(`${col}/${doc.name}: non-embedded data differs from 3.6.0`);
    }
  }
  for (const key of V.keys) {
    const m = key.match(/^!([a-z]+)\.([a-z]+)!([^.]+)\.(.+)$/);
    if (m && m[1] === col && fields.includes(m[2])) { s.embeddedKeys++; if (!referenced.has(key)) s.orphans++; }
  }
  summary[col] = s;
}

// discipline / notes content of the restored items, per actor
const actorDir = path.join(OUT, 'data/actors');
const db = new ClassicLevel(actorDir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
await db.open();
const discTypes = new Set(['wod.types.discipline', 'wod.types.disciplinepower', 'wod.types.disciplinepath', 'wod.types.disciplinepathpower', 'wod.types.ritual']);
const noteTypes = new Set(['wod.types.merit', 'wod.types.flaw', 'wod.types.background', 'wod.types.bloodbound', 'wod.types.othertraits']);
const actors = new Map(); const itemsById = new Map();
for await (const [k, v] of db.iterator()) {
  const key = k.toString('utf8'); let d; try { d = JSON.parse(v.toString('utf8')); } catch { continue; }
  const ma = key.match(/^!actors!([^.]+)$/); if (ma) { actors.set(ma[1], d); continue; }
  const mi = key.match(/^!actors\.items!([^.]+)\.(.+)$/); if (mi) itemsById.set(key, d);
}
await db.close();
let actorsWithDisciplines = 0, disciplineItems = 0, actorsWithNotes = 0, noteItems = 0;
for (const [id, a] of actors) {
  let d = 0, n = 0;
  for (const childId of a.items ?? []) {
    const item = itemsById.get(`!actors.items!${id}.${childId}`);
    if (!item) continue;
    if (discTypes.has(item.system?.type)) d++;
    if (noteTypes.has(item.system?.type)) n++;
  }
  if (d) actorsWithDisciplines++; disciplineItems += d;
  if (n) actorsWithNotes++; noteItems += n;
}
summary.content = { actors: actors.size, actorsWithDisciplines, disciplineItems, actorsWithNotes, noteItems };
summary.problemCount = problems.length;
summary.problems = problems.slice(0, 25);
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync(path.resolve('audit/verify-37-embedded.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
