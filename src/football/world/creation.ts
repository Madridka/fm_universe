import { checkDate, containsDate, worldClubId, worldModes, worldPlayerId } from '@/football/domain'
import { createCurrentState } from '@/football/domain/attributes'
import { FootballError } from '@/football/domain/errors'
import { resolvePlayerProfile } from '@/football/domain/generation'
import { newWorldId } from '@/football/world/services'

import type { FootballDatabase } from '@/football/database/repository'
import type {
  DatabaseSnapshotId,
  GameWorld,
  PlayerId,
  PlayerSnapshot,
  TeamSelection,
  WorldClub,
  WorldConfig,
  WorldPlayer,
} from '@/football/domain'

/** Создаёт независимые данные на начало мира или для старого сохранения без характеристик. */
export const createWorldPlayerAttributes = (db: FootballDatabase, snapshot: PlayerSnapshot) => {
  // Возраст для исторической оценки относится к срезу, даже если карьера началась позже.
  const age = db.getPlayerAgeAtDate(snapshot.playerId, snapshot.effectiveFrom)
  return {
    attributeProfile: resolvePlayerProfile(snapshot, age),
    currentState: createCurrentState(),
  }
}

/** Требует доступный исторический срез. */
const requirePoint = (db: FootballDatabase, id: DatabaseSnapshotId) => {
  const point = db.getStartPoint(id)
  if (!point || !db.getSeason(point.seasonId)?.availableDataSnapshots.includes(id)) {
    throw new FootballError(
      'snapshotUnavailable',
      `Исторический срез «${id}» недоступен в этой базе.`,
      { id },
    )
  }
  return point
}

/** Формирует независимые составы мира по историческим срезам без переноса будущих переходов. */
export const createGameWorld = (db: FootballDatabase, config: WorldConfig): GameWorld => {
  const { mode, seasonId, databaseSnapshotId, startDate, selectedClubId, selectedTeams, seed } =
    config
  if (!worldModes.includes(mode))
    throw new FootballError('unknownMode', 'Неизвестный режим игры.', {})
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new FootballError('invalidSeed', 'Введите целый seed от 0 до 4294967295.', {})
  const season = db.getSeason(seasonId)
  const point = requirePoint(db, databaseSnapshotId)
  if (!season || point.seasonId !== seasonId)
    throw new FootballError('seasonMismatch', 'Срез недоступен в выбранном сезоне.', {})
  checkDate(startDate)
  if (!containsDate(startDate, season.startDate, season.endDate))
    throw new FootballError('invalidStart', 'Дата старта вне выбранного сезона.', {})
  if (mode === 'evolutions' && (!selectedTeams || selectedTeams.length < 2)) {
    throw new FootballError('twoTeams', 'Выберите хотя бы две исторические команды.', {})
  }
  if (selectedTeams && (!Array.isArray(selectedTeams) || selectedTeams.length === 0))
    throw new FootballError('emptyTeams', 'Пустой выбор команд.', {})

  const selections: readonly TeamSelection[] =
    selectedTeams ??
    db.data.clubs
      .filter(c => db.getClubSnapshot(c.id, point.date))
      .map(c => ({ clubId: c.id, databaseSnapshotId }))
  const clubs: WorldClub[] = []
  const players: WorldPlayer[] = []
  const identities = new Set<PlayerId>()
  const instances = new Set<string>()
  for (const team of selections) {
    if (mode !== 'evolutions' && team.databaseSnapshotId !== databaseSnapshotId) {
      throw new FootballError('mixedEras', 'Смешивать эпохи можно только в режиме «Эволюции».', {})
    }
    const cut = requirePoint(db, team.databaseSnapshotId)
    const club = db.getClubById(team.clubId)
    const snapshot = db.getClubSnapshot(team.clubId, cut.date)
    if (!club || !snapshot)
      throw new FootballError('missingClub', `Нет данных клуба «${team.clubId}» на ${cut.date}.`, {
        clubId: team.clubId,
        date: cut.date,
      })
    const id = worldClubId(snapshot.id, cut.date)
    if (instances.has(id))
      throw new FootballError('duplicateSquad', 'Один и тот же состав выбран дважды.', {})
    instances.add(id)
    const instance: WorldClub = {
      id,
      clubId: club.id,
      clubSnapshotId: snapshot.id,
      databaseSnapshotId: cut.id,
      displayName: snapshot.displayName ?? club.name,
    }
    clubs.push(instance)
    for (const registration of db.getClubSquadAtDate(club.id, cut.date)) {
      const player = db.getPlayerById(registration.playerId)
      const state = db.getPlayerSnapshot(registration.playerId, cut.date)
      if (!player || !state)
        throw new FootballError(
          'missingPlayer',
          `Нет данных игрока «${registration.playerId}» на ${cut.date}.`,
          { playerId: registration.playerId, date: cut.date },
        )
      if (mode !== 'evolutions' && identities.has(player.id))
        throw new FootballError('duplicatePlayer', `Дублирование игрока «${player.id}».`, {
          id: player.id,
        })
      identities.add(player.id)
      const age = db.getPlayerAgeAtDate(player.id, mode === 'evolutions' ? cut.date : startDate)
      const primaryPosition = state.primaryPosition ?? state.positions[0]
      players.push({
        id: worldPlayerId(state.id, cut.date),
        playerId: player.id,
        playerSnapshotId: state.id,
        displayName: player.displayName,
        clubId: instance.id,
        ...createWorldPlayerAttributes(db, state),
        ...(age !== undefined && { ageAtStart: age }),
        ...(primaryPosition && { primaryPosition }),
        ...(registration.squadType && { squadType: registration.squadType }),
        ...(registration.shirtNumber !== undefined && { shirtNumber: registration.shirtNumber }),
      })
    }
  }
  if (!clubs.length || !players.length)
    throw new FootballError('emptySnapshot', 'На выбранную дату нет данных для создания мира.', {})
  if (selectedClubId !== undefined && !clubs.some(c => c.clubId === selectedClubId)) {
    throw new FootballError('clubOutside', 'Выбранный клуб отсутствует в срезе.', {})
  }

  return {
    id: newWorldId(),
    mode,
    seasonId,
    databaseSnapshotId,
    seed,
    startDate,
    ...(selectedClubId !== undefined && { selectedClubId }),
    schemaVersion: db.data.schemaVersion,
    contentVersion: db.data.contentVersion,
    snapshotDate: point.date,
    currentDate: startDate,
    currentSeasonId: seasonId,
    clubs,
    players,
    chemistry: [],
  }
}
