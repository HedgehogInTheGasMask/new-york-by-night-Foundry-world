// Compare previous live dump with the fresh dump, document by document.
import fs from 'node:fs';
import path from 'node:path';
const A = 'work/live-104-prev', B = 'work/live-104';
const files = new Set([...fs.readdirSync(A), ...fs.readdirSync(B)].filter(f => f.endsWith('.json')));
const stable = (v) => JSON.stringify(v, (k, x) => {
  if (k === '_stats' || k === 'lastPlayed' || k === 'time' || k === 'timestamp') return undefined;
  if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map(y => [y, x[y]]));
  return x;
});
let totalDiff = 0;
for (const f of [...files].sort()) {
  if (f === 'asset-refs.json' || f === 'download-failures.json' || f === 'missing-module-assets.json' || f === 'missing-world-assets.json') continue;
  if (!fs.existsSync(path.join(A, f)) || !fs.existsSync(path.join(B, f))) { console.log('FILE', f, 'only in', fs.existsSync(path.join(A, f)) ? 'prev' : 'new'); totalDiff++; continue; }
  let a, b;
  try { a = JSON.parse(fs.readFileSync(path.join(A, f), 'utf8')); b = JSON.parse(fs.readFileSync(path.join(B, f), 'utf8')); } catch { continue; }
  if (f === 'meta.json' || f === 'world.json') {
    const sa = stable(a), sb = stable(b);
    if (sa !== sb) { console.log('CHANGED', f); console.log('  prev', sa.slice(0, 500)); console.log('  new ', sb.slice(0, 500)); totalDiff++; }
    continue;
  }
  if (!Array.isArray(a) || !Array.isArray(b)) continue;
  const mapOf = (arr) => {
    const m = new Map();
    for (const item of arr) {
      if (Array.isArray(item) && item.length === 2 && typeof item[0] === 'string') m.set('K:' + item[0], item[1]);
      else if (item && typeof item === 'object') m.set('ID:' + (item._id || item.id || item.name || JSON.stringify(item).slice(0, 60)), item);
      else m.set('V:' + String(item), item);
    }
    return m;
  };
  const ma = mapOf(a), mb = mapOf(b);
  let diffN = 0;
  for (const k of new Set([...ma.keys(), ...mb.keys()])) {
    const va = ma.get(k), vb = mb.get(k);
    if (stable(va) !== stable(vb)) {
      diffN++;
      if (diffN <= 5) {
        console.log(`DIFF ${f} ${k}`);
        const name = (vb || va)?.name || '';
        console.log('  name:', name);
        if (va === undefined) console.log('  ADDED');
        else if (vb === undefined) console.log('  REMOVED');
        else {
          const keys = new Set([...Object.keys(va), ...Object.keys(vb)]);
          for (const kk of keys) if (stable(va[kk]) !== stable(vb[kk])) console.log('  field', kk, ':', stable(va[kk]).slice(0, 200), '=>', stable(vb[kk]).slice(0, 200));
        }
      }
    }
  }
  if (diffN) { console.log(`=> ${f}: ${diffN} diffs (prev ${a.length}, new ${b.length})`); totalDiff += diffN; }
}
console.log('TOTAL DIFFS', totalDiff);
