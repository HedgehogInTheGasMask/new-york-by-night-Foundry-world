import { ClassicLevel } from 'classic-level';
async function read(dir) {
  const top = new Map(); const items = new Map();
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8'); const t = v.toString('utf8');
    if (!t || t === 'null') continue;
    let d; try { d = JSON.parse(t); } catch { continue; }
    let m = key.match(/^!actors!([^.]+)$/);
    if (m) { top.set(m[1], d); continue; }
    m = key.match(/^!actors\.items!([^.]+)\.(.+)$/);
    if (m) { if (!items.has(m[1])) items.set(m[1], new Map()); items.get(m[1]).set(m[2], d); }
  }
  await db.close();
  return { top, items };
}
const db = await read(process.argv[2]);
const nonEmpty = (v) => (typeof v === 'string' ? v.trim().length > 0 : v != null && JSON.stringify(v) !== '{}' && JSON.stringify(v) !== '[]');
const m = { actors: db.top.size, itemDocs: 0, descNonEmpty: 0, detailsNonEmpty: 0, notesNonEmpty: 0, backgroundNonEmpty: 0, customNonEmpty: 0, merits: 0, flaws: 0, disciplines: 0, discLevels: 0 };
const perActor = [];
for (const [id, a] of db.top) {
  const s = a.system || {};
  if (nonEmpty(s.notes)) m.notesNonEmpty++;
  if (nonEmpty(s.background)) m.backgroundNonEmpty++;
  if (nonEmpty(s.custom)) m.customNonEmpty++;
  let disc = 0, mer = 0, fla = 0, desc = 0;
  for (const it of (db.items.get(id) || new Map()).values()) {
    m.itemDocs++;
    const t = it.system?.type || it.type;
    if (nonEmpty(it.system?.description)) { m.descNonEmpty++; desc++; }
    if (nonEmpty(it.system?.details)) m.detailsNonEmpty++;
    if (t === 'wod.types.merit') { m.merits++; mer++; }
    if (t === 'wod.types.flaw') { m.flaws++; fla++; }
    if (t === 'wod.types.discipline') { m.disciplines++; disc++; if (Number(it.system?.value) > 0) m.discLevels++; }
  }
  perActor.push({ name: a.name, id, disc, mer, fla, desc });
}
console.log(JSON.stringify(m, null, 2));
console.log('actors with 0 disciplines:', perActor.filter(a => a.disc === 0).length);
console.log('actors with 0 merits+flaws:', perActor.filter(a => a.mer + a.fla === 0).length);
console.log('actors with all blank (no disc, no merits/flaws, no descriptions):', perActor.filter(a => a.disc === 0 && a.mer + a.fla === 0 && a.desc === 0).length);
