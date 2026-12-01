// Fetch files that exist on the live world but not in the 3.4.0 build (world assets only).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build/world-v3');
const BASE = 'http://132.243.125.175:30000';
const PREFIX = 'worlds/goldwater-cuckold/';

const files = [
  'assets/portraits/ЧМОргенштерн алишероW.I.T.C.H..PNG',
  'assets/portraits/Пенислав Дристаярович портрет.PNG',
  'assets/tokens/vtm_ny2000/01_main/Пенислав Дристаярович top down токен.png',
  'assets/tokens/vtm_ny2000/01_main/Пенислав Дристаярович портретный токен.png',
  'assets/tokens/vtm_ny2000/03_nbn/vtm_ny2000_aisling_starbridge_noitems.png',
  'assets/tokens/vtm_ny2000/03_nbn/vtm_ny2000_sun_yang_noitems.png',
  'assets/v33/brute/aisha-white_topdown.png',
  'assets/v33/brute/eban-bouchard_topdown.png',
  'assets/v33/brute/jerry-smith_topdown.png',
  'assets/v33/brute/martin-kim_topdown.png',
  'assets/v33/brute/valeria-martinez_topdown.png',
  'assets/v33/brute/wolf_topdown.png',
];

for (const rel of files) {
  const url = `${BASE}/${PREFIX}${rel.split('/').map(encodeURIComponent).join('/')}`;
  const res = await fetch(url);
  if (!res.ok) { console.log('FAIL', res.status, rel); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  const out = path.join(BUILD, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buf);
  console.log('ok', buf.length, rel);
}
