// Aggregates all simulation content and validates it.
import ny1 from './events-street-1.mjs';
import ny2 from './events-street-2.mjs';
import ny3 from './events-street-3.mjs';
import v1 from './events-vampire-1.mjs';
import v2 from './events-vampire-2.mjs';
import v3 from './events-vampire-3.mjs';
import cr1 from './events-crime-1.mjs';
import cr2 from './events-crime-2.mjs';
import so1 from './events-social-1.mjs';
import so2 from './events-social-2.mjs';
import su1 from './events-supernatural-1.mjs';
import su2 from './events-supernatural-2.mjs';
import ph1 from './events-police-1.mjs';
import ph2 from './events-police-2.mjs';
import fa1 from './events-faction-1.mjs';
import fa2 from './events-faction-2.mjs';
import r1 from './rumors-1.mjs';
import r2 from './rumors-2.mjs';
import pv from './personal-vasyan.mjs';
import pk from './personal-kid.mjs';
import pc from './personal-chmorg.mjs';
import pp from './personal-penislav.mjs';
import pr from './personal-rion.mjs';
import { CATEGORIES, PERIODS, DISTRICTS, FACTIONS, CLOCKS, CHARACTERS, NPC_ROSTER, ARCHETYPES, CATEGORY_NAMES, DISTRICT_NAMES, FACTION_NAMES, CLOCK_NAMES } from './core-data.mjs';

const PERIOD_IDS = PERIODS.map(p => p.id);
const DISTRICT_IDS = DISTRICTS.map(d => d.id);

function normEvent(e) {
  const x = { ...e };
  x.districts = !x.districts || x.districts.includes('any') ? [...DISTRICT_IDS] : x.districts;
  x.periods = !x.periods || x.periods.includes('any') ? [...PERIOD_IDS] : x.periods;
  x.boost = x.boost || [];
  x.reqLine = x.reqLine || null;
  x.followUp = x.followUp || [];
  x.cons = x.cons || {};
  x.cons.d = x.cons.d || {}; x.cons.f = x.cons.f || {}; x.cons.c = x.cons.c || {}; x.cons.rel = x.cons.rel || [];
  x.weight = x.weight || 1;
  return x;
}

export const EVENTS = [
  ...ny1, ...ny2, ...ny3,
  ...v1, ...v2, ...v3,
  ...cr1, ...cr2,
  ...so1, ...so2,
  ...su1, ...su2,
  ...ph1, ...ph2,
  ...fa1, ...fa2,
].map(normEvent);

export const RUMORS = [...r1, ...r2].map(r => ({ ...r, districts: !r.districts || r.districts.includes('any') ? [...DISTRICT_IDS] : r.districts, effect: r.effect || {} }));

export const PERSONAL_EVENTS = [...pv, ...pk, ...pc, ...pp, ...pr].map(e => {
  const x = normEvent(e);
  x.cat = 'personal';
  x.districts = [...DISTRICT_IDS];
  x.periods = [...PERIOD_IDS];
  x.stat = null; x.min = 0; x.max = 5;
  x.reqLine = x.character;
  x.personal = true;
  return x;
});

export const ALL_EVENTS = [...EVENTS, ...PERSONAL_EVENTS];
export const EVENTS_BY_ID = Object.fromEntries(ALL_EVENTS.map(e => [e.id, e]));
export const RUMORS_BY_ID = Object.fromEntries(RUMORS.map(r => [r.id, r]));

export function validate() {
  const errs = [];
  const req = ['id', 'title', 'cat', 'districts', 'periods', 'danger', 'masq', 'stat', 'min', 'max', 'cooldown', 'repeat', 'triggers', 'participants', 'hook', 'desc', 'gm', 'knows', 'options', 'checks', 'outcomes', 'cons', 'followUp', 'clues'];
  const seen = new Set();
  const catPrefix = { street: 'NY-', vampire: 'V-', crime: 'CR-', social: 'SO-', supernatural: 'SU-', police: 'PH-', faction: 'FA-' };
  for (const e of EVENTS) {
    for (const f of req) if (e[f] === undefined || e[f] === null || e[f] === '' || (Array.isArray(e[f]) && e[f].length === 0 && f !== 'followUp')) errs.push(`${e.id}: missing ${f}`);
    if (seen.has(e.id)) errs.push(`duplicate id ${e.id}`);
    seen.add(e.id);
    if (!e.id.startsWith(catPrefix[e.cat])) errs.push(`${e.id}: wrong prefix for ${e.cat}`);
    if (!CATEGORY_NAMES[e.cat]) errs.push(`${e.id}: bad cat`);
    for (const d of e.districts) if (!DISTRICT_IDS.includes(d)) errs.push(`${e.id}: bad district ${d}`);
    for (const p of e.periods) if (!PERIOD_IDS.includes(p)) errs.push(`${e.id}: bad period ${p}`);
    if (!e.knows || !e.knows.t || !e.knows.p || !e.knows.f) errs.push(`${e.id}: knows must have t/p/f`);
    if (e.options.length < 3) errs.push(`${e.id}: less than 3 options`);
    if (!e.outcomes.s || !e.outcomes.p || !e.outcomes.f) errs.push(`${e.id}: outcomes need s/p/f`);
    if (e.checks.length < 1) errs.push(`${e.id}: no checks`);
    for (const fu of e.followUp) if (!EVENTS_BY_ID[fu] && !RUMORS_BY_ID[fu]) errs.push(`${e.id}: followUp ${fu} unknown`);
    for (const r of e.cons.rel || []) if (!Array.isArray(r) || r.length < 3) errs.push(`${e.id}: bad rel`);
    for (const k of Object.keys(e.cons.d || {})) if (k !== 'crim' && k !== 'camarilla' && k !== 'anarch' && k !== 'sabbat' && k !== 'hunters' && k !== 'masquerade' && k !== 'tension' && k !== 'police') errs.push(`${e.id}: bad district stat ${k}`);
    for (const k of Object.keys(e.cons.c || {})) if (!CLOCK_NAMES[k]) errs.push(`${e.id}: bad clock ${k}`);
    for (const k of Object.keys(e.cons.f || {})) if (!FACTION_NAMES[k]) errs.push(`${e.id}: bad faction ${k}`);
  }
  for (const c of CATEGORIES) {
    const list = EVENTS.filter(e => e.cat === c.id);
    const expect = c.baseWeight;
    if (list.length !== expect) errs.push(`category ${c.id}: ${list.length} events, expected ${expect}`);
  }
  const seenR = new Set();
  for (const r of RUMORS) {
    for (const f of ['id', 'cat', 'text', 'source', 'districts', 'truth', 'content', 'reason', 'effect', 'confirm']) if (r[f] === undefined || r[f] === null || r[f] === '') errs.push(`${r.id}: missing ${f}`);
    if (seenR.has(r.id)) errs.push(`duplicate rumor ${r.id}`);
    seenR.add(r.id);
    if (!(r.truth >= 1 && r.truth <= 5)) errs.push(`${r.id}: bad truth`);
    for (const d of r.districts) if (!DISTRICT_IDS.includes(d)) errs.push(`${r.id}: bad district ${d}`);
  }
  const rcount = { vampire: 15, crime: 10, social: 10, supernatural: 5, police: 5, faction: 5 };
  for (const [k, n] of Object.entries(rcount)) { const c = RUMORS.filter(r => r.cat === k).length; if (c !== n) errs.push(`rumors ${k}: ${c} != ${n}`); }
  for (const ch of CHARACTERS) {
    const n = PERSONAL_EVENTS.filter(e => e.character === ch.id).length;
    if (n < 5 || n > 10) errs.push(`personal ${ch.id}: ${n} events`);
  }
  for (const e of PERSONAL_EVENTS) {
    for (const f of ['id', 'character', 'title', 'hook', 'desc', 'gm', 'options', 'checks', 'outcomes', 'cons', 'repeat', 'cooldown']) if (e[f] === undefined || e[f] === null || e[f] === '') errs.push(`${e.id}: missing ${f}`);
    if (!CHARACTERS.find(c => c.id === e.character)) errs.push(`${e.id}: bad character`);
    if (seen.has(e.id)) errs.push(`duplicate id ${e.id}`);
    seen.add(e.id);
  }
  for (const d of DISTRICTS) for (const k of ['crim', 'camarilla', 'anarch', 'sabbat', 'hunters', 'masquerade', 'tension', 'police']) if (!(d.stats[k] >= 2 && d.stats[k] <= 3)) errs.push(`district ${d.id}: initial stat ${k}=${d.stats[k]} not neutral 2-3`);
  for (const f of FACTIONS) if (Object.keys(f.initial.territory).length !== 8) errs.push(`faction ${f.id}: territory incomplete`);
  return errs;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('catalog.mjs')) {
  const e = validate();
  console.log('EVENTS', EVENTS.length, 'PERSONAL', PERSONAL_EVENTS.length, 'RUMORS', RUMORS.length);
  const byCat = {}; for (const ev of EVENTS) byCat[ev.cat] = (byCat[ev.cat] || 0) + 1;
  console.log('BY CAT', JSON.stringify(byCat));
  const byCh = {}; for (const ev of PERSONAL_EVENTS) byCh[ev.character] = (byCh[ev.character] || 0) + 1;
  console.log('PERSONAL BY CHAR', JSON.stringify(byCh));
  if (e.length) { console.log('ERRORS', e.length); for (const x of e) console.log(' -', x); process.exit(1); }
  console.log('VALIDATION OK');
}
