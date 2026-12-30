# Изображения, внешность и форма

## Фотографии и эмблемы

1. Поместите разрешённый к использованию файл в `public/assets/football/`. Поддерживаются JPEG, PNG и WebP. Используйте латинские буквы, цифры, дефис и подчёркивание в именах файлов и каталогов.
2. В [каталоге изображений](../../src/football/integration/assets.ts) добавьте соответствие между постоянным ключом и путём относительно этой папки. Пример для собственных файлов показан ниже.
3. Укажите ключ в поле `photoAssetId` футболиста или `crestAssetId` клуба. Для исторической версии заполните одноимённое поле в `PlayerSnapshot` или `ClubSnapshot`. Оно имеет приоритет при просмотре этого периода.

```ts
export const footballAssets: FootballAssets = {
  'photo-hazard-2018-19': 'players/eden-hazard/2018-19.webp',
  'crest-real': 'clubs/real-madrid/crest.webp',
  'flag-eng': 'countries/england.png',
  'logo-league': 'competitions/league.png',
  'stadium-view': 'stadiums/arena.jpg',
}
```

Каталог изначально пуст. Фотографии и фирменные знаки в поставку не входят. Функции `resolvePlayerPhoto(player, snapshot)` и `resolveClubCrest(club, snapshot)` возвращают путь относительно `public` и текстовую замену. Интерфейс добавляет к пути `import.meta.env.BASE_URL` и загружает изображение по мере необходимости. Если файл отсутствует, остаются инициалы или аббревиатура. Для остальных ресурсов используйте `resolveFootballAsset('countries', country.flagAssetId)`, `resolveFootballAsset('competitions', competition.logoAssetId)` и `resolveFootballAsset('stadiums', 'stadium-view')`.

## Передача состава в 3D

[Адаптер](../../src/football/integration/playerVisuals.ts) получает идентичность игрока, его исторические параметры, срез клуба и номер. В примере используются только данные выбранной даты. Если среза нет, конфигурация не создаётся.

```ts
import type { FootballDatabase } from './src/football/database/repository'
import type { PlayerId } from './src/football/domain'
import { createPlayerVisualConfig } from './src/football/integration/playerVisuals'

function preview(db: FootballDatabase, id: PlayerId, date: string) {
  const player = db.getPlayerById(id)
  const snapshot = db.getPlayerSnapshot(id, date)
  const registration = db.getPlayerRegistration(id, date)
  if (!player || !snapshot || !registration?.clubId) return
  const club = db.getClubSnapshot(registration.clubId, date)
  if (!club) return
  return createPlayerVisualConfig({
    player,
    snapshot,
    club,
    shirtNumber: registration.shirtNumber,
    kit: 'home',
  })
}
```

Для созданного мира используйте только сохранённые ссылки на срезы. Клуб, позицию и номер берите из игровой вселенной. Такой вызов сохранит отличия двух исторических команд в «Эволюциях» и учтёт диагностическую смену клуба даже при переходе в другой сезон.

```ts
import type { GameWorld, WorldPlayer } from './src/football/domain'

function worldPreview(db: FootballDatabase, world: GameWorld, entry: WorldPlayer) {
  if (
    world.schemaVersion !== db.data.schemaVersion ||
    world.contentVersion !== db.data.contentVersion
  )
    throw new Error('Для визуализации нужна исходная версия базы.')

  const team = world.clubs.find((row) => row.id === entry.clubId)
  const player = db.getPlayerById(entry.playerId)
  const state = db.getPlayerSnapshotById(entry.playerSnapshotId)
  const club = team && db.getClubSnapshotById(team.clubSnapshotId)
  if (!player || !state || !club) return
  return createPlayerVisualConfig({
    player,
    snapshot: { ...state, primaryPosition: entry.primaryPosition },
    club,
    shirtNumber: entry.shirtNumber,
  })
}
```

На стороне сцены передайте результат как `new FootballPlayer(result.config, resources, result.seed)`. Для уже существующей модели вызовите `model.apply(result.config, result.seed)`. Просмотр базы не требует экземпляра `FootballPlayer`.

## Постоянный профиль и форма по сезонам

Для ручной настройки передайте вторым аргументом `createPlayerVisualConfig` объект `profiles`. Пример использует тестовые значения. Ключи профилей задаются в `appearanceProfileId` и `equipmentProfileId` среза игрока. Без этих полей адаптер ищет профиль по `PlayerId`, общий для разных сезонов.

```ts
import type { VisualProfiles } from './src/football/integration/playerVisuals'
import { defaultKit, updateKit } from './src/game/player/kit/config'

const third = updateKit(defaultKit, { id: 'demo-third', colors: { primary: '#56CEBA' } })
const profiles: VisualProfiles = {
  appearances: new Map([['player-demo', { bodyType: 'slim', hair: { style: 'short' } }]]),
  equipment: new Map([
    ['gear-demo', { shirtName: 'DEMO', accessories: { bootsColor: '#193D54' } }],
  ]),
  kits: new Map([[third.id, { config: third, goalkeeper: false }]]),
}
```

В `ClubSnapshot` укажите `homeKitId: 'white-gold'`, `awayKitId: 'blue-gold'`, `thirdKitId: 'demo-third'` и `goalkeeperKitIds: ['glacier', 'violet']`. Эти идентификаторы ссылаются на [образцы конструктора](../../src/game/player/kit/presets.ts) и комплект из примера. Для другого сезона или даты задайте свои ссылки. В `profiles.kits` можно передать уже загруженные записи `SavedKit` из библиотеки формы с их ресурсами. Неизвестная ссылка даёт демонстрационный комплект подходящей роли.

Поле `kit` выбирает домашний, гостевой или третий комплект (`home`, `away`, `third`). Вратарю по умолчанию соответствует первый комплект из `goalkeeperKitIds`, на выезде второй. Поле `goalkeeperKit` позволяет отдельно выбрать `home` или `away`. Приоритет имеет `primaryPosition`. Без неё учитывается перечень позиций. Только при отсутствии данных о позиции № 1 означает вратаря. Для `GK` конструктор надевает перчатки с любым номером. Если номер неизвестен, адаптер отключает его печать на груди, спине и шортах. В таком случае внутреннее число 0 в `PlayerKit` используется только для совместимости с рендерером.

Стабильный 32-битный seed зависит от `PlayerId`. Прочие особенности генерирует [действующий генератор](../../src/game/player/appearance.ts). Имя и гражданство при подборе параметров внешности не используются. Рост и вес среза имеют приоритет над профилем. Для модели значения округляются и ограничиваются диапазонами 160–205 см и 45–140 кг. Исходные записи сохраняют точные значения. Генерируемая модель служит визуальным приближением.

Проверки адаптера запускаются командой `bun test ./tests/football/visuals.test.ts`.
