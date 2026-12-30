import type { FootballData, PlayerRegistration, SourceMetadata } from '@/football/domain'

// Условный календарный турнир и вымышленные регистрации. Не входят в поставку данных.
const sourceMetadata: SourceMetadata = {
  sourceName: 'Тест перехода в середине года',
  verificationStatus: 'TEST_FIXTURE',
}
const seasonId = 'season-2024'
const playerId = 'player-example'
const period = { seasonId, effectiveFrom: '2024-01-01' } as const
/** Подготавливает тестовые данные. */
export const fixture = (): FootballData => {
  const registrations: PlayerRegistration[] = [
    {
      id: 'reg-first',
      seasonId,
      playerId,
      validFrom: '2024-01-01',
      validTo: '2024-07-01',
      clubId: 'club-first',
      membershipType: 'PERMANENT',
      shirtNumber: 9,
    },
    {
      id: 'reg-second',
      seasonId,
      playerId,
      validFrom: '2024-07-01',
      clubId: 'club-second',
      contractClubId: 'club-first',
      membershipType: 'LOAN',
      shirtNumber: 13,
    },
  ]
  return {
    schemaVersion: 1,
    contentVersion: 'test',
    sourceMetadata,
    countries: [{ id: 'country-test', name: 'Test', continent: 'Europe' }],
    players: [
      {
        id: playerId,
        firstName: 'Test',
        lastName: 'Example',
        displayName: 'Test Example',
        fullName: 'Test Example',
        birthDate: '2000-02-29',
        nationalities: ['country-test'],
      },
    ],
    clubs: [
      { id: 'club-first', name: 'One', abbreviation: 'ONE', countryId: 'country-test' },
      { id: 'club-second', name: 'Two', abbreviation: 'TWO', countryId: 'country-test' },
    ],
    seasons: [
      {
        id: seasonId,
        startDate: '2024-01-01',
        endDate: '2025-01-01',
        calendarType: 'CALENDAR_YEAR',
        displayName: '2024',
        availableDataSnapshots: ['snapshot-test'],
      },
    ],
    competitions: [],
    competitionSeasons: [],
    startPoints: [
      {
        id: 'snapshot-test',
        seasonId,
        type: 'SEASON_START',
        date: '2024-01-01',
        description: 'Старт',
        coverage: 'Тест',
        sourceMetadata,
      },
    ],
    playerSnapshots: [
      { ...period, id: 'ps-first', playerId, effectiveTo: '2024-03-01', positions: ['MF'] },
      { ...period, id: 'ps-second', playerId, effectiveFrom: '2024-03-01', positions: ['FW'] },
    ],
    clubSnapshots: [
      { ...period, id: 'cs-first', clubId: 'club-first', competitionIds: [] },
      { ...period, id: 'cs-second', clubId: 'club-second', competitionIds: [] },
    ],
    registrations,
  }
}
