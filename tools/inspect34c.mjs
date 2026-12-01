import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = path.resolve(ROOT, '..', 'audit/live34');
const DATA = path.join(ROOT, 'build/world-v3/data');

const readCol = async (dir) => {
  const out = [];
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  try { for await (const [k, v] of db.iterator()) out.push([k.toString('utf8'), JSON.parse(v.toString('utf8'))]); } finally { await db.close(); }
  return out;
};

// scene noise check
const liveScenes = JSON.parse(fs.readFileSync(path.join(LIVE, 'Scene.json'), 'utf8')).docs;
const ny = liveScenes.find(s => s._id === 'Uicwxtf2pNEmjfaS');
const rawScenes = await readCol(path.join(DATA, 'scenes'));
const buildNy = rawScenes.find(([k]) => k === '!scenes!Uicwxtf2pNEmjfaS')?.[1];
const bTok = rawScenes.find(([k]) => k === '!scenes.tokens!Uicwxtf2pNEmjfaS.1YFWlfY44OQdccli')?.[1];
const lTok = ny.tokens.find(t => t._id === '1YFWlfY44OQdccli');
console.log('delta build:', JSON.stringify(bTok.delta), '\ndelta live :', JSON.stringify(lTok.delta));
const bReg = buildNy.regions?.find(r => r._id === 'l2a6ptAglP3nX3yQ');
const lReg = ny.regions?.find(r => r._id === 'l2a6ptAglP3nX3yQ');
console.log('region build behaviors:', JSON.stringify(bReg?.behaviors), '\nregion live  behaviors:', JSON.stringify(lReg?.behaviors));

// settings
const buildSettings = new Map((await readCol(path.join(DATA, 'settings'))).filter(([k]) => !k.includes('.')).map(([, v]) => [v._id, v]));
const liveSettings = JSON.parse(fs.readFileSync(path.join(LIVE, 'Setting.json'), 'utf8')).docs;
const tvaLive = liveSettings.find(s => s.key === 'token-variants.settings');
const tvaBuild = [...buildSettings.values()].find(s => s.key === 'token-variants.settings');
const pretty = (s) => { try { return JSON.parse(s.value); } catch { return s.value; } };
console.log('\n=== TVA settings LIVE ==='); console.log(JSON.stringify(pretty(tvaLive), null, 1));
console.log('\n=== TVA settings BUILD ==='); console.log(JSON.stringify(pretty(tvaBuild), null, 1));

console.log('\n=== moduleConfiguration diff ===');
const mcL = JSON.parse(pretty(liveSettings.find(s => s.key === 'core.moduleConfiguration')));
const mcB = JSON.parse(pretty([...buildSettings.values()].find(s => s.key === 'core.moduleConfiguration')));
for (const k of new Set([...Object.keys(mcL), ...Object.keys(mcB)])) if (mcL[k] !== mcB[k]) console.log(k, 'build=', mcB[k], 'live=', mcL[k]);

// chat portrait
console.log('\n=== settings keys mentioning portrait ===');
for (const s of liveSettings) if (/portrait/i.test(s.key)) console.log('live', s.key, JSON.stringify(s.value).slice(0, 300));
for (const s of buildSettings.values()) if (/portrait/i.test(s.key)) console.log('build', s.key, JSON.stringify(s.value).slice(0, 300));

// world modules
const world = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/world-v3/world.json'), 'utf8'));
console.log('\n=== world.json modules/relationships ==='); console.log(JSON.stringify(world.modules ?? world.relationships, null, 1).slice(0, 1500));

// users
const users = JSON.parse(fs.readFileSync(path.join(LIVE, 'User.json'), 'utf8')).docs;
console.log('\n=== live users (password presence only) ===');
for (const u of users) console.log(u.name, 'role', u.role, 'pw?', (u.password ?? '').length, 'salt?', (u.passwordSalt ?? '').length, 'avatar', u.avatar ?? '-');
