import { join } from 'node:path'

import { expect, test } from 'bun:test'

import {
  ABILITY_IDS,
  clonePlayerProfile,
  createCurrentState,
  createDefaultProfile,
  setAttribute,
} from '@/football/domain/attributes'
import {
  calculateAbilityRating,
  calculateAllPositionRatings,
  calculatePositionRating,
  calculatePrimaryRating,
  calibrateRating,
  FAMILIARITY_PENALTIES,
  familiarityPenalty,
  getBestPositions,
  getPositionAssessment,
  getPositionGroup,
  getRatingBreakdown,
  normalizePosition,
  POSITION_GROUP_WEIGHTS,
  POSITION_WEIGHTS,
  RATED_POSITIONS,
  RATING_GROUPS,
  RELATED_POSITIONS,
} from '@/football/domain/ratings'

import type { PlayingPosition } from '@/football/domain/ratings'

/** Создаёт контрольный профиль с равными умениями, в том числе вратарскими. */
const uniform = (level: number, position: PlayingPosition) => {
  const profile = createDefaultProfile()
  for (const id of ABILITY_IDS) profile.abilities[id] = level
  profile.primaryPosition = position
  profile.positionFamiliarity = { [position]: 100 }
  return profile
}

test('Линия не определяет позицию, прежний код CF однозначен', () => {
  expect(RATED_POSITIONS).toHaveLength(15)
  expect(normalizePosition('FW')).toBeUndefined()
  expect(normalizePosition('MF')).toBeUndefined()
  expect(normalizePosition('DF')).toBeUndefined()
  expect(normalizePosition()).toBeUndefined()
  expect(normalizePosition('CF')).toBe('ST')
  expect(getPositionGroup('RW')).toBe('FW')
  expect(getPositionGroup('DM')).toBe('MF')
  expect(getPositionGroup('LWB')).toBe('DF')
  for (const position of RATED_POSITIONS) expect(normalizePosition(position)).toBe(position)
})

test('У равных умений нет поправки за линию, вратаря или уровень мастерства', () => {
  for (const position of RATED_POSITIONS) {
    for (const level of [1, 39, 50, 72, 78, 85, 95, 100]) {
      const profile = uniform(level, position)
      const result = getPositionAssessment(profile, position)
      expect(result.abilityRating).toBeCloseTo(level, 10)
      expect(result.positionalRating).toBeCloseTo(level, 10)
      expect(result.familiarityPenalty).toBe(0)
      expect(result.availability).toBe('PRIMARY')
      if (level > 1) expect(getBestPositions(profile, 1)[0].position).toBe(position)
    }
  }
})

test('Группы нормализованы, а детализация повторяет конфигурацию и фактический вклад', () => {
  for (const position of RATED_POSITIONS) {
    const profile = uniform(70, position)
    profile.positionFamiliarity = { [position]: 50 }
    const result = getRatingBreakdown(profile, position)
    const { entries, abilityRating, positionalRating, totalWeight } = result
    expect(totalWeight).toBeCloseTo(100, 10)
    expect(new Set(entries.map(entry => entry.id)).size).toBe(entries.length)
    const contributionSum = entries.reduce((sum, entry) => sum + entry.contribution, 0)
    expect(contributionSum).toBeCloseTo(abilityRating, 10)
    expect(positionalRating).toBeCloseTo(abilityRating - 8, 10)
    expect(result.rating).toBe(calculateAllPositionRatings(profile)[position])
    const shares = position === 'GK' ? [60, 30, 10] : [55, 30, 15]
    for (const [index, group] of RATING_GROUPS.entries()) {
      const weights = POSITION_GROUP_WEIGHTS[position][group]
      const rawTotal = Object.values(weights).reduce((sum, value) => sum + value, 0)
      const rows = entries.filter(row => row.group === group)
      expect(rows).toHaveLength(Object.keys(weights).length)
      expect(rows.reduce((sum, row) => sum + row.weight, 0)).toBeCloseTo(shares[index], 10)
      for (const { id, value, weight, contribution } of rows) {
        expect(ABILITY_IDS).toContain(id)
        expect(weight).toBeGreaterThan(0)
        expect(POSITION_WEIGHTS[position][id]).toBe(weight)
        expect(weight).toBeCloseTo((weights[id]! * shares[index]) / rawTotal, 10)
        expect(contribution).toBeCloseTo((value * weight) / totalWeight, 10)
        setAttribute(profile, id, value + 0.25, 'MANUAL')
        const next = calculatePositionRating(profile, position)
        expect(next - positionalRating).toBeCloseTo((0.25 * weight) / totalWeight, 10)
        setAttribute(profile, id, value, 'DEFAULT')
      }
    }
  }
})

test('Репутация, клуб, возраст, склонности и ориентир не меняют OVR', () => {
  const player = {
    attributeProfile: uniform(84, 'CB'),
    currentState: createCurrentState(),
    clubId: 'club-a',
    age: 18,
  }
  const profile = player.attributeProfile
  const original = calculateAllPositionRatings(profile)
  expect(calculatePrimaryRating(player)).toBe(original.CB)
  player.currentState.energy = 0
  player.currentState.morale = 2
  player.clubId = 'club-b'
  player.age = 36
  profile.reputation = 1
  profile.referenceRating = [90, 95]
  profile.tendencies.longShotFrequency = 100
  profile.personality.consistency = 1
  profile.specialSkills.volley = 100
  profile.potential.expectedRating = 99
  expect(calculateAllPositionRatings(profile)).toEqual(original)
  profile.reputation = 100
  profile.referenceRating = 20
  expect(calculatePrimaryRating(player)).toBe(original.CB)
  setAttribute(profile, 'standingTackle', 90, 'MANUAL')
  expect(calculatePrimaryRating(player)).toBeGreaterThan(original.CB)
  expect(calculatePositionRating(profile, 'ST')).toBe(original.ST)
})

test('Скорость или игра в воздухе по отдельности не дают высокого рейтинга нападения', () => {
  const profile = uniform(50, 'ST')
  profile.abilities.strength = profile.abilities.jumping = profile.abilities.heading = 100
  profile.abilities.sprintSpeed = profile.abilities.acceleration = 100
  expect(calculateAbilityRating(profile, 'ST')).toBeLessThan(70)
  expect(calculateAbilityRating(profile, 'LW')).toBeLessThan(70)
})

test('Высокая техника при слабой физике не гарантирует предельный рейтинг CM', () => {
  const profile = uniform(98, 'CM')
  const physical = ['acceleration', 'sprintSpeed', 'strength', 'balance', 'agility', 'stamina'] as const
  for (const id of physical) profile.abilities[id] = 15
  expect(calculatePositionRating(profile, 'CM')).toBeLessThan(90)
  profile.abilities.stamina = 95
  profile.abilities.agility = 90
  profile.abilities.balance = 88
  profile.abilities.strength = 65
  expect(calculatePositionRating(profile, 'CM')).toBeGreaterThan(90)
})

test('Штраф непрерывен, монотонен, применяется один раз и не меняет умения', () => {
  const profile = uniform(90, 'CM')
  const original = clonePlayerProfile(profile)
  for (const [experience, penalty] of FAMILIARITY_PENALTIES)
    expect(familiarityPenalty(experience)).toBe(penalty)
  expect(familiarityPenalty(60)).toBe(6)
  expect(familiarityPenalty(12.5)).toBeCloseTo(19.125, 10)
  let previous = 90
  for (let experience = 100; experience >= 0; experience--) {
    profile.positionFamiliarity = { CM: experience }
    const next = calculatePositionRating(profile, 'CM')
    expect(next).toBeLessThanOrEqual(previous)
    expect(previous - next).toBeLessThanOrEqual(1)
    expect(next).toBeCloseTo(90 - familiarityPenalty(experience), 10)
    previous = next
  }
  expect(profile.abilities).toEqual(original.abilities)
  for (const bad of [NaN, -1, 101, Infinity]) expect(() => familiarityPenalty(bad)).toThrow()
})

test('Связь ограничена соседями, явное освоение имеет приоритет вне графа', () => {
  const profile = uniform(80, 'ST')
  expect(RELATED_POSITIONS.GK).toEqual([])
  expect(getPositionAssessment(profile, 'LW').familiarity).toBe(0)
  expect(getPositionAssessment(profile, 'LW').availability).toBe('UNFAMILIAR')
  profile.positionFamiliarity = { ST: 100, LW: 65, LM: 65, LWB: 65, LB: 65 }
  expect(getPositionAssessment(profile, 'LW').availability).toBe('RELATED')
  for (const position of ['LM', 'LWB', 'LB'] as const) {
    expect(getPositionAssessment(profile, position).availability).toBe('UNFAMILIAR')
  }
  profile.secondaryPositions = ['LB']
  expect(getPositionAssessment(profile, 'LB').availability).toBe('SECONDARY')
  profile.positionFamiliarity.CB = 92
  expect(getPositionAssessment(profile, 'CB').availability).toBe('SECONDARY')
  expect(getPositionAssessment(profile, 'GK').availability).toBe('UNFAMILIAR')
  profile.positionFamiliarity.LB = 0
  expect(getPositionAssessment(profile, 'LB').needsWarning).toBe(true)
  expect(getPositionAssessment(profile, 'CB').needsWarning).toBe(false)
})

test('Диагностика различает границы, знак и отсутствие авторского ориентира', () => {
  expect(calibrateRating(91).status).toBe('NOT_CALIBRATED')
  expect(calibrateRating(91).difference).toBeNull()
  expect(calibrateRating(93.4, 94).difference).toBeCloseTo(-0.6)
  expect(calibrateRating(92, [90, 92]).difference).toBe(0)
  expect(calibrateRating(91, [90, 92]).difference).toBe(0)
  expect(calibrateRating(94, [90, 92]).status).toBe('OK')
  expect(calibrateRating(8.3, 6.3).status).toBe('OK')
  expect(calibrateRating(94.01, [90, 92]).status).toBe('WARNING')
  expect(calibrateRating(85, [90, 92]).status).toBe('WARNING')
  expect(calibrateRating(84.99, [90, 92]).status).toBe('REVIEW_REQUIRED')
  expect(calibrateRating(96, [90, 92]).difference).toBe(4)
  expect(() => calibrateRating(75, [80, 60])).toThrow()
})

test('Домен расчётов не импортирует UI и не обращается к браузерным глобальным объектам', async () => {
  const root = join(import.meta.dir, '../../src/football/domain')
  const files = new Bun.Glob('**/*.ts')
  const paths = Array.from(files.scanSync({ cwd: root }))
  const forbidden = /['"](?:vue|three|pinia|vue-i18n|@\/(?:stores|components|game))[/'"]/
  expect(paths.length).toBeGreaterThan(0)
  for (const path of paths) {
    const source = await Bun.file(join(root, path)).text()
    expect(source).not.toMatch(forbidden)
    expect(source).not.toMatch(/\b(?:window|document|requestAnimationFrame)\s*[.(]/)
  }
})
