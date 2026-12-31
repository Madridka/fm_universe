import { expect, test } from 'bun:test'

import {
  calculatePositionRating,
  calibrateRating,
  getPositionAssessment,
  getPositionGroup,
  getSource,
  GOALKEEPER_IDS,
  loadFootballDatabase,
  resolvePlayerProfile,
} from '@/football'

import type { PlayerId } from '@/football'

const db = await loadFootballDatabase()
const UCL_FINAL = '2018-05-26'
const CLASICO = '2026-10-25'

// Ориентиры этой редакции базы независимы от данных, загруженных из сезонных пакетов.
const BALANCE = [
  ['player-cristiano-ronaldo', '2014-05-24', 'LW', 94, 95],
  ['player-cristiano-ronaldo', UCL_FINAL, 'ST', 93, 95],
  ['player-luka-modric', UCL_FINAL, 'CM', 90, 92],
  ['player-toni-kroos', UCL_FINAL, 'CM', 89, 91],
  ['player-casemiro', UCL_FINAL, 'DM', 86, 89],
  ['player-cristiano-ronaldo', '2019-03-12', 'ST', 91, 94],
  ['player-eden-hazard', '2019-05-29', 'LW', 89, 92],
  ['player-eden-hazard', '2019-09-18', 'LW', 88, 91],
  ['player-vinicius-junior', '2019-09-18', 'LW', 78, 83],
  ['player-erling-haaland', '2020-02-18', 'ST', 83, 87],
  ['player-erling-haaland', '2022-09-06', 'ST', 89, 92],
  ['player-andriy-lunin', CLASICO, 'GK', 78, 82],
  ['player-jude-bellingham', CLASICO, 'CM', 86, 89],
  ['player-kylian-mbappe', CLASICO, 'ST', 90, 92],
  ['player-vinicius-junior', CLASICO, 'LW', 86, 90],
  ['player-joan-garcia', CLASICO, 'GK', 81, 85],
  ['player-pedri', CLASICO, 'CM', 87, 90],
  ['player-lamine-yamal', CLASICO, 'RW', 89, 92],
] as const

/** Читает авторскую версию прямо из среза, чтобы отсутствие данных не скрыл генератор. */
const at = (playerId: PlayerId, date: string) => {
  const snapshot = db.getPlayerSnapshot(playerId, date)
  if (!snapshot?.attributeProfile) throw new Error(`${playerId} · ${date}`)
  return snapshot.attributeProfile
}

for (const [playerId, date, position, min, max] of BALANCE) {
  test(`${playerId} · ${date} · ${position} в пределах допуска к ориентиру`, () => {
    const profile = at(playerId, date)
    const assessment = getPositionAssessment(profile, position)
    expect(profile.primaryPosition).toBe(position)
    expect(profile.referenceRating).toEqual([min, max])
    expect(assessment.availability).toBe('PRIMARY')
    expect(assessment.familiarity).toBe(100)
    expect(calibrateRating(assessment.positionalRating, [min, max]).status).toBe('OK')
  })
}

test('Каждая подготовленная версия имеет приоритет над генерацией и копируется независимо', () => {
  expect(db.data.playerSnapshots).toHaveLength(BALANCE.length)
  for (const snapshot of db.data.playerSnapshots) {
    const profile = at(snapshot.playerId, snapshot.effectiveFrom)
    const position = profile.primaryPosition
    if (!position) throw new Error(snapshot.id)
    expect(snapshot.primaryPosition).toBe(position)
    expect(snapshot.positionGroup).toBe(getPositionGroup(position))
    expect(snapshot.positions).toEqual([position, ...(profile.secondaryPositions ?? [])])
    expect(profile.source).toBe('HISTORICAL')
    expect(profile.generation).toBeUndefined()
    expect(getSource(profile, 'consistency')).toBe('ESTIMATED')
    expect(getSource(profile, 'potential')).toBe('ESTIMATED')
    const copy = resolvePlayerProfile({
      ...snapshot,
      attributeEstimates: { targetRating: 50, values: { firstTouch: 10 } },
    })
    expect(copy).toEqual(profile)
    expect(copy.positionFamiliarity).not.toBe(profile.positionFamiliarity)
    expect(copy.secondaryPositions).not.toBe(profile.secondaryPositions)
    expect(copy.referenceRating).not.toBe(profile.referenceRating)
  }
})

test('Роналду смещается с левого фланга в штрафную и сохраняет обе позиции', () => {
  const early = at('player-cristiano-ronaldo', '2014-05-24')
  const late = at('player-cristiano-ronaldo', UCL_FINAL)
  for (const id of ['acceleration', 'sprintSpeed', 'dribbling', 'longShots'] as const) {
    expect(early.abilities[id]).toBeGreaterThan(late.abilities[id])
  }
  for (const id of ['finishing', 'offTheBall', 'heading', 'jumping'] as const) {
    expect(late.abilities[id]).toBeGreaterThan(early.abilities[id])
  }
  expect(early.tendencies.stayWide).toBeGreaterThan(late.tendencies.stayWide)
  expect(late.tendencies.forwardRuns).toBeGreaterThan(early.tendencies.forwardRuns)
  expect(getPositionAssessment(late, 'LW').availability).toBe('SECONDARY')
  expect(calculatePositionRating(late, 'LW')).toBeGreaterThan(85)
  expect(calculatePositionRating(late, 'ST')).toBeGreaterThanOrEqual(93)
  expect(at('player-cristiano-ronaldo', '2019-03-12').abilities).not.toEqual(late.abilities)
})

test('Мадрид 2017/18 сохраняет разные сильные стороны трёх полузащитников', () => {
  const modric = at('player-luka-modric', UCL_FINAL)
  const kroos = at('player-toni-kroos', UCL_FINAL)
  const casemiro = at('player-casemiro', UCL_FINAL)
  const ronaldo = at('player-cristiano-ronaldo', UCL_FINAL)
  const midfield = calculatePositionRating(modric, 'CM')
  const defending = calculatePositionRating(casemiro, 'DM')
  expect(midfield).toBeGreaterThanOrEqual(90)
  expect(midfield - calculatePositionRating(modric, 'CB')).toBeGreaterThan(15)
  expect(modric.abilities.dribbling).toBeGreaterThan(kroos.abilities.dribbling)
  expect(kroos.abilities.longPassing).toBeGreaterThan(modric.abilities.longPassing)
  expect(casemiro.abilities.standingTackle).toBeGreaterThan(modric.abilities.standingTackle)
  expect(defending).toBeGreaterThan(calculatePositionRating(casemiro, 'ST'))
  expect(calculatePositionRating(ronaldo, 'ST')).toBeGreaterThan(defending)
})

test('Переходы Азара, Холанда и развитие Винисиуса сохраняют разные версии', () => {
  const hazard = at('player-eden-hazard', '2019-05-29')
  expect(at('player-eden-hazard', '2019-09-18').abilities).not.toEqual(hazard.abilities)
  const haaland = at('player-erling-haaland', '2020-02-18')
  expect(at('player-erling-haaland', '2022-09-06').abilities.finishing).toBeGreaterThan(
    haaland.abilities.finishing,
  )
  const vinicius = at('player-vinicius-junior', '2019-09-18')
  expect(at('player-vinicius-junior', CLASICO).abilities.dribbling).toBeGreaterThan(
    vinicius.abilities.dribbling,
  )
})

test('В атаке 25 октября различаются рывки Мбаппе и обводки Ямаля справа', () => {
  const mbappe = at('player-kylian-mbappe', CLASICO)
  const yamal = at('player-lamine-yamal', CLASICO)
  expect(mbappe.abilities.acceleration).toBeGreaterThan(95)
  expect(mbappe.abilities.sprintSpeed).toBeGreaterThan(95)
  expect(mbappe.abilities.finishing).toBeGreaterThan(90)
  expect(calculatePositionRating(mbappe, 'LW')).toBeGreaterThan(85)
  expect(yamal.abilities.dribbling).toBeGreaterThan(95)
  expect(yamal.tendencies.dribbleFrequency).toBeGreaterThan(mbappe.tendencies.dribbleFrequency)
  const wing = calculatePositionRating(yamal, 'RW')
  expect(wing).toBeGreaterThan(calculatePositionRating(yamal, 'ST'))
})

test('Педри выделяется видением поля, Беллингем опасен и на позиции AM', () => {
  const pedri = at('player-pedri', CLASICO)
  const jude = at('player-jude-bellingham', CLASICO)
  expect(pedri.abilities.scanning).toBeGreaterThan(95)
  expect(pedri.abilities.shortPassing).toBeGreaterThan(90)
  expect(calculatePositionRating(pedri, 'CM')).toBeGreaterThanOrEqual(87)
  expect(jude.tendencies.forwardRuns).toBeGreaterThan(pedri.tendencies.forwardRuns)
  expect(jude.abilities.finishing).toBeGreaterThan(pedri.abilities.finishing)
  expect(getPositionAssessment(jude, 'AM').availability).toBe('SECONDARY')
  expect(calculatePositionRating(jude, 'AM')).toBeGreaterThan(85)
})

test('Индивидуальные оценки вратарей дают Гарсии преимущество над Луниным на дату среза', () => {
  const lunin = at('player-andriy-lunin', CLASICO)
  const garcia = at('player-joan-garcia', CLASICO)
  for (const profile of [lunin, garcia]) {
    for (const id of GOALKEEPER_IDS) expect(getSource(profile, id)).toBe('HISTORICAL')
    const skills = GOALKEEPER_IDS.map(id => profile.abilities[id])
    expect(new Set(skills).size).toBeGreaterThan(5)
  }
  expect(garcia.abilities.gkRushingOut).toBeGreaterThan(lunin.abilities.gkRushingOut)
  const rating = calculatePositionRating(garcia, 'GK')
  expect(rating).toBeGreaterThan(calculatePositionRating(lunin, 'GK'))
})
