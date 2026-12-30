import type { Competition, Country, CountryId } from '@/football/domain'

/** Определяет страну записи. */
const country = (
  id: CountryId,
  name: string,
  ru: string,
  fifaCode: string,
  continent = 'Europe',
): Country => {
  return { id, name, localizedNames: { ru }, fifaCode, continent }
}

export const countries = [
  country('country-spain', 'Spain', 'Испания', 'ESP'),
  country('country-england', 'England', 'Англия', 'ENG'),
  country('country-italy', 'Italy', 'Италия', 'ITA'),
  country('country-germany', 'Germany', 'Германия', 'GER'),
  country('country-croatia', 'Croatia', 'Хорватия', 'CRO'),
  country('country-france', 'France', 'Франция', 'FRA'),
  country('country-portugal', 'Portugal', 'Португалия', 'POR'),
  country('country-belgium', 'Belgium', 'Бельгия', 'BEL'),
  country('country-norway', 'Norway', 'Норвегия', 'NOR'),
  country('country-ukraine', 'Ukraine', 'Украина', 'UKR'),
  country('country-brazil', 'Brazil', 'Бразилия', 'BRA', 'South America'),
]

export const competitions: readonly Competition[] = [
  {
    id: 'competition-la-liga',
    name: 'La Liga',
    localizedNames: { ru: 'Ла Лига' },
    countryId: 'country-spain',
    type: 'NATIONAL_LEAGUE',
    tier: 1,
  },
  {
    id: 'competition-champions-league',
    name: 'UEFA Champions League',
    localizedNames: { ru: 'Лига чемпионов УЕФА' },
    shortName: 'UCL',
    continent: 'Europe',
    type: 'CONTINENTAL_CUP',
  },
  {
    id: 'competition-europa-league',
    name: 'UEFA Europa League',
    localizedNames: { ru: 'Лига Европы УЕФА' },
    shortName: 'UEL',
    continent: 'Europe',
    type: 'CONTINENTAL_CUP',
  },
]
