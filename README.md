<div align="center">

<img src="miniapp/logo.svg" width="82" alt="Ритм · MONONOKE">

# Ритм · MONONOKE

**Смены, расписание и доход — в одном личном кабинете.**

Telegram-бот и Mini App для телефона и компьютера. Сдержанное сапфировое стекло, художественные сцены, настоящий календарь и удобная работа со сменами.

[Открыть в Telegram](https://t.me/MoiSmenyBot) · [Что нового в V18](docs/rhythm-v18/README.md) · [История версий](CHANGELOG.md)

![Release](https://img.shields.io/badge/Rhythm-V18-183e57?style=flat-square)
![Mini App](https://img.shields.io/badge/Telegram-Mini_App-287C96?style=flat-square&logo=telegram&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11%2B-345a72?style=flat-square&logo=python&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL-396779?style=flat-square)
![UI checks](https://img.shields.io/badge/UI_checks-811%2F811-407e74?style=flat-square)

</div>

## Интерфейс V18

Все изображения ниже — снимки действующего интерфейса в демонстрационном режиме. Рабочие смены, выплаты и персональные данные не используются.

<table>
<tr>
<td align="center" width="25%"><img src="assets/screenshots/mobile-home-dark.png" width="220" alt="Главная Ритм MONONOKE"><br><b>Сегодня</b></td>
<td align="center" width="25%"><img src="assets/screenshots/mobile-schedule-dark.png" width="220" alt="Расписание с каруселью"><br><b>Расписание</b></td>
<td align="center" width="25%"><img src="assets/screenshots/mobile-calendar-dark.png" width="220" alt="Календарь смен"><br><b>Календарь</b></td>
<td align="center" width="25%"><img src="assets/screenshots/mobile-finance-dark.png" width="220" alt="Финансовый раздел"><br><b>Деньги</b></td>
</tr>
<tr>
<td align="center"><img src="assets/screenshots/mobile-schedule-history-dark.png" width="220" alt="История дня"><br>История смен</td>
<td align="center"><img src="assets/screenshots/mobile-calendar-day-dark.png" width="220" alt="Карточка выбранного дня"><br>Карточка дня</td>
<td align="center"><img src="assets/screenshots/mobile-analytics-dark.png" width="220" alt="Аналитика календаря"><br>Аналитика</td>
<td align="center"><img src="assets/screenshots/mobile-settings-dark.png" width="220" alt="Дополнительные инструменты"><br>Ещё</td>
</tr>
</table>

<details>
<summary><b>Редакторы, выплаты и защита</b></summary>

<table><tr>
<td align="center"><img src="assets/screenshots/mobile-day-editor-dark.png" width="240" alt="Редактор дня"><br>Редактор смены</td>
<td align="center"><img src="assets/screenshots/mobile-payment-dark.png" width="240" alt="Окно выплаты"><br>Выплаты</td>
<td align="center"><img src="assets/screenshots/mobile-pin-lock.png" width="240" alt="Демонстрационное состояние PIN-блокировки"><br>PIN-блокировка</td>
</tr></table>

[Все 40 контрольных снимков окон V18](docs/rhythm-v18/README.md)

</details>

<details>
<summary><b>Лес, сумерки и светлая тема</b></summary>

<table><tr>
<td align="center"><img src="assets/screenshots/mobile-home-forest.png" width="240" alt="Лесная сцена"><br>Лес</td>
<td align="center"><img src="assets/screenshots/mobile-home-dusk.png" width="240" alt="Сумеречная сцена"><br>Сумерки</td>
<td align="center"><img src="assets/screenshots/mobile-home-light.png" width="240" alt="Светлая тема"><br>Светлая тема</td>
</tr></table>

</details>

<details>
<summary><b>Компьютер и широкий экран</b></summary>

<img src="assets/screenshots/desktop-overview-dark.png" width="100%" alt="Широкий календарь и выбранный день">

<img src="assets/screenshots/desktop-finance-light.png" width="100%" alt="Финансовый раздел в светлой теме">

</details>

## Возможности

| Раздел | Что доступно |
|:--|:--|
| **Сегодня** | Приход, уход, перерывы, текущая смена, последние смены и краткая сводка |
| **Расписание** | Верхняя выдвижная панель, горизонтальное перелистывание, факты прошлых дней и будущий план |
| **Календарь** | Месяц и список, выбранный день, график нагрузки, итоги, массовый выбор и экспорт |
| **Деньги** | Начисления, выплаты, остаток, ставки, премии, удержания и расчётные периоды |
| **Отчёты** | Excel, PDF, журнал изменений и сверка с офисными данными |
| **Ещё** | Оформление, инструменты, приватность, защита и дополнительные настройки |

Ночной MONONOKE, лес и сумерки — разные художественные сцены с сохранённой навигацией. В V18 вложенные формы, редакторы, финансовые окна и настройки приведены к единому визуальному языку.

## Приватность

- Суммы можно скрывать вручную или настроенным жестом телефона; действует автоматическое скрытие.
- Дополнительная защита Mini App: добровольный PIN, биометрия на поддерживаемых устройствах и резервные коды. Текущий интерфейс использует четырёхзначный PIN.
- Доступ к данным проверяется сервером по подписанной сессии Telegram; при включённой защите требуется разблокировка.
- В репозитории нет рабочей базы данных, экспортированных личных документов или токенов. Иллюстрации и скриншоты проверяются по отдельному списку контрольных сумм.

PIN защищает кабинет, а не переписку Telegram и не ранее скачанные файлы. Финансовые расчёты справочные.

## Локальный просмотр

Требуются Python 3.11+, Node.js и зависимости из репозитория.

~~~bash
npm ci
npm run build:vendor
node scripts/rhythm-release-v159/preview_mononoke.cjs 8781
~~~

Откройте http://127.0.0.1:8781/mini/ — локальная демонстрация с вымышленными сменами. Она не использует рабочие данные и не отправляет операции записи.

Для собственного экземпляра бота:

~~~bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
mkdir -p data
chmod 700 data
export WORKSHIFTS_DATA="$PWD/data"
read -rsp "Telegram bot token: " TELEGRAM_BOT_TOKEN; echo
export TELEGRAM_BOT_TOKEN
python bot.py
~~~

Подключение Mini App требует отдельной HTTPS-конфигурации и настройки владельца. Подробности: [развёртывание](docs/DEPLOYMENT.md), [Mini App](docs/MINIAPP.md).

## Релиз и проверки

| Проверка релиза V18 | Результат |
|:--|--:|
| Приёмка интерфейса в 16 наборах | **811 / 811** |
| Контрольные снимки окон | **40** |
| Новые изображения галереи | **16** |
| Проверка ресурсов после публикации | **86 / 86** |
| Ручная приёмка V18 в Telegram WebView | Не завершена |

V18 опубликована 11 декабря 2026 года. Проверка ресурсов выполнена без изменения записей пользователя и без перезапуска служб. Результаты приёмки относятся к проверенной сборке V18, а не ко всем историческим тестам репозитория. Дополнительный локальный прогон старого серверного набора не полностью успешен; см. [отдельный отчёт](docs/rhythm-v18/repository-checks.json).

[Манифест приёмки](docs/rhythm-v18/manifest.json) · [Сводка публикации](docs/rhythm-v18/production-verification.json) · [Отчёт галереи](docs/rhythm-v18/gallery-report.json)

## Разработка

~~~bash
python -m pip install -r requirements-dev.txt
python scripts/run_server_checks.py
node --check miniapp/app.js
npm run test:design
python scripts/check_public.py
~~~

[Архитектура](docs/ARCHITECTURE.md) · [Безопасность](docs/SECURITY.md) · [Тестирование](docs/TESTING.md) · [История изменений](CHANGELOG.md)

<div align="center"><sub>Ритм · MONONOKE · V18 · 11.12.2026</sub></div>
