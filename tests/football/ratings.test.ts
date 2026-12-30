import { expect, test } from 'bun:test'

import {
  ABILITY_IDS,
  createCurrentState,
  createDefaultProfile,
  setAttribute,
} from '@/football/domain/attributes'
import { createTestProfile } from '@/football/domain/generation/fixtures'
import { positions } from '@/football/domain/history'
import {
  calculateAllPositionRatings,
  calculatePositionRating,
  calculatePrimaryRating,
  getBestPositions,
  getRatingBreakdown,
  normalizePosition,
  POSITION_WEIGHTS,
  RATED_POSITIONS,
} from '@/football/domain/ratings'

test('Каждое амплуа базы соответствует одной из 15 позиций с конечными весами', () => {
  expect(RATED_POSITIONS).toHaveLength(15)
  for (const position of positions) {
    const key = normalizePosition(position)
    expect(RATED_POSITIONS).toContain(key)
    const weights = POSITION_WEIGHTS[key]
    expect(Object.values(weights).some(weight => weight > 0)).toBe(true)
    for (const [id, weight] of Object.entries(weights)) {
      expect(ABILITY_IDS).toContain(id)
      expect(Number.isFinite(weight)).toBe(true)
      expect(weight).toBeGreaterThanOrEqual(0)
    }
    const profile = createTestProfile('modric')
    expect(calculatePositionRating(profile, position)).toBe(calculatePositionRating(profile, key))
  }
})

test('Детализация даёт точную сумму вкладов, каждый положительный вес монотонен', () => {
  const profile = createDefaultProfile()
  const ratings = calculateAllPositionRatings(profile)
  for (const position of RATED_POSITIONS) {
    const { entries, rating, totalWeight } = getRatingBreakdown(profile, position)
    expect(rating).toBe(ratings[position])
    expect(entries.reduce((sum, entry) => sum + entry.contribution, 0)).toBeCloseTo(rating, 10)
    for (const { id, value, weight } of entries) {
      setAttribute(profile, id, value + 0.25, 'MANUAL')
      const next = calculatePositionRating(profile, position)
      expect(next).toBeGreaterThan(rating)
      expect(next - rating).toBeCloseTo((0.25 * weight) / totalWeight, 10)
      setAttribute(profile, id, value, 'DEFAULT')
    }
  }
})

test('Рейтинг основной позиции реагирует на смену позиции и только на профильные умения', () => {
  const player = {
    primaryPosition: 'CB' as 'CB' | 'ST',
    attributeProfile: createTestProfile('modric'),
    currentState: createCurrentState(),
    reputation: 99,
  }
  const profile = player.attributeProfile
  const original = calculateAllPositionRatings(profile)
  expect(calculatePrimaryRating(player)).toBe(original.CB)
  player.currentState.energy = 0
  player.currentState.morale = 2
  player.reputation = 1
  profile.tendencies.longShotFrequency = 100
  profile.personality.loyalty = 1
  profile.specialSkills.volley = 100
  expect(calculateAllPositionRatings(profile)).toEqual(original)
  setAttribute(profile, 'standingTackle', 90, 'MANUAL')
  expect(calculatePrimaryRating(player)).toBeGreaterThan(original.CB)
  player.primaryPosition = 'ST'
  expect(calculatePrimaryRating(player)).toBe(original.ST)
})

test('Профили полузащитников отличаются по пригодности к разным позициям', () => {
  const luka = calculateAllPositionRatings(createTestProfile('modric'))
  const toni = calculateAllPositionRatings(createTestProfile('kroos'))
  const casemiro = calculateAllPositionRatings(createTestProfile('casemiro'))
  expect(luka.CM).toBeGreaterThan(luka.CB)
  expect(luka.AM).toBeGreaterThan(luka.CB)
  expect(luka.CB).toBeGreaterThan(luka.GK)
  expect(toni.CM).toBeGreaterThan(toni.ST)
  expect(toni.CM).toBeGreaterThan(toni.CB)
  expect(toni.DM).toBeGreaterThan(toni.CB)
  expect(casemiro.DM).toBeGreaterThan(casemiro.AM)
  expect(casemiro.CB).toBeGreaterThan(casemiro.AM)
  const keeper = createTestProfile('keeper')
  const ratings = calculateAllPositionRatings(keeper)
  expect(ratings.GK).toBeGreaterThan(ratings.ST)
  expect(getBestPositions(keeper, 1)).toEqual([{ position: 'GK', rating: ratings.GK }])
})

test('Одной скорости мало для выдающегося рейтинга вингера', () => {
  const fast = createDefaultProfile()
  fast.abilities.acceleration = fast.abilities.sprintSpeed = 100
  const complete = createTestProfile('modric')
  expect(fast.abilities.sprintSpeed).toBeGreaterThan(complete.abilities.sprintSpeed)
  expect(calculatePositionRating(fast, 'LW')).toBeLessThan(calculatePositionRating(complete, 'LW'))
})
