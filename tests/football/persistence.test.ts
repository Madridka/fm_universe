import { expect, test } from 'bun:test'

import { fixture } from './fixture'
import {
  advanceWorldDate,
  createFootballDatabase,
  createGameWorld,
  loadFootballDatabase,
  moveWorldPlayer,
  validateDatabase,
} from '@/football'
import { createWorldStorage } from '@/football/infrastructure/persistence'
import { readSave, writeSave } from '@/football/infrastructure/persistence/format'

import type { WorldId } from '@/football'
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
