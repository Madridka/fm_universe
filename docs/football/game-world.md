# Независимые игровые миры

## Проверка в браузере

1. После `bun run dev` откройте [Базу футбольного мира](http://127.0.0.1:5173/#/laboratory/football-database). В «Игровых мирах» выберите сезон 2019/20, срез 29.05.2019, Chelsea FC и дату старта 01.07.2019. Оставьте seed 12345 и нажмите «Создать мир».
2. Выберите Eden Hazard и Real Madrid. Нажмите «Изменить клуб», затем «Сохранить». Изменение действует только в открытом мире. Номер для нового клуба пока неизвестен.
3. Создайте и сохраните второй мир с исходными параметрами. Во втором мире Азар по-прежнему в Chelsea. Перезагрузите страницу и нажмите «Загрузить» у каждой из двух строк. Различить записи можно по ID и времени сохранения.
4. Выберите «Экспорт JSON» для открытого мира. «Импорт JSON» создаст сохранённую копию с новым ID. Если файл повреждён или его версия несовместима, показана ошибка, открытый мир и список сохранений остаются прежними. Удаление запрашивает подтверждение.

Переход между вкладками базы сохраняет открытый мир в памяти. Перед уходом со страницы сохраните изменения вручную. Браузер разделяет данные разных профилей и адресов, включая порты. При запрете IndexedDB экспорт остаётся доступен.

## Сервис создания

Фрагменты можно выполнить в TypeScript-файле из корня проекта через Bun. У игрового мира три независимые привязки — сезон старта, срез и игровая дата. Старт должен попадать в выбранный сезон. Для обычной карьеры возраст определяется на дату старта, а исходная регистрация берётся на дату среза.

```ts
import {
  loadFootballDatabase,
  createGameWorld,
  advanceWorldDate,
  moveWorldPlayer,
} from './src/football'

const db = await loadFootballDatabase()
const world = createGameWorld(db, {
  mode: 'career',
  seasonId: 'season-2019-2020',
  databaseSnapshotId: 'snapshot-2019-pre-transfer',
  startDate: '2019-07-01',
  selectedClubId: 'club-chelsea',
  seed: 12345,
})
const hazard = world.players.find((p) => p.playerId === 'player-eden-hazard')!
const madrid = world.clubs.find((c) => c.clubId === 'club-real-madrid')!
advanceWorldDate(world, '2020-07-01', 'season-2020-2021')
console.log(hazard.clubId === madrid.id) // false
moveWorldPlayer(world, hazard.id, madrid.id)
console.log(hazard.clubId === madrid.id) // true
```

`advanceWorldDate` принимает дату и при смене сезона его ID от вызывающего кода. Нельзя переместиться назад. Будущий сезон не требует загрузки исторического пакета. В текущей версии нет календаря, развития игроков или расчёта матчей. Seed — целое от 0 до 4294967295. Он сохраняется для воспроизводимости. Стартовые составы определяются фактами среза, случайных трансферов нет.

## Историческое противостояние

Запустите следующий фрагмент после загрузки полной базы. В режиме `evolutions` список `selectedTeams` задаёт срез для каждой команды. Локальные ID различаются даже у двух составов с общим состоянием клуба и разными датами. Остальные режимы используют один стартовый срез. Интерфейс пока создаёт только диагностический мир в режиме `career`.

```ts
const clash = createGameWorld(db, {
  mode: 'evolutions',
  seasonId: 'season-2017-2018',
  databaseSnapshotId: 'snapshot-2018-final',
  startDate: '2018-05-26',
  selectedTeams: [
    { clubId: 'club-real-madrid', databaseSnapshotId: 'snapshot-2014-final' },
    { clubId: 'club-real-madrid', databaseSnapshotId: 'snapshot-2018-final' },
  ],
  seed: 1,
})
console.log(clash.players.map((p) => [p.playerId, p.ageAtStart]))
// Cristiano Ronaldo, 29 и 33 года на даты соответствующих срезов.
```

## Хранение и версии

В браузере выполните следующие вызовы из модуля приложения с доступом к `db` и `world`.

```ts
import { createWorldStorage } from './src/football/infrastructure/persistence'

const storage = createWorldStorage(db)
await storage.saveGameWorld(world)
const copy = await storage.importGameWorld(storage.exportGameWorld(world))
console.log(await storage.listSaves())
console.log(await storage.loadGameWorld(copy.id))
```

[Адаптер](../../src/football/infrastructure/persistence/indexedDb.ts) использует отдельную IndexedDB `fm-universe-worlds`. Хранилища `worlds` и `summaries` записываются в одной транзакции. Список читает только описания. Экспорт и импорт проверяют даты, ID, ссылки исходных экземпляров, возраст на старте и номера. Для загрузки необходима исходная версия базы с нужными историческими пакетами. Проверка не применяет будущие изменения состава.

| Версия                     | Назначение                                                             |
| -------------------------- | ---------------------------------------------------------------------- |
| `package.json` → `version` | Версия приложения                                                      |
| `schemaVersion`            | Структура футбольной базы                                              |
| `contentVersion`           | Редакция исходных данных                                               |
| `saveVersion`              | [Формат JSON](../../src/football/infrastructure/persistence/format.ts) |

Миграций старых изданий пока нет. При несовпадении версии загрузка прекращается до изменения записей. Смена редакции в дальнейшем потребует доступного архива пакетов или явно реализованной миграции.
