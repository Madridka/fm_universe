import {
  containsDate,
  isCalendarDate,
  positions,
  worldClubId,
  worldModes,
  worldPlayerId,
} from '@/football/domain'
import {
  isPercentage,
  isPlayerAttributeProfile,
  isPlayerCurrentState,
  PROFILE_VERSION,
} from '@/football/domain/attributes'
import { FootballError } from '@/football/domain/errors'
import { withProfilePositions } from '@/football/domain/generation'
import { isPlayingPosition, RATING_VERSION } from '@/football/domain/ratings'
import { createWorldPlayerAttributes } from '@/football/world/creation'

import type { FootballDatabase } from '@/football/database/repository'
import type { GameWorld, PlayerSnapshot, PlayerSnapshotId } from '@/football/domain'

export const saveVersion = 3

// В старой редакции этих срезов не было. Её миры сохраняют исходную версию и прежний состав.
const ADDED_SNAPSHOTS = new Set<PlayerSnapshotId>([
  'ps-player-luka-modric-2018-05-26',
  'ps-player-toni-kroos-2018-05-26',
  'ps-player-casemiro-2018-05-26',
])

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
const record = (value: unknown): value is Record<string, unknown> => {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** Оставляет элементы внешнего массива неизвестными до проверки каждого из них. */
const list = (value: unknown): value is unknown[] => Array.isArray(value)

/** Проверяет пространство идентификатора перед поиском в типизированном репозитории. */
const hasPrefix = <P extends string>(value: unknown, prefix: P): value is `${P}${string}` =>
  typeof value === 'string' && value.startsWith(prefix)

/** Проверяет строковый вариант из справочника. */
const oneOf = (values: readonly string[], value: unknown) =>
  typeof value === 'string' && values.includes(value)

/** Проверяет наличие содержательной строки. */
const nonEmpty = (value: unknown): value is string => {
  return typeof value === 'string' && value.trim().length > 0
}

/** Отсекает самоотношения, чужие ID, дубли и значения вне шкалы 0–100. */
const checkChemistry = (links: unknown, members: Set<string>) => {
  requireValue(list(links), 'chemistry')
  const pairs = new Set<string>()
  for (const link of links) {
    requireValue(record(link), 'chemistry')
    const { firstId, secondId, value } = link
    requireValue(
      nonEmpty(firstId) &&
        nonEmpty(secondId) &&
        firstId < secondId &&
        members.has(firstId) &&
        members.has(secondId),
      'chemistry.players',
    )
    requireValue(isPercentage(value), 'chemistry.value')
    const key = JSON.stringify([firstId, secondId])
    requireValue(!pairs.has(key), 'chemistry')
    pairs.add(key)
  }
}

// Проверяем только исходные ссылки и форму данных. Значения изменяемых полей
// (включая клуб игрока) берутся из файла даже при переходе в следующий сезон.
/** Проверяет мир и при чтении старой версии дополняет только разобранную в памяти копию. */
const checkWorld: (
  world: unknown,
  db: FootballDatabase,
  version?: number,
) => asserts world is GameWorld = (world, db, version = saveVersion) => {
  requireValue(record(world), 'world')
  const originalRoster =
    world.contentVersion === '2026.12.29.1' &&
    ['2026.12.30.1', '2026.12.30.2'].includes(db.data.contentVersion)
  const previousProfiles =
    world.contentVersion === '2026.12.30.1' && db.data.contentVersion === '2026.12.30.2'
  if (
    world.schemaVersion !== db.data.schemaVersion ||
    (!originalRoster && !previousProfiles && world.contentVersion !== db.data.contentVersion)
  ) {
    throw new FootballError(
      'databaseVersion',
      'Сохранение требует другой версии футбольной базы.',
      {},
    )
  }
  requireValue(typeof world.id === 'string' && /^world-[\w-]+$/.test(world.id), 'id')
  requireValue(oneOf(worldModes, world.mode), 'mode')
  requireValue(
    typeof world.seed === 'number' &&
      Number.isInteger(world.seed) &&
      world.seed >= 0 &&
      world.seed <= 0xffffffff,
    'seed',
  )
  requireValue(hasPrefix(world.databaseSnapshotId, 'snapshot-'), 'databaseSnapshotId')
  requireValue(hasPrefix(world.seasonId, 'season-'), 'seasonId')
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
    list(world.clubs) && world.clubs.length >= (world.mode === 'evolutions' ? 2 : 1),
    'clubs',
  )
  requireValue(list(world.players) && world.players.length > 0, 'players')

  const clubs = new Set<string>()
  const members = new Set<string>()
  const expected = new Map<string, { state: PlayerSnapshot; ageAtStart?: number }>()
  const numbers = new Set<string>()
  let hasSelectedClub = world.selectedClubId === undefined
  for (const club of world.clubs) {
    requireValue(record(club) && nonEmpty(club.displayName), 'clubs.displayName')
    requireValue(hasPrefix(club.databaseSnapshotId, 'snapshot-'), 'clubs.databaseSnapshotId')
    requireValue(hasPrefix(club.clubId, 'club-'), 'clubs.clubId')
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
    const id = worldClubId(state.id, cut.date)
    requireValue(club.id === id && !clubs.has(id), 'clubs.id')
    clubs.add(id)
    if (club.clubId === world.selectedClubId) hasSelectedClub = true
    for (const row of db.getClubSquadAtDate(club.clubId, cut.date)) {
      const playerState = db.getPlayerSnapshot(row.playerId, cut.date)
      requireValue(playerState, 'playerSnapshotId')
      if (originalRoster && ADDED_SNAPSHOTS.has(playerState.id)) continue
      const ageAtStart = db.getPlayerAgeAtDate(
        row.playerId,
        world.mode === 'evolutions' ? cut.date : world.startDate,
      )
      expected.set(worldPlayerId(playerState.id, cut.date), { state: playerState, ageAtStart })
    }
  }
  requireValue(hasSelectedClub, 'selectedClubId')
  for (const player of world.players) {
    requireValue(record(player) && nonEmpty(player.displayName), 'players.displayName')
    requireValue(nonEmpty(player.id), 'players.id')
    const origin = expected.get(player.id)
    requireValue(origin && origin.state.playerId === player.playerId, 'players.id')
    requireValue(origin.state.id === player.playerSnapshotId, 'playerSnapshotId')
    expected.delete(player.id)
    members.add(player.id)
    requireValue(
      player.clubId === undefined || (nonEmpty(player.clubId) && clubs.has(player.clubId)),
      'players.clubId',
    )
    const { ageAtStart: age, shirtNumber: number, primaryPosition: position } = player
    requireValue(age === origin.ageAtStart, 'ageAtStart')
    requireValue(
      player.squadType === undefined || oneOf(['FIRST_TEAM', 'YOUTH'], player.squadType),
      'squadType',
    )
    if (number !== undefined) {
      requireValue(typeof number === 'number', 'shirtNumber')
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
    requireValue(position === undefined || oneOf(positions, position), 'primaryPosition')
    if (version === 1 && player.attributeProfile === undefined && player.currentState === undefined)
      Object.assign(player, createWorldPlayerAttributes(db, origin.state))
    const profile = player.attributeProfile
    requireValue(isPlayerAttributeProfile(profile), 'players.attributeProfile')
    requireValue(isPlayerCurrentState(player.currentState), 'players.currentState')
    if (version < saveVersion) {
      const copy = withProfilePositions(profile, origin.state)
      const legacy = position === 'CF' ? 'ST' : position
      if (
        (version === 1 || !profile.primaryPosition) &&
        isPlayingPosition(legacy) &&
        legacy !== copy.primaryPosition
      ) {
        copy.primaryPosition = legacy
        if (copy.secondaryPositions)
          copy.secondaryPositions = copy.secondaryPositions.filter(key => key !== legacy)
        copy.positionFamiliarity = {
          ...copy.positionFamiliarity,
          [legacy]: profile.positionFamiliarity?.[legacy] ?? 100,
        }
      }
      player.attributeProfile = copy
      player.primaryPosition = copy.primaryPosition
    } else {
      requireValue(profile.version === PROFILE_VERSION, 'players.attributeProfile.version')
      requireValue(
        isPlayingPosition(position) && position === profile.primaryPosition,
        'primaryPosition',
      )
    }
  }
  requireValue(expected.size === 0, 'players')
  if (version === 1 && world.chemistry === undefined) world.chemistry = []
  checkChemistry(world.chemistry, members)
}

/** Разбирает версию сохранения и проверяет ссылки на базу. */
export const readSave = (db: FootballDatabase, json: string) => {
  let save: unknown
  try {
    save = JSON.parse(json)
  } catch {
    throw new FootballError('invalidJson', 'Не удалось прочитать JSON сохранения.', {})
  }
  if (
    !record(save) ||
    (save.saveVersion !== 1 && save.saveVersion !== 2 && save.saveVersion !== saveVersion)
  )
    throw new FootballError('saveVersion', 'Неподдерживаемая версия сохранения.', {})
  if (save.saveVersion === saveVersion)
    requireValue(
      typeof save.ratingVersion === 'number' &&
        Number.isSafeInteger(save.ratingVersion) &&
        save.ratingVersion > 0 &&
        save.ratingVersion <= RATING_VERSION,
      'ratingVersion',
    )
  checkWorld(save.world, db, save.saveVersion)
  return save.world
}

/** Проверяет мир перед сериализацией с версией формата. */
export const writeSave = (db: FootballDatabase, world: GameWorld) => {
  checkWorld(world, db)
  return JSON.stringify({ saveVersion, ratingVersion: RATING_VERSION, world })
}
