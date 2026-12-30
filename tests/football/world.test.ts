import { expect, test } from 'bun:test'

import { fixture } from './fixture'
import {
  advanceWorldDate,
  createFootballDatabase,
  createGameWorld,
  loadFootballDatabase,
  moveWorldPlayer,
} from '@/football'

import type { WorldConfig } from '@/football'

/** Подготавливает карьерный сценарий. */
const career = () => {
  return createGameWorld(db, config)
}

const db = await loadFootballDatabase()
const config: WorldConfig = {
  mode: 'career',
  seasonId: 'season-2019-2020',
  databaseSnapshotId: 'snapshot-2019-pre-transfer',
  startDate: '2019-07-01',
  selectedClubId: 'club-chelsea',
  seed: 12345,
}

const clash: WorldConfig = {
  mode: 'evolutions',
  seasonId: 'season-2017-2018',
  startDate: '2018-05-26',
  databaseSnapshotId: 'snapshot-2018-final',
  seed: 1,
  selectedTeams: [
    { clubId: 'club-real-madrid', databaseSnapshotId: 'snapshot-2014-final' },
    { clubId: 'club-real-madrid', databaseSnapshotId: 'snapshot-2018-final' },
  ],
}

test('Срез составов относится к предыдущему сезону, старт карьеры — к новому', () => {
  const world = career()
  expect(world.snapshotDate).toBe('2019-05-29')
  expect(world.currentDate).toBe('2019-07-01')
  expect(world.players[0].playerId).toBe('player-eden-hazard')
  expect(world.players[0].clubId).toBe(world.clubs.find(c => c.clubId === 'club-chelsea')!.id)
  expect(db.getPlayerSnapshotById(world.players[0].playerSnapshotId)?.seasonId).toBe(
    'season-2018-2019',
  )
})

test('Диагностическая смена клуба изолирована от источника и от второго мира', () => {
  const a = career(),
    b = career()
  const real = a.clubs.find(c => c.clubId === 'club-real-madrid')!
  const original = JSON.stringify(db.data)
  moveWorldPlayer(a, a.players[0].id, real.id)
  expect(a.players[0].clubId).toBe(real.id)
  expect(a.players[0].shirtNumber).toBeUndefined()
  real.displayName = 'Переименование'
  expect(a.clubs).not.toBe(b.clubs)
  expect(a.players[0]).not.toBe(b.players[0])
  expect(b.players[0].clubId).not.toBe(real.id)
  expect(b.players[0].shirtNumber).toBe(10)
  expect(b.clubs.some(c => c.displayName === 'Переименование')).toBe(false)
  expect(JSON.stringify(db.data)).toBe(original)
  expect(() => moveWorldPlayer(b, b.players[0].id, 'wc-missing')).toThrow()
})

test('Две эпохи Real Madrid, две независимые версии Cristiano Ronaldo', () => {
  const world = createGameWorld(db, clash)
  const [a, b] = world.players
  expect(a.playerId).toBe('player-cristiano-ronaldo')
  expect(a.playerId).toBe(b.playerId)
  expect(a.playerSnapshotId).not.toBe(b.playerSnapshotId)
  expect(a.id).not.toBe(b.id)
  expect([a.ageAtStart, b.ageAtStart]).toEqual([29, 33])
  expect(world.clubs[0].clubId).toBe(world.clubs[1].clubId)
  expect(world.clubs[0].id).not.toBe(world.clubs[1].id)
  expect(world.clubs[0].clubSnapshotId).not.toBe(world.clubs[1].clubSnapshotId)
  a.shirtNumber = 42
  expect(b.shirtNumber).toBe(7)
  expect(() => createGameWorld(db, { ...clash, mode: 'career' })).toThrow()
})

test('Конфликтующие регистрации не позволяют создать карьеру', () => {
  const data = fixture()
  const bad = createFootballDatabase({
    ...data,
    registrations: [
      ...data.registrations,
      { ...data.registrations[0], id: 'reg-other', clubId: 'club-second' },
    ],
  })
  expect(() =>
    createGameWorld(bad, {
      mode: 'career',
      seasonId: 'season-2024',
      databaseSnapshotId: 'snapshot-test',
      startDate: '2024-01-01',
      seed: 0,
    }),
  ).toThrow(/Неоднознач/)
})

test('При одинаковых параметрах отличается только технический ID мира', () => {
  const a = career(),
    b = career()
  expect(a.id).not.toBe(b.id)
  expect({ ...a, id: b.id }).toEqual(b)
})

test('Смена даты и сезона не применяет будущий состав, в том числе на известную дату', () => {
  const world = career()
  const start = JSON.stringify(world.players)
  for (const date of ['2019-09-18', '2020-02-18']) advanceWorldDate(world, date)
  advanceWorldDate(world, '2020-07-01', 'season-2020-2021')
  expect(world.currentSeasonId).toBe('season-2020-2021')
  expect(world.currentDate).toBe('2020-07-01')
  expect(JSON.stringify(world.players)).toBe(start)
  expect(() => advanceWorldDate(world, '2019-07-01')).toThrow()
})

test('Нет подмены сезона или среза, неверный старт отклоняется', async () => {
  for (const change of [
    { seasonId: 'season-2018-2019' },
    { databaseSnapshotId: 'snapshot-unknown' },
    { selectedClubId: 'club-juventus' },
    { startDate: '2020-07-01' },
    { startDate: '2019-02-29' },
    { seed: -1 },
    { seed: 4294967296 },
    { seed: 1.5 },
  ] as Partial<WorldConfig>[])
    expect(() => createGameWorld(db, { ...config, ...change })).toThrow()
  await expect(loadFootballDatabase(['season-1888'])).rejects.toThrow(/недоступен/)
  const limited = await loadFootballDatabase([config.seasonId])
  expect(createGameWorld(limited, config).players).toEqual(career().players)
})
