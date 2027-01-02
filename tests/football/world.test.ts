import { expect, test } from 'bun:test'

import {
  advanceWorldDate,
  createFootballDatabase,
  createGameWorld,
  getPlayerChemistry,
  loadFootballDatabase,
  moveWorldPlayer,
  replaceWorldPlayerProfile,
  setPlayerChemistry,
} from '@/football'
import { createDefaultProfile } from '@/football/domain/attributes'
import { fixture } from './fixture'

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
  const original = JSON.stringify(b.attributeProfile)
  a.attributeProfile.abilities.shortPassing = 87.42
  expect(a.attributeProfile.abilities).not.toBe(b.attributeProfile.abilities)
  expect(JSON.stringify(b.attributeProfile)).toBe(original)
  a.shirtNumber = 42
  expect(b.shirtNumber).toBe(7)
  expect(() => createGameWorld(db, { ...clash, mode: 'career' })).toThrow()
})

test('Изменения профиля, навыков и состояния не переходят в другой мир и в историю', () => {
  const a = createGameWorld(db, clash)
  const b = createGameWorld(db, clash)
  const player = a.players.find(p => p.playerId === 'player-luka-modric')!
  const peer = b.players.find(p => p.id === player.id)!
  const history = db.getPlayerSnapshotById(player.playerSnapshotId)!.attributeProfile!
  expect(player.attributeProfile).toEqual(history)
  expect(player.attributeProfile.abilities).not.toBe(history.abilities)
  expect(player.attributeProfile.positionFamiliarity).not.toBe(history.positionFamiliarity)
  expect(player.attributeProfile.secondaryPositions).not.toBe(history.secondaryPositions)
  expect(player.attributeProfile.referenceRating).not.toBe(history.referenceRating)
  const original = JSON.stringify(peer)
  player.attributeProfile.abilities.shortPassing = 65.5
  player.attributeProfile.tendencies.riskTaking = 12
  player.attributeProfile.personality.loyalty = 30
  player.attributeProfile.specialSkills.outsideFootPass = 84
  player.attributeProfile.potential.confidence = 72.25
  player.currentState.energy = 0
  expect(JSON.stringify(peer)).toBe(original)
  expect(peer.attributeProfile).toEqual(history)
  replaceWorldPlayerProfile(a, player.id, peer.attributeProfile, peer.currentState)
  expect(player).toEqual(peer)
  expect(player.attributeProfile.specialSkills).not.toBe(peer.attributeProfile.specialSkills)
  expect(player.currentState).not.toBe(peer.currentState)
  const invalid = { ...player.currentState, energy: 101 }
  expect(() => replaceWorldPlayerProfile(a, player.id, history, invalid)).toThrow()
  expect(player).toEqual(peer)
})

test('Перенос черновика меняет позицию выбранного экземпляра и поддерживает документы v1', () => {
  const world = createGameWorld(db, clash)
  const [first, second] = world.players
  setPlayerChemistry(world, first.id, second.id, 64)
  const legacy = createDefaultProfile()
  legacy.version = 1
  legacy.source = 'HISTORICAL'
  legacy.abilities.sprintSpeed = 69.25
  const oldPosition = first.primaryPosition
  replaceWorldPlayerProfile(world, first.id, legacy, first.currentState)
  expect(first.attributeProfile.version).toBe(2)
  expect(first.attributeProfile.primaryPosition).toBe(oldPosition)
  expect(first.attributeProfile.abilities).toEqual(legacy.abilities)
  expect(legacy.primaryPosition).toBeUndefined()
  const draft = createDefaultProfile()
  draft.primaryPosition = 'AM'
  draft.positionFamiliarity = { AM: 0, CM: 95 }
  replaceWorldPlayerProfile(world, first.id, draft, first.currentState)
  draft.positionFamiliarity.AM = 100
  expect(first.primaryPosition).toBe('AM')
  expect(first.attributeProfile.primaryPosition).toBe('AM')
  expect(first.attributeProfile.positionFamiliarity?.AM).toBe(0)
  expect(getPlayerChemistry(world, first.id, second.id)).toBe(64)
})

test('Сыгранность различает экземпляры, ноль и отсутствие связи', () => {
  const world = createGameWorld(db, clash)
  const [a, b, c] = world.players
  expect(world.chemistry).toEqual([])
  expect(getPlayerChemistry(world, a.id, b.id)).toBeUndefined()
  setPlayerChemistry(world, b.id, a.id, 0)
  expect(getPlayerChemistry(world, a.id, b.id)).toBe(0)
  setPlayerChemistry(world, a.id, b.id, 94.2)
  setPlayerChemistry(world, a.id, c.id, 67)
  expect(getPlayerChemistry(world, b.id, a.id)).toBe(94.2)
  expect(getPlayerChemistry(world, a.id, c.id)).toBe(67)
  expect(() => setPlayerChemistry(world, a.id, a.id, 60)).toThrow()
  expect(() => setPlayerChemistry(world, a.id, 'wp-missing', 60)).toThrow()
  expect(() => setPlayerChemistry(world, a.id, c.id, Number.NaN)).toThrow()
  expect(world.chemistry).toHaveLength(2)
  expect(createGameWorld(db, clash).chemistry).toEqual([])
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
