import fs from 'node:fs';
import path from 'node:path';
import { unzip } from './unzip-utf8.mjs';
const ROOT = path.resolve('test-foundry');
const V = path.join(ROOT, 'v104');
fs.rmSync(V, { recursive: true, force: true });
for (const d of ['Config', 'Data/worlds', 'Data/modules', 'Data/systems']) fs.mkdirSync(path.join(V, d), { recursive: true });
for (const f of ['license.json', 'options.json']) fs.copyFileSync(path.join(ROOT, 'v100/Config', f), path.join(V, 'Config', f));
unzip(path.resolve('dist/v1.0.3/world.zip'), path.join(V, 'Data/worlds/goldwater-cuckold'));
unzip(path.resolve('dist/v1.0.3/goldwater-assets.zip'), path.join(V, 'Data/modules/goldwater-assets'));
unzip(path.resolve('dist/goldwater-scenes/goldwater-scenes.zip'), path.join(V, 'Data/modules/goldwater-scenes'));
try { fs.symlinkSync(path.join(ROOT, 'v100/Data/systems'), path.join(V, 'Data/systems'), 'junction'); }
catch { fs.cpSync(path.join(ROOT, 'v100/Data/systems'), path.join(V, 'Data/systems'), { recursive: true }); }
console.log('ready', JSON.parse(fs.readFileSync(path.join(V, 'Data/worlds/goldwater-cuckold/world.json'), 'utf8')).version);
