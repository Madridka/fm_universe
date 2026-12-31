import { uefaReport } from '@/data/football/historical/cuts'

import type { Cut } from '@/data/football/historical/cuts'

export { historicalProfiles } from '@/data/football/profiles/2017-18'

export default [
  {
    id: 'snapshot-2018-final',
    date: '2018-05-26',
    until: '2018-05-27',
    type: 'CUSTOM_DATE',
    description: 'Финал Лиги чемпионов в Киеве',
    coverage: 'Real Madrid · Cristiano Ronaldo, Luka Modrić, Toni Kroos, Casemiro',
    sourceMetadata: uefaReport('UCL/2018/2021711_LU'),
    teams: [
      {
        clubId: 'club-real-madrid',
        competitionIds: ['competition-champions-league'],
        entries: [
          { playerId: 'player-cristiano-ronaldo', position: 'FW', shirtNumber: 7 },
          { playerId: 'player-luka-modric', position: 'CM', shirtNumber: 10 },
          { playerId: 'player-toni-kroos', position: 'CM', shirtNumber: 8 },
          { playerId: 'player-casemiro', position: 'DM', shirtNumber: 14 },
        ],
      },
    ],
  },
] satisfies Cut[]
