import fs from 'node:fs';
const dir = new URL('.', import.meta.url);
const all = [];
for (const f of fs.readdirSync(dir).filter(f => /^(events-|personal-|rumors-)/.test(f) && f.endsWith('.mjs'))) {
  try { const m = await import('./' + f); const arr = m.default || []; for (const x of arr) all.push(Object.assign({ _file: f }, x)); } catch (e) { console.log('ERR', f, e.message); }
}
const byId = Object.fromEntries(all.map(x => [x.id, x]));
const pick = (e) => e ? JSON.stringify({ rep: e.repeat, cat: e.cat, stat: e.stat, min: e.min, max: e.max, reqLine: e.reqLine, reqClock: e.reqClock, forbidClock: e.forbidClock, districts: e.districts, periods: e.periods, cd: e.cooldown, boost: e.boost, personal: e.personal, character: e.character }) : 'MISSING';
for (const id of ['NY-002', 'V-019', 'FA-002', 'FA-003', 'SU-009', 'PH-007', 'CR-002', 'FA-005', 'SU-002', 'PE-RION-01', 'PE-CHM-01']) console.log(id, pick(byId[id]));
console.log('R-001', JSON.stringify({ districts: byId['R-001']?.districts, effect: byId['R-001']?.effect, text: String(byId['R-001']?.text || '').slice(0, 40) }));
console.log('R-050', JSON.stringify({ districts: byId['R-050']?.districts, effect: byId['R-050']?.effect, text: String(byId['R-050']?.text || '').slice(0, 40), content: String(byId['R-050']?.content || '').slice(0, 40) }));
console.log('unique', all.filter(x => x.repeat === 'unique').map(x => x.id).join(','));
console.log('personal', ['vasyan', 'kid', 'chmorg', 'penislav', 'rion'].map(k => k + '=' + all.filter(x => x.character === k).length).join(' '));
console.log('rumor sample keys', Object.keys(byId['R-001'] || {}).join(','));
