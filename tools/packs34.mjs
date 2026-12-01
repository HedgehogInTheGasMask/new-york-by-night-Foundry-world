import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const readCol = async (dir) => {
  const out = [];
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  return out;
};
for (const pack of fs.readdirSync(path.join(BUILD, 'packs'))) {
  const raw = await readCol(path.join(BUILD, 'packs', pack));
  const docs = raw.filter(([k]) => /^![a-zA-Z]+![^.]+$/.test(k)).map(([, v]) => v);
  const names = docs.map(d => d.name);
  const uniq = new Set(names);
  const dupNames = [...names.reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map())].filter(([, n]) => n > 1);
  const dupIds = docs.length - new Set(docs.map(d => d._id)).size;
  console.log(`${pack}: docs=${docs.length} uniqueNames=${uniq.size} dupNames=${dupNames.length} dupIds=${dupIds}`);
  console.log('  sample:', names.slice(0, 12).join(' | '));
  if (dupNames.length) console.log('  dups:', dupNames.slice(0, 10).map(([n, c]) => `${n}x${c}`).join(', '));
}

const settings = (await readCol(path.join(BUILD, 'data/settings'))).filter(([k]) => !k.includes('.')).map(([, v]) => v);
const mc = settings.find(s => s.key === 'core.moduleConfiguration');
const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
const build = parse(mc.value);
const live = parse(JSON.parse(fs.readFileSync(path.resolve(ROOT, '..', 'audit/live34/Setting.json'), 'utf8')).docs.find(s => s.key === 'core.moduleConfiguration').value);
console.log('\n=== moduleConfiguration diff ===');
for (const k of new Set([...Object.keys(build), ...Object.keys(live)])) if (build[k] !== live[k]) console.log(`${k}: build=${build[k]} live=${live[k]}`);
