// V1.1 content audit of the full catalog (100 main + 32 personal + 50 rumors + 8 districts + 10 factions + 8 clocks + 51 NPC).
import { EVENTS, PERSONAL_EVENTS, RUMORS, EVENTS_BY_ID, RUMORS_BY_ID } from './catalog.mjs';
import { DISTRICTS, FACTIONS, CLOCKS, NPC_ROSTER, CHARACTERS, ARCHETYPES, RELATIONS_INITIAL, CATEGORIES } from './core-data.mjs';

const issues = [];
const warn = [];
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-zа-яё0-9]+/gi, ' ').trim();

// 1. counts
const catCount = {}; for (const e of EVENTS) catCount[e.cat] = (catCount[e.cat] || 0) + 1;
const expect = { street: 20, vampire: 20, crime: 15, social: 15, supernatural: 10, police: 10, faction: 10 };
for (const [k, n] of Object.entries(expect)) if (catCount[k] !== n) issues.push(`category ${k}: ${catCount[k]} != ${n}`);
if (EVENTS.length !== 100) issues.push(`main events ${EVENTS.length} != 100`);
if (PERSONAL_EVENTS.length !== 32) issues.push(`personal ${PERSONAL_EVENTS.length} != 32`);
if (RUMORS.length !== 50) issues.push(`rumors ${RUMORS.length} != 50`);
if (DISTRICTS.length !== 8) issues.push(`districts ${DISTRICTS.length}`);
if (FACTIONS.length !== 10) issues.push(`factions ${FACTIONS.length}`);
if (CLOCKS.length !== 8) issues.push(`clocks ${CLOCKS.length}`);
if (NPC_ROSTER.length !== 51) issues.push(`npc ${NPC_ROSTER.length}`);
const pBy = {}; for (const e of PERSONAL_EVENTS) pBy[e.character] = (pBy[e.character] || 0) + 1;
const pExpect = { vasyan: 6, kid: 6, chmorg: 6, penislav: 6, rion: 8 };
for (const [k, n] of Object.entries(pExpect)) if (pBy[k] !== n) issues.push(`personal ${k}: ${pBy[k]} != ${n}`);

// 2. per-event fields
const seenIds = new Map();
const titles = new Map(), hooks = new Map(), descs = new Map(), triggers = new Map();
const V20_RE = /(сл\.|сложност|Воля|Харизма|Ловкость|Выносливость|Сила|Восприятие|Интеллект|Сообразительность|Манипуляция|Внешность|Общение)/i;
for (const e of EVENTS) {
  if (seenIds.has(e.id)) issues.push(`duplicate id ${e.id}`); seenIds.set(e.id, e);
  for (const f of ['title', 'hook', 'desc', 'gm', 'triggers', 'participants', 'clues']) if (!String(e[f] || '').trim()) issues.push(`${e.id}: empty ${f}`);
  if (!e.knows || !e.knows.t || !e.knows.p || !e.knows.f) issues.push(`${e.id}: empty knows`);
  if (!Array.isArray(e.options) || e.options.length < 3) issues.push(`${e.id}: options < 3 (${e.options?.length})`);
  if (!Array.isArray(e.checks) || e.checks.length < 1) issues.push(`${e.id}: no checks`);
  else if (!e.checks.every(c => V20_RE.test(c))) warn.push(`${e.id}: check format? ${e.checks.join(' | ')}`);
  if (!e.outcomes || !e.outcomes.s || !e.outcomes.p || !e.outcomes.f) issues.push(`${e.id}: outcomes incomplete`);
  if (!e.cons) issues.push(`${e.id}: no cons`);
  const consHas = e.cons && ((Object.keys(e.cons.d || {}).length) || (Object.keys(e.cons.f || {}).length) || (Object.keys(e.cons.c || {}).length) || (e.cons.rel || []).length || e.cons.rep);
  if (!consHas) issues.push(`${e.id}: cons empty`);
  if (!Array.isArray(e.districts) || !e.districts.length) issues.push(`${e.id}: no districts`);
  if (!Array.isArray(e.periods) || !e.periods.length) issues.push(`${e.id}: no periods`);
  if (e.repeat && !['repeatable', 'rare', 'significant', 'unique'].includes(e.repeat)) issues.push(`${e.id}: bad repeat ${e.repeat}`);
  if (!e.repeat) issues.push(`${e.id}: no repeat`);
  for (const fu of e.followUp || []) if (!EVENTS_BY_ID[fu] && !RUMORS_BY_ID[fu]) issues.push(`${e.id}: followUp ${fu} unknown`);
  for (const r of e.cons?.rel || []) if (!Array.isArray(r) || r.length < 3) issues.push(`${e.id}: bad rel entry`);
  if (e.min != null && e.max != null && e.min > e.max) issues.push(`${e.id}: min>max`);
  const tk = norm(e.title); if (titles.has(tk)) issues.push(`duplicate title: ${e.id} == ${titles.get(tk)} (${e.title})`); titles.set(tk, e.id);
  const hk = norm(e.hook); if (hooks.has(hk)) issues.push(`duplicate hook: ${e.id} == ${hooks.get(hk)}`); hooks.set(hk, e.id);
  const dk = norm(e.desc); if (descs.has(dk)) issues.push(`duplicate desc: ${e.id} == ${descs.get(dk)}`); descs.set(dk, e.id);
  const trk = norm(e.triggers); if (triggers.has(trk)) issues.push(`duplicate triggers: ${e.id} == ${triggers.get(trk)}`); triggers.set(trk, e.id);
  if (e.cat === 'personal') issues.push(`${e.id}: personal in main list`);
}
for (const e of PERSONAL_EVENTS) {
  if (seenIds.has(e.id)) issues.push(`duplicate id ${e.id}`); seenIds.set(e.id, e);
  if (!e.character || !CHARACTERS.find(c => c.id === e.character)) issues.push(`${e.id}: bad character`);
  if (e.reqLine !== e.character) issues.push(`${e.id}: reqLine != character (${e.reqLine})`);
  for (const f of ['title', 'hook', 'desc', 'gm']) if (!String(e[f] || '').trim()) issues.push(`${e.id}: empty ${f}`);
  if (!Array.isArray(e.options) || e.options.length < 3) issues.push(`${e.id}: options < 3`);
  if (!Array.isArray(e.checks) || !e.checks.length) issues.push(`${e.id}: no checks`);
  if (!e.outcomes?.s || !e.outcomes?.p || !e.outcomes?.f) issues.push(`${e.id}: outcomes incomplete`);
  const tk = norm(e.title); if (titles.has(tk)) issues.push(`duplicate title: ${e.id} == ${titles.get(tk)}`); titles.set(tk, e.id);
  const hk = norm(e.hook); if (hooks.has(hk)) issues.push(`duplicate hook: ${e.id} == ${hooks.get(hk)}`); hooks.set(hk, e.id);
}
// Rion specific: rion event text should not call Rion a vampire/ghoul/android in a wrong way
for (const e of PERSONAL_EVENTS.filter(x => x.character === 'rion')) {
  const t = [e.title, e.desc, e.gm, e.hook].join(' ');
  if (/андроид/i.test(t) && !/не\s+(?:является\s+)?андроид/i.test(t)) issues.push(`${e.id}: mentions android`);
}
// 3. rumors
const rIds = new Set();
for (const r of RUMORS) {
  if (rIds.has(r.id)) issues.push(`duplicate rumor ${r.id}`); rIds.add(r.id);
  for (const f of ['text', 'source', 'content', 'reason', 'confirm']) if (!String(r[f] || '').trim()) issues.push(`${r.id}: empty ${f}`);
  if (!(r.truth >= 1 && r.truth <= 5)) issues.push(`${r.id}: bad truth`);
  if (!r.districts?.length) issues.push(`${r.id}: no districts`);
}
// 4. districts/factions/clocks/npcs
for (const d of DISTRICTS) for (const k of ['crim', 'camarilla', 'anarch', 'sabbat', 'hunters', 'masquerade', 'tension', 'police']) if (!(d.stats[k] >= 0 && d.stats[k] <= 5)) issues.push(`district ${d.id}: stat ${k}=${d.stats[k]}`);
for (const f of FACTIONS) { for (const k of ['influence', 'resources', 'activity', 'cohesion', 'suspicion', 'heat']) if (!(f.initial[k] >= 0 && f.initial[k] <= 5)) issues.push(`faction ${f.id}: ${k}`); if (Object.keys(f.initial.territory || {}).length !== 8) issues.push(`faction ${f.id}: territory`); if (!f.plans?.length) issues.push(`faction ${f.id}: no plans`); }
for (const c of CLOCKS) { if (!c.stages?.some(s => s.to === 6)) issues.push(`clock ${c.id}: no stage 6`); if (!c.stop?.length) issues.push(`clock ${c.id}: no stop conditions`); }
for (const n of NPC_ROSTER) if (!n.name || !n.role) issues.push(`npc ${n.name}: empty`);
if (new Set(NPC_ROSTER.map(n => n.name)).size !== NPC_ROSTER.length) issues.push('duplicate NPC names');

// 5. suggested UNIQUE candidates
const uniq = EVENTS.filter(e => e.repeat === 'unique').map(e => e.id);
const candidates = ['V-011', 'V-016', 'CR-002', 'CR-010', 'SU-002', 'SU-010', 'PH-005', 'PH-008', 'FA-005', 'FA-009'];

console.log(JSON.stringify({
  counts: { events: EVENTS.length, byCat: catCount, personal: PERSONAL_EVENTS.length, personalByChar: pBy, rumors: RUMORS.length, districts: DISTRICTS.length, factions: FACTIONS.length, clocks: CLOCKS.length, npc: NPC_ROSTER.length, archetypes: ARCHETYPES.length, relations: RELATIONS_INITIAL.length },
  repeatCounts: EVENTS.reduce((a, e) => { a[e.repeat] = (a[e.repeat] || 0) + 1; return a; }, {}),
  uniqueNow: uniq,
  uniqueCandidates: candidates.map(id => ({ id, exists: !!EVENTS_BY_ID[id], repeat: EVENTS_BY_ID[id]?.repeat, reqLine: EVENTS_BY_ID[id]?.reqLine || null, danger: EVENTS_BY_ID[id]?.danger, masq: EVENTS_BY_ID[id]?.masq })),
  issues, warnings: warn.slice(0, 20), warningCount: warn.length,
}, null, 1));
process.exit(issues.length ? 1 : 0);
