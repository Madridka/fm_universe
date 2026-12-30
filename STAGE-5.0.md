# FM Universe · Этап 5.0 · Football World Core

[Открыть базу на локальном сервере](http://127.0.0.1:5173/#/laboratory/football-database) · [Обзор](screenshots/football-50/overview.jpg) · [Карточка Азара](screenshots/football-50/hazard.jpg) · [Два сохранения](screenshots/football-50/worlds.jpg)

## Что работает

- **Football Database.** Локальные модули сезонов, неизменяемые справочники и исторические состояния. Даты и возраст вычисляются без зависимости от часового пояса. Состав определяется регистрациями, поддержаны аренда, смена клуба, номера и состояния игрока внутри сезона. Поиск `Vinicius` находит Vinícius Júnior.
- **World Creation.** Входные данные задают режим, сезон, срез, дату старта, клуб или конкретные исторические команды и seed. Разные эпохи Real Madrid могут находиться в одном мире. У Cristiano Ronaldo общий постоянный ID и два разных игровых экземпляра в возрасте 29 и 33 лет.
- **Game World.** Изменение клуба и переход в следующий сезон не меняют исходную базу и другие миры. Будущие реальные переходы сами не происходят. Для повторного запуска с теми же параметрами сохраняются одинаковые стартовые данные и выдаётся новый ID мира.
- **Хранение.** Локальная IndexedDB хранит описания и содержимое миров. Импорт JSON создаёт отдельную запись после проверки. При несовместимой версии требуется исходное издание базы. При недоступности IndexedDB открытый мир можно экспортировать.
- **Интерфейс и 3D.** Шесть вкладок, контекстная помощь, фильтры, история игроков и диагностика. Адаптеры передают параметры действующему генератору внешности и конструктору экипировки. Вратарь с № 13 получает вратарскую форму и перчатки. Меню, три его темы, стадион, модели и анимации оставлены без изменений.

[Архитектура и границы модулей](docs/football/architecture.md) · [API базы](docs/football/database.md) · [Примеры создания миров](docs/football/game-world.md)

## Данные и источники

Издание `2026.12.29.1` содержит 10 игроков, 6 клубов, 10 стран и ассоциаций, 3 турнира, 6 сезонов и 8 дат. Всего 15 исторических состояний игроков, 11 состояний клубов и 15 регистраций.

| Дата                    | Клубы и игроки                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 24.05.2014 и 26.05.2018 | Real Madrid — Cristiano Ronaldo                                                                                              |
| 12.03.2019              | Juventus — Cristiano Ronaldo                                                                                                 |
| 29.05.2019              | Chelsea FC — Eden Hazard                                                                                                     |
| 18.09.2019              | Real Madrid — Eden Hazard и Vinícius Júnior                                                                                  |
| 18.02.2020              | Borussia Dortmund — Erling Haaland                                                                                           |
| 06.09.2022              | Manchester City — Erling Haaland                                                                                             |
| 25.10.2026              | Real Madrid — Andriy Lunin, Jude Bellingham, Kylian Mbappé, Vinícius Júnior. FC Barcelona — Joan García, Pedri, Lamine Yamal |

[Реестр источников](docs/football/historical-data.md) содержит ссылки для каждой даты. Основные сведения взяты из протоколов УЕФА, публикаций клубов и профилей лиг. Для номеров в матче 18.09.2019 использован также Sky Sports. Срез 2026/27 опирается на [составы на сайте Real Madrid](https://www.realmadrid.com/es-ES/noticias/futbol/primer-equipo/actualidad/once-inicial-del-real-madrid-contra-el-barcelona-25-10-2026). [Vinícius Júnior](https://www.laliga.com/en-GB/player/vini-jr) включён по составу клуба и отсутствовал в заявке на этот матч.

Покрытие каждого среза частичное. Ноль известных игроков у команды означает пробел в базе. Точные даты действия контрактов и полный список заявок не установлены. Периоды ограничены подтверждёнными днями. Переход в середине календарного года и аренда проверяются на отдельном наборе `TEST_FIXTURE`. В приложение эти вымышленные записи не попадают.

## Как повторить проверку

1. Выполните `bun run dev` и откройте `#/laboratory/football-database`. Второй путь — «Настройки» → «Дополнительно» → «База футбольного мира». В production для показа ссылки включите инструменты разработчика. Прямой адрес доступен всегда.
2. Нажмите `Ctrl+K`, введите `Hazard` и нажмите `Enter`. Закройте карточку клавишей `Esc`. Справка открывается по `H` вне поля ввода. На вкладке «Клубы» выберите сезон 2019/20 и сравните Chelsea и Real Madrid 29 мая и 18 сентября.
3. В «Игровых мирах» выберите срез 29 мая, Chelsea, старт 1 июля 2019 года и seed 12345. Создайте мир. Смените клуб Азара на Real Madrid и сохраните. Создайте и сохраните второй мир с теми же параметрами. В нём Азар останется в Chelsea.
4. Перезагрузите страницу, откройте по очереди оба сохранения. Экспортируйте одно и импортируйте JSON как копию. При удалении требуется подтверждение. Перед выходом со страницы сохраните изменения вручную.
5. Нажмите «Проверить базу» на вкладке «Проверка данных» или выполните `bun run db:validate`.

## Как пополнять данные

- [Новый игрок и исторический переход](docs/football/adding-players.md). Добавьте идентичность в `players.ts`, затем запись в `teams[].entries` нужного среза. При переходе оставьте прежний ID.
- [Новый клуб](docs/football/adding-clubs.md). Укажите идентичность в `clubs.ts`, затем турнир и состав в историческом модуле.
- [Новый сезон](docs/football/database.md#новый-сезон). Создайте модуль дат и зарегистрируйте его с границами сезона и турнирами в `packs`. Обновите версию данных и проверьте набор.
- [Фотографии, эмблемы и экипировка](docs/football/visuals.md). Привязка ведётся по ID. В поставке используются инициалы, аббревиатуры и демонстрационные комплекты при отсутствии разрешённых ресурсов.

## Выполненные проверки

| Проверка                                              | Результат                                                                                                                                                                    |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run db:validate`                                 | 0 ошибок, 0 предупреждений, 24 сообщения о покрытии и ресурсах. При подстановке дублирующегося ID на тестовых данных команда вернула код 1                                   |
| `bun test ./tests/football`                           | 33 теста, 0 сбоев. Покрыты все 22 сценария задания и дополнительные пограничные случаи                                                                                       |
| `bun test ./tests`                                    | 183 теста в 34 файлах, 0 сбоев                                                                                                                                               |
| `bun run type-check`, `bun run lint`, `bun run build` | Успешно. Также выполнена отдельная проверка ядра с `--lib es2022` без DOM                                                                                                    |
| Документация                                          | В Bun выполнены примеры исторических запросов, смены сезона и двух версий Ronaldo. Локальные ссылки проверены                                                                |
| Chromium без WebGL                                    | Проверены шесть вкладок на 1366×768, 1600×900, 1920×1080 и 2560×1440, фильтры, клавиатура и работа при запрете IndexedDB                                                     |
| Chromium, production                                  | Три темы, навигация, два мира, перезагрузка, JSON, ошибочный импорт и удаление. В меню не запрашивались пакеты сезонов, в базе отсутствовали запросы движка и WebGL-контекст |
| 3D через SwiftShader                                  | Редактор, движение игрока, Team Movement Demo с 22 игроками, лаборатория и освобождение контекстов при выходе. Аппаратные замеры FPS не проводились                          |

## Ограничения и следующий этап

Полные составы, Match Engine, тренировки, рейтинги, автоматические трансферы и интерфейс карьеры остаются за рамками этапа. На служебном экране создаётся диагностический мир. Конфигурация «Эволюций» доступна в TypeScript и тестах. Seed сохраняется, в текущей выборке нет случайных событий. При смене версии базы понадобится архив совместимых изданий или явная миграция. В дальнейшем исходные характеристики следует привязывать к `PlayerSnapshot`, а изменяемые значения копировать в `WorldPlayer` и учитывать в проверке сохранений. Этап 5.1 не начинался.

## Изменённые файлы

```text
README.md
package.json
src/App.vue
src/config/controls.ts
src/config/menuItems.ts
src/config/navigation.ts
src/router/index.ts
src/views/SettingsView.vue
```

## Новые файлы

```text
STAGE-5.0.md
docs/football/adding-clubs.md
docs/football/adding-players.md
docs/football/architecture.md
docs/football/database.md
docs/football/game-world.md
docs/football/historical-data.md
docs/football/visuals.md
screenshots/football-50/hazard.jpg
screenshots/football-50/overview.jpg
screenshots/football-50/worlds.jpg
scripts/validate-football.ts
src/components/football/ClubTable.vue
src/components/football/FootballImage.vue
src/components/football/PlayerTable.vue
src/components/football/WorldPanel.vue
src/components/football/display.ts
src/data/football/catalog.ts
src/data/football/clubs.ts
src/data/football/historical/2013-14.ts
src/data/football/historical/2017-18.ts
src/data/football/historical/2018-19.ts
src/data/football/historical/2019-20.ts
src/data/football/historical/2022-23.ts
src/data/football/historical/2026-27.ts
src/data/football/historical/cuts.ts
src/data/football/index.ts
src/data/football/players.ts
src/data/football/sources.ts
src/football/database/indexes.ts
src/football/database/repository.ts
src/football/database/validation.ts
src/football/domain/calendar.ts
src/football/domain/history.ts
src/football/domain/identity.ts
src/football/domain/index.ts
src/football/domain/world.ts
src/football/index.ts
src/football/infrastructure/persistence/format.ts
src/football/infrastructure/persistence/index.ts
src/football/infrastructure/persistence/indexedDb.ts
src/football/integration/assets.ts
src/football/integration/playerVisuals.ts
src/football/world/creation.ts
src/football/world/services.ts
src/views/football/FootballDatabaseView.vue
src/views/football/database.css
tests/football/database.test.ts
tests/football/fixture.ts
tests/football/persistence.test.ts
tests/football/visuals.test.ts
tests/football/world.test.ts
```
