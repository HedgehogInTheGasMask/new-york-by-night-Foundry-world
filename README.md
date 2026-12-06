# Goldwater cuckold

> ## Установка последней версии — 4.0.0
>
> **Setup → Game Worlds → Install World → Manifest URL**, вставьте:
>
> ```
> https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json
> ```
>
> [Релиз 4.0.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v4.0.0) ·
> [все предыдущие версии и их Manifest URL](#все-версии)

Игровой мир для **Foundry Virtual Tabletop V12** по системе **World of Darkness**: Нью-Йорк,
Камарилья, Анархи, Шабаш, ночные клубы, особняки и подземки.

В релизе **4.0.0** — **11 сцен** и **216 акторов**, включая новую папку **«Random asspull → Население»**
с 22 готовыми смертными и **Слендермена** в папке `NPC → Other` (дисциплины-аналоги, два top-down токена
и круглый портретный вариант). Главное: убран поток ошибок `chat-portrait | Impossible to get message user`.
Модуль Chat Portrait пишет её на каждое сообщение, автор которого удалён из мира; после чистки
аккаунтов таких сообщений было 63, и ошибка повторялась при каждом открытии чата. В 4.0.0 все
осиротевшие сообщения переназначены ГМу, приватные ответы удалённым аккаунтам очищены.

Вход в мир — **без пароля**: у всех шести аккаунтов пустой пароль с корректным хешем, поле пароля
оставляйте пустым (в первой сборке 4.0.0 любой вход отвечал `Invalid password provided`).
Загрузка ускорена: картинки мира и модуля переведены в WebP, архив мира **208 → 52 МБ**,
архив ассетов **376,7 → 220,6 МБ**, карта Нью-Йорка **29,9 → 2,0 МБ**. Модуль ассетов теперь
**1.1.0**, его нужно обновить вместе с миром.

Состав игроков приведён к шести аккаунтам, у четырёх ключевых персонажей выставлены владельцы,
персонажи из `Игрочки → old(cuck)` перенесены в `(cuck)old → игрочки`, Джону Клэру поставлен
портрет `token_logo.png`, прежние персонажи `Random asspull` убраны в его папку `old`.
Подробности — [docs/RELEASE-NOTES-4.0.0.md](docs/RELEASE-NOTES-4.0.0.md).

3.9.0 исправила **вечную загрузку мира на хостинге**: картинки, вставленные в листы персонажей,
хранились внутри документов как base64 и раздували коллекцию актёров до **174 МБ**. Теперь они
вынесены в файлы, данные мира занимают **6,8 МБ**, а листы не изменились ни на символ. Из плейлиста
**City Sounds** убраны все треки, кроме **City Sounds 1** и **City Sounds 2** (минус ~709 МБ в архиве
ассетов).

Токены — библиотека **New York by Night**, круглые портретные варианты подключены через
**Token Variant Art** отдельно от квадратных портретов актёров. Снег удалён со всех сцен, облака
и туман сохранены; FXMaster необязателен и отключается в Manage Modules.

3.7.0 восстановила на листах персонажей дисциплины и вкладку «Заметки»: в Foundry 12 родительский
документ хранит массив ID вложенных записей (`items`, `pages`, `sounds`, объекты сцен), и в сборках
3.4.0–3.6.0 этот массив был удалён при обезжиривании. В 3.7.0 возвращены 2798 ссылок у 195 актёров,
44 страницы журналов, 49 звуков плейлистов и 1624 объекта 12 сцен. История 3.3.0–3.7.0 — в
[docs/RELEASE-NOTES-3.7.0.md](docs/RELEASE-NOTES-3.7.0.md); проверка мира —
[docs/WORLD-AUDIT.md](docs/WORLD-AUDIT.md).

Подробности обновления — [docs/RELEASE-NOTES-3.9.0.md](docs/RELEASE-NOTES-3.9.0.md),
история 3.8.0 — [docs/RELEASE-NOTES-3.8.0.md](docs/RELEASE-NOTES-3.8.0.md).

## Установка

Актуальная версия — **4.0.0**. Вставьте этот Manifest URL в Foundry:
**Setup → Game Worlds → Install World → Manifest URL**:

```
https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json
```

[Открыть релиз 4.0.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v4.0.0) ·
[все релизы](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases)

### Все версии

Каждая версия ставится тем же способом: подставьте её Manifest URL. Ссылки ведут прямо на
`world.json` нужного тега.

| Версия | Manifest URL для установки | Релиз |
|---|---|---|
| **4.0.0** (актуальная) | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v4.0.0/world.json) | [v4.0.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v4.0.0) |
| 3.9.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.9.0/world.json) | [v3.9.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.9.0) |
| 3.8.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.8.0/world.json) | [v3.8.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.8.0) |
| 3.7.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.7.0/world.json) | [v3.7.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.7.0) |
| 3.6.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.6.0/world.json) | [v3.6.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.6.0) |
| 3.5.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.5.0/world.json) | [v3.5.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.5.0) |
| 3.4.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.4.0/world.json) | [v3.4.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.4.0) |
| 3.3.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.3.0/world.json) | [v3.3.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.3.0) |
| 3.2.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.2.0/world.json) | [v3.2.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.2.0) |
| 3.1.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.1.0/world.json) | [v3.1.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.1.0) |
| 3.0.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v3.0.0/world.json) | [v3.0.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v3.0.0) |
| 2.0.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v2.0.0/world.json) | [v2.0.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v2.0.0) |
| 1.1.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v1.1.0/world.json) | [v1.1.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v1.1.0) |
| 1.0.1 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v1.0.1/world.json) | [v1.0.1](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v1.0.1) |
| 1.0.0 | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v1.0.0/world.json) | [v1.0.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v1.0.0) |

Старые версии оставлены для совместимости; обновляться с них можно обычным **Update** у мира в
Setup, Manifest URL при этом не меняется.

## Требования

| Компонент | Версия | Обязателен |
|---|---|---|
| Foundry VTT | 12.331 | да |
| Система World of Darkness (`worldofdarkness`) | 4.2.12 | да |
| Модуль Goldwater Assets (`goldwater-assets`) | 1.0.0 (359 МиБ) | да |
| Модуль FXMaster (`fxmaster`) | **5.0.1** | нет (рекомендуется: облака и туман) |
| Token Variant Art (`token-variants`) | 5.1.6 | да (варианты токенов) |
| Monk's Enhanced Journal (`monks-enhanced-journal`) | 12.02 | рекомендуется |

Наборы **Tom Cartos Modern** больше не нужны: сцены, которые их использовали, из мира удалены.

## Установка: пошагово

1. Установите систему **World of Darkness** 4.2.12: Setup → Game Systems → Install System.
2. Setup → **Game Worlds** → **Install World** → Manifest URL:

   ```
   https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json
   ```

3. Foundry откроет окно **Install Package Dependencies**:

   - `goldwater-assets` 1.0.0 — обязательно, ~359 МиБ;
   - `fxmaster` 5.0.1 — рекомендуется (в старой версии ставился автоматически), 19 МБ;
   - `token-variants` 5.1.6 — обязательно (сам подтянет `lib-wrapper`);
   - `monks-enhanced-journal` — необязательно.

   Нажмите **Install selected dependencies automatically**. Если окно закрыть, мир останется в
   списке, но будет недоступен (MISSING_DEPENDENCY), пока модули не установлены.

4. Запустите мир. Модули включаются автоматически: конфигурация модулей уже записана в мире.

## Сцены

В мире осталось 11 сцен — те, чьи фоны можно законно распространять и которые действительно
находятся внутри сборки:

| Показатель | Значение |
|---|---:|
| Сцен | 11 |
| Стены | 869 |
| Двери (в т.ч. секретные) | 223 (91) |
| Источники света | 585 |
| Токены на сценах | 18 |
| Заметки | 62 |
| Тайлы | 17 |

Сохранены: `New York` (карта и видео-версия), `New York 2`, `New York (old)`, `Манхатан`,
`Манхатан (Copy)`, `Title Screen`, `capella` и три этажа «Заброшенного особняка». Сцена `Vegas`
удалена в 4.0.0.
Полная таблица — [docs/SCENES.md](docs/SCENES.md), история удаления — в отчёте релиза.

Удалены 53 сцены на картах Tom Cartos (платный контент, лицензия запрещает распространение, а без
купленного набора фон отсутствует) и пустая сцена `void` без фона. Вместе со сценами удалены их
стены, двери, свет, тайлы и заметки — данных, которые ссылались бы на отсутствующие файлы, не осталось.

## Токены и Token Variant Art

216 Actor Documents. В 4.0.0 добавлены 22 смертных из папки **«Население»** — у каждого top-down
токен (основной), чёрно-белый квадратный портрет и круглая портретная версия для Token Variant Art.
В 3.3.0 добавлены токены шляхты, Моргена, пяти персонажей из `(cuck)old`, четыре сменных top-down
варианта Кёрна и круглые портреты Brute Squad.
Основной токен — нейтральный вариант без оружия (`_noitems` / `_noweapon`), если он есть в библиотеке.

Портрет актёра (`img`, квадратная картинка в списке актёров) и портретный вариант токена
(круглая картинка `…_token.png`) — разные файлы с разным назначением. С 3.2.0 квадратный портрет
никогда не попадает в список вариантов: туда идёт только круглый портретный токен, если он есть.
Подробности — в [docs/RELEASE-NOTES-3.2.0.md](docs/RELEASE-NOTES-3.2.0.md).

Варианты записаны штатным для Token Variant Art 5.1.6 способом — флагом актора
`flags.token-variants.variants` со списком `{imgSrc, names}`; кнопка вариантов на Token HUD
показывает их и переключает изображение. Полная таблица сопоставления —
[docs/TOKENS.md](docs/TOKENS.md).

Игровые данные не менялись: имена, биографии, характеристики, предметы, эффекты, папки, права
доступа и настройки токенов, не связанные с картинкой, остались прежними. Ни один Actor Document
не удалён и не создан заново.

## FXMaster и снег

Снег удалён со всех сцен: эффект `core_snowstorm` убран из `New York` и `New York 2`, погодный
пресет `blizzard` снят с `Манхатан (Copy)`. Облака `core_clouds` на обеих сценах New York и туман
на `Title Screen` / `Манхатан` сохранены.

Мир рекомендует ровно FXMaster **5.0.1** (`minimum` и `maximum`): это версия, проверенная на Foundry
12.331, более новые ветки считают те же эффекты другим кодом. С 3.2.0 модуль необязателен: он
объявлен в `recommends`, поэтому его можно выключить в **Settings → Manage Modules**, а данные
эффектов на сценах при этом сохраняются. Группа инструментов на левой панели называется
**«Effect Controls»** (иконка волшебной палочки) — именно там лежат Particle Effects и Filter
Effects. Манифест модуля — неизменённый официальный архив:

```
https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/fxmaster.json
```

## Что внутри релиза

| Файл | Что это |
|---|---|
| `world.json` | манифест мира |
| `world.zip` | архив мира, ~186 МиБ (включая библиотеку токенов, портреты и картинки из листов) |
| `module.json` | манифест Goldwater Assets |
| `goldwater-assets.zip` | ассеты мира, 359 МиБ (City Sounds 1 и 2 из звуков города) |
| `fxmaster.json` | манифест-зеркало FXMaster 5.0.1 |
| `fxmaster-5.0.1.zip` | официальный архив FXMaster 5.0.1 без изменений |

## Tom Cartos

Платные наборы **Tom Cartos Modern** в релиз не входят и больше не объявляются зависимостями мира.
Если вы купили их сами, карты можно использовать в своей игре — как собрать из них отдельные
приватные модули, описано в [docs/TOM-CARTOS.md](docs/TOM-CARTOS.md). Сцены на этих картах из
публичной сборки удалены, потому что без покупки они открывались бы пустыми.

## Известные ограничения

- Две иконки Monk's Enhanced Journal (`assets/text.png`, `assets/video.png`) отсутствуют в самом
  модуле версии 12.02 — это его внутренние файлы, к миру они не относятся.
- Девять изображений в журналах — внешние ссылки (imgur, tenor, reddit, userapi, ko-fi); без
  интернета они не загрузятся.
- Foundry 12 не устанавливает зависимости полностью молча: она показывает окно и ставит их по
  нажатию.
- Token Variant Art в консоли пишет `Unable to find path: data:tokens new york`: путь поиска
  вариантов хранится в настройках мира и указывает на папку автора сборки. Кнопка вариантов на
  Token HUD работает — варианты записаны флагом актора, а не через этот путь;
  предупреждение можно убрать в **Settings → Token Variant Art**.

## Обновление

Manifest URL не меняется. Setup → **Update** у мира и у модулей. Порядок не важен. При обновлении
с 2.0.0 мир сам уберёт удалённые сцены — ничего вручную чистить не нужно.

## Релизы

Все сборки — в разделе [Releases](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases).
Последний релиз: **v4.0.0** (мир 4.0.0, Goldwater Assets 1.1.0, FXMaster 5.0.1, Token Variant Art 5.1.6).
Правила выпуска и команды — [docs/PUBLISH.md](docs/PUBLISH.md).

## Права

Права на исходные изображения, музыку и карты принадлежат их авторам. В релиз входит только то, что
относилось к этому миру; материалы сторонних коммерческих модулей (Tom Cartos Modern) в него не
включены и не могут быть включены по условиям автора.
