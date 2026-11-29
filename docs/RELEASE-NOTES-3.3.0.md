# Goldwater cuckold 3.3.0 — Шляхта из Мадагастана, новые NPC, починка переходов и токенов

Обновление поверх 3.2.0. В мир добавлена вся шляхта и собаки Цимисхов из мира **Madagastan**,
семь новых персонажей, круглые портретные варианты для Brute Squad, исправлены переходы между
этажами «Особняка» (включая потайную лестницу S8), заменены неподходящие токены и добавлены
сменные варианты Кёрна Вискарда фон Дарриера.

| Показатель | 3.2.0 | 3.3.0 |
|---|---:|---:|
| Actor Documents | 183 | **194** |
| Папки акторов | 36 | **37** |
| Сцены | 12 | 12 |
| Токены на сценах | 18 | 18 |
| Файлы в `world.zip` | 502 | **543** |

## 1. NPC из Madagastan

Папка `NPC > Вампиры > Шабаш > ШЛЯХТА/СОБАКИ` (`Shly4htaS0baki07`), десять персонажей. Каждый
перенесён целиком: исходный `_id`, `system`, все встроенные предметы (`!actors.items!…`) и эффекты.
Изменены только четыре поля: папка, `img`, `prototypeToken.texture.src` и флаг Token Variant Art.

| Персонаж | ID | Предметов | Файлы в архиве мира (`assets/v33/…`) |
|---|---|---:|---|
| Аргус | `4tRhY7NzS1wjSHUt` | 19 | `portraits/argus_portrait.png`, `tokens/argus_topdown.png`, `tokens/argus_portrait_token.png` |
| Адская гончая | `FGiYD2d9fj2cdsgK` | 13 | `portraits/hellhound_portrait.png`, `tokens/hellhound_topdown.png`, `tokens/hellhound_portrait_token.png` |
| Адская гончая (Alt) | `VEJNkr0Mxo04YhAT` | 13 | `portraits/hellhound-alt_portrait.png`, `tokens/hellhound-alt_topdown.png`, `tokens/hellhound-alt_portrait_token.png` |
| Шляхта | `RDizcCcUF3xvnJ8O` | 16 | `portraits/shlyahta_portrait.png`, `tokens/shlyahta_topdown.png`, `tokens/shlyahta_portrait_token.png` |
| Шляхта (Alt) | `jUuHJ6FpivTl4aw8` | 16 | `portraits/shlyahta-alt_portrait.png`, `tokens/shlyahta-alt_topdown.png`, `tokens/shlyahta-alt_portrait_token.png` |
| Шляхта (Alt 2) | `bpISrPljmT7eUGaA` | 16 | `portraits/shlyahta-alt2_portrait.png`, `tokens/shlyahta-alt2_topdown.png`, `tokens/shlyahta-alt2_portrait_token.png` |
| Вождь | `nPeKlMFbhyhEkCur` | 17 | `portraits/vozhd_portrait.png`, `tokens/vozhd_topdown.png`, `tokens/vozhd_portrait_token.png` |
| Вождь (Alt) | `RtwsczGz7uIqiRuN` | 17 | `portraits/vozhd-alt_portrait.png`, `tokens/vozhd-alt_topdown.png`, `tokens/vozhd-alt_portrait_token.png` |
| Звероподобная шляхта | `ygPSI0vgX1pzLgsy` | 16 | `portraits/zveroshlyahta_portrait.png`, `tokens/zveroshlyahta_topdown.png`, `tokens/zveroshlyahta_portrait_token.png` |
| Звероподобная шляхта (Минибосс) | `zCMa6qLm4ISV51gj` | 16 | `portraits/zveroshlyahta-boss_portrait.png`, `tokens/zveroshlyahta-boss_topdown.png`, `tokens/zveroshlyahta-boss_portrait_token.png` |

Все изображения лежат внутри архива мира: `assets/v33/portraits/…` (прямоугольные портреты) и
`assets/v33/tokens/…` (круглые варианты и top-down). Чарлисты побайтово совпадают с Madagastan —
это проверяет `tools/verify-v33-data.mjs`.

### Круглые варианты для Brute Squad

Шесть персонажей получили по одному дополнительному круглому варианту
(`assets/v33/brute/<slug>_portrait_token.png`): Аиша Уайт, Эбан Бушар, Вольф, Мартин Ким,
Валерия Мартинес, Джерри Смит. Их чарлисты, основные токены и портреты не менялись.

### Четыре Птенца

`Fledgling` переименованы в «Птенец» и получили присланные top-down токены как основные:
Птенец Бруха, Птенец Гангрел, Птенец Ассамит, Птенец Тзимисце. Круглого портретного арта для них
нет ни в одном источнике (в присланном наборе только clan-логотипы), поэтому круглый вариант не
добавлялся, а `img` остался `icons/svg/mystery-man.svg`.

## 2. Новый NPC из папки «Морген»

| Поле | Значение |
|---|---|
| Имя | **ЧМОргенштерн алишероW.I.T.C.H.** |
| ID | `QYyugSvmUd8CZlYm` |
| Папка | Игрочки (`Td8Lnd0EPbkHUqem`) |
| Предметы | 18 (Power / Feature / Trait) — перенесены как отдельные документы |
| Основной токен | `assets/v33/tokens/morgen_topdown.png` |
| Круглый вариант | `assets/v33/tokens/morgen_portrait_token.png` |
| Actor Portrait | `assets/v33/tokens/morgen_portrait_token.png` |

Импорт сделан из присланного JSON без упрощений: `system`, предметы и эффекты сохранены. В JSON
поле `img` ссылалось на несуществующий файл «Токен тяжёлой мамы.png», поэтому портретом актёра
поставлен присланный круглый портрет персонажа — единственное настоящее изображение Моргена в
наборе. Оба варианта переключаются через Token Variant Art.

## 3. Переходы в «Особняке»

Все переходы в трёх сценах папки «Особняк» реализованы регионами Foundry 12 с поведением
`teleportToken`. В мире 22 таких поведения (69 регионов всего); аудит показывает, что сцены,
регионы и координаты существуют, области назначения лежат внутри своих сцен, а у каждого перехода
есть обратный маршрут в целевой сцене.

**Найденная ошибка:** у потайной лестницы S8 оба поведения были отключены (`disabled: true`),
поэтому метки «S8: Потайная лестница ▼ → Подвал» и «S8: Потайная лестница ▲ → 1 этаж» не
срабатывали. Поведения `fS4Zgc3hW71EALN4` (1 этаж) и `M49arzy9XfKDA9Tg` (Подвал) включены;
их цели (`Scene.LjGh960GZ2uafGI0.Region.8svxNEzXAqAkOlg8` и
`Scene.22hOuhTHzJPzLTeb.Region.gWyjY2f00hnWxZZu`) не менялись.

Остальные переходы не требовали правок. Полный список проверенных маршрутов:

| Метка | Откуда | Куда | Результат |
|---|---|---|---|
| S1 ▲ | 1 этаж | 2 этаж, «S1: площадка» | работает |
| S1 ▼ | 2 этаж | 1 этаж, «S1: площадка» | работает |
| S2 ▲ / ▼ | 1 ↔ 2 этаж | «S2: площадка» | работает |
| S3 ▲ / ▼ | 1 ↔ 2 этаж | «S3: площадка» | работает |
| S4 ▲ / ▼ | 1 ↔ 2 этаж | «S4: площадка» | работает |
| S5 ▼ / ▲ | 1 этаж ↔ Подвал | «S5: площадка» | работает |
| S6 ▼ / ▲ | 1 этаж ↔ Подвал | «S6: площадка» | работает |
| S7 ▼ / ▲ | 1 этаж ↔ Подвал | «S7: площадка» | работает |
| **S8 ▼ / ▲** | 1 этаж ↔ Подвал | «S8: площадка» | **починено, работает в обе стороны** |
| «Провал в полу» ▼ | 1 этаж (2 области) | Подвал, «Падение сверху» | работает |
| «Провал в полу» ▼ | 2 этаж (4 области) | 1 этаж, «Падение сверху» | работает |

Проверка в Foundry: токен ставился на лестницу, затем проверялось, в какой сцене он оказался и
попал ли он в область-площадку. Для S8 отдельно проверено оба направления: с 1 этажа токен
уходит в Подвал на площадку S8, обратно — на площадку S8 первого этажа.

## 4. Исправление токенов

| Персонаж | ID | Было (3.2.0) | Стало (3.3.0) | Почему |
|---|---|---|---|---|
| Monokoleso | `mHxC8O8mSnn7betV` | `11_ghoul/obertus_noitems.png` | `assets/v33/tokens/monokoleso.png` | стоял гуль-Обертус; теперь токен совпадает с портретом актёра (само моноколесо) |
| Артём Франк | `XrHMeZsS6MF3pFt3` | `07_cam/nosferatu_informer_noitems.png` | `assets/v33/tokens/artem-franc_topdown.png` | обычный мужчина в кожаной куртке, джинсах и ботинках, растрёпанные тёмные волосы |
| Билли О'Кэннон | `abSzKYq6alOCajRc` | `04_kine/cop_nypd.png` | `assets/v33/tokens/billy-okannon_topdown.png` | рыжий, очень массивный (широкие плечи, толстые руки), белая майка и жилетка |
| Гебель Фон Штирлиц | `DyHj1nxjx1g3EHkG` | `11_ghoul/ghoul_chauffeur.png` | `assets/v33/tokens/gebel-stirlitz_topdown.png` | седой мужчина в деловом костюме с галстуком и портфелем — «богатый бизнесмен» |
| Джон Клэр | `f7bkwM2tpTJvvBuk` | `08_indep/giovanni.png` | `assets/v33/tokens/john-clair_topdown.png` | блондин в очках и белой рубашке с галстуком |
| Шон Даллес | `zk9dHmFCbutoiBxk` | `18_hunter/faith_priest_noitems.png` | `assets/v33/tokens/shawn-dalles_topdown.png` | длинные волосы, полная борода, рваное пальто, ссутуленная поза — бездомный |

Токены Артёма, Билли, Гебеля, Джона и Шона собраны во встроенном конструкторе из
`Токены VtM_ Нью-Йорк 2000 (3).html` (вкладка «Конструктор»): готовых вариантов с нужной
внешностью в библиотеке не было — среди 305 токенов нет, например, рыжего качка в жилетке или
блондина в очках. Каждому заданы телосложение, причёска, цвет волос, одежда и обувь; файлы
сохранены в 512×512 с прозрачным фоном, как остальная библиотека.

Actor Portrait, чарлисты и остальные поля этих шести акторов не менялись; старые варианты
Token Variant Art сохранены, новый основной токен добавлен первым.

У Monokoleso остался один вариант — то же изображение, что и основной токен; чужие варианты
`obertus.png` / `obertus_noitems.png` удалены.

## 5. Кёрн Вискард фон Дарриер

`jiFtA34czRDA3tRU`, папка `(cuck)old`. Основной токен — «руки за спиной», плюс четыре
переключаемых варианта:

| Вариант | Файл |
|---|---|
| Основной: руки за спиной | `assets/v33/tokens/kern_topdown_back.png` |
| Без оружия | `assets/v33/tokens/kern_topdown_open.png` |
| Кровавый клинок | `assets/v33/tokens/kern_topdown_knife.png` |
| Пистолет | `assets/v33/tokens/kern_topdown_pistol.png` |
| Круглый портрет | `assets/v33/tokens/kern_portrait_token.png` |

Четыре top-down варианта — готовые токены Кёрна из раздела «Заказанные» того же HTML-файла
(`koern_darrier`, `koern_darrier_open`, `koern_darrier_knife`, `koern_darrier_pistol`): кожаное
пальто-плащ, металлический жилет, шлем-противогаз. Круглый портрет — существующий токен персонажа
`token logo2.png`, скопированный в архив мира; новых изображений не рисовалось. Actor Portrait
(`token logo2.png`), чарлист и 107 предметов не менялись.

## 6. Проверки

| Проверка | Результат |
|---|---|
| `tools/verify-v3.mjs` (WORLD_VERSION=3.3.0) | 5375 документов, 538 ссылок, 0 отсутствующих, проблем нет |
| `tools/verify-v33-data.mjs` | 194 актора, чарлисты 10 NPC совпадают с Madagastan, папки и изображения на месте |
| `tools/build-v33-extra.mjs` | 22 перехода «Особняка» сходятся, обратные маршруты есть, области внутри сцен; ни один несвязанный актор не изменён |
| Сравнение с 3.2.0 (`build/v32-snapshot`) | изменены только 22 ожидаемых актора + 10 новых, остальные документы идентичны |
| Foundry 12.331, распакованный релизный `world.zip` | мир открылся, 194 актора, 12 сцен, 18 токенов, ошибок в консоли нет |
| Чарлисты | открываются у Моргена (18 предметов), Кёрна (107), Monokoleso, Шона Даллеса |
| Изображения | все 13 новых файлов отдаются с кодом 200 |
| Token Variant Art | переключение проверено через API модуля: Кёрн — 5 вариантов, Морген — 2, Monokoleso — 1 |
| Переходы «Особняка» | все 22 маршрута пройдены в Foundry, S8 — в обе стороны |

## 7. Файлы релиза

| Файл | Размер / sha256 |
|---|---|
| `world.json` | sha256 `80bbefd87a08ad64b62bd8900d42f6c5eec9ef60340d43af365b0d03e71b466a` |
| `world.zip` | 325 774 374 Б, sha256 `4c9dcb4bec2289daa9079fbbb2958e406d41fd5e4bdd6034f0c82817136b0e71` |
| `module.json` | без изменений, Goldwater Assets 1.0.0 |
| `goldwater-assets.zip` | без изменений, 1 121 933 800 Б |
| `fxmaster.json` | без изменений |
| `fxmaster-5.0.1.zip` | без изменений, 19 091 230 Б |

Manifest URL мира не менялся: `…/releases/latest/download/world.json`.

## 8. Известные ограничения

- У четырёх Птенцов нет круглого портретного варианта: исходного арта не существует.
- Портреты Monokoleso и Кёрна в документах акторов по-прежнему указывают на
  `modules/goldwater-assets/…` — так было и в 3.2.0; сами файлы продублированы в архив мира для
  токенов.
- Token Variant Art 5.1.6 в тестовой Foundry 12.331 выдаёт ошибку при отрисовке Token HUD
  («Cannot read properties of undefined (reading 'document')»); ошибка воспроизводится и на
  персонажах, которых обновление не касалось, поэтому к данным 3.3.0 она не относится.
