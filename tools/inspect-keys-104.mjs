import path from 'node:path';
import fs from 'node:fs';
import { ClassicLevel } from 'classic-level';
const W = path.resolve('build/world-v103');
for (const coll of fs.readdirSync(path.join(W,'data'))) {
  const dir = path.join(W,'data',coll);
  if (!fs.statSync(dir).isDirectory()) continue;
  const db = new ClassicLevel(dir,{keyEncoding:'utf8',valueEncoding:'utf8'});
  await db.open();
  const keys=[]; let sample=null;
  for await (const [k,v] of db.iterator()) { if(keys.length<12) keys.push(k); if(!sample && /^![a-z]+![^.]+$/.test(k)) sample=v; }
  await db.close();
  console.log('==',coll,'keys sample:',keys.join(' | '));
  if(coll==='actors') { const o=JSON.parse(sample); console.log('actor keys:',Object.keys(o).join(','), 'has items field:', Array.isArray(o.items), 'len', o.items?.length); }
  if(coll==='scenes') { const o=JSON.parse(sample); console.log('scene keys:',Object.keys(o).join(','), 'tokens field:', Array.isArray(o.tokens)?o.tokens.length:o.tokens); }
  if(coll==='settings') { const first=keys[0]; const db2=new ClassicLevel(dir,{keyEncoding:'utf8',valueEncoding:'utf8'}); await db2.open(); console.log('setting keys:', [...(await db2.keys().all())].slice(0,60).join(' | ')); await db2.close(); break; }
}
const P = path.join(W,'packs');
if (fs.existsSync(P)) for (const pk of fs.readdirSync(P)) {
  const dir = path.join(P,pk);
  const db = new ClassicLevel(dir,{keyEncoding:'utf8',valueEncoding:'utf8'}); await db.open();
  const keys=[]; let n=0; for await (const [k] of db.iterator()) { if(keys.length<6) keys.push(k); n++; }
  await db.close(); console.log('== pack',pk,'keys',n,keys.join(' | '));
}
