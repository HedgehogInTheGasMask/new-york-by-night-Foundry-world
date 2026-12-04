// Dump Пенислав from a world build: core fields, attributes, abilities, merits and items.
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const dir = path.resolve(process.argv[2] || 'build/world-v37/data/actors');
const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
await db.open();
let actor = null;
const items = [];
for await (const [k, v] of db.iterator()) {
  const key = k.toString('utf8');
  const text = v.toString('utf8');
  if (!text || text === 'null') continue;
  let doc; try { doc = JSON.parse(text); } catch { continue; }
  if (key === '!actors!e6UZB7JBne9fncoQ') actor = doc;
  if (key.startsWith('!actors.items!e6UZB7JBne9fncoQ.')) items.push(doc);
}
await db.close();
const s = actor?.system ?? {};
const out = {
  id: actor?._id,
  name: actor?.name,
  img: actor?.img,
  folder: actor?.folder,
  nature: s.nature, demeanor: s.demeanor, concept: s.concept,
  clan: s.clan, generation: s.generation, sect: s.sect,
  attributes: s.attributes,
  abilities: s.abilities,
  advantages: s.advantages,
  virtues: s.virtues,
  willpower: s.willpower,
  bloodpool: s.bloodpool,
  health: s.health,
  backgroundLen: String(s.background ?? '').length,
  appearanceLen: String(s.appearance ?? '').length,
  notesLen: String(s.notes ?? '').length,
  items: items.map((i) => ({ id: i._id, name: i.name, type: i.system?.type || i.type, level: i.system?.level, value: i.system?.value, descriptionLen: String(i.system?.description ?? '').length })),
};
console.log(JSON.stringify(out, null, 2));
