// Full 3.7.0 package on the Desktop: world.zip + manifests + module + fxmaster + checksums + docs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const BUILD = path.resolve('build/world-v37');
const DIST = path.resolve('dist');
const OUT = 'C:/Users/user1/Desktop/Goldwater cuckold 3.7.0';
const VERSION = '3.7.0';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
if (desc.id !== 'goldwater-cuckold') throw new Error('unexpected world id: ' + desc.id);
if (desc.version !== VERSION) throw new Error('world.json version is ' + desc.version);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// release manifest for Foundry
const manifest = {
  ...desc,
  type: 'world',
  manifest: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json',
  download: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.zip',
};
delete manifest.lastPlayed;
delete manifest.playtime;
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(manifest, null, 2) + '\n');

const zipInfo = makeZip(path.join(OUT, 'world.zip'), BUILD);
for (const f of ['module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip']) {
  fs.copyFileSync(path.join(DIST, f), path.join(OUT, f));
}
fs.copyFileSync(path.resolve('docs/RELEASE-NOTES-3.7.0.md'), path.join(OUT, 'RELEASE-NOTES.md'));

const worldSha = sha(path.join(OUT, 'world.zip'));
const mb = (f) => (fs.statSync(path.join(OUT, f)).size / 1048576).toFixed(1);
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${worldSha}  world.zip\n`);

fs.writeFileSync(path.join(OUT, 'README.txt'), `GOLDWATER CUCKOLD 3.7.0 — ПАКЕТ ОБНОВЛЕНИЯ
========================================

Состав папки
------------
world.zip             — мир (${mb('world.zip')} МиБ, ${zipInfo.files} файлов)
world.json            — манифест мира (Manifest URL для Foundry)
module.json           — манифест модуля goldwater-assets 1.0.0
goldwater-assets.zip  — модуль с графикой/музыкой/видео (${mb('goldwater-assets.zip')} МиБ)
fxmaster.json         — манифест модуля fxmaster 5.0.1
fxmaster-5.0.1.zip    — модуль fxmaster 5.0.1
RELEASE-NOTES.md      — что изменилось в 3.7.0
SHA256SUMS.txt        — контрольные суммы всех файлов
README.txt            — этот файл

Установка мира
--------------
1. Распаковать world.zip в Data/worlds/goldwater-cuckold
   На верхнем уровне архива: world.json, data/, packs/, assets/
2. Установить модули («Установить модуль» → «Манифест-URL»):
   - goldwater-assets 1.0.0 — module.json или goldwater-assets.zip
   - fxmaster 5.0.1 — fxmaster.json или fxmaster-5.0.1.zip
3. Система: worldofdarkness 4.2.12, Foundry VTT 12.331.
4. Включить оба модуля в настройках мира.

Проверка целостности
--------------------
world.zip SHA-256: ${worldSha}
Полный список: SHA256SUMS.txt

Ссылки релиза
-------------
https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.7.0
`);

const order = ['world.zip', 'world.json', 'module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip', 'RELEASE-NOTES.md', 'README.txt'];
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), order.map((f) => `${sha(path.join(OUT, f))}  ${f}`).join('\n') + '\n');

const files = fs.readdirSync(OUT).sort().map((f) => ({ f, bytes: fs.statSync(path.join(OUT, f)).size, sha256: sha(path.join(OUT, f)) }));
const result = { version: VERSION, OUT, zipInfo, worldSha, files };
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync('audit/package-37.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
