// V1.2 instruction: generates the new "00 — Главная инструкция системы" HTML and stores it (encrypted) in the GM Vault record doc-<pageId>.
// Usage: VAULT_PW='...' node cs/v12-instruction.mjs
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GM = 'WNj5Mv29EjUwMEKH';
const PW = process.env.VAULT_PW || '';

const HTML = `
<h1>NEW YORK BY NIGHT — DYNAMIC CITY SIMULATION V1.2 — SECURE GM DATA</h1>
<p><em>Защищённый слой для уже установленной системы V1.1. Публичные данные остались прежними, секреты мастера перенесены в шифрованный GM Vault.</em></p>

<h2>1. Что нового в V1.2</h2>
<ul>
<li>Все GM-секреты хранятся в одном шифрованном контейнере — странице <strong>«NYC SIM — PRIVATE VAULT»</strong> журнала «00 — CITY SIMULATION STATE».</li>
<li>Контейнер зашифрован: <strong>AES-GCM-256</strong>, ключ получается из пароля ГМ через <strong>PBKDF2-SHA-256</strong> (310 000 итераций), случайная соль (16 байт), уникальный случайный IV (12 байт) для каждой записи, аутентификация через AAD (ID записи). Формат версии: <code>formatVersion: 1</code>.</li>
<li>Пароль GM Vault <strong>нигде не хранится</strong>: ни в журналах, ни в настройках мира, ни во флагах, ни в макросах, ни в URL, ни в чате, ни в localStorage, ни в экспорте. После перезагрузки страницы или нового подключения ГМ вводит пароль снова.</li>
<li>Журналы симуляции больше не содержат секретов: страницы событий, слухов, NPC, фракций, часов, районов и GM-документов — публичные оболочки (Player Hook, публичные названия и описания).</li>
<li>Добавлены 2 макроса: <strong>NYC SIM — VAULT BACKUP</strong> и <strong>NYC SIM — VAULT RESTORE</strong>. Всего макросов симуляции: 14.</li>
<li>В Dashboard добавлена 11-я вкладка <strong>GM Vault</strong>; 10 прежних вкладок работают как раньше после разблокировки.</li>
<li>Настройки мира <code>citySimulation.state</code> и <code>citySimulation.backups</code> очищены: состояние и резервные копии теперь хранятся только в зашифрованном Vault.</li>
</ul>

<h2>2. Как работает защита</h2>
<table class="nycsim-tbl"><tbody>
<tr><th>Слой</th><th>Что делает</th><th>Что НЕ гарантирует</th></tr>
<tr><td>Интерфейс</td><td>Игрок не видит папку симуляции, GM-макросы и вкладки Dashboard; при заблокированном Vault GM видит только окно блокировки и публичные данные.</td><td>Не является шифрованием.</td></tr>
<tr><td>Права Foundry</td><td>Документы симуляции имеют ownership default 0 (только ГМ), макросы тоже.</td><td>Документы всё равно доставляются клиентам через синхронизацию мира — поэтому в них нет секретов.</td></tr>
<tr><td>Шифрование</td><td>Секреты лежат в контейнере только как шифротекст. Без пароля их нельзя расшифровать ни в интерфейсе, ни через консоль браузера.</td><td>Клиентское шифрование, не серверная авторизация. Ключ живёт в памяти GM-клиента, пока Vault разблокирован.</td></tr>
<tr><td>Серверная авторизация</td><td>Не реализована: у хостинга нет доступа к файловой системе/БД/отдельной службе, найденный Foundry работает по HTTP без TLS.</td><td>Защита держится на пароле GM Vault, а не на сервере.</td></tr>
</tbody></table>
<p><strong>Криптопровайдер.</strong> Если Foundry открыт по HTTPS или на localhost (защищённый контекст), используется Web Crypto API (<code>crypto.subtle</code>). Если Foundry открыт по обычному HTTP (как сейчас, http://132.243.125.175:30000), браузеры отключают <code>crypto.subtle</code> — тогда движок применяет те же стандартные алгоритмы AES-256-GCM и PBKDF2-HMAC-SHA-256 из встроенной библиотеки @noble/ciphers + @noble/hashes (MIT, pure JS, формат шифротекста совместим с Web Crypto). Самодельных алгоритмов нет.</p>

<h2>3. Что публично и что зашифровано</h2>
<table class="nycsim-tbl"><tbody>
<tr><th>Данные</th><th>Где</th><th>Доступ</th></tr>
<tr><td>ID, название, категория, районы, периоды, опасность, Маскарад, проверки, Player Hook, публичное описание, варианты действий, персонаж</td><td>Страница события / каталог</td><td>Публично (для Player Hook)</td></tr>
<tr><td>GM-материалы события (истинные причины, скрытые обстоятельства), триггеры, участники, улики, «кто что знает», исходы, последствия, цепочка продолжения, усиление, вес, служебные GM-поля</td><td>Запись <code>ev-ID</code> / <code>pe-ID</code> в GM Vault</td><td>Только после разблокировки</td></tr>
<tr><td>Публичный текст слуха, категория, районы</td><td>Страница слуха</td><td>Публично</td></tr>
<tr><td>Источник, достоверность, настоящая история, участники, причина распространения, последствия слуха</td><td>Запись <code>rum-ID</code> в GM Vault</td><td>Только после разблокировки</td></tr>
<tr><td>Имя NPC</td><td>Страница NPC</td><td>Публично</td></tr>
<tr><td>Фракция, роль, локация, статус, связи, планы NPC</td><td>Запись <code>npc-N</code> в GM Vault</td><td>Только после разблокировки</td></tr>
<tr><td>Названия районов, фракций, часов</td><td>Страницы-оболочки</td><td>Публично</td></tr>
<tr><td>Показатели районов, планы и состав фракций, стадии часов, скрытые данные районов</td><td>Записи <code>dist-ID</code>, <code>fac-ID</code>, <code>clk-ID</code></td><td>Только после разблокировки</td></tr>
<tr><td>Состояние кампании, история, резервные копии, GM-документы (19 шт.), ночные отчёты, canary-метка, meta</td><td>Записи <code>state</code>, <code>backups</code>, <code>doc-&lt;pageId&gt;</code>, <code>nightly-N</code>, <code>canary</code>, <code>meta</code></td><td>Только после разблокировки</td></tr>
</tbody></table>

<h2>4. Первый запуск после V1.2</h2>
<ol>
<li>Пароль GM Vault уже задан при миграции. Он не записан в мире. Если вы его не помните — восстановить доступ можно только из сохранённого файла резервной копии Vault с тем же паролем; универсального сброса нет.</li>
<li>Запустите любой макрос симуляции (например, <strong>NYC SIM — DASHBOARD</strong>). Появится окно <strong>NEW YORK — GM VAULT LOCKED</strong> с кнопками «Разблокировать», «Посмотреть публичные данные», «Закрыть».</li>
<li>Введите пароль и нажмите «Разблокировать». После расшифровки откроется Dashboard. Статус отображается как <strong>Unlocked</strong>.</li>
<li>Работайте как в V1.1: все 10 вкладок, генерация событий, разрешение исходов, слухи, NPC, фракции, часы, районы, история, настройки.</li>
</ol>

<h2>5. Статусы GM Vault</h2>
<ul>
<li><strong>Locked</strong> — ключа нет; секреты недоступны; видны только публичные данные.</li>
<li><strong>Unlocked</strong> — ключ получен, записи расшифрованы в памяти GM-клиента.</li>
<li><strong>Locking</strong> — идёт блокировка/смена состояния.</li>
<li><strong>Error</strong> — ошибка (например, повреждён контейнер); данные при этом не изменяются.</li>
</ul>

<h2>6. Заблокированный Vault</h2>
<p>При заблокированном Vault движок показывает сообщение: <em>«GM Vault заблокирован. Разблокируйте хранилище для доступа к секретным материалам.»</em></p>
<ul>
<li>Доступно: публичные Player Hooks, публичные названия и описания, просмотр публичных страниц журналов.</li>
<li>Недоступно: генерация событий, разрешение исходов, последствия, изменения скрытого состояния города, история, слухи GM, экспорт/импорт, ночные отчёты, прогноз, резервные копии.</li>
<li>При неверном пароле: расшифровка не выполняется, данные не изменяются, окно не закрывается — пароль можно ввести снова.</li>
</ul>

<h2>7. Блокировка и автоблокировка</h2>
<p>Кнопка <strong>«Заблокировать GM Vault»</strong> (вкладка GM Vault и окно блокировки) закрывает окна секретных данных, очищает ссылки на расшифрованные записи и удаляет ключ из движка. Vault также блокируется автоматически при выходе ГМ из сессии (disconnect) и, разумеется, после перезагрузки страницы — тогда пароль нужно ввести снова.</p>
<p class="nycsim-muted">JavaScript не гарантирует физическое стирание всех следов из памяти браузера: движок закрывает доступ и обнуляет свои ссылки, насколько это возможно в среде.</p>

<h2>8. Вкладка «GM Vault» в Dashboard</h2>
<ul>
<li>Статус, параметры контейнера (алгоритм, KDF, итерации, число записей, ревизия состояния), криптопровайдер.</li>
<li>Кнопки: «Заблокировать GM Vault», «Сменить пароль GM Vault», «Создать резервную копию GM Vault (файл)», «Восстановить GM Vault из файла».</li>
<li>Canary-запись аудита: метка <code>NYCSIM_PRIVATE_CANARY_2026_01</code> хранится только внутри шифрованного контейнера и не встречается в открытом виде в данных клиента игрока.</li>
<li>Список защищённых документов GM: кнопка «Открыть» показывает расшифрованный текст (инструкция, обзоры, правила, справочник V20, история, ночные отчёты и др.).</li>
</ul>

<h2>9. Где теперь смотреть GM-записи</h2>
<ul>
<li><strong>События и персональные события:</strong> Dashboard → «События» / «UNIQUE» / «История» → «Запись» / «Открыть полную запись». После разблокировки открывается карточка с публичной частью и блоком «🔒 GM-секреты — расшифровано из GM Vault».</li>
<li><strong>Районы, фракции, часы, NPC:</strong> кнопка «Профиль» / «Подробно» открывает GM-профиль из расшифрованного каталога.</li>
<li><strong>Слухи:</strong> вкладка «Слухи» показывает источник, достоверность и настоящую историю; публикация слуха игрокам отправляет только публичный текст.</li>
<li><strong>GM-документы и ночные отчёты:</strong> вкладка «GM Vault» → список документов. Страницы журналов — оболочки; их текст заменён заглушкой.</li>
</ul>

<h2>10. Ночные отчёты и прогноз</h2>
<p>Nightly Report формируется как раньше (кнопка «Отчёт за ночь»), но полный текст (12 разделов) сохраняется в GM Vault как запись <code>nightly-N</code>, а в журнале «17 — Ночные отчёты (GM)» создаётся пустая страница-оболочка. Кнопка «Открыть в GM Vault» в окне отчёта открывает отчёт из хранилища (нужен разблокированный Vault). Прогноз следующей ночи работает как раньше и требует разблокированного Vault.</p>

<h2>11. Резервные копии и восстановление</h2>
<ul>
<li><strong>NYC SIM — BACKUP / Настройки → «Создать резервную копию»:</strong> копия состояния сохраняется в записи <code>backups</code> внутри шифрованного Vault. В мире и настройках открытого текста копий нет.</li>
<li><strong>NYC SIM — RESTORE / «Восстановить из копии»:</strong> как раньше, с предварительным просмотром.</li>
<li><strong>NYC SIM — VAULT BACKUP:</strong> сохраняет в файл <code>nyc-gm-vault-&lt;stamp&gt;.json</code> зашифрованный контейнер (шифротекст, соль, IV, проверочный блок). Пароль в файл не помещается.</li>
<li><strong>NYC SIM — VAULT RESTORE:</strong> требует разблокированный Vault. Вставьте файл и пароль этой копии → предварительный просмотр → подтверждение. Перед заменой текущая версия автоматически сохраняется в архив шифрованных контейнеров (страница «NYC SIM — VAULT BACKUP»). Текущая версия не удаляется до успешной проверки новой. Неверный пароль или повреждённый файл отклоняются без изменений.</li>
<li>В архиве страницы «NYC SIM — VAULT BACKUP» хранится и зашифрованный снимок состояния до миграции V1.2.</li>
</ul>

<h2>12. Экспорт и импорт JSON</h2>
<p>Экспорт состояния теперь всегда зашифрован: файл <code>nyc-city-sim-state-&lt;stamp&gt;.json</code> с форматом <code>nyc-city-sim-state-encrypted-v1</code> содержит только шифротекст (AES-GCM, ключ из пароля GM Vault) и метаданные. Импорт принимает только такие зашифрованные файлы и только при разблокированном Vault; открытый JSON с состоянием отклоняется. Файл, зашифрованный другим ключом/солью, отклоняется с сообщением.</p>

<h2>13. Смена пароля GM Vault</h2>
<p>Вкладка GM Vault → «Сменить пароль GM Vault». Нужны текущий пароль и новый (минимум 12 символов, дважды). Все записи перешифровываются новым ключом с новой солью и новыми IV; старая версия контейнера сохраняется в архив. После смены пароля старый пароль не действует.</p>

<h2>14. Безопасность: что честно гарантировано, а что нет</h2>
<ul>
<li>Секреты отсутствуют в документах и данных, доступных клиенту игрока, в открытом виде: они лежат только как шифротекст. Игрок с DevTools не может прочитать содержимое без пароля.</li>
<li>Пароль и ключ не передаются другим клиентам и не записываются в мир.</li>
<li>Ограничения: это клиентское шифрование, а не серверная авторизация; при разблокированном Vault секреты находятся в памяти GM-клиента; слабый пароль можно подобрать офлайн по украденному контейнеру; канал HTTP без TLS не защищает от перехвата трафика (рекомендуется HTTPS); забытый пароль восстановить нельзя.</li>
</ul>

<h2>15. Canary-аудит</h2>
<p>В контейнере есть запись <code>canary</code> с меткой <code>NYCSIM_PRIVATE_CANARY_2026_01</code>. Аудит проверяет, что в клиенте игрока и в открытых документах метки нет, а после разблокировки она видна ГМ на вкладке GM Vault. Никаких секретов в публичных Player Hooks нет.</p>

<h2>16. Частые вопросы</h2>
<ul>
<li><em>«GM Vault заблокирован…»</em> — нажмите «Разблокировать GM Vault» и введите пароль.</li>
<li><em>После перезагрузки снова просит пароль</em> — так и задумано, ключ не хранится.</li>
<li><em>Забыли пароль</em> — восстановление возможно только из файла NYC SIM — VAULT BACKUP, если он сохранён и пароль к нему известен.</li>
<li><em>«GM Vault не найден»</em> — мир не мигрирован на V1.2; запустите установку/миграцию.</li>
<li><em>Макросы не видны игроку, движок не запускается</em> — это нормально: движок и макросы только для ГМ.</li>
</ul>
`;

let out = { htmlLen: HTML.length };
if (PW) {
  const src = fs.readFileSync('../work/cs-src/engine.js', 'utf8');
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox'] });
  const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
  await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 }); await sleep(4500);
  const nj = await page.evaluate(() => !window.game?.ready && !!document.querySelector('select[name="userid"]'));
  if (nj) { await page.evaluate((id) => { const sel = document.querySelector('select[name="userid"]'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, GM); await page.evaluate(() => [...document.querySelectorAll('button')].find(x => /JOIN GAME SESSION/i.test(x.textContent))?.click()); }
  await page.waitForFunction('window.game?.ready === true', { timeout: 240000 }); await sleep(1500);
  const r = await page.evaluate(async (engineSrc, pw, html) => {
    const core = game.macros.getName('NYC SIM — CORE (ENGINE)');
    const fn = new Function('return (async () => {' + engineSrc + '\n})()'); await fn();
    const A = globalThis.NYCSIM._api;
    const ok = await A.vaultUnlock(pw); if (!ok.ok) return { error: 'unlock failed ' + ok.code };
    const j = game.journal.contents.find(x => x.name === '00 — Главная инструкция системы');
    const page0 = j.pages.contents[0];
    await A.vaultWriteRecord('doc-' + page0.id, html);
    const back = A.loadCatalog(true);
    // verify the record decrypts and the journal page stays a stub
    const st = await A.ensureState();
    const vp = game.journal.contents.find(x => x.name === '00 — CITY SIMULATION STATE').pages.find(p => p.flags?.citySimulation?.kind === 'vault');
    const docs = A.vaultDocList().length;
    A.vaultLock(true);
    return { pageId: page0.id, journal: j.name, pageName: page0.name, docs, recordLen: Object.keys(back).length ? undefined : undefined, stateRev: st?.rev, vaultRecords: Object.keys(vp.flags.citySimulation.records).length, stubLen: String(page0.text?.content || '').length };
  }, src, PW, HTML).catch(e => ({ error: String(e.message || e) }));
  out = Object.assign(out, r);
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync('../work/cs-src/v12-instruction-result.json', JSON.stringify(out, null, 1));
