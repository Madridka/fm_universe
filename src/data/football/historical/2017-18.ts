import { uefaReport } from '@/data/football/historical/cuts'

import type { Cut } from '@/data/football/historical/cuts'

export default [
  {
    id: 'snapshot-2018-final',
    date: '2018-05-26',
    until: '2018-05-27',
    type: 'CUSTOM_DATE',
    description: 'Финал Лиги чемпионов в Киеве',
    coverage: 'Real Madrid · Cristiano Ronaldo',
    sourceMetadata: uefaReport('UCL/2018/2021711_LU'),
    teams: [
      {
        clubId: 'club-real-madrid',
        competitionIds: ['competition-champions-league'],
        entries: [{ playerId: 'player-cristiano-ronaldo', position: 'FW', shirtNumber: 7 }],
      },
    ],
  },
] satisfies Cut[]
