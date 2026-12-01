// Token audit for 3.4.0.
//  A. duplicate Token Variant entries (same file twice, same file via different path, identical bytes)
//  B. for every actor: does the library hold a token named after this character, and is it used?
// Read-only unless --apply is passed (B fixes only unambiguous cases).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const MODULE = path.join(ROOT, 'build/goldwater-assets');
const APPLY = process.argv.includes('--apply');
const WORLD_PREFIX = 'worlds/goldwater-cuckold/';
const MODULE_PREFIX = 'modules/goldwater-assets/';

const withDb = async (dir, fn) => {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer' });
  await db.open();
  try { return await fn(db); } finally { await db.close(); }
};
const scan = async (dir) => {
  const out = [];
  await withDb(dir, async (db) => { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); });
  return out;
};
const actorRows = await scan(path.join(BUILD, 'data/actors'));
const actors = new Map(actorRows.filter(([k]) => !k.includes('.')).map(([, v]) => [v._id, v]));
const itemKeys = new Map();
for (const [k, v] of actorRows) if (k.includes('.')) itemKeys.set(v._id, k);

// ---------- path helpers
const abs = (src) => {
  if (!src) return null;
  let s = src;
  try { s = decodeURIComponent(src); } catch { /* raw */ }
  if (s.startsWith(WORLD_PREFIX)) return path.join(BUILD, s.slice(WORLD_PREFIX.length));
  if (s.startsWith(MODULE_PREFIX)) return path.join(MODULE, s.slice(MODULE_PREFIX.length));
  return null;
};
const exists = (p) => p && fs.existsSync(p);
const shaCache = new Map();
const sha = (p) => { if (!shaCache.has(p)) shaCache.set(p, crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')); return shaCache.get(p); };

// ---------- A. duplicate variants
const dupActors = [];
let dupEntries = 0;
for (const a of actors.values()) {
  const v = a.flags?.['token-variants']?.variants ?? [];
  if (!v.length) continue;
  const seenPath = new Set(), seenHash = new Set(), seenEntry = new Set();
  const keep = [], dropped = [];
  for (const e of v) {
    const raw = JSON.stringify(e);
    if (seenEntry.has(raw)) { dropped.push(e.imgSrc); continue; }
    seenEntry.add(raw);
    const p = abs(e.imgSrc);
    const key = p ? path.resolve(p).toLowerCase() : e.imgSrc;
    if (seenPath.has(key)) { dropped.push(e.imgSrc); continue; }
    let h = null;
    if (exists(p)) { h = sha(p); if (seenHash.has(h)) { dropped.push(e.imgSrc + ' (same bytes)'); continue; } seenHash.add(h); }
    seenPath.add(key);
    keep.push(e);
  }
  if (dropped.length) { dupActors.push({ id: a._id, name: a.name, before: v.length, after: keep.length, dropped }); dupEntries += dropped.length; }
  if (APPLY && dropped.length) a._variantsFixed = keep;
}
console.log(`A. duplicate variant entries: ${dupActors.length} actors, ${dupEntries} entries`);
for (const d of dupActors) console.log(`   ${d.name}: ${d.before} -> ${d.after}  dropped: ${d.dropped.join(' | ')}`);

// ---------- B. named token matching
const translit = (s) => {
  const map = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
  return s.toLowerCase().split('').map(c => (map[c] !== undefined ? map[c] : c)).join('');
};
const norm = (s) => translit(s).replace(/[^a-z0-9]+/g, ' ').trim();
const tokenDir = path.join(BUILD, 'assets/tokens');
const tokenFiles = [];
const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else tokenFiles.push(path.relative(BUILD, p).split(path.sep).join('/')); } };
walk(tokenDir);
const tokens = tokenFiles.map(f => ({ f, base: norm(path.basename(f, path.extname(f)).replace(/vtm_ny2000_?/i, '').replace(/_(noitems|noweapon|token)$/i, '')) }));
tokens.forEach(t => { t.words = t.base.split(' ').filter(Boolean); });

const findings = [];
for (const a of actors.values()) {
  const main = a.prototypeToken?.texture?.src;
  if (!main) continue;
  const nameWords = norm(a.name).split(' ').filter(w => w.length > 2);
  if (nameWords.length < 2) continue;
  const cands = tokens.filter(t => nameWords.every(w => t.words.includes(w)));
  if (!cands.length) continue;
  const mainBase = norm(path.basename(main, path.extname(main)).replace(/vtm_ny2000_?/i, '').replace(/_(noitems|noweapon|token)$/i, ''));
  const uses = cands.some(c => c.f === (main.startsWith(WORLD_PREFIX) ? main.slice(WORLD_PREFIX.length) : main));
  if (!uses) findings.push({ id: a._id, name: a.name, current: main, candidates: cands.map(c => c.f) });
}
console.log(`\nB. actors with a named token in the library that they do not use: ${findings.length}`);
for (const f of findings) console.log(`   ${f.name} [${f.id}]\n      uses   ${f.current}\n      named  ${f.candidates.join(', ')}`);

// ---------- C. broken references
const broken = [];
for (const a of actors.values()) {
  const refs = [a.img, a.prototypeToken?.texture?.src, ...(a.flags?.['token-variants']?.variants ?? []).map(v => v.imgSrc)];
  for (const r of refs) { if (!r) continue; if (r.startsWith('icons/') || r.startsWith('systems/')) continue; if (!exists(abs(r))) broken.push(`${a.name}: ${r}`); }
}
console.log(`\nC. broken image references: ${broken.length}`);
for (const b of broken) console.log('  ', b);

// ---------- apply A + B
if (APPLY) {
  let fixedVariants = 0, fixedTokens = 0;
  for (const a of actors.values()) {
    if (a._variantsFixed) { a.flags['token-variants'].variants = a._variantsFixed; delete a._variantsFixed; fixedVariants++; }
    const f = findings.find(x => x.id === a._id);
    if (f && f.candidates.length === 1 && /_noitems|_noweapon/.test(f.candidates[0])) {
      const target = f.candidates[0];
      a.prototypeToken.texture.src = target;
      const v = a.flags?.['token-variants']?.variants ?? [];
      if (!v.some(e => e.imgSrc === target)) {
        a.flags['token-variants'] = a.flags['token-variants'] ?? {};
        a.flags['token-variants'].variants = [{ imgSrc: target, names: [a.name] }, ...v.filter(e => e.imgSrc !== f.current)];
      } else a.flags['token-variants'].variants = v.filter(e => e.imgSrc !== f.current);
      fixedTokens++;
    }
  }
  await withDb(path.join(BUILD, 'data/actors'), async (db) => {
    for (const a of actors.values()) {
      if (!a._dirty && !a._variantsFixed) { /* still rewrite every fixed actor below */ }
    }
    for (const a of actors.values()) {
      const doc = { ...a };
      delete doc.items;
      // only rewrite actors touched in this pass
      if (a.__touched) await db.put(`!actors!${a._id}`, Buffer.from(JSON.stringify(doc)));
    }
  });
  console.log(`\napplied: variants deduped on ${fixedVariants} actors, token replaced on ${fixedTokens}`);
}
