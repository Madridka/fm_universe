import { uefaReport } from '@/data/football/historical/cuts'
import { source } from '@/data/football/sources'

import type { Cut } from '@/data/football/historical/cuts'

export { historicalProfiles } from '@/data/football/profiles/2019-20'

export default [
  {
    id: 'snapshot-2019-after-summer',
    date: '2019-09-18',
    until: '2019-09-19',
    type: 'AFTER_SUMMER_WINDOW',
    description: 'После летнего перехода Азара',
    coverage: 'Real Madrid · Eden Hazard и Vinícius Júnior. Для Chelsea указан только турнир.',
    sourceMetadata: source(
      'Real Madrid · матч с ПСЖ',
      'https://www.realmadrid.com/es-ES/noticias/futbol/primer-equipo/cronicas/3-0-el-real-madrid-pierde-en-paris',
    ),
    teams: [
      {
        clubId: 'club-real-madrid',
        competitionIds: ['competition-champions-league'],
        sourceMetadata: source(
          'Sky Sports · номера в протоколе ПСЖ — Real Madrid',
          'https://www.skysports.com/football/psg-vs-r-madrid/teams/420353',
        ),
        entries: [
          { playerId: 'player-eden-hazard', position: 'FW', shirtNumber: 7 },
          { playerId: 'player-vinicius-junior', position: 'FW', shirtNumber: 25 },
        ],
      },
      {
        clubId: 'club-chelsea',
        competitionIds: ['competition-champions-league'],
        sourceMetadata: source(
          'UEFA · участие в сезоне 2019/20',
          'https://www.uefa.com/uefachampionsleague/match/2027039--chelsea-vs-valencia/',
        ),
        entries: [],
      },
    ],
  },
  {
    id: 'snapshot-2020-dortmund',
    date: '2020-02-18',
    until: '2020-02-19',
    type: 'AFTER_WINTER_WINDOW',
    description: 'Borussia Dortmund против ПСЖ в Лиге чемпионов',
    coverage: 'Borussia Dortmund · Erling Haaland',
    sourceMetadata: uefaReport('UCL/2020/2027120_TS'),
    teams: [
      {
        clubId: 'club-borussia-dortmund',
        competitionIds: ['competition-champions-league'],
        entries: [{ playerId: 'player-erling-haaland', position: 'FW', shirtNumber: 17 }],
      },
    ],
  },
] satisfies Cut[]
