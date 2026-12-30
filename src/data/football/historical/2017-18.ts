import { uefaReport } from '@/data/football/historical/cuts'
import { createTestProfile } from '@/football/domain/generation/fixtures'

import type { Cut } from '@/data/football/historical/cuts'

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
          {
            playerId: 'player-luka-modric',
            position: 'CM',
            shirtNumber: 10,
            attributeProfile: createTestProfile('modric'),
          },
          {
            playerId: 'player-toni-kroos',
            position: 'CM',
            shirtNumber: 8,
            attributeProfile: createTestProfile('kroos'),
          },
          {
            playerId: 'player-casemiro',
            position: 'DM',
            shirtNumber: 14,
            attributeProfile: createTestProfile('casemiro'),
          },
        ],
      },
    ],
  },
] satisfies Cut[]
