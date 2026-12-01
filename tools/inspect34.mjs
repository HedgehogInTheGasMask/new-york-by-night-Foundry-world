import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = path.resolve(ROOT, '..', 'audit/live34');
const DATA = path.join(ROOT, 'build/world-v3/data');

const dump = JSON.parse(fs.readFileSync(path.join(LIVE, 'Actor.json'), 'utf8')).docs;
const liveById = new Map(dump.map(d => [d._id, d]));

const readCol = async (dir) => {
  const out = [];
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  return out;
};
const rawActors = await readCol(path.join(DATA, 'actors'));
const buildById = new Map();
const embItems = new Map();
for (const [k, v] of rawActors) {
  const m = /^!([a-zA-Z]+)(?:\.([a-zA-Z]+))?!([^.]+)/.exec(k);
  if (!m) continue;
  if (!m[2]) buildById.set(v._id, v);
  else { if (!embItems.has(m[3])) embItems.set(m[3], []); embItems.get(m[3]).push(v); }
}

const folders = (await readCol(path.join(DATA, 'folders'))).filter(([k]) => !k.includes('.')).map(([, v]) => v);
const liveFolders = JSON.parse(fs.readFileSync(path.join(LIVE, 'Folder.json'), 'utf8')).docs;

const summary = (a, foldersList) => {
  if (!a) return null;
  const byId = new Map(foldersList.map(f => [f._id, f]));
  const chain = (id) => { const out = []; let f = byId.get(id); while (f) { out.unshift(f.name); f = f.folder ? byId.get(f.folder) : null; } return out.join(' > '); };
  return {
    name: a.name,
    folder: chain(a.folder),
    img: a.img,
    token: a.prototypeToken?.texture?.src,
    scale: `${a.prototypeToken?.texture?.scaleX ?? 1}x${a.prototypeToken?.texture?.scaleY ?? 1}`,
    variants: (a.flags?.['token-variants']?.variants ?? []).map(v => v.imgSrc),
    tokenFlags: a.prototypeToken?.flags ?? null,
  };
};

const names = process.argv.slice(2);
const targets = names.length ? names : [...new Set(dump.map(d => d.name))].filter(n => /Аиша|Эбан|Вольф|Мартин|Валерия|Джерри|Птенец|ЧМОргенштерн|Эшлинг|Сун Ян|Пенислав|тяжёлая|ганс ланда/.test(n));
for (const name of targets) {
  const lives = dump.filter(d => d.name === name);
  for (const l of lives) {
    const b = buildById.get(l._id);
    console.log('\n###', name, l._id);
    console.log('LIVE ', JSON.stringify(summary(l, liveFolders)));
    console.log('BUILD', JSON.stringify(b ? summary(b, folders) : null));
  }
}
console.log('\n=== actors only in build ===');
for (const [id, b] of buildById) if (!liveById.has(id)) console.log(id, b.name, JSON.stringify(summary(b, folders)));
console.log('\n=== folders live (new/changed) ===');
const liveF = new Map(liveFolders.map(f => [f._id, f]));
const buildF = new Map(folders.map(f => [f._id, f]));
for (const [id, f] of liveF) if (!buildF.has(id)) console.log('NEW', id, f.name, f.type, 'parent', liveF.get(f.folder)?.name ?? '-');
for (const [id, f] of liveF) { const b = buildF.get(id); if (b && (b.name !== f.name || b.folder !== f.folder || b.sort !== f.sort)) console.log('CHG', id, f.name, 'sort', b.sort, '->', f.sort, 'parent', buildF.get(b.folder)?.name, '->', liveF.get(f.folder)?.name); }
