// Find characters that have a token named after them in the library but use another token.
// The bridge is the portrait filename, which carries the English character name.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const MODULE = path.join(ROOT, 'build/goldwater-assets');
const WP = 'worlds/goldwater-cuckold/';
const MP = 'modules/goldwater-assets/';

const withDb = async (dir, fn) => { const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' }); await db.open(); try { return await fn(db); } finally { await db.close(); } };
const scan = async (dir) => { const out = []; await withDb(dir, async (db) => { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); }); return out; };
const actors = (await scan(path.join(BUILD, 'data/actors'))).filter(([k]) => !k.includes('.')).map(([, v]) => v);

const STOP = new Set(['the', 'of', 'and', 'high', 'regent', 'chantry', 'five', 'boroughs', 'copy', 'token', 'portrait', 'vtm', 'ny2000', 'ny', '2000', 'noitems', 'noweapon', 'png', 'jpg', 'jpeg', 'webp', 'a', 'in', 'at', 'de', 'la', 'von', 'van', 'der', 'the', 'sir', 'lady', 'lord', 'mr', 'mrs', 'dr']);
const words = (s) => s.toLowerCase().replace(/vtm_ny2000_?/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length >= 4 && !STOP.has(w));

const decode = (p) => { try { return decodeURIComponent(p); } catch { return p; } };
const absPath = (src) => { if (!src) return null; const s = decode(src); if (s.startsWith(WP)) return path.join(BUILD, s.slice(WP.length)); if (s.startsWith(MP)) return path.join(MODULE, s.slice(MP.length)); return null; };

const tokenFiles = [];
const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else tokenFiles.push(path.relative(BUILD, p).split(path.sep).join('/')); } };
walk(path.join(BUILD, 'assets/tokens'));
const tokens = tokenFiles.map(f => ({ f, w: words(path.basename(f, path.extname(f))) })).filter(t => t.w.length);

const hits = [];
for (const a of actors) {
  const main = a.prototypeToken?.texture?.src ?? '';
  const portraitWords = words(path.basename(decode(a.img ?? ''), path.extname(decode(a.img ?? ''))));
  const nameWords = words(a.name);
  const probes = new Set([...portraitWords, ...nameWords]);
  const cands = tokens.filter(t => t.w.some(w => probes.has(w)) && t.w.length >= 1 && t.w.every(w => probes.has(w) || /^(noitems|noweapon)$/.test(w)));
  if (!cands.length) continue;
  const mainFile = decode(main).replace(WP, '');
  const usesNamed = cands.some(c => c.f === mainFile);
  if (!usesNamed) hits.push({ name: a.name, id: a._id, main, portrait: decode(a.img ?? ''), cands: cands.map(c => c.f) });
}
console.log(`candidates: ${hits.length}`);
for (const h of hits) console.log(`\n${h.name} [${h.id}]\n  main     ${h.main}\n  portrait ${h.portrait}\n  named    ${h.cands.join('\n           ')}`);

// unused named tokens: in the library but not referenced by any actor document
const used = new Set();
for (const a of actors) {
  for (const r of [a.img, a.prototypeToken?.texture?.src, ...(a.flags?.['token-variants']?.variants ?? []).map(v => v.imgSrc)]) if (r) used.add(path.resolve(absPath(r) ?? r));
}
const unusedNamed = tokens.filter(t => path.basename(t.f).includes('vtm_ny2000_') && !used.has(path.resolve(path.join(BUILD, t.f))));
console.log(`\nnamed tokens not used by any actor: ${unusedNamed.length}`);
for (const t of unusedNamed.slice(0, 40)) console.log('  ', t.f);
