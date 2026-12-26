// Splices v1.1 replacement blocks into part5-dashboard.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const eng = path.join(here, 'engine');
const patch = (name) => fs.readFileSync(path.join(here, 'patches', name), 'utf8');
let src = fs.readFileSync(path.join(eng, 'part5-dashboard.js'), 'utf8');
function splice(startMarker, endMarker, replacement, label) {
  const a = src.indexOf(startMarker);
  if (a < 0) throw new Error('start marker not found: ' + label + ' :: ' + startMarker);
  const b = endMarker === null ? src.length : src.indexOf(endMarker, a + startMarker.length);
  if (b < 0) throw new Error('end marker not found: ' + label + ' :: ' + endMarker);
  src = src.slice(0, a) + replacement + src.slice(b);
  console.log('spliced', label, 'removed', b - a, 'chars, added', replacement.length);
}
splice('const TABS = [', 'function avgStat(st, key)', patch('q_tabs.txt'), 'tabs');
splice('function tabOverview(st) {', 'function tabEvents(st) {', patch('q_overview.txt'), 'overview');
splice('function tabEvents(st) {', 'function tabDistricts(st) {', patch('q_events.txt'), 'events+unique');
splice('function tabNpc(st) {', 'function tabRumors(st) {', patch('q_npc.txt'), 'npc');
splice('function tabHistory(st) {', 'function tabSettings(st) {', patch('q_history.txt'), 'history');
splice('class SimDashboard extends ApplicationV2 {', '// --------------------------------------------------------------- API ----', patch('q_dash.txt'), 'dashboard class + openDashboard');
splice('// --------------------------------------------------------------- API ----', null, patch('q_api.txt'), 'api');
fs.writeFileSync(path.join(eng, 'part5-dashboard.js'), src);
console.log('part5 written', src.length, 'chars');
