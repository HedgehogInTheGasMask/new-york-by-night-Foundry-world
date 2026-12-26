// Splices v1.1 replacement blocks into part3-dialogs.js between exact markers.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const eng = path.join(here, 'engine');
const patch = (name) => fs.readFileSync(path.join(here, 'patches', name), 'utf8');
let src = fs.readFileSync(path.join(eng, 'part3-dialogs.js'), 'utf8');
function splice(startMarker, endMarker, replacement, label) {
  const a = src.indexOf(startMarker);
  if (a < 0) throw new Error('start marker not found: ' + label + ' :: ' + startMarker);
  const b = src.indexOf(endMarker, a + startMarker.length);
  if (b < 0) throw new Error('end marker not found: ' + label + ' :: ' + endMarker);
  src = src.slice(0, a) + replacement + src.slice(b);
  console.log('spliced', label, 'removed', b - a, 'chars, added', replacement.length);
}
splice('// -------------------------------------------------------------- setup ----', '// ------------------------------------------------------- player hook ----', patch('p_setup.txt'), 'setup');
splice('async function publishPlayerHook(record) {', '// --------------------------------------------------------- proposal view ----', patch('p_publish.txt'), 'publish');
splice('function proposalCard(rec, ev, compact = false) {', 'async function setRecordStatus(st, rec, status) {', patch('p_proposalcard.txt'), 'proposalCard');
splice('async function setRecordStatus(st, rec, status) {', 'async function openProposal(st, rec, refresh) {', patch('p_setrecord.txt'), 'setRecordStatus');
fs.writeFileSync(path.join(eng, 'part3-dialogs.js'), src);
console.log('part3 written', src.length, 'chars');
