// Splices the v1.1 main instruction into render.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
let src = fs.readFileSync(path.join(here, 'render.mjs'), 'utf8');
const a = src.indexOf('export function mainInstructionHtml() {');
const b = src.indexOf('export function v20Html() {', a);
if (a < 0 || b < 0) throw new Error('markers not found');
const rep = fs.readFileSync(path.join(here, 'patches', 'r_main.txt'), 'utf8');
src = src.slice(0, a) + rep + src.slice(b);
fs.writeFileSync(path.join(here, 'render.mjs'), src);
console.log('render.mjs updated, old block', b - a, 'new', rep.length);
