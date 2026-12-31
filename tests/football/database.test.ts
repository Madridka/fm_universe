import { expect, test } from 'bun:test'

import { fixture } from './fixture'
import {
  ageAtDate,
  createFootballDatabase,
  isCalendarDate,
  loadFootballDatabase,
  validateDatabase,
} from '@/football'

import type { FootballData } from '@/football'

const db = await loadFootballDatabase()
const hazard = 'player-eden-hazard'
/** Выбирает ошибки диагностики. */
const errors = (data: FootballData) => validateDatabase(data).filter(i => i.severity === 'ERROR')

test('Возраст до дня рождения, в этот день и после него', () => {
  expect(
    ['2024-01-06', '2024-01-07', '2024-01-08'].map(date => db.getPlayerAgeAtDate(hazard, date)),
  ).toEqual([32, 33, 33])
  expect(db.getPlayerAgeAtDate(hazard, '1990-01-01')).toBeUndefined()
  expect(() => ageAtDate('1991-01-07', '1990-01-01')).toThrow()
})

test('Календарь учитывает границы месяцев, столетий и високосный день', () => {
  expect(ageAtDate('2000-02-29', '2023-02-28')).toBe(22)
  expect(ageAtDate('2000-02-29', '2023-03-01')).toBe(23)
  expect(ageAtDate('2000-02-29', '2024-02-29')).toBe(24)
  expect(ageAtDate('2000-12-31', '2001-01-01')).toBe(0)
  for (const invalid of [
    '2023-02-29',
    '1900-02-29',
    '2100-02-29',
    '2024-04-31',
    '2024-00-01',
    '2024-13-01',
    '2024-10-00',
    '0000-01-01',
    '2024-1-1',
    '2024-01-01T00:00:00Z',
  ]) {
    expect(isCalendarDate(invalid)).toBe(false)
    expect(() => db.getClubSquadAtDate('club-chelsea', invalid)).toThrow()
  }
})

test('Eden Hazard в Chelsea на 29 мая 2019', () => {
  expect(db.getPlayerClubAtDate(hazard, '2019-05-29')?.id).toBe('club-chelsea')
  expect(db.getClubSquadAtDate('club-chelsea', '2019-05-29')).toContainEqual(
    expect.objectContaining({ playerId: hazard, shirtNumber: 10 }),
  )
})

test('Eden Hazard в Real Madrid на 18 сентября 2019, пробелы не считаются свободным агентством', () => {
  expect(db.getPlayerClubAtDate(hazard, '2019-09-18')?.id).toBe('club-real-madrid')
  expect(db.getPlayerRegistration(hazard, '2019-05-30')).toBeUndefined()
  expect(db.getPlayerCareerHistory(hazard).map(r => r.clubId)).toEqual([
    'club-chelsea',
    'club-real-madrid',
  ])
  expect(db.getClubSquadAtDate('club-chelsea', '2019-09-18')).toEqual([])
})

test('Внутри календарного сезона могут измениться позиция, клуб и номер', () => {
  const data = fixture()
  expect(errors(data)).toEqual([])
  const repo = createFootballDatabase(data)
  expect(repo.getPlayerSnapshot('player-example', '2024-02-29')?.positions).toEqual(['MF'])
  expect(repo.getPlayerSnapshot('player-example', '2024-03-01')?.positions).toEqual(['FW'])
  expect(repo.getPlayerRegistration('player-example', '2024-06-30')?.shirtNumber).toBe(9)
  expect(repo.getPlayerRegistration('player-example', '2024-07-01')?.shirtNumber).toBe(13)
  expect(repo.getPlayerRegistration('player-example', '2025-01-01')).toBeUndefined()
})

test('Арендованный игрок включён только в состав клуба выступления', () => {
  const repo = createFootballDatabase(fixture())
  expect(repo.getClubSquadAtDate('club-first', '2024-08-01')).toEqual([])
  expect(repo.getClubSquadAtDate('club-second', '2024-08-01')[0]?.contractClubId).toBe('club-first')
  expect(repo.getPlayerClubAtDate('player-example', '2024-08-01')?.id).toBe('club-second')
})

test('Одиночный набор содержит свои регистрации даже для старта следующего сезона', async () => {
  const prev = await loadFootballDatabase(['season-2018-2019'])
  expect(prev.getPlayerRegistration(hazard, '2019-05-29')).toEqual(
    db.getPlayerRegistration(hazard, '2019-05-29'),
  )
  expect(prev.getStartPoint('snapshot-2019-pre-transfer')).toBeUndefined()
  expect(errors(prev.data)).toEqual([])
})

test('Невозможные параметры и неизвестные значения перечислений помечаются по полям', () => {
  const data = fixture()
  const invalid = {
    ...data,
    seasons: [{ ...data.seasons[0], calendarType: 'UNKNOWN' }],
    registrations: [{ ...data.registrations[0], squadType: 'UNKNOWN' }],
    playerSnapshots: [{ ...data.playerSnapshots[0], heightCm: -1, weightKg: 0 }],
    startPoints: [{ ...data.startPoints[0], type: 'UNKNOWN' }],
  }
  const fields = errors(invalid as FootballData).map(i => i.field)
  for (const field of ['calendarType', 'squadType', 'heightCm', 'weightKg', 'type'])
    expect(fields).toContain(field)
})

test('Поиск Vinicius, локализованных имён и псевдонимов сохраняет оригинальное написание', () => {
  expect(db.searchPlayers('VINICIUS')[0]?.displayName).toBe('Vinícius Júnior')
  expect(db.searchPlayers('Винисиус')[0]?.id).toBe('player-vinicius-junior')
  expect(db.searchClubs('barca')[0]?.name).toBe('FC Barcelona')
  expect(db.getClubsByCompetition('competition-la-liga', '2026-10-25')).toHaveLength(2)
  expect(db.getPlayerById('player-unknown')).toBeUndefined()
  expect(db.getAvailableStartPoints('season-unknown')).toEqual([])
})

test('База и вложенные массивы неизменяемы, модуль сезона можно загрузить отдельно', async () => {
  const one = await loadFootballDatabase(['season-2013-2014'])
  expect(one.getAvailableSeasons().map(s => s.id)).toEqual(['season-2013-2014'])
  expect(one.getStartPoint('snapshot-2018-final')).toBeUndefined()
  expect(Object.isFrozen(db.data.players[0].nationalities)).toBe(true)
  expect(Object.isFrozen(db.data.clubSnapshots[0])).toBe(true)
  expect(errors(db.data)).toEqual([])
  expect(errors(one.data)).toEqual([])
})

test('База защищает профиль среза и выявляет неверные оценки и измерения', () => {
  const state = db.getPlayerSnapshot('player-luka-modric', '2018-05-26')!
  const profile = state.attributeProfile!
  expect(profile.source).toBe('HISTORICAL')
  expect(Object.isFrozen(profile.abilities)).toBe(true)
  expect(Object.isFrozen(profile.specialSkills)).toBe(true)
  expect(Object.isFrozen(profile.positionFamiliarity)).toBe(true)
  const invalid = {
    ...state,
    measuredTopSpeedKmh: Number.POSITIVE_INFINITY,
    attributeProfile: { ...profile, abilities: { ...profile.abilities, shortPassing: 0 } },
  }
  const issues = errors({
    ...db.data,
    playerSnapshots: db.data.playerSnapshots.map(row => (row === state ? invalid : row)),
  })
  expect(issues.map(issue => issue.field)).toEqual(['measuredTopSpeedKmh', 'attributeProfile'])
})

test('База выявляет противоречивую позицию, чужой базовый профиль и неверный контекст', () => {
  const data = fixture()
  const [state, other] = data.playerSnapshots
  const profile = db.getPlayerSnapshot('player-luka-modric', '2018-05-26')!.attributeProfile!
  const issues = errors({
    ...data,
    playerSnapshots: [
      {
        ...state,
        primaryPosition: 'CM',
        positions: ['CM'],
        positionGroup: 'FW',
        attributeEstimates: {
          values: {},
          baseProfile: {
            playerId: 'player-other',
            effectiveFrom: '2024-01-01',
            effectiveTo: '2024-02-01',
            profile,
          },
        },
      },
      { ...other, attributeEstimates: { values: {}, minutesShare: 105 } },
    ],
  })
  expect(issues.filter(issue => issue.field === 'attributeEstimates')).toHaveLength(2)
  expect(issues.map(issue => issue.field)).toContain('positions')
})

test('Дубликаты идентификаторов не скрываются индексами', () => {
  const data = fixture()
  const invalid = { ...data, players: [...data.players, ...data.players] }
  expect(errors(invalid)).toContainEqual(
    expect.objectContaining({ field: 'id', id: 'player-example' }),
  )
  expect(() => createFootballDatabase(invalid).getPlayerById('player-example')).toThrow(
    /Неоднознач/,
  )
})

test('Валидатор выявляет отсутствующие ссылки и обязательные поля', () => {
  const data = fixture()
  const issues = errors({
    ...data,
    countries: [],
    clubs: [],
    seasons: [],
    players: [],
    playerSnapshots: [],
    startPoints: [{ ...data.startPoints[0], description: '' }],
  })
  const fields = issues.map(i => i.field)
  for (const name of ['clubId', 'seasonId', 'playerId', 'description'])
    expect(fields).toContain(name)
  expect(errors({ ...data, countries: [] }).map(i => i.field)).toContain('nationalities')
})

test('Проверяются номера, пересечения регистраций, интервалы и даты до рождения', () => {
  const data = fixture()
  const [a, b] = data.registrations
  const invalid = {
    ...data,
    registrations: [
      a,
      { ...b, validFrom: '2024-06-20', shirtNumber: 0 },
      { ...a, id: 'reg-duplicate', playerId: 'player-another' },
    ],
  } satisfies FootballData
  const issues = errors(invalid)
  expect(issues.filter(i => i.field === 'shirtNumber')).toHaveLength(2)
  expect(issues.map(i => i.field)).toContain('validFrom')
  expect(() =>
    createFootballDatabase(invalid).getClubSquadAtDate('club-first', '2024-06-21'),
  ).toThrow(/Неоднознач/)
  const problems = errors({
    ...data,
    registrations: [
      { ...a, validFrom: '1999-01-01', validTo: '1998-01-01' },
      { ...b, validTo: '2024-02-30' },
    ],
  })
  expect(problems.some(i => i.message.includes('рождения'))).toBe(true)
  expect(problems.filter(i => i.field === 'validTo')).toHaveLength(2)
})
