import { source } from '@/data/football/sources'

import type { ClubIdentity } from '@/football/domain'

/** Связывает клуб с источником УЕФА. */
const uefaClub = (id: string) => {
  return {
    externalIds: { uefa: id },
    sourceMetadata: source('UEFA', `https://www.uefa.com/uefachampionsleague/clubs/${id}/`),
  }
}

export const clubs: readonly ClubIdentity[] = [
  {
    id: 'club-real-madrid',
    name: 'Real Madrid',
    fullName: 'Real Madrid Club de Fútbol',
    localizedNames: { ru: 'Реал Мадрид' },
    abbreviation: 'RMA',
    countryId: 'country-spain',
    foundedYear: 1902,
    ...uefaClub('50051'),
  },
  {
    id: 'club-barcelona',
    name: 'FC Barcelona',
    fullName: 'Futbol Club Barcelona',
    shortName: 'Barça',
    localizedNames: { ru: 'Барселона' },
    abbreviation: 'BAR',
    countryId: 'country-spain',
    foundedYear: 1899,
    ...uefaClub('50080'),
  },
  {
    id: 'club-chelsea',
    name: 'Chelsea FC',
    shortName: 'Chelsea',
    localizedNames: { ru: 'Челси' },
    abbreviation: 'CHE',
    countryId: 'country-england',
    ...uefaClub('52914'),
  },
  {
    id: 'club-juventus',
    name: 'Juventus',
    fullName: 'Juventus Football Club',
    localizedNames: { ru: 'Ювентус' },
    abbreviation: 'JUV',
    countryId: 'country-italy',
    ...uefaClub('50139'),
  },
  {
    id: 'club-borussia-dortmund',
    name: 'Borussia Dortmund',
    localizedNames: { ru: 'Боруссия Дортмунд' },
    abbreviation: 'BVB',
    countryId: 'country-germany',
    ...uefaClub('52758'),
  },
  {
    id: 'club-manchester-city',
    name: 'Manchester City',
    fullName: 'Manchester City FC',
    localizedNames: { ru: 'Манчестер Сити' },
    abbreviation: 'MCI',
    countryId: 'country-england',
    ...uefaClub('52919'),
  },
]
