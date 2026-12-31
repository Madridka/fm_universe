import { uefaReport } from '@/data/football/historical/cuts'

import type { Cut } from '@/data/football/historical/cuts'

export { historicalProfiles } from '@/data/football/profiles/2013-14'

export default [
  {
    id: 'snapshot-2014-final',
    date: '2014-05-24',
    until: '2014-05-25',
    type: 'CUSTOM_DATE',
    description: 'Финал Лиги чемпионов в Лиссабоне',
    coverage: 'Real Madrid · Cristiano Ronaldo',
    sourceMetadata: uefaReport('UCL/2014/2011883_FR'),
    teams: [
      {
        clubId: 'club-real-madrid',
        competitionIds: ['competition-champions-league'],
        entries: [{ playerId: 'player-cristiano-ronaldo', position: 'FW', shirtNumber: 7 }],
      },
    ],
  },
] satisfies Cut[]
