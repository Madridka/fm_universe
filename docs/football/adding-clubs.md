# Как добавить клуб и состав

## Справочник

Добавьте страну и при необходимости футбольную ассоциацию в [catalog.ts](../../src/data/football/catalog.ts). Выберите постоянный ID клуба. В [clubs.ts](../../src/data/football/clubs.ts) добавьте идентичность. Пример основан на существующей записи, которую дублировать не нужно.

```ts
{
  id: 'club-barcelona',
  name: 'FC Barcelona',
  fullName: 'Futbol Club Barcelona',
  shortName: 'Barça',
  localizedNames: { ru: 'Барселона' },
  abbreviation: 'BAR',
  countryId: 'country-spain',
  foundedYear: 1899,
  ...uefaClub('50080'),
},
```

Функция `uefaClub` в этом файле задаёт внешний ID и ссылку на УЕФА. Для другого источника используйте `sourceMetadata`. Для города, стадиона и цветов предусмотрены поля `city`, `stadiumId`, `primaryColor` и `secondaryColor`.

## Историческая команда

В [пакете сезона](../../src/data/football/historical/2026-27.ts) добавьте объект команды в массив `teams` нужного среза. Ниже приведена выборка из [матча 25 октября 2026 года](historical-data.md). Каждый игрок должен уже существовать в справочнике.

```ts
{
  clubId: 'club-barcelona',
  competitionIds: ['competition-la-liga'],
  entries: [
    { playerId: 'player-joan-garcia', position: 'GK', shirtNumber: 1, heightCm: 193 },
    { playerId: 'player-pedri', position: 'MF', shirtNumber: 8, heightCm: 174 },
    { playerId: 'player-lamine-yamal', position: 'FW', shirtNumber: 10, heightCm: 178 },
  ],
},
```

1. Для нового турнира добавьте `Competition` в [каталог](../../src/data/football/catalog.ts) и включите его ID в `competitions` [набора сезона](../../src/data/football/index.ts). Загрузчик создаёт `CompetitionSeason`. Доступные сезонные правила описаны в [history.ts](../../src/football/domain/history.ts).
2. Для точечного наблюдения задайте дату и исключающую верхнюю границу на следующий день. Обновите `coverage`, укажите источник и дату проверки. У команды или игрока можно переопределить источник среза.
3. При смене названия, стадиона, цветов, эмблемы или турнира создайте следующий срез с тем же `clubId`. Укажите новые `displayName`, `stadiumId`, `primaryColor`, `secondaryColor`, `crestAssetId` или `competitionIds`. При отсутствии сведений о составе допустимо `entries: []` с пояснением в покрытии.
4. Домашняя, гостевая, третья и две вратарские формы привязываются через `homeKitId`, `awayKitId`, `thirdKitId`, `goalkeeperKitIds`. [Примеры эмблем и комплектов](visuals.md) используют существующий конструктор.
5. Обновите `contentVersion`, запустите `bun run db:validate` и `bun test ./tests/football`. Выберите дату в «Клубах», откройте команду и проверьте игроков и номера.

Состав при запросе строится из регистраций. Отдельно хранить такой же список в идентичности или историческом состоянии клуба не требуется. [Порядок добавления игрока](adding-players.md) описывает смену клуба и номера.
