// Verify 3.9.0 against 3.8.0: every document must be identical except that base64 image
// sources were replaced by the extracted file paths.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ClassicLevel } from 'classic-level';

const OLD = path.resolve('build/world-v38/data');
const NEW = path.resolve('build/world-v39/data');
const URI = /data:(image|audio|video)\/([a-z0-9.+-]+);base64,[A-Za-z0-9+/=]+/gi;
const EXT = { png: '.png', jpeg: '.jpg', jpg: '.jpg', gif: '.gif', webp: '.webp', 'svg+xml': '.svg', avif: '.avif' };
const hashOf = (b64) => crypto.createHash('sha256').update(b64).digest('hex').slice(0, 16);
const normalize = (s) => s.replace(URI, (whole, kind, sub) => {
  const b64 = whole.slice(whole.indexOf('base64,') + 7);
  return `worlds/goldwater-cuckold/assets/inline/${hashOf(b64)}${EXT[sub.toLowerCase()] || '.bin'}`;
});
function norm(node) {
  if (node == null) return node;
  if (typeof node === 'string') return normalize(node);
  if (Array.isArray(node)) return node.map(norm);
  if (typeof node === 'object') { const o = {}; for (const [k, v] of Object.entries(node)) o[k] = norm(v); return o; }
  return node;
}
async function read(dir) {
  const db = new ClassicLevel(dir, { keyEncoding: 'utf8', valueEncoding: 'utf8', createIfMissing: false });
  await db.open();
  const map = new Map();
  for await (const [k, v] of db.iterator()) map.set(k, v);
  await db.close();
  return map;
}
let mismatch = 0, keys = 0, images = 0, missingFiles = 0;
const inline = path.resolve('build/world-v39/assets/inline');
for (const coll of fs.readdirSync(OLD)) {
  const a = await read(path.join(OLD, coll));
  const b = await read(path.join(NEW, coll));
  if (a.size !== b.size) { console.log('KEY COUNT DIFF', coll, a.size, b.size); mismatch++; }
  for (const [k, v] of a) {
    keys++;
    if (!b.has(k)) { console.log('MISSING', coll, k); mismatch++; continue; }
    const nv = b.get(k);
    if (!v || !v.startsWith('{')) { if (v !== nv) { mismatch++; console.log('RAW DIFF', coll, k); } continue; }
    const o = JSON.parse(v), n = JSON.parse(nv);
    for (const m of v.matchAll(URI)) {
      images++;
      const p = normalize(m[0]).replace('worlds/goldwater-cuckold/assets/', '');
      if (!fs.existsSync(path.join('build/world-v39/assets', p))) { missingFiles++; console.log('NO FILE', p); }
    }
    if (JSON.stringify(norm(o)) !== JSON.stringify(n)) {
      mismatch++;
      console.log('DOC DIFF', coll, k);
    }
  }
}
console.log(JSON.stringify({ keys, images, mismatch, missingFiles, inlineFiles: fs.readdirSync(inline).length }, null, 2));
