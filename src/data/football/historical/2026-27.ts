import { ligaProfile, source } from '@/data/football/sources'
import { createTestProfile } from '@/football/domain/generation/fixtures'

import type { Cut } from '@/data/football/historical/cuts'

export default [
  {
    id: 'snapshot-2026-clasico',
    date: '2026-10-25',
    until: '2026-10-26',
    type: 'AFTER_SUMMER_WINDOW',
    description: 'Клубы на дату первого Эль-Класико сезона',
    coverage: 'Real Madrid · 4 игрока. FC Barcelona · 3 игрока. Выборка из составов клубов.',
    sourceMetadata: source(
      'Real Madrid · составы обеих команд',
      'https://www.realmadrid.com/es-ES/noticias/futbol/primer-equipo/actualidad/once-inicial-del-real-madrid-contra-el-barcelona-25-10-2026',
      'Номера взяты из протокола, позиции и рост из карточек LALIGA сезона 2026/27.',
    ),
    teams: [
      {
        clubId: 'club-real-madrid',
        competitionIds: ['competition-la-liga'],
        entries: [
          {
            playerId: 'player-andriy-lunin',
            position: 'GK',
            shirtNumber: 13,
            heightCm: 191,
            attributeProfile: createTestProfile('keeper'),
          },
          { playerId: 'player-jude-bellingham', position: 'MF', shirtNumber: 5, heightCm: 186 },
          { playerId: 'player-kylian-mbappe', position: 'FW', shirtNumber: 10, heightCm: 178 },
          {
            playerId: 'player-vinicius-junior',
            position: 'FW',
            shirtNumber: 7,
            heightCm: 176,
            sourceMetadata: {
              ...ligaProfile('vini-jr'),
              notes: 'В составе клуба по данным лиги. В заявку на матч 25 октября не входил.',
            },
          },
        ],
      },
      {
        clubId: 'club-barcelona',
        competitionIds: ['competition-la-liga'],
        entries: [
          { playerId: 'player-joan-garcia', position: 'GK', shirtNumber: 1, heightCm: 193 },
          { playerId: 'player-pedri', position: 'MF', shirtNumber: 8, heightCm: 174 },
          { playerId: 'player-lamine-yamal', position: 'FW', shirtNumber: 10, heightCm: 178 },
        ],
      },
    ],
  },
] satisfies Cut[]
