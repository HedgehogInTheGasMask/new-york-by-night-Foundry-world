// Renumber GitHub releases onto SemVer: 4.0.0 -> 1.0.0 (the playable build), everything older -> 0.6.0..0.9.9.
// For every release it also rewrites world.json/module.json asset URLs, the body (changelog + manifest link)
// and creates/deletes the git tags so the old tags stop resolving.
import fs from 'node:fs';
import path from 'node:path';


const REPO = 'HedgehogInTheGasMask/new-york-by-night-Foundry-world';
const API = 'https://api.github.com';
const RAW = `https://github.com/${REPO}`;
const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) throw new Error('set GH_TOKEN (git credential fill | grep password)');
const H = { Authorization: `token ${TOKEN}`, 'User-Agent': 'goldwater-release-renumber' };

const DRY = process.argv.includes('--dry');

async function api(p, opts = {}) {
  const res = await fetch(API + p, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${p} -> ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// DELETE occasionally answers 404 for a moment right after an update; retry a few times.
async function del(p, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      await api(p, { method: 'DELETE' });
      return true;
    } catch (e) {
      if (!/-> 404/.test(e.message)) throw e;
      if (i === tries - 1) return false;
      await sleep(400 * (i + 1));
    }
  }
  return false;
}

async function tagSha(tag) {
  const ref = await api(`/repos/${REPO}/git/ref/tags/${tag}`);
  if (ref.object.type === 'tag') {
    const t = await api(`/repos/${REPO}/git/tags/${ref.object.sha}`);
    return t.object.sha;
  }
  return ref.object.sha;
}
async function createTag(tag, sha) {
  try {
    await api(`/repos/${REPO}/git/refs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: `refs/tags/${tag}`, sha }),
    });
  } catch (e) {
    if (!/already exists/i.test(e.message)) throw e;
  }
}
async function deleteTag(tag) {
  if (!(await del(`/repos/${REPO}/git/refs/tags/${tag}`))) console.log('  warn: old tag still present', tag);
}
async function downloadAsset(id) {
  const res = await fetch(`${API}/repos/${REPO}/releases/assets/${id}`, {
    headers: { ...H, Accept: 'application/octet-stream' },
  });
  if (!res.ok) throw new Error(`asset ${id} -> ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
async function deleteAsset(id) {
  if (!(await del(`/repos/${REPO}/releases/assets/${id}`))) throw new Error(`could not delete asset ${id}`);
}
async function uploadAsset(releaseId, name, buf) {
  const res = await fetch(
    `https://uploads.github.com/repos/${REPO}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`,
    {
      method: 'POST',
      headers: { ...H, 'Content-Type': 'application/octet-stream' },
      body: buf,
    },
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`upload ${name} -> ${res.status} ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

// ---- release texts -------------------------------------------------------

const manifestBlock = (v) =>
  `**Manifest URL для установки** (Setup → Game Worlds → Install World → Manifest URL):\n\n` +
  '```\n' + `${RAW}/releases/download/v${v}/world.json` + '\n```';

const FINAL = `# Goldwater cuckold 1.0.0

Первая версия, готовая к игре. Это та же сборка, что раньше называлась **4.0.0**: предыдущие
релизы переименованы в тестовые **0.6.0–0.9.9**, а рабочая версия получила номер **1.0.0**.

${manifestBlock('1.0.0')}

Мир по книге **New York by Night** для **Vampire: The Masquerade (V20)** на системе World of
Darkness 4.2.12: глобальная карта города, 11 сцен, 216 персонажей, вход без пароля и быстрая
загрузка.

## Что внутри

- **Глобальная карта Нью-Йорка** на все пять районов — со стенами, дверями (91 секретная),
  светом и линиями подземки; в архиве она 3840 px.
- **11 сцен**: карта города, «Манхатан», \`New York 2\`, \`New York (old)\`, \`capella\`, \`Title Screen\`
  и «Заброшенный особняк» на трёх этажах с 22 переходами по лестницам.
- **216 акторов**: игровые персонажи, Камарилья, Анархи, Шабаш (в том числе шляхта Мадагастана),
  Связи, смертные и NPC.
- **22 смертных** в папке «Население» — прохожие с готовыми листами, портретом и top-down токеном.
- **Слендермен** в \`NPC → Other\` — с аналогами дисциплин и двумя токенами.
- Токены библиотеки **New York by Night** и круглые портретные варианты через Token Variant Art.

## Вход без пароля

У всех шести аккаунтов мира пустой пароль с корректным pbkdf2-хешем: поле пароля оставляйте пустым
и заходите на любой аккаунт. В ранних тестовых сборках на любой вход отвечало
\`Invalid password provided\`.

## Скорость

Все картинки мира и модуля перекодированы в **WebP** (токены 512 px, портреты 1024 px,
иллюстрации 1600 px, карты 3840 px): было 314,5 МБ, стало 35,7 МБ. Архив мира — **52 МБ** вместо
208 МБ, архив ассетов — **221 МБ** вместо 376,7 МБ; карта Нью-Йорка 29,9 → 2,0 МБ. Все 573 ссылки
на файлы проверены, битых нет.

## Исправлено

- Бесконечные ошибки \`chat-portrait | Impossible to get message user\`: осиротевшие сообщения
  переназначены ГМу, приватные ответы удалённым аккаунтам очищены.
- Удалены пустые персонажи-дубли из «Игрочек» и неиспользуемая сцена Vegas.
- Наведён порядок в папках персонажей, выставлены владельцы четырёх ключевых персонажей.

## Требуется

Foundry VTT **12.331**, система **World of Darkness 4.2.12**, модуль **Goldwater Assets 1.1.0**
(ставится как зависимость), Token Variant Art 5.1.6; FXMaster 5.0.1 — по желанию.

Подробности — в [README](${RAW}#readme).`;

const TESTS = {
  '0.9.9': ['3.9.0', `- Мир перестал висеть на загрузке на удалённом хостинге.
- Картинки, вставленные в листы персонажей, вынесены из документов в файлы: коллекция актёров
  172 МБ → 6,0 МБ, данные мира — 6,8 МБ.
- В плейлисте City Sounds оставлены два трека, архив ассетов 1,04 ГБ → 359 МБ.`],
  '0.9.8': ['3.8.0', `- 289 сообщений чата от удалённых аккаунтов переназначены ГМу — ошибки Chat Portrait
  при запуске убраны.
- Загружен полный лист Пенислава Дристаяровича.
- В City Sounds осталось два трека.`],
  '0.9.7': ['3.7.0', `- Возвращены дисциплины и вкладка «Заметки» на листах персонажей: 2798 ссылок
  у 195 актёров, 44 страницы журналов, 49 звуков и 1624 объекта сцен.`],
  '0.9.6': ['3.6.0', `- Полный набор данных NPC: 195 акторов, 455 дисциплин, 2798 вложенных предметов.
- Возвращены два NPC («тяжёлая мама», «ганс ланда»), новые портреты Кёрна и Джона Клэра.`],
  '0.9.5': ['3.5.0', `- Добавлен инструмент аудита мира \`tools/audit-world.mjs\` и проверка сборки.
- Игровое содержимое не менялось.`],
  '0.9.4': ['3.4.0', `- Перенесены 53 изменённых актора с живого сервера, добавлен Пенислав Дристаярович.
- Исправлены токены и права, новая раскладка папок, сцены получили всплывающий текст регионов.`],
  '0.9.3': ['3.3.0', `- Добавлена шляхта и собаки Цимисхов из «Мадагастана», семь новых персонажей.
- Круглые портретные варианты для Brute Squad, исправлены переходы между этажами особняка.`],
  '0.9.2': ['3.2.0', `- Исправлены портретные варианты токенов: круглый портрет вместо квадратного.
- FXMaster перестал быть обязательной зависимостью.`],
  '0.9.1': ['3.1.0', `- У 150 персонажей появился второй облик токена — их прежний портрет.
- Список сцен очищен от пустых папок.`],
  '0.9.0': ['3.0.0', `- 66 сцен → 12: удалены карты Tom Cartos (платный контент) и пустая сцена.
- Мир стал самодостаточным: ссылок на отсутствующие файлы не осталось.`],
  '0.8.0': ['2.0.0', `- Первый релиз, который сам объявляет зависимости (Goldwater Assets, FXMaster).
- Все 66 сцен локальной Foundry со стенами, светом, токенами и заметками.`],
  '0.7.0': ['1.1.0', `- Вся графика и медиа вынесены из мира в модуль Goldwater Assets.
- Переписаны 678 ссылок, добавлена обязательная зависимость от модуля.`],
  '0.6.1': ['1.0.1', `- Правка первой тестовой сборки: обновлён архив мира после первой загрузки.`],
  '0.6.0': ['1.0.0', `- Первый тестовый архив мира: персонажи, сцены и компендиумы без модуля ассетов.`],
};

const testBody = (v) => `# Goldwater cuckold ${v}

> **Тестовая сборка.** Переименована из \`${TESTS[v][0]}\` при переходе на SemVer: готовая к игре
> версия — **1.0.0**, а всё до неё — промежуточные сборки. Может работать нестабильно: пустые
> листы, битые ссылки, тяжёлые картинки и ошибки, исправленные в 1.0.0.

${manifestBlock(v)}

## Что было в этой версии

${TESTS[v][1]}

Полное описание мира и установка — в [README](${RAW}#readme).`;

// old tag -> new version, ascending so the new tag names are free when they are created
const MAP = [
  ['v1.0.0', '0.6.0'],
  ['v1.0.1', '0.6.1'],
  ['v1.1.0', '0.7.0'],
  ['v2.0.0', '0.8.0'],
  ['v3.0.0', '0.9.0'],
  ['v3.1.0', '0.9.1'],
  ['v3.2.0', '0.9.2'],
  ['v3.3.0', '0.9.3'],
  ['v3.4.0', '0.9.4'],
  ['v3.5.0', '0.9.5'],
  ['v3.6.0', '0.9.6'],
  ['v3.7.0', '0.9.7'],
  ['v3.8.0', '0.9.8'],
  ['v3.9.0', '0.9.9'],
  ['v4.0.0', '1.0.0'],
];

function rewriteManifest(json, oldTag, newTag, version) {
  const rx = new RegExp(`releases/(download|tag)/${oldTag.replace(/\./g, '\\.')}(?=[/"])`, 'g');
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (o && typeof o === 'object') {
      for (const k of Object.keys(o)) {
        if (typeof o[k] === 'string') o[k] = o[k].replace(rx, `releases/$1/${newTag}`);
        else walk(o[k]);
      }
    }
  };
  walk(json);
  if (json.id === 'goldwater-cuckold') json.version = version;
  return json;
}

async function main() {
  const releases = await api(`/repos/${REPO}/releases?per_page=100`);
  const byTag = new Map(releases.map((r) => [r.tag_name, r]));

  // a stale empty draft named v1.0.0 blocks the new tag
  for (const r of releases.filter((r) => r.draft)) {
    console.log('delete draft', r.tag_name, r.id);
    if (!DRY) await del(`/repos/${REPO}/releases/${r.id}`);
  }

  for (const [oldTag, version] of MAP) {
    const newTag = `v${version}`;
    const rel = byTag.get(oldTag) || (await api(`/repos/${REPO}/releases/tags/${newTag}`).catch(() => null));
    if (!rel) throw new Error(`release for ${oldTag} not found`);
    console.log(`\n== ${oldTag} -> ${newTag} (release ${rel.id})`);

    const body = version === '1.0.0' ? FINAL : testBody(version);
    const name = `Goldwater cuckold ${version}`;

    if (DRY) {
      console.log(body.split('\n').slice(0, 4).join('\n'));
      continue;
    }

    const sha = await tagSha(oldTag);
    await createTag(newTag, sha);
    await api(`/repos/${REPO}/releases/${rel.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: newTag,
        name,
        body,
        prerelease: version !== '1.0.0',
        draft: false,
        make_latest: version === '1.0.0' ? 'true' : 'false',
      }),
    });
    console.log('  patched release + tag', newTag, 'at', sha.slice(0, 7));

    const fresh = await api(`/repos/${REPO}/releases/${rel.id}`);
    const assets = fresh.assets;

    if (version === '1.0.0') {
      const dist = path.resolve('dist/v1.0.0');
      fs.writeFileSync(path.join(dist, 'RELEASE-NOTES.md'), body + '\n');
      for (const f of ['world.json', 'world.zip', 'world.zip.sha256', 'SHA256SUMS.txt', 'RELEASE-NOTES.md']) {
        const old = assets.find((a) => a.name === f);
        if (old) await deleteAsset(old.id);
        await uploadAsset(rel.id, f, fs.readFileSync(path.join(dist, f)));
        console.log('  uploaded', f, (fs.statSync(path.join(dist, f)).size / 1048576).toFixed(1) + 'MB');
      }
    } else {
      for (const name2 of ['world.json', 'module.json']) {
        const asset = assets.find((a) => a.name === name2);
        if (!asset) continue;
        const raw = await downloadAsset(asset.id);
        let json;
        try {
          json = JSON.parse(raw.toString('utf8'));
        } catch {
          console.log('  skip unparsable', name2);
          continue;
        }
        rewriteManifest(json, oldTag, newTag, version);
        const buf = Buffer.from(JSON.stringify(json, null, 2) + '\n');
        await deleteAsset(asset.id);
        await uploadAsset(rel.id, name2, buf);
        console.log('  rewrote', name2, 'version', json.version);
      }
    }

    await deleteTag(oldTag);
    console.log('  deleted old tag', oldTag);
    await sleep(300);
  }

  const latest = await api(`/repos/${REPO}/releases/latest`);
  console.log('\nlatest release:', latest.tag_name, latest.name);
  const all = await api(`/repos/${REPO}/releases?per_page=100`);
  console.log(all.map((r) => `${r.tag_name}${r.prerelease ? ' (test)' : ''}${r.draft ? ' (draft)' : ''} ${r.assets.length} assets`).join('\n'));
}

main().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});
