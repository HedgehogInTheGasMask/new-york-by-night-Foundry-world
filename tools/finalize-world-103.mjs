// Remove the mansion scenes from the world (they ship in goldwater-scenes),
// add the new module as a required dependency and bump the assets module.
import fs from 'node:fs';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const WORLD = path.resolve('build/world-v103');
const MANSION = ['22hOuhTHzJPzLTeb', '776xRcjVfnnwb6FP', 'LjGh960GZ2uafGI0'];
const FOLDER = 'hvXQMzYKNxpmZzxk';
const OPEN = (d) => new ClassicLevel(d, { keyEncoding: 'utf8', valueEncoding: 'utf8' });

{
  const dir = path.join(WORLD, 'data/scenes');
  const db = OPEN(dir); await db.open();
  const keys = [];
  for await (const [k] of db.iterator()) {
    if (MANSION.some((id) => k.includes(id))) keys.push(k);
  }
  for (const k of keys) await db.del(k);
  await db.close();
  console.log('scene keys removed:', keys.length);
}
{
  const dir = path.join(WORLD, 'data/folders');
  const db = OPEN(dir); await db.open();
  await db.del(`!folders!${FOLDER}`);
  await db.close();
  console.log('mansion folder removed');
}
{
  const f = path.join(WORLD, 'world.json');
  const w = JSON.parse(fs.readFileSync(f, 'utf8'));
  w.version = '1.0.3';
  w.relationships = w.relationships || {};
  const req = w.relationships.requires = w.relationships.requires || [];
  let assets = req.find((r) => r.id === 'goldwater-assets');
  if (!assets) { assets = { id: 'goldwater-assets', type: 'module' }; req.push(assets); }
  assets.compatibility = { minimum: '1.3.0', verified: '1.3.0' };
  assets.manifest = 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/module.json';
  if (!req.some((r) => r.id === 'goldwater-scenes')) {
    req.push({
      id: 'goldwater-scenes', type: 'module', reason: 'Ночные улицы и заброшенный особняк: карты, переходы, население и случайные встречи.',
      manifest: 'https://github.com/HedgehogInTheGasMask/goldwater-scenes/releases/latest/download/module.json',
      compatibility: { minimum: '1.0.0', verified: '1.0.0' },
    });
  }
  fs.writeFileSync(f, JSON.stringify(w, null, 2) + '\n');
  console.log('world relationships updated');
}
{
  const f = path.resolve('build/goldwater-assets/module.json');
  const m = JSON.parse(fs.readFileSync(f, 'utf8'));
  m.version = '1.3.0';
  fs.writeFileSync(f, JSON.stringify(m, null, 2) + '\n');
  console.log('goldwater-assets version', m.version);
}
