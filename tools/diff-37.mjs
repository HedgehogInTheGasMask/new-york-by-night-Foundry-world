// Field-level diff between two actor databases (same ids only).
//  node tools/diff-37.mjs <aActorsDb> <bActorsDb>
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

async function readDb(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const actors = new Map(), items = new Map();
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8');
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    let doc; try { doc = JSON.parse(text); } catch { continue; }
    let m = key.match(/^!actors!([^.]+)$/);
    if (m) { actors.set(m[1], doc); continue; }
    m = key.match(/^!actors\.items!([^.]+)\.(.+)$/);
    if (m) { if (!items.has(m[1])) items.set(m[1], new Map()); items.get(m[1]).set(m[2], doc); }
  }
  await db.close();
  return { actors, items };
}

function flat(obj, prefix = '', out = new Map()) {
  if (obj === null || typeof obj !== 'object') { out.set(prefix, obj); return out; }
  if (Array.isArray(obj)) { out.set(prefix + '.length', obj.length); obj.forEach((v, i) => flat(v, `${prefix}[${i}]`, out)); return out; }
  for (const [k, v] of Object.entries(obj)) flat(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
function diffDocs(a, b) {
  const fa = flat(a), fb = flat(b);
  const changes = [];
  for (const [k, v] of fa) {
    if (!fb.has(k)) changes.push({ path: k, a: v, b: undefined, kind: 'removed' });
    else if (JSON.stringify(fb.get(k)) !== JSON.stringify(v)) changes.push({ path: k, a: v, b: fb.get(k), kind: 'changed' });
  }
  for (const [k, v] of fb) if (!fa.has(k)) changes.push({ path: k, a: undefined, b: v, kind: 'added' });
  return changes;
}

const [aDir, bDir] = process.argv.slice(2);
const A = await readDb(aDir), B = await readDb(bDir);

const actorDiffs = [];
for (const [id, a] of A.actors) {
  const b = B.actors.get(id);
  if (!b) continue;
  const d = diffDocs(a, b);
  if (d.length) actorDiffs.push({ id, name: a.name, changes: d });
}
const itemDiffs = [];
let sharedItems = 0;
for (const [aid, map] of A.items) {
  const other = B.items.get(aid);
  if (!other) continue;
  for (const [iid, it] of map) {
    const jt = other.get(iid);
    if (!jt) continue;
    sharedItems++;
    const d = diffDocs(it, jt);
    if (d.length) itemDiffs.push({ actor: aid, item: iid, name: it.name, type: it?.system?.type ?? it.type, changes: d });
  }
}
const pathHist = (list) => {
  const h = {};
  for (const x of list) for (const c of x.changes) { const p = c.path.replace(/\[\d+\]/g, '[]'); h[p] = (h[p] || 0) + 1; }
  return Object.fromEntries(Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 25));
};
const out = {
  a: { actors: A.actors.size, items: [...A.items.values()].reduce((n, m) => n + m.size, 0) },
  b: { actors: B.actors.size, items: [...B.items.values()].reduce((n, m) => n + m.size, 0) },
  actorDocsDiffering: actorDiffs.length,
  itemDocsShared: sharedItems,
  itemDocsDiffering: itemDiffs.length,
  actorPathHistogram: pathHist(actorDiffs),
  itemPathHistogram: pathHist(itemDiffs),
  actorSample: actorDiffs.slice(0, 3).map((x) => ({ name: x.name, id: x.id, changes: x.changes.slice(0, 12) })),
  itemSample: itemDiffs.slice(0, 3).map((x) => ({ name: x.name, type: x.type, changes: x.changes.slice(0, 8) })),
};
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/diff-37.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
