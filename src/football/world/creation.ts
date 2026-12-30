import type { FootballDatabase } from '../database/repository'
import {
  checkDate,
  containsDate,
  worldClubId,
  worldPlayerId,
  worldModes,
  type DatabaseSnapshotId,
  type GameWorld,
  type PlayerId,
  type TeamSelection,
  type WorldClub,
  type WorldConfig,
  type WorldPlayer,
} from '../domain'
import { newWorldId } from './services'

function requirePoint(db: FootballDatabase, id: DatabaseSnapshotId) {
  const point = db.getStartPoint(id)
  if (!point || !db.getSeason(point.seasonId)?.availableDataSnapshots.includes(id)) {
    throw new Error(`Исторический срез «${id}» недоступен в этой базе.`)
  }
  return point
}

export function createGameWorld(db: FootballDatabase, config: WorldConfig): GameWorld {
  const { mode, seasonId, databaseSnapshotId, startDate, selectedClubId, selectedTeams, seed } =
    config
  if (!worldModes.includes(mode)) throw new Error('Неизвестный режим игры.')
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new Error('Введите целый seed от 0 до 4294967295.')
  const season = db.getSeason(seasonId)
  const point = requirePoint(db, databaseSnapshotId)
  if (!season || point.seasonId !== seasonId) throw new Error('Срез недоступен в выбранном сезоне.')
  checkDate(startDate)
  if (!containsDate(startDate, season.startDate, season.endDate))
    throw new Error('Дата старта вне выбранного сезона.')
  if (mode === 'evolutions' && (!selectedTeams || selectedTeams.length < 2)) {
    throw new Error('Выберите хотя бы две исторические команды.')
  }
  if (selectedTeams && (!Array.isArray(selectedTeams) || selectedTeams.length === 0))
    throw new Error('Пустой выбор команд.')

  const selections: readonly TeamSelection[] =
    selectedTeams ??
    db.data.clubs
      .filter((c) => db.getClubSnapshot(c.id, point.date))
      .map((c) => ({ clubId: c.id, databaseSnapshotId }))
  const clubs: WorldClub[] = []
  const players: WorldPlayer[] = []
  const identities = new Set<PlayerId>()
  const instances = new Set<string>()
  for (const team of selections) {
    if (mode !== 'evolutions' && team.databaseSnapshotId !== databaseSnapshotId) {
      throw new Error('Смешивать эпохи можно только в режиме «Эволюции».')
    }
    const cut = requirePoint(db, team.databaseSnapshotId)
    const club = db.getClubById(team.clubId)
    const snapshot = db.getClubSnapshot(team.clubId, cut.date)
    if (!club || !snapshot) throw new Error(`Нет данных клуба «${team.clubId}» на ${cut.date}.`)
    const id = worldClubId(snapshot.id, cut.date)
    if (instances.has(id)) throw new Error('Один и тот же состав выбран дважды.')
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
        throw new Error(`Нет данных игрока «${registration.playerId}» на ${cut.date}.`)
      if (mode !== 'evolutions' && identities.has(player.id))
        throw new Error(`Дублирование игрока «${player.id}».`)
      identities.add(player.id)
      const age = db.getPlayerAgeAtDate(player.id, mode === 'evolutions' ? cut.date : startDate)
      players.push({
        id: worldPlayerId(state.id, cut.date),
        playerId: player.id,
        playerSnapshotId: state.id,
        displayName: player.displayName,
        clubId: instance.id,
        ...(age !== undefined && { ageAtStart: age }),
        ...(state.primaryPosition && { primaryPosition: state.primaryPosition }),
        ...(registration.squadType && { squadType: registration.squadType }),
        ...(registration.shirtNumber !== undefined && { shirtNumber: registration.shirtNumber }),
      })
    }
  }
  if (!clubs.length || !players.length)
    throw new Error('На выбранную дату нет данных для создания мира.')
  if (selectedClubId !== undefined && !clubs.some((c) => c.clubId === selectedClubId)) {
    throw new Error('Выбранный клуб отсутствует в срезе.')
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
  }
}
