// Builds the engine source from parts and syntax-checks it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const parts = ['part1-core.js', 'part2-engine.js', 'part3-dialogs.js', 'part4-flows.js', 'part6-nightly.js', 'part5-dashboard.js', 'part7-vault.js'];
const src = '\n// ===== vendor-crypto (@noble/ciphers 1.3.0 + @noble/hashes 1.8.2, MIT — pure-JS AES-256-GCM + PBKDF2-SHA-256 fallback for non-secure HTTP origins) =====\n' + fs.readFileSync(path.join(here, 'vendor-crypto/bundle.js'), 'utf8') + '\n' + parts.map(p => `\n// ===== ${p} =====\n` + fs.readFileSync(path.join(here, 'engine', p), 'utf8')).join('\n');
const outDir = path.resolve(here, '../../work/cs-src');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'engine.js'), src);
try { new Function(src); console.log('SYNTAX OK', src.length, 'chars'); }
catch (e) { console.error('SYNTAX ERROR', e.message); process.exit(1); }
