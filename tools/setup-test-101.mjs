import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { unzip } from './unzip-utf8.mjs';

const ROOT = path.resolve('test-foundry');
const V101 = path.join(ROOT, 'v101');
fs.rmSync(V101, { recursive: true, force: true });
fs.mkdirSync(path.join(V101, 'Config'), { recursive: true });
fs.mkdirSync(path.join(V101, 'Data/worlds'), { recursive: true });
fs.mkdirSync(path.join(V101, 'Data/modules'), { recursive: true });
fs.mkdirSync(path.join(V101, 'Data/systems'), { recursive: true });
for (const f of ['license.json', 'options.json']) fs.copyFileSync(path.join(ROOT, 'v100/Config', f), path.join(V101, 'Config', f));

unzip(path.resolve('dist/v1.0.1/world.zip'), path.join(V101, 'Data/worlds/goldwater-cuckold'));
unzip(path.resolve('dist/v1.0.1/goldwater-assets.zip'), path.join(V101, 'Data/modules'));

const link = (target, linkPath) => {
  try {
    execFileSync('cmd', ['/c', 'mklink', '/J', linkPath, target], { stdio: 'ignore' });
  } catch (e) {
    fs.cpSync(target, linkPath, { recursive: true });
  }
};
link(path.join(ROOT, 'v100/Data/systems'), path.join(V101, 'Data/systems'));
console.log('test world ready at', V101);
console.log('world.json version', JSON.parse(fs.readFileSync(path.join(V101, 'Data/worlds/goldwater-cuckold/world.json'), 'utf8')).version);
