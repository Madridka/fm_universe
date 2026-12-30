import { expect, test } from 'bun:test'

import {
  resolveClubCrest,
  resolveFootballAsset,
  resolvePlayerPhoto,
} from '@/football/integration/assets'
import {
  createPlayerVisualConfig,
  resolvePlayerAppearance,
} from '@/football/integration/playerVisuals'
import { armEquipment } from '@/game/player/geometry/ArmEquipment'
import { defaultKit, updateKit } from '@/game/player/kit/config'
import { goalkeeperPresets } from '@/game/player/kit/presets'

import type { ClubSnapshot, PlayerIdentity, PlayerSnapshot } from '@/football/domain'
import type { FootballAssets } from '@/football/integration/assets'
import type { VisualProfiles } from '@/football/integration/playerVisuals'

const player: PlayerIdentity = {
  id: 'player-visual-fixture',
  firstName: 'Алекс',
  lastName: 'Пример',
  displayName: 'Алекс Пример',
  fullName: 'Алекс Пример',
  nationalities: [],
  sourceMetadata: { sourceName: 'visuals.test', verificationStatus: 'TEST_FIXTURE' },
}
const snapshot: PlayerSnapshot = {
  id: 'ps-visual-fixture',
  playerId: player.id,
  seasonId: 'season-2000-2001',
  effectiveFrom: '2000-08-01',
  positions: ['GK'],
  primaryPosition: 'GK',
  sourceMetadata: player.sourceMetadata,
}
const club: ClubSnapshot = {
  id: 'cs-visual-fixture',
  clubId: 'club-visual-fixture',
  competitionIds: [],
  seasonId: snapshot.seasonId,
  effectiveFrom: snapshot.effectiveFrom,
  goalkeeperKitIds: ['glacier', 'violet'],
  homeKitId: 'white-gold',
  awayKitId: 'blue-gold',
  thirdKitId: 'fixture-third',
  sourceMetadata: player.sourceMetadata,
}
const input = { player, snapshot, club, shirtNumber: 13 }

test('Без фото и эмблемы остаются инициалы и аббревиатура, ошибочные ссылки безопасны', () => {
  expect(resolvePlayerPhoto(player)).toEqual({ fallback: 'АП', path: undefined })
  const team = { abbreviation: 'FCB', crestAssetId: 'missing' }
  expect(resolveClubCrest(team)).toEqual({ fallback: 'FCB', path: undefined })
  expect(resolvePlayerPhoto({ displayName: 'Éder', photoAssetId: 'toString' }).fallback).toBe('É')
  expect(resolveFootballAsset('clubs', 'bad', { bad: 'clubs/../private.png' })).toBeUndefined()
})

test('Срез переопределяет локальный ресурс. Путь зависит от вида изображения', () => {
  const assets: FootballAssets = {
    current: 'players/fixture/current.webp',
    old: 'players/fixture/2000.webp',
    crest: 'clubs/fixture/2000.png',
    flag: 'countries/test.png',
    league: 'competitions/test.jpg',
    venue: 'stadiums/test.webp',
  }
  const identity = { ...player, photoAssetId: 'current' }
  expect(resolvePlayerPhoto(identity, undefined, assets).path).toEndWith('/current.webp')
  expect(resolvePlayerPhoto(identity, { photoAssetId: 'old' }, assets).path).toBe(
    'assets/football/players/fixture/2000.webp',
  )
  expect(resolveClubCrest({ abbreviation: 'F' }, { crestAssetId: 'crest' }, assets).path).toBe(
    'assets/football/clubs/fixture/2000.png',
  )
  expect(resolveFootballAsset('clubs', 'old', assets)).toBeUndefined()
  expect(resolveFootballAsset('countries', 'flag', assets)).toEndWith('/test.png')
  expect(resolveFootballAsset('competitions', 'league', assets)).toEndWith('/test.jpg')
  expect(resolveFootballAsset('stadiums', 'venue', assets)).toEndWith('/test.webp')
})

test('Вратарю с любым номером назначены отдельная форма и перчатки на обеих руках', () => {
  for (const shirtNumber of [13, 22, 25]) {
    const { config } = createPlayerVisualConfig({ ...input, shirtNumber })
    expect(config.kit.goalkeeper).toBe(true)
    expect(config.kit.design.id).toBe('glacier')
    expect(config.kit.shirtName).toBe(player.lastName)
    expect(config.kit.shirtNumber).toBe(shirtNumber)
    for (const side of [-1, 1]) expect(armEquipment(config, side).gloves).toBe('modern')
  }
  const away = createPlayerVisualConfig({ ...input, kit: 'away' })
  expect(away.config.kit.design.id).toBe('violet')
  const fallback = createPlayerVisualConfig({
    ...input,
    club: { ...club, goalkeeperKitIds: ['white-gold'] },
  })
  expect(goalkeeperPresets).toContain(fallback.config.kit.design)
})

test('Номер 1 выбирает вратаря только в отсутствие данных о позиции', () => {
  const first = { ...input, shirtNumber: 1 }
  const unknown = { ...snapshot, primaryPosition: undefined, positions: [] }
  expect(createPlayerVisualConfig({ ...first, snapshot: unknown }).config.kit.goalkeeper).toBe(true)
  const forward: PlayerSnapshot = { ...unknown, primaryPosition: 'FW', positions: ['FW'] }
  const field = { ...first, snapshot: forward }
  const { config } = createPlayerVisualConfig(field)
  expect(config.kit.goalkeeper).toBe(false)
  expect(config.kit.design.id).toBe('white-gold')
  expect(armEquipment(config, 1).gloves).toBe('none')
  expect(createPlayerVisualConfig({ ...field, kit: 'away' }).config.kit.design.id).toBe('blue-gold')
  const third = updateKit(defaultKit, { id: 'fixture-third', name: 'Третий' })
  const profiles = { kits: new Map([[third.id, { config: third, goalkeeper: false }]]) }
  expect(createPlayerVisualConfig({ ...field, kit: 'third' }, profiles).config.kit.design).toBe(
    third,
  )
})

test('Неизвестный номер скрыт на груди, спине и шортах, исходная форма сохраняет настройки', () => {
  const { config } = createPlayerVisualConfig({ ...input, shirtNumber: undefined })
  const { printing } = config.kit.design
  for (const slot of ['back', 'chest', 'shorts'] as const) {
    expect(printing[slot].enabled).toBe(false)
    expect(createPlayerVisualConfig(input).config.kit.design.printing[slot].enabled).toBe(true)
  }
})

test('Генерация стабильна при переименовании, независима от гражданства и даёт свою копию внешности', () => {
  const initial = createPlayerVisualConfig(input)
  const renamed = {
    ...player,
    displayName: 'Иван',
    firstName: 'Иван',
    nationalities: ['country-demo'],
  } as const
  const next = createPlayerVisualConfig({ ...input, player: renamed })
  expect(next).toEqual(initial)
  next.config.appearance.hair.style =
    initial.config.appearance.hair.style === 'long' ? 'short' : 'long'
  expect(initial.config.appearance.hair).not.toEqual(next.config.appearance.hair)
  expect(createPlayerVisualConfig(input)).toEqual(initial)
  expect(() =>
    createPlayerVisualConfig({ ...input, snapshot: { ...snapshot, playerId: 'player-other' } }),
  ).toThrow()
})

test('Сезонные параметры уточняют постоянный профиль, границы модели не меняют исходный срез', () => {
  const profiles: VisualProfiles = {
    appearances: new Map([[player.id, { hair: { style: 'bald' }, bodyType: 'slim' }]]),
    equipment: new Map([
      [
        'gear',
        { shirtName: 'TEST', accessories: { gloveDesign: 'classic', bootsColor: '#ababab' } },
      ],
    ]),
  }
  const state = { ...snapshot, equipmentProfileId: 'gear', heightCm: 188, weightKg: 73 }
  const { config } = createPlayerVisualConfig({ ...input, snapshot: state }, profiles)
  expect(config.kit.shirtName).toBe('TEST')
  expect(config.appearance).toMatchObject({
    height: 1.88,
    weight: 73,
    hair: { style: 'bald' },
    bodyType: 'slim',
    accessories: { bootsColor: '#ababab' },
  })
  expect(armEquipment(config, -1).gloves).toBe('classic')
  const short = { ...state, heightCm: 158 }
  expect(resolvePlayerAppearance(short, profiles).appearance.height).toBe(1.6)
  expect(short.heightCm).toBe(158)
})
