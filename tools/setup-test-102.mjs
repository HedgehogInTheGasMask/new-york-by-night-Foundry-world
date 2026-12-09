import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { unzip } from './unzip-utf8.mjs';

const ROOT = path.resolve('test-foundry');
const V = path.join(ROOT, 'v102');
fs.rmSync(V, { recursive: true, force: true });
fs.mkdirSync(path.join(V, 'Config'), { recursive: true });
fs.mkdirSync(path.join(V, 'Data/worlds'), { recursive: true });
fs.mkdirSync(path.join(V, 'Data/modules'), { recursive: true });
fs.mkdirSync(path.join(V, 'Data/systems'), { recursive: true });
for (const f of ['license.json', 'options.json']) fs.copyFileSync(path.join(ROOT, 'v100/Config', f), path.join(V, 'Config', f));
unzip(path.resolve('dist/v1.0.2/world.zip'), path.join(V, 'Data/worlds/goldwater-cuckold'));
unzip(path.resolve('dist/v1.0.2/goldwater-assets.zip'), path.join(V, 'Data/modules'));
try {
  execFileSync('cmd', ['/c', 'mklink', '/J', path.join(V, 'Data/systems'), path.join(ROOT, 'v100/Data/systems')], { stdio: 'ignore' });
} catch {
  fs.cpSync(path.join(ROOT, 'v100/Data/systems'), path.join(V, 'Data/systems'), { recursive: true });
}
console.log('ready', V, JSON.parse(fs.readFileSync(path.join(V, 'Data/worlds/goldwater-cuckold/world.json'), 'utf8')).version);
