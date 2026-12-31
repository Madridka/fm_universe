import { competitions, countries } from '@/data/football/catalog'
import { clubs } from '@/data/football/clubs'
import { readCuts } from '@/data/football/historical/cuts'
import { players } from '@/data/football/players'
import { edition } from '@/data/football/sources'

import type { Cut } from '@/data/football/historical/cuts'
import type { HistoricalProfiles } from '@/data/football/profiles/createHistoricalProfiles'
import type {
  CompetitionId,
  CompetitionSeason,
  FootballData,
  Season,
  SeasonId,
} from '@/football/domain'

interface SeasonPack {
  season: Omit<Season, 'availableDataSnapshots'>
  competitions: CompetitionId[]
  dependencies?: SeasonId[]
  load: () => Promise<{ default: Cut[]; historicalProfiles?: HistoricalProfiles }>
}

// Общие границы только для имеющихся европейских наборов. Для календарной
// лиги или нестандартного сезона передаём собственное описание в pack.season.
/** Формирует сезон с переходом между годами. */
const crossYear = (year: number): SeasonPack['season'] => {
  return {
    id: `season-${year}-${year + 1}`,
    displayName: `${year}/${String(year + 1).slice(-2)}`,
    startDate: `${year}-07-01`,
    endDate: `${year + 1}-07-01`,
    calendarType: 'CROSS_YEAR',
    sourceMetadata: { ...edition, notes: 'Границы игрового сезона. Даты турниров не заданы.' },
  }
}

// Каждый набор загружается отдельным модулем. Список задаёт порядок в интерфейсе.
const packs: SeasonPack[] = [
  {
    season: crossYear(2026),
    competitions: ['competition-la-liga'],
    load: () => import('@/data/football/historical/2026-27'),
  },
  {
    season: crossYear(2022),
    competitions: ['competition-champions-league'],
    load: () => import('@/data/football/historical/2022-23'),
  },
  {
    season: crossYear(2019),
    competitions: ['competition-champions-league'],
    dependencies: ['season-2018-2019'],
    load: () => import('@/data/football/historical/2019-20'),
  },
  {
    season: crossYear(2018),
    competitions: ['competition-champions-league', 'competition-europa-league'],
    load: () => import('@/data/football/historical/2018-19'),
  },
  {
    season: crossYear(2017),
    competitions: ['competition-champions-league'],
    load: () => import('@/data/football/historical/2017-18'),
  },
  {
    season: crossYear(2013),
    competitions: ['competition-champions-league'],
    load: () => import('@/data/football/historical/2013-14'),
  },
]

/** Загружает данные одного сезона. */
const loadSeason = async (pack: SeasonPack) => {
  const { id } = pack.season
  const { default: cuts, historicalProfiles } = await pack.load()
  const history = readCuts(id, cuts, historicalProfiles)
  const competitionSeasons = pack.competitions.map((competitionId): CompetitionSeason => ({
    id: `competition-season-${id}-${competitionId}`,
    seasonId: id,
    competitionId,
  }))
  return { ...history, season: pack.season, competitionSeasons }
}

/** Объединяет справочники и запрошенные пакеты сезонов. */
export const loadFootballData = async (seasonIds?: readonly SeasonId[]): Promise<FootballData> => {
  const selected = new Set(seasonIds ?? packs.map(pack => pack.season.id))
  for (const id of selected) {
    const pack = packs.find(pack => pack.season.id === id)
    if (!pack) throw new Error(`Набор сезона «${id}» недоступен.`)
    for (const dependency of pack.dependencies ?? []) selected.add(dependency)
  }
  const loaded = await Promise.all(
    packs.filter(pack => selected.has(pack.season.id)).map(loadSeason),
  )
  // Срез принадлежит историческому сезону, точка старта может относиться к следующему.
  const startPoints = loaded
    .flatMap(p => p.startPoints)
    .filter(p => !seasonIds || selected.has(p.seasonId))
    .sort((a, b) => a.date.localeCompare(b.date))
  return {
    schemaVersion: 1,
    contentVersion: '2026.12.30.2',
    sourceMetadata: edition,
    countries,
    competitions,
    clubs,
    players,
    seasons: loaded.map(({ season }) => ({
      ...season,
      availableDataSnapshots: startPoints.filter(p => p.seasonId === season.id).map(p => p.id),
    })),
    competitionSeasons: loaded.flatMap(p => p.competitionSeasons),
    startPoints,
    clubSnapshots: loaded.flatMap(p => p.clubSnapshots),
    playerSnapshots: loaded.flatMap(p => p.playerSnapshots),
    registrations: loaded.flatMap(p => p.registrations),
  }
}
