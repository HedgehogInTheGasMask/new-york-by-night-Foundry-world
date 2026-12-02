// Build 3.7.0: published 3.6.0 base + every actor carries its embedded items again.
// The uploaded 3.6.0 actor documents had no items array (only separate !actors.items! keys),
// while the intact local world keeps both representations. Restore the arrays in place,
// change nothing else in the documents.
//  node tools/build-37.mjs [--apply]
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const APPLY = process.argv.includes('--apply');
const SRC = path.resolve('build/world-v36');
const OUT = path.resolve('build/world-v37');
const VERSION = '3.7.0';

if (APPLY) {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(SRC, OUT, { recursive: true });
  for (const f of ['LOCK']) fs.rmSync(path.join(OUT, 'data', f), { force: true });
}
const dbDir = path.join(APPLY ? OUT : SRC, 'data/actors');

const db = new ClassicLevel(dbDir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
await db.open();
const actors = new Map();
const items = new Map();
for await (const [k, v] of db.iterator()) {
  const key = k.toString('utf8');
  const text = v.toString('utf8');
  if (!text || text === 'null') continue;
  let doc; try { doc = JSON.parse(text); } catch { continue; }
  let m = key.match(/^!actors!([^.]+)$/);
  if (m) { actors.set(m[1], { key, doc }); continue; }
  m = key.match(/^!actors\.items!([^.]+)\.(.+)$/);
  if (m) { if (!items.has(m[1])) items.set(m[1], []); items.get(m[1]).push(doc); }
}

const report = { apply: APPLY, version: VERSION, actors: actors.size, items: 0, actorsWithItems: 0, restoredArrays: 0, alreadyHadArray: 0, emptyAfter: [] };
let batch = [];
for (const [id, { key, doc }] of actors) {
  const list = (items.get(id) ?? []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a._id).localeCompare(String(b._id)));
  report.items += list.length;
  if (list.length) report.actorsWithItems++;
  if (Array.isArray(doc.items) && doc.items.length === list.length) { report.alreadyHadArray++; continue; }
  if (Array.isArray(doc.items) && doc.items.length) { /* keep existing array if it is the same set */ }
  doc.items = list;
  if (!list.length) report.emptyAfter.push({ id, name: doc.name });
  report.restoredArrays++;
  batch.push({ type: 'put', key, value: JSON.stringify(doc) });
  if (APPLY && batch.length >= 50) { await db.batch(batch); batch = []; }
}
if (APPLY && batch.length) { await db.batch(batch); batch = []; }
await db.close();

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
fs.writeFileSync(path.resolve(`audit/build-37${APPLY ? '-applied' : '-dryrun'}.json`), JSON.stringify(report, null, 2));
const { emptyAfter, ...summary } = report;
console.log(JSON.stringify({ ...summary, emptyActors: emptyAfter.length, emptySample: emptyAfter.slice(0, 5) }, null, 2));
