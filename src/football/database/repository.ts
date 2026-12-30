import { freezeData, groupBy, nameIndex, unique } from '@/football/database/indexes'
import { ageAtDate, checkDate, containsDate } from '@/football/domain/calendar'

import type {
  ClubId,
  ClubSnapshotId,
  CompetitionId,
  DatabaseSnapshotId,
  FootballData,
  PlayerId,
  PlayerRegistration,
  PlayerSnapshotId,
  SeasonId,
} from '@/football/domain'

// Данные передаются во владение репозитория. Наружу выдаются замороженные записи,
// сами индексы и их изменяемые массивы остаются внутри замыкания.
/** Замораживает исходные данные и строит индексы для запросов на дату. */
export const createFootballDatabase = (data: FootballData) => {
  freezeData(data)
  const players = groupBy(data.players, p => p.id)
  const clubs = groupBy(data.clubs, c => c.id)
  const seasons = groupBy(data.seasons, s => s.id)
  const points = groupBy(data.startPoints, s => s.id)
  const competitions = groupBy(data.competitions, c => c.id)
  const playerHistory = groupBy(data.playerSnapshots, p => p.playerId)
  const clubHistory = groupBy(data.clubSnapshots, c => c.clubId)
  const playerStates = groupBy(data.playerSnapshots, p => p.id)
  const clubStates = groupBy(data.clubSnapshots, c => c.id)
  const registrations = groupBy(data.registrations, r => r.playerId)
  const squads = groupBy(data.registrations, r => r.clubId)
  const byCompetition = new Map<CompetitionId, Set<ClubId>>()
  for (const { clubId, competitionIds } of data.clubSnapshots) {
    for (const id of competitionIds ?? []) {
      if (!byCompetition.has(id)) byCompetition.set(id, new Set())
      byCompetition.get(id)!.add(clubId)
    }
  }
  /** Находит постоянную запись футболиста. */
  const getPlayerById = (id: PlayerId) => unique(players.get(id), id)
  /** Ищет клуб по постоянному идентификатору. */
  const getClubById = (id: ClubId) => unique(clubs.get(id), id)
  /** Находит сезон по идентификатору. */
  const getSeason = (id: SeasonId) => unique(seasons.get(id), id)
  /** Находит исходный срез мира. */
  const getStartPoint = (id: DatabaseSnapshotId) => unique(points.get(id), id)
  /** Находит соревнование. */
  const getCompetitionById = (id: CompetitionId) => unique(competitions.get(id), id)

  /** Определяет активное состояние. */
  const active = (
    date: string,
    row: { seasonId: SeasonId; effectiveFrom: string; effectiveTo?: string } | PlayerRegistration,
  ) => {
    const season = getSeason(row.seasonId)
    if (!season) return false
    const [from, to] =
      'validFrom' in row ? [row.validFrom, row.validTo] : [row.effectiveFrom, row.effectiveTo]
    return containsDate(date, from, to ?? season.endDate)
  }

  /** Находит состояние футболиста на дату. */
  const getPlayerSnapshot = (id: PlayerId, date: string) => {
    checkDate(date)
    return unique(
      playerHistory.get(id)?.filter(row => active(date, row)),
      id,
    )
  }

  /** Находит историческое состояние клуба. */
  const getClubSnapshot = (id: ClubId, date: string) => {
    checkDate(date)
    return unique(
      clubHistory.get(id)?.filter(row => active(date, row)),
      id,
    )
  }

  /** Выбирает регистрацию игрока на дату. */
  const getPlayerRegistration = (id: PlayerId, date: string) => {
    checkDate(date)
    return unique(
      registrations.get(id)?.filter(row => active(date, row)),
      id,
    )
  }

  /** Выбирает действующие регистрации клуба на дату. */
  const getClubSquadAtDate = (id: ClubId, date: string) => {
    checkDate(date)
    const result = squads.get(id)?.filter(row => active(date, row)) ?? []
    // Проверяем и конфликты с другим клубом на ту же дату.
    for (const { playerId } of result) getPlayerRegistration(playerId, date)
    return result
  }

  return Object.freeze({
    data,
    getPlayerById,
    getClubById,
    getSeason,
    getStartPoint,
    getCompetitionById,
    getPlayerSnapshot,
    getClubSnapshot,
    getPlayerRegistration,
    getClubSquadAtDate,
    getPlayerSnapshotById: (id: PlayerSnapshotId) => unique(playerStates.get(id), id),
    getClubSnapshotById: (id: ClubSnapshotId) => unique(clubStates.get(id), id),
    searchPlayers: nameIndex(data.players, p => [
      p.displayName,
      p.fullName,
      p.preferredName,
      p.firstName,
      p.lastName,
      ...Object.values(p.localizedNames ?? {}),
    ]),
    searchClubs: nameIndex(data.clubs, c => [
      c.name,
      c.fullName,
      c.shortName,
      c.abbreviation,
      ...Object.values(c.localizedNames ?? {}),
    ]),
    getPlayerAgeAtDate(id: PlayerId, date: string) {
      checkDate(date)
      const birth = getPlayerById(id)?.birthDate
      return birth && birth <= date ? ageAtDate(birth, date) : undefined
    },
    getPlayerClubAtDate(id: PlayerId, date: string) {
      const clubId = getPlayerRegistration(id, date)?.clubId
      return clubId ? getClubById(clubId) : undefined
    },
    getPlayerCareerHistory(id: PlayerId) {
      return [...(registrations.get(id) ?? [])].sort((a, b) =>
        a.validFrom.localeCompare(b.validFrom),
      )
    },
    getPlayerSnapshots(id: PlayerId) {
      return [...(playerHistory.get(id) ?? [])].sort((a, b) =>
        a.effectiveFrom.localeCompare(b.effectiveFrom),
      )
    },
    getClubsByCompetition(id: CompetitionId, date: string) {
      checkDate(date)
      return Array.from(byCompetition.get(id) ?? []).flatMap(clubId => {
        const club = getClubById(clubId)
        return club && getClubSnapshot(clubId, date)?.competitionIds.includes(id) ? [club] : []
      })
    },
    getAvailableSeasons: () => data.seasons,
    getAvailableStartPoints: (seasonId?: SeasonId) =>
      data.startPoints.filter(p => !seasonId || p.seasonId === seasonId),
  })
}

export type FootballDatabase = ReturnType<typeof createFootballDatabase>
