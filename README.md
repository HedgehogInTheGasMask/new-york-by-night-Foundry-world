# Goldwater cuckold

**Нью-Йорк by Night для Foundry VTT** — игровой мир по **Vampire: The Masquerade (V20)** на системе
**World of Darkness 4.2.12**: весь город одной картой, вампирские дворы, смертные, ночные клубы,
особняки и подземка.

> ## Установка — версия 1.0.0
>
> **Setup → Game Worlds → Install World → Manifest URL:**
>
> ```
> https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json
> ```
>
> [Релиз 1.0.0](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/tag/v1.0.0) ·
> [как установить](#установка) · [старые тестовые версии](#старые-тестовые-версии)

![Глобальная карта Нью-Йорка из мира Goldwater cuckold](docs/images/global-map-teaser.webp)

*Тизер: фиолетовая глобальная карта города, которая лежит в мире, уменьшена до 1000 px по ширине.
В самой сборке она **4934 × 5278 px** — со стенами, дверями, светом и линиями подземки.*

## О мире

Это не сборник случайных карт, а один собранный город. Мир сделан по книге **New York by Night**
для «Vampire: The Masquerade» 20-й редакции: Нью-Йорк, где Камарилья удерживает Манхэттен, Анархи
не признают князя, Шабаш давит с окраин, а между ними — смертные, полиция, клубы, деньги и старые
долги. Всё это перенесено в Foundry как играбельный мир: сцены, персонажи, тайные переходы,
биографии и готовые листы.

Мир называется **Goldwater cuckold** — так его называет своя компания; содержательно это Нью-Йорк
из книги, собранный и приведённый в порядок для игры за столом Foundry.

## Карта

Главная сцена — **фиолетовая глобальная карта Нью-Йорка** на все пять районов: улицы, мосты, парки,
вода и линии подземки, по которым удобно вести хронику целиком, а не по одной локации. На карте
расставлены стены, двери (включая секретные), источники света и заметки, поэтому по ней можно играть
сразу. Карта хранится в WebP в полном разрешении **4934 × 5278 px** и весит около 1,95 МБ — на
удалённом хосте мир загружается так же быстро, как раньше.

Кроме неё в мире есть отдельные сцены для сцен действия: **Манхатан**, **New York 2**,
`New York (old)`, **capella**, `Title Screen` и **«Заброшенный особняк»** на трёх этажах — подвал,
первый и второй, с 22 работающими переходами по лестницам (регионы Foundry 12 с `teleportToken`).

## Персонажи

**216 акторов**, разложенных по папкам: игровые персонажи своей компании, **Камарилья**, **Анархи**,
**Шабаш** (включая шляхту и собак Цимисхов из «Мадагастана»), **Связи**, смертные и служебные NPC.

- **22 смертных** в папке «Население» — прохожие, работники, соседи: готовые листы, портрет и
  top-down токен у каждого, чтобы город был живым, а не пустым. Портреты и круглые портретные
  токены нарисованы в монохромном стиле книги **New York by Night**, а не чёрно-белые фотографии.
- **Слендермен** в `NPC → Other` — семь дисциплин из компендиума **«Дисциплины»** с реальными
  силами, двумя top-down токенами и круглым портретным вариантом.
- **Bogatyr** в `NPC → Other` — богатырь-страж из лора Цимисхов: портрет, top-down и круглый токены,
  полный лист с характеристиками, дисциплинами, костяным оружием и описанием.
- У персонажей есть биографии, дисциплины, достоинства и недостатки, фоновые черты и вложенные
  предметы — это полные листы, а не картинки с именем.
- Токены — библиотека **New York by Night**: top-down для сцен плюс круглые портретные варианты,
  которые переключаются модулем **Token Variant Art**.

## Сцены, журналы и звук

В релизе **11 сцен**, **869 стен**, **223 двери** (91 секретная), **585 источников света**,
18 токенов, 62 заметки и 17 тайлов. Журналы мира содержат городские локации, фракции и лица;
плейлист **City Sounds** даёт два городских эмбиента. Погода — облака на сценах New York и туман
на `Title Screen` / `Манхатан`.

## Что внутри релиза

| Файл | Что это | Размер |
|---|---|---:|
| `world.json` | манифест мира | — |
| `world.zip` | архив мира: данные, компендиумы, портреты из листов | ~52 МБ |
| `module.json` | манифест **Goldwater Assets** 1.1.0 | — |
| `goldwater-assets.zip` | все карты, портреты, токены, журналы и музыка мира | ~221 МБ |
| `fxmaster.json` | зеркало манифеста FXMaster 5.0.1 | — |
| `fxmaster-5.0.1.zip` | официальный архив FXMaster 5.0.1 без изменений | 19 МБ |

Графика и медиа вынесены в отдельный модуль **Goldwater Assets**, поэтому мир весит немного и
ставится быстро. Внутри модуля: глобальная карта города, карты сцен, портреты и токены, страницы
журналов и музыка.

## Установка

1. Поставьте систему **World of Darkness** 4.2.12: Setup → Game Systems → Install System.
2. Setup → **Game Worlds** → **Install World** → Manifest URL:

   ```
   https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/latest/download/world.json
   ```

3. Foundry откроет окно **Install Package Dependencies**:

   - `goldwater-assets` 1.1.0 — обязателен, ~221 МБ;
   - `token-variants` 5.1.6 — обязателен (сам подтянет `lib-wrapper`);
   - `fxmaster` 5.0.1 — рекомендуется (облака и туман), 19 МБ;
   - `monks-enhanced-journal` 12.02 — необязательно, только иконки страниц журналов.

   Нажмите **Install selected dependencies automatically**. Если окно закрыть, мир останется в
   списке, но будет недоступен (`MISSING_DEPENDENCY`), пока модули не установлены.
4. Запустите мир. Модули включаются автоматически: конфигурация уже записана в мире.

**Вход в мир — без пароля.** Поле пароля оставляйте пустым: у всех аккаунтов мира пустой пароль
с корректным хешем, так что зайти можно на любой аккаунт.

## Требования

| Компонент | Версия | Обязателен |
|---|---|---|
| Foundry VTT | 12.331 | да |
| Система World of Darkness (`worldofdarkness`) | 4.2.12 | да |
| Модуль Goldwater Assets (`goldwater-assets`) | 1.1.0 (~221 МБ) | да |
| Token Variant Art (`token-variants`) | 5.1.6 | да (варианты токенов) |
| FXMaster (`fxmaster`) | 5.0.1 | нет (облака и туман) |
| Monk's Enhanced Journal (`monks-enhanced-journal`) | 12.02 | рекомендуется |

Наборы **Tom Cartos Modern** не нужны: сцены на них из публичной сборки удалены.

## Старые тестовые версии

Всё, что было до 1.0.0, — промежуточные сборки, переименованные по SemVer: от первого тестового
архива до последнего кандидата. Они оставлены для истории и совместимости, но **могут работать
нестабильно и недоделаны**: в них встречаются пустые листы, битые ссылки, тяжёлые картинки и
ошибки, которые в 1.0.0 уже исправлены.

Каждая версия ставится тем же способом — подставьте её Manifest URL в **Install World**.
В релизах у каждой версии есть список изменений и такая же ссылка на манифест.

| Версия | Что это было | Manifest URL |
|---|---|---|
| **1.0.0** (актуальная) | живописные портреты «Населения», фиолетовая карта 4934 × 5278, реальные дисциплины, Bogatyr | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v1.0.0/world.json) |
| 0.9.8 | предыдущая полная сборка: 22 смертных, Слендермен, вход без пароля, WebP | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.9.8/world.json) |
| 0.0.14 | картинки листов вынесены из документов | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.14/world.json) |
| 0.0.13 | переназначены осиротевшие сообщения чата | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.13/world.json) |
| 0.0.12 | возвращены дисциплины и заметки | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.12/world.json) |
| 0.0.11 | полные данные NPC | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.11/world.json) |
| 0.0.10 | инструмент аудита мира | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.10/world.json) |
| 0.0.9 | синхронизация с живым миром | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.9/world.json) |
| 0.0.8 | шляхта Мадагастана, новые NPC | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.8/world.json) |
| 0.0.7 | круглые варианты токенов | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.7/world.json) |
| 0.0.6 | второй облик токенов | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.6/world.json) |
| 0.0.5 | 66 → 12 сцен, самодостаточная сборка | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.5/world.json) |
| 0.0.4 | все 66 сцен и зависимости | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.4/world.json) |
| 0.0.3 | графика вынесена в модуль | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.3/world.json) |
| 0.0.2 | правка первой сборки | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.2/world.json) |
| 0.0.1 | первый тестовый архив | [`world.json`](https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v0.0.1/world.json) |

Актуальную версию всегда отдаёт `releases/latest/download/world.json`, поэтому для неё Manifest URL
не меняется и обновление делается обычной кнопкой **Update** у мира в Setup.

## Известные ограничения

- Две иконки Monk's Enhanced Journal (`assets/text.png`, `assets/video.png`) отсутствуют в самом
  модуле 12.02 — это его внутренние файлы, к миру они не относятся.
- Девять изображений в журналах — внешние ссылки (imgur, tenor, reddit, userapi, ko-fi); без
  интернета они не загрузятся.
- Foundry 12 не ставит зависимости полностью молча: она показывает окно и ставит их по нажатию.
- Token Variant Art в консоли пишет `Unable to find path: data:tokens new york`: путь поиска
  вариантов хранится в настройках мира и указывает на папку автора сборки. Кнопка вариантов на
  Token HUD работает — варианты записаны флагом актора. Предупреждение убирается в
  **Settings → Token Variant Art**.

## Авторы и права

Сборка мира и модуля — [HedgehogInTheGasMask](https://github.com/HedgehogInTheGasMask).
Права на исходные материалы (книга **New York by Night**, арт, карты, музыка) принадлежат их
авторам; сборка распространяется для домашней игры и не содержит платных карт Tom Cartos.
