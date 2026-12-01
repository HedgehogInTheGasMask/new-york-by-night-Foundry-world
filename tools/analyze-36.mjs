// Compare two Foundry world actor databases (source = intact local world,
// target = 3.5.0 build) to locate the disciplines and notes data.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

async function readDb(dir) {
  const top = new Map();
  const embedded = new Map(); // bucket -> Map(parentId -> Map(childId -> doc))
  let raw = 0;
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8');
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    let doc;
    try { doc = JSON.parse(text); } catch { continue; }
    raw++;
    let m = key.match(/^!([a-z]+)!([^.]+)$/);
    if (m) { top.set(m[2], doc); continue; }
    m = key.match(/^!([a-z]+)\.([a-z-]+)!([^.]+)\.(.+)$/);
    if (m) {
      const bucket = `${m[1]}.${m[2]}`;
      if (!embedded.has(bucket)) embedded.set(bucket, new Map());
      const byParent = embedded.get(bucket);
      if (!byParent.has(m[3])) byParent.set(m[3], new Map());
      byParent.get(m[3]).set(m[4], doc);
    }
  }
  await db.close();
  return { top, embedded, raw };
}

const [srcDir, tgtDir] = process.argv.slice(2);
const src = await readDb(srcDir);
const tgt = await readDb(tgtDir);

const hist = (map) => {
  const h = {};
  for (const a of map.values()) h[a.type] = (h[a.type] || 0) + 1;
  return h;
};

const out = {
  srcActors: src.top.size,
  tgtActors: tgt.top.size,
  srcTypes: hist(src.top),
  tgtTypes: hist(tgt.top),
  srcBuckets: Object.fromEntries([...src.embedded].map(([b, m]) => [b, [...m.values()].reduce((n, x) => n + x.size, 0)])),
  tgtBuckets: Object.fromEntries([...tgt.embedded].map(([b, m]) => [b, [...m.values()].reduce((n, x) => n + x.size, 0)])),
};

// item type histogram per db (actors.items bucket)
const itemTypes = (db) => {
  const h = {};
  const byParent = db.embedded.get('actors.items') || new Map();
  for (const items of byParent.values()) {
    for (const it of items.values()) {
      const key = `${it.type}${it.system?.type ? '/' + it.system.type : ''}`;
      h[key] = (h[key] || 0) + 1;
    }
  }
  return h;
};
out.srcItemTypes = itemTypes(src);
out.tgtItemTypes = itemTypes(tgt);

// system key shape for the first few actors, sorted, to see where notes live
const sysKeys = (db, n = 3) => {
  const res = [];
  let i = 0;
  for (const a of db.top.values()) {
    const s = a.system || {};
    res.push({
      name: a.name,
      type: a.type,
      topKeys: Object.keys(a).sort(),
      systemKeys: Object.keys(s).sort(),
      notesLike: Object.fromEntries(Object.entries(s).filter(([k]) => /note|bio|merit|flaw|disciplin|background|virtue|fact|hist|pers/i.test(k)).map(([k, v]) => [k, JSON.stringify(v).slice(0, 300)])),
    });
    if (++i >= n) break;
  }
  return res;
};
out.srcSample = sysKeys(src, 2);
out.tgtSample = sysKeys(tgt, 2);

// per-actor item id diff (by _id) using intersection of actor ids
let matched = 0, onlySrc = 0, onlyTgt = 0;
const perActor = [];
const srcItems = src.embedded.get('actors.items') || new Map();
const tgtItems = tgt.embedded.get('actors.items') || new Map();
for (const [id, actor] of src.top) {
  if (!tgt.top.has(id)) { onlySrc++; continue; }
  matched++;
  const s = srcItems.get(id) || new Map();
  const t = tgtItems.get(id) || new Map();
  let add = 0, keep = 0;
  const typesMissing = {};
  for (const [iid, it] of s) {
    if (t.has(iid)) keep++;
    else { add++; typesMissing[it.type] = (typesMissing[it.type] || 0) + 1; }
  }
  let extra = 0;
  for (const iid of t.keys()) if (!s.has(iid)) extra++;
  if (add || extra) perActor.push({ name: actor.name, id, srcItems: s.size, tgtItems: t.size, missingInTarget: add, extraInTarget: extra, typesMissing });
}
out.actorMatch = { matched, onlyInSource: onlySrc, onlyInTarget: tgt.top.size - matched };
out.actorsWithItemDiff = perActor.length;
out.perActorSample = perActor.slice(0, 15);

const OUTDIR = 'audit'; fs.mkdirSync(OUTDIR, { recursive: true });
fs.writeFileSync(path.resolve(OUTDIR, 'analyze-36.json'), JSON.stringify({ ...out, perActor }, null, 2));
console.log(JSON.stringify(out, null, 2));
