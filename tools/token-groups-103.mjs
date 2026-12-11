// Build groups of token variants (same character with / without items, alt versions)
// and decide which groups still need a sheet.
import fs from 'node:fs';
import path from 'node:path';

const data = JSON.parse(fs.readFileSync('work/tokens3/defs.json', 'utf8'));
const actors = JSON.parse(fs.readFileSync('work/tokens3/actors-102b.json', 'utf8'));
const ASSET = 'build/world-v102b/assets/tokens/vtm_ny2000';
const CAT_DIR = { kine: '04_kine', crime: '05_crime', club: '06_club', cam: '07_cam', indep: '08_indep', sabbat: '09_sabbat', blood: '10_blood', ghoul: '11_ghoul', hunter: '18_hunter', east: '19_east', were: '16_were' };
const SKIP = new Set(['main', 'brute', 'nbn', 'mine']);

const baseId = (id) => id.replace(/_(?:noitems|noweapon|v\d+|alt\d*|mini|plain)$/i, '');
const cleanName = (n) => n
  .replace(/\s*\((?:без оружия|без предметов|версия \d+|alt(?: \d+)?|минибосс|портрет)\)\s*$/i, '')
  .trim();

// id -> existing asset path
const files = new Map();
for (const dir of fs.readdirSync(ASSET)) for (const f of fs.readdirSync(path.join(ASSET, dir))) {
  files.set(f.replace(/\.(webp|png|jpe?g)$/i, ''), `worlds/goldwater-cuckold/assets/tokens/vtm_ny2000/${dir}/${f}`);
}
// site token id -> actor using it
const usedBy = new Map();
for (const a of actors) for (const src of [a.token, ...a.variants]) {
  const m = /\/vtm_ny2000\/[^/]+\/([^/]+)\.(?:webp|png|jpe?g)$/i.exec(src || '');
  if (m) usedBy.set(m[1], a);
}

const groups = new Map();
for (const d of data.defs) {
  if (SKIP.has(d.cat)) continue;
  const key = baseId(d.id);
  if (!groups.has(key)) groups.set(key, { key, cat: d.cat, members: [] });
  groups.get(key).members.push(d);
}
const out = [];
for (const g of groups.values()) {
  const members = g.members.map((d) => {
    const file = files.get(d.id);
    return { id: d.id, name: d.name, file: file || null, exists: !!file };
  });
  const primary = members.find((m) => m.id === g.key) || [...members].sort((a, b) => a.id.length - b.id.length)[0];
  const used = members.map((m) => usedBy.get(m.id)).filter(Boolean);
  const name = cleanName(primary.name);
  out.push({
    key: g.key, cat: g.cat, name, primary: primary.id,
    members: members.map((m) => m.id),
    variantNames: members.map((m) => cleanName(m.name)),
    portraitName: name,
    existingActor: used.length ? { id: used[0].id, name: used[0].name } : null,
    needRender: members.filter((m) => !m.exists).map((m) => m.id),
    files: Object.fromEntries(members.map((m) => [m.id, m.file])),
  });
}
out.sort((a, b) => a.cat.localeCompare(b.cat) || a.key.localeCompare(b.key));
fs.writeFileSync('work/tokens3/groups.json', JSON.stringify(out, null, 2));
const byCat = {};
for (const g of out) { byCat[g.cat] = byCat[g.cat] || { groups: 0, existing: 0, create: 0, variants: 0 }; byCat[g.cat].groups++; byCat[g.cat].variants += g.members.length; if (g.existingActor) byCat[g.cat].existing++; else byCat[g.cat].create++; }
console.log(byCat);
console.log('groups', out.length, 'existing', out.filter(g => g.existingActor).length, 'create', out.filter(g => !g.existingActor).length);
console.log('need render', out.reduce((n, g) => n + g.needRender.length, 0));
