# Сборка и публикация

## Инвариант релиза

В каждом релизе — все шесть файлов. Иначе `/releases/latest/download/...` начнёт отдавать 404 у
части пользователей.

| Файл | Что это | Куда попадает |
|---|---|---|
| `world.json` | манифест мира (Manifest URL мира) | Setup → Install World |
| `world.zip` | архив мира, ~53 МБ | `Data/worlds/goldwater-cuckold/` |
| `module.json` | манифест Goldwater Assets | Setup → Install Module |
| `goldwater-assets.zip` | архив ассетов, ~219 МБ | `Data/modules/goldwater-assets/` |
| `fxmaster.json` | манифест-зеркало FXMaster 5.0.1 | Setup → Install Module |
| `fxmaster-5.0.1.zip` | официальный архив FXMaster v5.0.1 без изменений | `Data/modules/fxmaster/` |

Manifest URL мира (`.../releases/latest/download/world.json`) менять нельзя — он уже прописан у
пользователей. Модуль использует `.../releases/latest/download/module.json`.

GitHub ограничивает размер одного файла релиза 2 ГБ. ZIP не хранятся в git — они публикуются только
как ассеты релиза.

## Версии

| Пакет | Версия | Когда повышать |
|---|---|---|
| Мир `goldwater-cuckold` | **1.0.0** | меняются сцены, акторы, портреты, карта или настройки мира |
| `goldwater-assets` | 1.1.0 | меняется состав файлов ассетов |
| FXMaster | 5.0.1 | не повышается: это эталон снега, архив upstream неизменен |

Предыдущая полная сборка выходит как **0.9.8**, всё более раннее — как **0.0.1 … 0.0.14**.

## Сборка мира 1.0.0

Исходник — `build/world-v100`, графика — `build/goldwater-assets`.

```bash
# 1. портреты и портретные токены «Населения» + ассеты Bogatyr
node tools/finalize-portraits.mjs

# 2. сборка мира: карта, дисциплины, Bogatyr, пользователи без паролей
node tools/update-world-100.mjs

# 3. ссылки на файлы: MISSING должно быть 0 (URL-кодированная кириллица — норма)
node tools/verify-v100.mjs build/world-v100

# 4. архивы и хеши в dist/v1.0.0
node tools/package-release-100.mjs
```

Карта `assets/_unsorted/images/new-york/new-york-purple.webp` — один файл 4934 × 5278 (WebP q72,
1,9 МБ) на обе сцены `Uicwxtf2pNEmjfaS` и `rdsiFBtMSgEjXpKD`. Имя файла только ASCII: кириллицу в
zip `unzip` на Windows распаковывает в мохибейк, и карта отдаёт 404.

### Сборка предыдущей сборки 0.9.8

```bash
node tools/fix-098-map.mjs     # обе сцены карты → new-york-purple.webp
node tools/package-098.mjs     # dist/v0.9.8 (world.zip, хеши)
```

## Публикация

```bash
export GH_TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill | grep '^password=' | cut -d= -f2)
node tools/release-100.mjs
```

Скрипт переименовывает старые релизы по SemVer (`v0.9.9` → `v0.0.14` … `v1.0.0` → `v0.9.8`),
пересобирает их `world.json`, создаёт тег и релиз `v1.0.0` и загружает шесть файлов. `v1.0.0`
делается `latest`.

## Проверка после публикации

```bash
for f in world.json world.zip module.json goldwater-assets.zip fxmaster.json fxmaster-5.0.1.zip; do
  printf '%-24s ' "$f"
  curl -sIL -o /dev/null -w '%{http_code} %{size_download}\n' \
    "https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/$f"
done
```

Все шесть должны отвечать `302`, а не `404`. Дополнительно: скачать `world.json` из `/latest/` и
сверить версию 1.0.0 и sha256 с `dist/v1.0.0/`.

## Приёмочный тест на чистой установке

Тест выполняется на отдельном экземпляре Foundry 12.331 (другой `--dataPath`, другой порт), чтобы не
трогать рабочую Foundry. Полный список проверок — [QA-CHECKLIST.md](QA-CHECKLIST.md).

```bash
node "C:/Program Files/Foundry Virtual Tabletop/resources/app/main.js" \
  --dataPath="C:/.../test-foundry/v100" --port=30140 --noupnp --world=goldwater-cuckold
```

`--dataPath` — каталог с `Data/` и `Config/`; без `Config/license.json` Foundry пишет «Software
license requires signature». Мир и модуль распаковываются из `dist/v1.0.0/world.zip` и
`goldwater-assets.zip` в `Data/worlds/goldwater-cuckold` и `Data/modules`.

Что проверяется: вход под любым из шести аккаунтов с пустым паролем, `game.world.version === "1.0.0"`,
216 акторов и 11 сцен, портреты «Населения», Bogatyr (портрет, круглый и top-down токены, лист),
дисциплины Слендермена, загрузка карты `new-york-purple.webp` (200, `image/webp`).
