// Full 3.6.0 package: world + module + fxmaster + checksums + instructions.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeZip } from './zip.mjs';

const BUILD = path.resolve('build/world-v36');
const DIST = path.resolve('dist');
const OUT = 'C:/Users/user1/Desktop/Goldwater cuckold 3.6.0';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// 1. world.json release manifest (same shape as previous releases)
const desc = JSON.parse(fs.readFileSync(path.join(BUILD, 'world.json'), 'utf8'));
if (desc.id !== 'goldwater-cuckold') throw new Error('unexpected world id: ' + desc.id);
if (desc.version !== '3.6.0') throw new Error('world.json version is ' + desc.version + ', expected 3.6.0');
const manifest = {
  ...desc,
  type: 'world',
  manifest: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json',
  download: 'https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.zip',
};
delete manifest.lastPlayed;
delete manifest.playtime;
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(manifest, null, 2) + '\n');

// 2. world.zip straight from the build tree
const zipInfo = makeZip(path.join(OUT, 'world.zip'), BUILD);

// 3. module + fxmaster files exactly as released before
for (const f of ['module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip']) {
  fs.copyFileSync(path.join(DIST, f), path.join(OUT, f));
}

// 4. release notes
fs.copyFileSync(path.resolve('docs/RELEASE-NOTES-3.6.0.md'), path.join(OUT, 'RELEASE-NOTES.md'));

// 5. per-file checksums
const order = ['world.zip', 'world.json', 'module.json', 'goldwater-assets.zip', 'fxmaster.json', 'fxmaster-5.0.1.zip', 'RELEASE-NOTES.md', 'README.txt'];
const lines = [];
for (const f of order) lines.push(`${sha(path.join(OUT, f))}  ${f}`);
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), lines.join('\n') + '\n');

// 6. human instructions
const worldSha = sha(path.join(OUT, 'world.zip'));
const readme = `GOLDWATER CUCKOLD 3.6.0 — ПАКЕТ ОБНОВЛЕНИЯ
========================================

Состав папки
------------
world.zip             — сам мир (${(fs.statSync(path.join(OUT, 'world.zip')).size / 1048576).toFixed(1)} МиБ, ${zipInfo.files} файлов)
world.json            — манифест мира для Foundry (обновления/установка по ссылке)
module.json           — манифест модуля goldwater-assets 1.0.0
goldwater-assets.zip  — модуль с графикой/музыкой/видео (${(fs.statSync(path.join(OUT, 'goldwater-assets.zip')).size / 1048576).toFixed(1)} МиБ)
fxmaster.json         — манифест модуля fxmaster 5.0.1
fxmaster-5.0.1.zip    — модуль fxmaster 5.0.1
RELEASE-NOTES.md      — что изменилось в 3.6.0
SHA256SUMS.txt        — контрольные суммы всех файлов
README.txt            — этот файл

Установка мира
--------------
1. Распаковать world.zip в Data/worlds/goldwater-cuckold
   На верхнем уровне архива: world.json, data/, packs/, assets/
2. Установить модули (по одному, через «Установить модуль» → «Манифест-URL»):
   - goldwater-assets 1.0.0 — из module.json или goldwater-assets.zip
   - fxmaster 5.0.1 — из fxmaster.json или fxmaster-5.0.1.zip
3. Система: worldofdarkness 4.2.12, Foundry VTT 12.331.
4. Включить оба модуля в настройках мира.

Проверка целостности
--------------------
world.zip SHA-256: ${worldSha}
Полный список: SHA256SUMS.txt

Ссылки релиза
-------------
https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.6.0
`;
fs.writeFileSync(path.join(OUT, 'README.txt'), readme);
fs.writeFileSync(path.join(OUT, 'world.zip.sha256'), `${worldSha}  world.zip\n`);

const files = fs.readdirSync(OUT).sort().map((f) => ({ f, bytes: fs.statSync(path.join(OUT, f)).size }));
const result = { OUT, zipInfo, worldSha, files };
fs.mkdirSync(path.resolve('audit'), { recursive: true });
fs.writeFileSync(path.resolve('audit/package-36-full.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
