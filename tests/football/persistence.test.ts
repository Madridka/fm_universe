import { expect, test } from 'bun:test'

import {
  advanceWorldDate,
  createFootballDatabase,
  createGameWorld,
  loadFootballDatabase,
  moveWorldPlayer,
  setPlayerChemistry,
  validateDatabase,
} from '@/football'
import { createDefaultProfile } from '@/football/domain/attributes'
import { RATING_VERSION } from '@/football/domain/ratings'
import { createWorldStorage } from '@/football/infrastructure/persistence'
import { readSave, saveVersion, writeSave } from '@/football/infrastructure/persistence/format'
import { fixture } from './fixture'

import type { GameWorld, WorldId } from '@/football'
import type { SaveAdapter, SaveSummary } from '@/football/infrastructure/persistence'

const db = await loadFootballDatabase()
/** Подготавливает окружение сценария. */
const setup = () => {
  const rows = new Map<WorldId, { summary: SaveSummary; json: string }>()
  const adapter: SaveAdapter = {
    async write(summary, json, insert) {
      if (insert && rows.has(summary.id)) throw new Error('Повтор ID')
      rows.set(summary.id, { summary, json })
    },
    async read(id) {
      return rows.get(id)?.json
    },
    async remove(id) {
      rows.delete(id)
    },
    async list() {
      return Array.from(rows.values(), item => item.summary)
    },
  }
  const storage = createWorldStorage(db, adapter)
  const world = createGameWorld(db, {
    mode: 'career',
    seasonId: 'season-2026-2027',
    databaseSnapshotId: 'snapshot-2026-clasico',
    startDate: '2026-10-25',
    selectedClubId: 'club-real-madrid',
    seed: 123,
  })
  return { storage, world, rows }
}

/** Воспроизводит формат 5.0 с прежним изданием базы и без новых полей мира. */
const legacyJson = (world: GameWorld) =>
  JSON.stringify({
    saveVersion: 1,
    world: {
      ...world,
      contentVersion: '2026.12.29.1',
      chemistry: undefined,
      players: world.players.map(player => ({
        ...player,
        attributeProfile: undefined,
        currentState: undefined,
      })),
    },
  })

test('Чтение v1 детерминировано и не перезаписывает старую запись до сохранения', async () => {
  const { storage, rows, world } = setup()
  moveWorldPlayer(world, world.players[0].id, world.clubs[1].id)
  advanceWorldDate(world, '2027-07-01', 'season-2027-2028')
  await storage.saveGameWorld(world)
  const old = legacyJson(world)
  rows.get(world.id)!.json = old
  const migrated = await storage.loadGameWorld(world.id)
  expect(migrated.players).toEqual(world.players)
  expect(migrated.currentSeasonId).toBe(world.currentSeasonId)
  expect(migrated.chemistry).toEqual([])
  expect(await storage.loadGameWorld(world.id)).toEqual(migrated)
  expect(rows.get(world.id)!.json).toBe(old)
  await storage.saveGameWorld(migrated)
  expect(rows.get(world.id)!.json).toBe(writeSave(db, migrated))
  expect(await storage.loadGameWorld(world.id)).toEqual(migrated)
})

test('Миграция 2018 года оставляет исходный состав даже после повторного сохранения', () => {
  const world = createGameWorld(db, {
    mode: 'career',
    seasonId: 'season-2017-2018',
    databaseSnapshotId: 'snapshot-2018-final',
    startDate: '2018-05-26',
    seed: 56,
  })
  const players = world.players.filter(player => player.playerId === 'player-cristiano-ronaldo')
  const migrated = readSave(db, legacyJson({ ...world, players }))
  expect(migrated.players).toHaveLength(1)
  expect(migrated.players).toEqual(players)
  expect(readSave(db, writeSave(db, migrated))).toEqual(migrated)
  expect(() => writeSave(db, { ...world, players })).toThrow(/players/)
})

test('Сохранение v2 восстанавливает старую генерацию и ручные правки независимо от новой базы', async () => {
  const { storage, world, rows } = setup()
  const [first, second] = world.players
  setPlayerChemistry(world, first.id, second.id, 91.25)
  const previous = createDefaultProfile()
  previous.version = 1
  previous.source = 'GENERATED'
  previous.generation = {
    generatorVersion: 1,
    seed: 12,
    archetype: 'balancedMidfielder',
    targetRating: 67,
    overrides: { shortPassing: 43.25 },
  }
  previous.abilities.shortPassing = 43.25
  previous.sources.shortPassing = 'MANUAL'
  const old = JSON.stringify({
    saveVersion: 2,
    world: {
      ...world,
      contentVersion: '2026.12.30.1',
      players: world.players.map(player => ({
        ...player,
        primaryPosition: player === second ? 'MF' : player.primaryPosition,
        attributeProfile: previous,
        currentState: { ...player.currentState, morale: 17 },
      })),
    },
  })
  await storage.saveGameWorld(world)
  rows.get(world.id)!.json = old
  const migrated = await storage.loadGameWorld(world.id)
  const player = migrated.players[1]
  expect(player.attributeProfile.version).toBe(2)
  expect(player.attributeProfile.abilities).toEqual(previous.abilities)
  expect(player.attributeProfile.sources).toEqual(previous.sources)
  expect(player.attributeProfile.generation).toEqual(previous.generation)
  expect(player.attributeProfile.source).toBe('GENERATED')
  expect(player.primaryPosition).toBe(second.primaryPosition)
  expect(player.attributeProfile.primaryPosition).toBe(player.primaryPosition)
  expect(player.attributeProfile.positionFamiliarity).toEqual(
    second.attributeProfile.positionFamiliarity,
  )
  expect(player.currentState.morale).toBe(17)
  expect(migrated.chemistry).toEqual(world.chemistry)
  expect(rows.get(world.id)!.json).toBe(old)
  expect(readSave(db, writeSave(db, migrated))).toEqual(migrated)
})

test('Сохранение переносит дробные значения всех слоёв без повторной генерации', async () => {
  const { storage, world } = setup()
  const [a, b] = world.players
  b.attributeProfile.abilities.shortPassing = 87.42
  b.attributeProfile.tendencies.riskTaking = 22.65
  b.attributeProfile.personality.loyalty = 70.5
  b.attributeProfile.specialSkills.volley = 51.74
  b.attributeProfile.potential.confidence = 68.3
  b.attributeProfile.sources.shortPassing = 'MANUAL'
  b.attributeProfile.reputation = 0
  b.attributeProfile.positionFamiliarity = { [b.primaryPosition]: 81.23 }
  b.attributeProfile.referenceRating = [85, 88]
  b.currentState.energy = 76.18
  b.currentState.morale = 0
  setPlayerChemistry(world, a.id, b.id, 94.12)
  await storage.saveGameWorld(world)
  const loaded = await storage.loadGameWorld(world.id)
  expect(loaded).toEqual(world)
  expect(loaded.players[1].attributeProfile.abilities).not.toBe(b.attributeProfile.abilities)
  expect(loaded.players[1].attributeProfile.source).toBe('HISTORICAL')
  expect(loaded.players[1].attributeProfile.positionFamiliarity).not.toBe(
    b.attributeProfile.positionFamiliarity,
  )
  expect(loaded.players[1].attributeProfile.referenceRating).not.toBe(
    b.attributeProfile.referenceRating,
  )
  expect(loaded.players[1].currentState).not.toBe(b.currentState)
  expect(loaded.chemistry[0]).not.toBe(world.chemistry[0])
})

test('Неполный профиль v3 и повреждённые связи отклоняются до записи', async () => {
  const { world, rows, storage } = setup()
  const [a, b] = world.players
  setPlayerChemistry(world, a.id, b.id, 92)
  await storage.saveGameWorld(world)
  const [link] = world.chemistry
  const damaged = [
    { chemistry: undefined },
    { chemistry: [{ ...link, firstId: link.secondId }] },
    { chemistry: [{ ...link, secondId: 'wp-unknown' }] },
    { chemistry: [{ ...link, value: 101 }] },
    { chemistry: [link, link] },
    ...[
      { attributeProfile: undefined },
      { primaryPosition: 'FW' },
      { primaryPosition: a.primaryPosition === 'GK' ? 'ST' : 'GK' },
      { currentState: undefined },
      { currentState: { ...a.currentState, energy: -1 } },
      { attributeProfile: { ...a.attributeProfile, version: 123 } },
      { attributeProfile: { ...a.attributeProfile, specialSkills: { volley: 0 } } },
    ].map(fields => ({ players: [{ ...a, ...fields }, ...world.players.slice(1)] })),
  ]
  for (const fields of damaged) {
    const file = JSON.stringify({
      saveVersion,
      ratingVersion: RATING_VERSION,
      world: { ...world, ...fields },
    })
    await expect(storage.importGameWorld(file)).rejects.toThrow()
  }
  expect(rows.size).toBe(1)
  expect(await storage.loadGameWorld(world.id)).toEqual(world)
})

test('Список и загрузка сохраняют изменения игрока и текущий сезон', async () => {
  const { storage, world } = setup()
  await storage.saveGameWorld(world)
  moveWorldPlayer(world, world.players[0].id, world.clubs[1].id)
  advanceWorldDate(world, '2027-07-01', 'season-2027-2028')
  await storage.saveGameWorld(world)
  expect(await storage.listSaves()).toMatchObject([{ id: world.id, seasonId: 'season-2027-2028' }])
  const loaded = await storage.loadGameWorld(world.id)
  expect(loaded).toEqual(world)
  expect(loaded.players[0]).not.toBe(world.players[0])
  await storage.deleteSave(world.id)
  expect(await storage.listSaves()).toEqual([])
  await expect(storage.loadGameWorld(world.id)).rejects.toThrow()
})

test('Экспорт не содержит всей базы, импорт создаёт независимую копию', async () => {
  const { world, storage } = setup()
  await storage.saveGameWorld(world)
  const file = storage.exportGameWorld(world)
  expect(file).not.toContain('player-eden-hazard')
  const copy = await storage.importGameWorld(file)
  expect(copy.id).not.toBe(world.id)
  expect({ ...copy, id: world.id }).toEqual(world)
  expect(await storage.listSaves()).toHaveLength(2)
  expect(await storage.loadGameWorld(copy.id)).toEqual(copy)
})

test('Повреждённая запись отклоняется при загрузке', async () => {
  const { world, storage, rows } = setup()
  await storage.saveGameWorld(world)
  rows.get(world.id)!.json = '{broken'
  await expect(storage.loadGameWorld(world.id)).rejects.toThrow(/JSON/)
})

test('Некорректный импорт и несовместимые версии не портят существующий мир', async () => {
  const { world, storage, rows } = setup()
  await storage.saveGameWorld(world)
  const file = storage.exportGameWorld(world)
  const original = rows.get(world.id)
  const json = JSON.parse(file)
  const invalid = [
    '{',
    'null',
    '{}',
    JSON.stringify({ ...json, saveVersion: 99 }),
    JSON.stringify({ ...json, ratingVersion: RATING_VERSION + 1 }),
    JSON.stringify({ ...json, ratingVersion: undefined }),
    ...[
      { contentVersion: 'unknown' },
      { schemaVersion: 777 },
      { seed: 0.1 },
      { currentDate: '2026-02-30' },
      { players: world.players.slice(1) },
      { clubs: [...world.clubs, ...world.clubs] },
      { players: world.players.map(p => ({ ...p, clubId: 'wc-unknown' })) },
      { players: world.players.map(p => ({ ...p, shirtNumber: 0 })) },
      { players: world.players.map(p => ({ ...p, shirtNumber: 15 })) },
      { players: world.players.map(p => ({ ...p, clubId: undefined })) },
      { players: world.players.map(p => ({ ...p, ageAtStart: 1000 })) },
      { players: world.players.map(p => ({ ...p, playerSnapshotId: 'ps-missing' })) },
      { clubs: [null] },
      { players: [null] },
    ].map(fields => JSON.stringify({ ...json, world: { ...world, ...fields } })),
  ]
  for (const value of invalid) {
    await expect(storage.importGameWorld(value)).rejects.toThrow()
    expect(rows.size).toBe(1)
    expect(rows.get(world.id)).toBe(original)
  }
  expect(await storage.loadGameWorld(world.id)).toEqual(world)
})

test('При отсутствии IndexedDB остаётся доступен экспорт открытого мира', async () => {
  const { world } = setup()
  const storage = createWorldStorage(db)
  await expect(storage.listSaves()).rejects.toThrow(/IndexedDB/)
  expect(JSON.parse(storage.exportGameWorld(world)).world).toEqual(world)
})

test('Две даты в одном состоянии клуба дают разные экземпляры и переживают загрузку', () => {
  const data = fixture()
  const repo = createFootballDatabase({
    ...data,
    seasons: [{ ...data.seasons[0], availableDataSnapshots: ['snapshot-test', 'snapshot-spring'] }],
    startPoints: [
      ...data.startPoints,
      { ...data.startPoints[0], id: 'snapshot-spring', date: '2024-03-20', type: 'CUSTOM_DATE' },
    ],
  })
  expect(validateDatabase(repo.data).filter(i => i.severity === 'ERROR')).toEqual([])
  const world = createGameWorld(repo, {
    mode: 'evolutions',
    seed: 1,
    seasonId: 'season-2024',
    databaseSnapshotId: 'snapshot-test',
    startDate: '2024-01-01',
    selectedTeams: [
      { clubId: 'club-first', databaseSnapshotId: 'snapshot-test' },
      { clubId: 'club-first', databaseSnapshotId: 'snapshot-spring' },
    ],
  })
  expect(world.clubs[0].clubSnapshotId).toBe(world.clubs[1].clubSnapshotId)
  expect(world.clubs[0].id).not.toBe(world.clubs[1].id)
  expect(world.players.map(p => p.ageAtStart)).toEqual([23, 24])
  expect(readSave(repo, writeSave(repo, world))).toEqual(world)
  world.players[0].playerSnapshotId = world.players[1].playerSnapshotId
  expect(() => writeSave(repo, world)).toThrow(/playerSnapshotId/)
})
