// Full teleport audit for the Особняк scenes: every region, its behaviours, the
// destination scene/region and whether both sides line up.
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const ROOT = path.resolve(import.meta.dir, '..');
const db = new ClassicLevel(path.join(ROOT, 'build/world-v3/data/scenes'), { keyEncoding: 'buffer', valueEncoding: 'buffer' });
await db.open();
const docs = new Map();
for await (const [k, v] of db.iterator()) docs.set(k.toString('utf8'), JSON.parse(v.toString('utf8')));
await db.close();

const scenes = [...docs.entries()].filter(([k]) => /^!scenes![^.]+$/.test(k)).map(([, d]) => d);
const byId = new Map(scenes.map(s => [s._id, s]));
const regions = new Map();
for (const [k, d] of docs) {
  const m = /^!scenes\.regions!([^.]+)\.([^.]+)$/.exec(k);
  if (m) regions.set(`${m[1]}.${m[2]}`, d);
}
const behaviors = new Map();
for (const [k, d] of docs) {
  const m = /^!scenes\.regions\.behaviors!([^.]+)\.([^.]+)\.([^.]+)$/.exec(k);
  if (m) behaviors.set(`${m[1]}.${m[2]}.${m[3]}`, d);
}

console.log('regions', regions.size, 'behaviors', behaviors.size);
const parseDest = (dest) => {
  const m = /^Scene\.([^.]+)(?:\.Region\.([^.]+))?$/.exec(dest ?? '');
  return m ? { scene: m[1], region: m[2] ?? null } : null;
};

const estateScenes = scenes.filter(s => ['Заброшенный особняк — 1 этаж', 'Заброшенный особняк — 2 этаж', 'Заброшенный особняк — Подвал'].includes(s.name));
for (const s of estateScenes) {
  console.log(`\n##### ${s.name} [${s._id}]`);
  const own = [...regions.entries()].filter(([k]) => k.startsWith(`${s._id}.`)).map(([k, d]) => ({ key: k, ...d }));
  own.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  for (const r of own) {
    const ids = r.behaviors ?? [];
    if (!ids.length) { console.log(`  ${r.name} [${r._id}] — нет поведений`); continue; }
    for (const bid of ids) {
      const b = behaviors.get(`${s._id}.${r._id}.${bid}`);
      if (!b) { console.log(`  ${r.name} [${r._id}] — поведение ${bid} ОТСУТСТВУЕТ`); continue; }
      const dest = b.system?.destination ?? null;
      const p = parseDest(dest);
      const dScene = p ? byId.get(p.scene) : null;
      const dRegion = p?.region ? regions.get(`${p.scene}.${p.region}`) : null;
      const back = dRegion ? [...regions.entries()].filter(([k, rr]) => k.startsWith(`${p.scene}.`) && rr._id === dRegion._id) : [];
      void back;
      console.log(JSON.stringify({
        region: r.name, regionId: r._id, behaviorId: bid, type: b.type, disabled: b.disabled,
        destination: dest,
        destScene: dScene?.name ?? 'НЕТ СЦЕНЫ',
        destRegion: p?.region ? (dRegion?.name ?? 'НЕТ РЕГИОНА') : null,
      }));
    }
  }
}

// reciprocity: for each teleport, does the destination region teleport back here?
console.log('\n##### reciprocity');
for (const [key, b] of behaviors) {
  if (b.type !== 'teleportToken') continue;
  const [sid, rid, bid] = key.split('.');
  void bid;
  const src = regions.get(`${sid}.${rid}`);
  const p = parseDest(b.system?.destination);
  if (!p?.region) { console.log(`!! ${byId.get(sid)?.name} / ${src?.name}: destination without region (${b.system?.destination})`); continue; }
  const destRegion = regions.get(`${p.scene}.${p.region}`);
  const backIds = destRegion?.behaviors ?? [];
  const back = backIds.map(x => behaviors.get(`${p.scene}.${p.region}.${x}`)).filter(Boolean);
  const backTo = back.find(x => parseDest(x.system?.destination ?? '')?.scene === sid && parseDest(x.system?.destination ?? '')?.region === rid);
  if (!backTo) {
    console.log(`NO RETURN: ${byId.get(sid)?.name} / ${src?.name} → ${byId.get(p.scene)?.name} / ${destRegion?.name ?? '?'} (dest disabled: ${b.disabled})`);
  } else if (backTo.disabled || b.disabled) {
    console.log(`DISABLED: ${byId.get(sid)?.name} / ${src?.name} → ${byId.get(p.scene)?.name} / ${destRegion?.name} (there ${b.disabled}, back ${backTo.disabled})`);
  }
}
