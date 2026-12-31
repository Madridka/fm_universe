import { uefaReport } from '@/data/football/historical/cuts'
import { source } from '@/data/football/sources'

import type { Cut } from '@/data/football/historical/cuts'

export { historicalProfiles } from '@/data/football/profiles/2018-19'

export default [
  {
    id: 'snapshot-2019-juventus',
    date: '2019-03-12',
    until: '2019-03-13',
    type: 'AFTER_WINTER_WINDOW',
    description: 'Juventus против Atlético в Лиге чемпионов',
    coverage: 'Juventus · Cristiano Ronaldo',
    sourceMetadata: uefaReport('UCL/2019/2026856_FR'),
    teams: [
      {
        clubId: 'club-juventus',
        competitionIds: ['competition-champions-league'],
        entries: [{ playerId: 'player-cristiano-ronaldo', position: 'FW', shirtNumber: 7 }],
      },
    ],
  },
  {
    id: 'snapshot-2019-pre-transfer',
    date: '2019-05-29',
    until: '2019-05-30',
    startSeasonId: 'season-2019-2020',
    type: 'PREVIOUS_SEASON_END',
    description: 'Финал Лиги Европы до перехода Азара',
    coverage: 'Chelsea · Eden Hazard. Для Real Madrid указан только турнир.',
    sourceMetadata: uefaReport('uefacup/2019/2025487_TS'),
    teams: [
      {
        clubId: 'club-chelsea',
        competitionIds: ['competition-europa-league'],
        entries: [{ playerId: 'player-eden-hazard', position: 'FW', shirtNumber: 10 }],
      },
      {
        clubId: 'club-real-madrid',
        competitionIds: ['competition-champions-league'],
        sourceMetadata: source(
          'UEFA · участие в сезоне 2018/19',
          'https://www.uefa.com/uefachampionsleague/match/2026847/',
        ),
        entries: [],
      },
    ],
  },
] satisfies Cut[]
