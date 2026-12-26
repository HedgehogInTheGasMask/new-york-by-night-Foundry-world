# Chicago Goy 1.0.0

Снимок живого мира **Chicago Goy** для Foundry VTT 12: хроника по **Vampire: The Masquerade (V20)** на
системе **World of Darkness 4.2.12**. В релиз входят мир, его карты, портреты, токены, музыка и все
12 активных модулей мира (три из них — `ru-ru`, `gm-radio`, `vtm-v20-library` — лежат прямо в этом
репозитории, остальные ставятся по официальным манифестам нужных версий для Foundry 12).

## Установка одной ссылкой

1. Setup → Game Systems → установите систему **World of Darkness 4.2.12** (Foundry сам предложит её
   при установке мира, если системы ещё нет).
2. Setup → **Game Worlds** → **Install World** → **Manifest URL**:

   ```
   https://github.com/HedgehogInTheGasMask/chicago-goy-Foundry-world/releases/latest/download/world.json
   ```

3. В окне **Install Package Dependencies** нажмите **Install selected dependencies automatically** —
   Foundry поставит все 12 активных модулей мира:
   `chat-images`, `chat-portrait`, `dice-so-nice`, `foundryvtt-simple-calendar`, `gm-radio`,
   `holosuite-core`, `monks-enhanced-journal`, `roll-from-compendium`, `ru-ru`, `security-cameras`,
   `show-token-art`, `vtm-v20-library`.
4. Запустите мир. Модули включаются автоматически. Вход — без пароля (пользователи перенесены из
   живого мира).

> Если какой-то из официальных модулей уже обновлён авторами до версии для Foundry 13/14, в манифесте
> указана точная версия для Foundry 12 — ставьте её.

## Что внутри мира

- **46 акторов** (вампиры, смертные, служебные NPC), **338 предметов**, **25 журналов** (42 страницы).
- **11 сцен**: `CHICAGO MAP`, `LOGO`, `Riviera Theatre — балкон` и `партер`, `bank_map`,
  `Винокурня Ch Distillery`, `Дуглас-парк`, `Квартира Такеси Рема`, `Паб «Pod Młotem»`,
  `Подвал «Kowadło»`, `Полицейский участок` — с картами, стенами, светом и токенами.
- **78 папок**, 6 пользователей, 1 плейлист, 1 бой (4 участника), 337 сообщений чата.
- Карты, портреты и токены лежат в папке мира (`assets/chicago/...`), музыка — в `assets/music/...`.
  Все ссылки в данных мира указывают внутрь папки мира, поэтому мир работает после чистой установки.

## Модули релиза

| Файл | Что это |
|---|---|
| `world.json` | манифест мира 1.0.0 (требует все 12 активных модулей и систему `worldofdarkness` 4.2.12) |
| `world.zip` | данные мира и его файлы (карты, портреты, токены, музыка) |
| `ru-ru.json` + `ru-ru.zip` | перевод на русский язык (13.336.12-v12, только файлы локализации) |
| `gm-radio.json` + `gm-radio.zip` | «Радио мастера» 1.0.0 |
| `vtm-v20-library.json` + `vtm-v20-library.zip` | «V20 — библиотека» 0.3.0: компендиумы дисциплин (17), сил дисциплин (60), достоинств и недостатков (2) и макросов (1) |
| `SHA256SUMS.txt` | контрольные суммы файлов |

Девять остальных активных модулей ставятся по своим официальным манифестам (точные версии для
Foundry 12 прописаны в `world.json`).

Модуль `chicago-goy-disciplines` 1.1.0 выключен в этом мире и в релиз не входит (приватный модуль
мастера, не для публикации).

## Установка модулей вручную (если нужно)

Setup → Add-on Modules → Install Module → Manifest URL:

- `https://github.com/HedgehogInTheGasMask/chicago-goy-Foundry-world/releases/latest/download/ru-ru.json`
- `https://github.com/HedgehogInTheGasMask/chicago-goy-Foundry-world/releases/latest/download/gm-radio.json`
- `https://github.com/HedgehogInTheGasMask/chicago-goy-Foundry-world/releases/latest/download/vtm-v20-library.json`
