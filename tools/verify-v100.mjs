import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { ClassicLevel } = createRequire(import.meta.url)('./node_modules/classic-level');

const WORLD = path.resolve(process.argv[2] || 'build/world-v100');
const MOD = path.resolve('build/goldwater-assets');
const resolve = (p) => {
  if (!p || !/\.(png|jpe?g|webp|gif|mp3|ogg|webm|mp4|pdf)$/i.test(p)) return null;
  if (p.startsWith('worlds/goldwater-cuckold/')) return path.join(WORLD, p.slice('worlds/goldwater-cuckold/'.length));
  if (p.startsWith('modules/goldwater-assets/')) return path.join(MOD, p.slice('modules/goldwater-assets/'.length));
  if (p.startsWith('assets/')) return path.join(WORLD, p);
  return null;
};
const missing = new Map();
const check = (p, from) => {
  const f = resolve(p);
  if (f && !fs.existsSync(f)) {
    if (!missing.has(f)) missing.set(f, new Set());
    missing.get(f).add(from);
  }
};
const walk = (o, from) => {
  if (typeof o === 'string') { check(o, from); return; }
  if (Array.isArray(o)) { for (const x of o) walk(x, from); return; }
  if (o && typeof o === 'object') for (const v of Object.values(o)) walk(v, from);
};

for (const coll of ['actors', 'scenes', 'journal', 'items', 'playlists']) {
  const dir = path.join(WORLD, 'data', coll);
  if (!fs.existsSync(dir)) continue;
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8' });
  await db.open();
  for await (const [, v] of db.iterator()) {
    const d = JSON.parse(v);
    walk({ img: d.img, token: d.prototypeToken?.texture?.src, pages: d.pages?.map(p => p.src), tiles: d.tiles?.map(t => t.texture?.src), background: d.background?.src, thumb: d.thumb }, coll + ':' + (d.name || d._id));
  }
  await db.close();
}
console.log('checked collections; missing', missing.size);
for (const [f, from] of [...missing].slice(0, 30)) console.log('MISSING', f, [...from].slice(0, 3));

const pop = fs.readdirSync(path.join(WORLD, 'assets/naselenie/portraits')).filter(x => x.endsWith('.jpg'));
const popTok = fs.readdirSync(path.join(WORLD, 'assets/naselenie/portraits-token')).filter(x => x.endsWith('.webp'));
console.log('population portraits', pop.length, 'tokens', popTok.length);
for (const f of ['portraits/bogatyr.jpg', 'portraits-token/bogatyr.webp', 'tokens/bogatyr.webp']) {
  const p = path.join(WORLD, 'assets/bogatyr', f);
  console.log('bogatyr', f, fs.existsSync(p), fs.existsSync(p) ? (fs.statSync(p).size / 1024).toFixed(0) + 'KB' : '');
}
