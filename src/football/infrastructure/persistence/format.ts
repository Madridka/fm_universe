import {
  containsDate,
  isCalendarDate,
  positions,
  worldClubId,
  worldModes,
  worldPlayerId,
} from '@/football/domain'
import { FootballError } from '@/football/domain/errors'

import type { FootballDatabase } from '@/football/database/repository'
import type { GameWorld, PlayerSnapshot } from '@/football/domain'

export const saveVersion = 1

/** Прерывает чтение повреждённого поля сохранения. */
const requireValue: (condition: unknown, field: string) => asserts condition = (
  condition,
  field,
) => {
  if (!condition)
    throw new FootballError('corruptSave', `Повреждено сохранение. Проверьте поле «${field}».`, {
      field,
    })
}

/** Проверяет структуру записи. */
const record = (value: unknown) => {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** Проверяет наличие содержательной строки. */
const nonEmpty = (value: unknown) => {
  return typeof value === 'string' && value.trim().length > 0
}

// Проверяем только исходные ссылки и форму данных. Значения изменяемых полей
// (включая клуб игрока) берутся из файла даже при переходе в следующий сезон.
/** Проверяет структуру мира и ссылки на исходную базу до загрузки. */
const checkWorld: (input: unknown, db: FootballDatabase) => asserts input is GameWorld = (
  input,
  db,
) => {
  requireValue(record(input), 'world')
  const world = input as GameWorld
  if (
    world.schemaVersion !== db.data.schemaVersion ||
    world.contentVersion !== db.data.contentVersion
  ) {
    throw new FootballError(
      'databaseVersion',
      'Сохранение требует другой версии футбольной базы.',
      {},
    )
  }
  requireValue(typeof world.id === 'string' && /^world-[\w-]+$/.test(world.id), 'id')
  requireValue(worldModes.includes(world.mode), 'mode')
  requireValue(Number.isInteger(world.seed) && world.seed >= 0 && world.seed <= 0xffffffff, 'seed')
  const point = db.getStartPoint(world.databaseSnapshotId)
  const season = db.getSeason(world.seasonId)
  requireValue(
    point && season && point.date === world.snapshotDate && point.seasonId === world.seasonId,
    'databaseSnapshotId',
  )
  requireValue(
    isCalendarDate(world.startDate) &&
      containsDate(world.startDate, season.startDate, season.endDate),
    'startDate',
  )
  requireValue(
    isCalendarDate(world.currentDate) && world.currentDate >= world.startDate,
    'currentDate',
  )
  requireValue(
    typeof world.currentSeasonId === 'string' && /^season-[\w-]+$/.test(world.currentSeasonId),
    'currentSeasonId',
  )
  requireValue(
    Array.isArray(world.clubs) && world.clubs.length >= (world.mode === 'evolutions' ? 2 : 1),
    'clubs',
  )
  requireValue(Array.isArray(world.players) && world.players.length > 0, 'players')

  const clubs = new Set<string>()
  const expected = new Map<string, { state: PlayerSnapshot; ageAtStart?: number }>()
  const numbers = new Set<string>()
  for (const club of world.clubs) {
    requireValue(record(club) && nonEmpty(club.displayName), 'clubs.displayName')
    const cut = db.getStartPoint(club.databaseSnapshotId)
    requireValue(
      cut && (world.mode === 'evolutions' || cut.id === point.id),
      'clubs.databaseSnapshotId',
    )
    const state = db.getClubSnapshot(club.clubId, cut.date)
    requireValue(
      state && state.id === club.clubSnapshotId && db.getClubById(club.clubId),
      'clubSnapshotId',
    )
    requireValue(club.id === worldClubId(state.id, cut.date) && !clubs.has(club.id), 'clubs.id')
    clubs.add(club.id)
    for (const row of db.getClubSquadAtDate(club.clubId, cut.date)) {
      const playerState = db.getPlayerSnapshot(row.playerId, cut.date)
      requireValue(playerState, 'playerSnapshotId')
      const ageAtStart = db.getPlayerAgeAtDate(
        row.playerId,
        world.mode === 'evolutions' ? cut.date : world.startDate,
      )
      expected.set(worldPlayerId(playerState.id, cut.date), { state: playerState, ageAtStart })
    }
  }
  requireValue(
    world.selectedClubId === undefined || world.clubs.some(c => c.clubId === world.selectedClubId),
    'selectedClubId',
  )
  for (const player of world.players) {
    requireValue(record(player) && nonEmpty(player.displayName), 'players.displayName')
    const origin = expected.get(player.id)
    requireValue(origin && origin.state.playerId === player.playerId, 'players.id')
    requireValue(origin.state.id === player.playerSnapshotId, 'playerSnapshotId')
    expected.delete(player.id)
    requireValue(player.clubId === undefined || clubs.has(player.clubId), 'players.clubId')
    const { ageAtStart: age, shirtNumber: number, primaryPosition: position } = player
    requireValue(age === origin.ageAtStart, 'ageAtStart')
    requireValue(
      player.squadType === undefined || ['FIRST_TEAM', 'YOUTH'].includes(player.squadType),
      'squadType',
    )
    if (number !== undefined) {
      const key = `${player.clubId}/${player.squadType ?? 'FIRST_TEAM'}/${number}`
      requireValue(
        player.clubId &&
          Number.isInteger(number) &&
          number >= 1 &&
          number <= 99 &&
          !numbers.has(key),
        'shirtNumber',
      )
      numbers.add(key)
    }
    requireValue(position === undefined || positions.includes(position), 'primaryPosition')
  }
  requireValue(expected.size === 0, 'players')
}

/** Разбирает версию сохранения и проверяет ссылки на базу. */
export const readSave = (db: FootballDatabase, json: string) => {
  let save: { saveVersion?: unknown; world?: unknown }
  try {
    save = JSON.parse(json)
  } catch {
    throw new FootballError('invalidJson', 'Не удалось прочитать JSON сохранения.', {})
  }
  if (save?.saveVersion !== saveVersion)
    throw new FootballError('saveVersion', 'Неподдерживаемая версия сохранения.', {})
  checkWorld(save.world, db)
  return save.world
}

/** Проверяет мир перед сериализацией с версией формата. */
export const writeSave = (db: FootballDatabase, world: GameWorld) => {
  checkWorld(world, db)
  return JSON.stringify({ saveVersion, world })
}
