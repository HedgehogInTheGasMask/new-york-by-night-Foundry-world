import { ClassicLevel } from 'classic-level';
const db = new ClassicLevel('build/world-v3/data/actors', { keyEncoding: 'buffer', valueEncoding: 'buffer' });
await db.open();
const want = /кёрн|керн|джон клэр|джон клер/i;
for await (const [k, v] of db.iterator()) {
  if (!/^!actors![^.]+$/.test(k.toString('utf8'))) continue;
  const d = JSON.parse(v.toString('utf8'));
  if (!want.test(d.name)) continue;
  console.log(JSON.stringify({ name: d.name, id: d._id, type: d.type, folder: d.folder, img: d.img,
    token: d.prototypeToken?.texture?.src, tokenName: d.prototypeToken?.name,
    variants: (d.flags?.['token-variants']?.variants ?? []).map(x => x.imgSrc), items: (d.items ?? []).length }, null, 1));
}
await db.close();
