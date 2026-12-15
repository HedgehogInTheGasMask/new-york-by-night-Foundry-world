import fs from 'node:fs';
import path from 'node:path';
const LIVE = 'work/live-104';
const paths = new Map();
function scan(v, where) {
  if (typeof v === 'string') {
    if (/^(modules|worlds|systems|assets|packs|icons)\//.test(v) && /\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav|mp4|webm|json|pdf|txt|md)$/i.test(v)) {
      if (!paths.has(v)) paths.set(v, new Set());
      paths.get(v).add(where);
    }
    return;
  }
  if (Array.isArray(v)) { for (const x of v) scan(x, where); return; }
  if (v && typeof v === 'object') { for (const x of Object.values(v)) scan(x, where); }
}
for (const f of fs.readdirSync(LIVE)) {
  if (!f.endsWith('.json') || f === 'meta.json') continue;
  const data = JSON.parse(fs.readFileSync(path.join(LIVE, f), 'utf8'));
  if (Array.isArray(data)) for (const d of data) {
    const w = f === 'scenes.json' || f === 'scenes-embedded.json' ? 'scene:' + (d._id || '?') : f;
    scan(d, f + ':' + (d._id || d.name || '?'));
  }
}
const byPrefix = new Map();
for (const [p, whos] of paths) {
  const pre = p.split('/').slice(0, 3).join('/');
  if (!byPrefix.has(pre)) byPrefix.set(pre, []);
  byPrefix.get(pre).push([p, whos.size]);
}
for (const [pre, list] of [...byPrefix].sort((a,b)=>b[1].length-a[1].length)) {
  console.log(list.length, pre);
}
console.log('TOTAL unique refs', paths.size);
fs.writeFileSync('work/live-104/asset-refs.json', JSON.stringify([...paths].map(([p, w]) => [p, [...w].slice(0,5)]), null, 1));
// dump non-tomcartos prefixes list
for (const [p, whos] of paths) {
  if (/tom-?cartos/i.test(p)) continue;
  if (/^(worlds|modules\/nyc|assets\/|S10)/.test(p)) console.log('NP', p, '|', [...whos][0]);
}
