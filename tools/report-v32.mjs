// Per-character verification table for 3.2.0: what each Actor Document uses as
// portrait, main token and Token Variant Art variants, and what 3.2.0 changed.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(import.meta.dir, '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const images = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit/v32-images.json'), 'utf8'));
const changes = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit/v32-changes.json'), 'utf8'));
const changeById = new Map(changes.changes.map(c => [c.id, c]));

const rel = (src) => (src ?? '').replace(/^(?:worlds\/goldwater-cuckold\/|modules\/goldwater-assets\/)/, '');
const kindOf = (src) => {
  const m = images[rel(src)];
  if (!m || m.error) return 'unknown';
  return m.transparentCorners >= 3 ? 'round' : 'square';
};

const read = async (name) => {
  const db = new ClassicLevel(path.join(BUILD, 'data', name), { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  const out = [];
  try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  return out;
};

const folders = new Map((await read('folders')).map(([, d]) => [d._id, d.name]));
const actors = (await read('actors')).filter(([k]) => /^!actors![^.]+$/.test(k)).map(([, d]) => d);
actors.sort((a, b) => (folders.get(a.folder) ?? '').localeCompare(folders.get(b.folder) ?? '') || a.name.localeCompare(b.name));

const esc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const rows = [['Папка', 'Персонаж', 'id', 'Портрет (img)', 'Тип портрета', 'Основной токен', 'Вариантов', 'Портретные варианты', 'Изменения 3.2.0'].map(esc).join(',')];
const stats = { squareFixed: 0, roundAdded: 0, withoutPortrait: 0, multiPortrait: 0, total: actors.length };

for (const a of actors) {
  const variants = a.flags?.['token-variants']?.variants ?? [];
  const portraits = variants.filter(v => !v.imgSrc.includes('/assets/tokens/vtm_ny2000/'));
  if (portraits.length > 1) stats.multiPortrait++;
  const change = changeById.get(a._id);
  if (change?.removed?.length) stats.squareFixed++;
  if (change?.added?.length) stats.roundAdded++;
  if (variants.length && !portraits.length) stats.withoutPortrait++;
  rows.push([
    folders.get(a.folder) ?? '',
    a.name,
    a._id,
    rel(a.img),
    kindOf(a.img),
    rel(a.prototypeToken?.texture?.src),
    variants.length,
    portraits.map(p => rel(p.imgSrc)).join(' | '),
    change ? `убрано: ${change.removed.map(rel).join(' | ') || '—'}; добавлено: ${change.added.map(rel).join(' | ') || '—'}` : '—',
  ].map(esc).join(','));
}
fs.writeFileSync(path.join(ROOT, 'docs/portraits-3.2.0.csv'), rows.join('\n') + '\n');
console.log(JSON.stringify(stats, null, 2));
