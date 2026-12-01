// Diff the live Foundry dump (audit/live34/*.json) against the 3.3.0 build data.
// Live docs come from Document#toObject() (embedded documents inline); the build keeps them
// in separate LevelDB keys, so both sides are normalised into { ...doc, [embedded]: [...] }.
// Comparison drops _stats everywhere and matches embedded documents by _id, so only real
// content edits show up.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = path.resolve(ROOT, '..', 'audit/live34');
const DATA = path.join(ROOT, 'build/world-v3/data');

const readCol = async (dir) => {
  const out = [];
  try {
    const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
    await db.open();
    try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  } catch (e) { console.error('readCol failed', dir, e.code ?? '', e.message); }
  return out;
};

const loadBuild = async (col) => {
  const raw = await readCol(path.join(DATA, col));
  const docs = new Map(), emb = new Map();
  for (const [k, v] of raw) {
    const m = /^!([a-zA-Z]+)(?:\.([a-zA-Z]+))?!([^.]+)/.exec(k);
    if (!m) continue;
    if (!m[2]) { docs.set(v._id ?? m[3], v); continue; }
    const parent = m[3].split('.')[0];
    const arr = emb.get(parent) ?? {};
    (arr[m[2]] ??= []).push(v);
    emb.set(parent, arr);
  }
  for (const [id, doc] of docs) {
    const e = emb.get(id) ?? {};
    for (const [name, list] of Object.entries(e)) {
      doc[name] = list.sort((a, b) => String(a._id).localeCompare(String(b._id)));
    }
  }
  return docs;
};

// recursively compare, ignoring _stats and comparing id-keyed arrays as sets
const diff = (a, b, p = '', out = []) => {
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    if (Array.isArray(a)) {
      if (a.every(x => x && typeof x === 'object' && x._id) && b.every(x => x && typeof x === 'object' && x._id)) {
        const mapB = new Map(b.map(x => [x._id, x]));
        const mapA = new Map(a.map(x => [x._id, x]));
        for (const [id, x] of mapA) {
          if (!mapB.has(id)) out.push(`${p}[+${id}]`);
          else diff(x, mapB.get(id), `${p}[${id}]`, out);
        }
        for (const id of mapB.keys()) if (!mapA.has(id)) out.push(`${p}[-${id}]`);
      } else {
        const n = Math.max(a.length, b.length);
        for (let i = 0; i < n; i++) {
          if (JSON.stringify(a[i]) === JSON.stringify(b[i])) continue;
          diff(a[i], b[i], `${p}[${i}]`, out);
        }
      }
      return out;
    }
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === '_stats') continue;
      diff(a[k], b[k], p ? `${p}.${k}` : k, out);
    }
    return out;
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push(p || '(root)');
  return out;
};

const FILE = { actors: 'Actor', folders: 'Folder', items: 'Item', journal: 'JournalEntry', macros: 'Macro', messages: 'ChatMessage', playlists: 'Playlist', scenes: 'Scene', settings: 'Setting', tables: 'RollTable', users: 'User', combats: 'Combat' };
const loadLive = (col) => {
  const file = path.join(LIVE, `${FILE[col] ?? col}.json`);
  if (!fs.existsSync(file)) return new Map();
  return new Map(JSON.parse(fs.readFileSync(file, 'utf8')).docs.map(d => [d._id, d]));
};

const result = {};
const lines = [];
for (const col of Object.keys(FILE)) {
  const live = loadLive(col);
  const build = col === 'settings'
    ? new Map((await readCol(path.join(DATA, 'settings'))).filter(([k]) => /^!settings!/.test(k)).map(([, v]) => [v._id, v]))
    : await loadBuild(col);
  const onlyLive = [...live.keys()].filter(id => !build.has(id)).map(id => ({ id, name: live.get(id).name ?? live.get(id).key }));
  const onlyBuild = [...build.keys()].filter(id => !live.has(id)).map(id => ({ id, name: build.get(id).name ?? build.get(id).key }));
  const changed = [];
  const buckets = new Map();
  for (const [id, l] of live) {
    const b = build.get(id);
    if (!b) continue;
    const d = diff(l, b);
    if (!d.length) continue;
    changed.push({ id, name: l.name ?? null, keys: d });
    for (const k of d) {
      const parts = k.replace(/\[[^\]]*\]/g, '').split('.');
      const top = parts.slice(0, 2).join('.');
      buckets.set(top, (buckets.get(top) ?? 0) + 1);
    }
  }
  result[col] = { live: live.size, build: build.size, onlyLive, onlyBuild, changed };
  lines.push(`${col.padEnd(9)} live=${String(live.size).padStart(4)} build=${String(build.size).padStart(4)} onlyLive=${onlyLive.length} onlyBuild=${onlyBuild.length} changed=${changed.length}`);
}
console.log(lines.join('\n'));
const outIdx = process.argv.indexOf('--json');
if (outIdx > 0) fs.writeFileSync(process.argv[outIdx + 1], JSON.stringify(result, null, 2));
