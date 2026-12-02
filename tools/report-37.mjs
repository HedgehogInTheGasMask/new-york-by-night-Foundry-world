// Per-character restoration report for 3.7.0: audit/restore-3.7.0.{json,csv}
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const WORLD = process.argv[2] || 'build/world-v37';
const SOURCES = {
  localWorld: 'C:/Users/user1/AppData/Local/FoundryVTT/Data/worlds/goldwater-cuckold',
  parityBackup20261127: 'C:/Users/user1/AppData/Local/FoundryVTT/_parity-backups/2026-11-27/world-goldwater-cuckold',
  parityBackup20261128: 'C:/Users/user1/AppData/Local/FoundryVTT/_parity-backups/2026-11-28/world-goldwater-cuckold',
  release330: 'dist/v3.3.0/world.zip',
  release340: 'dist/v3.4.0/world.zip',
  release350: 'dist/v3.5.0/world.zip',
  release360: 'releases/tag/v3.6.0 (world.zip)',
};
const DISC = new Set(['wod.types.discipline', 'wod.types.disciplinepower', 'wod.types.disciplinepath',
  'wod.types.disciplinepathpower', 'wod.types.ritual']);
const NOTES = new Set(['wod.types.merit', 'wod.types.flaw', 'wod.types.background',
  'wod.types.bloodbound', 'wod.types.othertraits']);
const filled = (v) => (typeof v === 'string' ? v.replace(/<[^>]*>/g, '').trim().length > 0
  : v != null && typeof v === 'object' && !['{}', '[]'].includes(JSON.stringify(v)));

async function readDb(dir, prefix) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const rows = [];
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8');
    if (!key.startsWith(prefix)) continue;
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    try { rows.push({ key, doc: JSON.parse(text) }); } catch {}
  }
  await db.close();
  return rows;
}

const users = (await readDb(path.join(WORLD, 'data/users'), '!users!')).map((r) => r.doc);
const usersById = new Map(users.map((u) => [u._id, u]));
const folders = new Map((await readDb(path.join(WORLD, 'data/folders'), '!folders!')).map((r) => [r.doc._id, r.doc.name]));

const db = new ClassicLevel(path.join(WORLD, 'data/actors'), { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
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
  if (m) { if (!items.has(m[1])) items.set(m[1], []); items.get(m[1]).push(doc); }
}
await db.close();

const rows = [];
for (const [id, a] of actors) {
  const its = items.get(id) ?? [];
  const byType = {};
  for (const it of its) { const t = it?.system?.type ?? it.type ?? ''; byType[t] = (byType[t] || 0) + 1; }
  const disc = its.filter((it) => DISC.has(it?.system?.type ?? it.type)).length;
  const notesItems = its.filter((it) => NOTES.has(it?.system?.type ?? it.type)).length;
  const s = a.system || {};
  const textFields = ['notes', 'background', 'biography', 'description'].filter((f) => filled(s[f]));
  const owners = Object.entries(a.ownership || {}).filter(([uid, lvl]) => uid !== 'default' && lvl >= 3);
  const players = owners.map(([uid]) => usersById.get(uid)?.name ?? uid);
  const isPC = owners.some(([uid]) => (usersById.get(uid)?.role ?? 0) < 3);
  const inline = Array.isArray(a.items) ? a.items.length : 0;
  const status = disc && (notesItems || textFields.length) ? 'full' : disc || notesItems || textFields.length ? 'partial' : 'none';
  rows.push({
    name: a.name, id, type: a.type, kind: isPC ? 'PC' : 'NPC',
    folder: a.folder ? folders.get(a.folder) ?? a.folder : '',
    discItems: disc, discByName: [...new Set(its.filter((it) => DISC.has(it?.system?.type ?? it.type)).map((it) => it.name))].join('; '),
    notesItems, notesTextFields: textFields.join(';'), notesTextChars: textFields.reduce((n, f) => n + String(s[f] ?? '').length, 0),
    inlineItems: inline, embeddedItems: its.length, status,
  });
}

const summary = {
  version: '3.7.0',
  sourcesChecked: SOURCES,
  actors: rows.length,
  npc: rows.filter((r) => r.kind === 'NPC').length,
  pc: rows.filter((r) => r.kind === 'PC').length,
  withDisciplines: rows.filter((r) => r.discItems > 0).length,
  disciplineItems: rows.reduce((n, r) => n + r.discItems, 0),
  withNotesItems: rows.filter((r) => r.notesItems > 0).length,
  notesItems: rows.reduce((n, r) => n + r.notesItems, 0),
  withNotesText: rows.filter((r) => r.notesTextFields).length,
  statusFull: rows.filter((r) => r.status === 'full').length,
  statusPartial: rows.filter((r) => r.status === 'partial').length,
  statusNone: rows.filter((r) => r.status === 'none').length,
  inlineRestored: rows.filter((r) => r.inlineItems === r.embeddedItems && r.embeddedItems > 0).length,
  noSourceData: rows.filter((r) => r.status === 'none').map((r) => ({ name: r.name, id: r.id, type: r.type, kind: r.kind })),
  conflicts: [],
};
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/restore-3.7.0.json', JSON.stringify({ summary, actors: rows }, null, 2));
const cols = ['name', 'id', 'type', 'kind', 'folder', 'discItems', 'discByName', 'notesItems', 'notesTextFields', 'notesTextChars', 'inlineItems', 'embeddedItems', 'status'];
const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync('audit/restore-3.7.0.csv', [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n') + '\n');
console.log(JSON.stringify(summary, null, 2));
