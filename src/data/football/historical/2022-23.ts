import { uefaReport } from '@/data/football/historical/cuts'

import type { Cut } from '@/data/football/historical/cuts'

export { historicalProfiles } from '@/data/football/profiles/2022-23'

export default [
  {
    id: 'snapshot-2022-city',
    date: '2022-09-06',
    until: '2022-09-07',
    type: 'AFTER_SUMMER_WINDOW',
    description: 'Manchester City против Sevilla в Лиге чемпионов',
    coverage: 'Manchester City · Erling Haaland',
    sourceMetadata: uefaReport('UCL/2023/2035654_TS'),
    teams: [
      {
        clubId: 'club-manchester-city',
        competitionIds: ['competition-champions-league'],
        entries: [{ playerId: 'player-erling-haaland', position: 'FW', shirtNumber: 9 }],
      },
    ],
  },
] satisfies Cut[]
