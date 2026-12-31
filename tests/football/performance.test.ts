import { expect, test } from 'bun:test'

import {
  clonePlayerProfile,
  createCurrentState,
  createDefaultProfile,
} from '@/football/domain/attributes'
import {
  CONDITION_IMPACT,
  getConditionImpact,
  getPerformanceRange,
  getPositionAssessment,
  performanceWidth,
  RATED_POSITIONS,
} from '@/football/domain/ratings'
import { presentRating, RATING_BANDS } from '@/football/domain/scouting'

import en from '@/locales/en/attributes.json'
import ru from '@/locales/ru/attributes.json'

test('Ширина диапазона убывает со стабильностью на всей шкале, включая границы OVR', () => {
  for (const base of [1, 1.25, 49, 72.5, 89.2, 99.5, 100]) {
    let previous = 100
    for (let consistency = 1; consistency <= 100; consistency++) {
      const result = getPerformanceRange(base, consistency)
      const { baseRating, lowerBound, upperBound } = result
      expect(baseRating).toBe(base)
      expect(lowerBound).toBeGreaterThanOrEqual(1)
      expect(lowerBound).toBeLessThanOrEqual(base)
      expect(upperBound).toBeGreaterThanOrEqual(base)
      expect(upperBound).toBeLessThanOrEqual(100)
      expect(upperBound - lowerBound).toBeLessThanOrEqual(previous)
      previous = upperBound - lowerBound
    }
  }
  expect(performanceWidth(100)).toBe(3)
  expect(performanceWidth(90)).toBe(5)
  expect(performanceWidth(75)).toBe(8)
  expect(performanceWidth(60)).toBe(11)
  expect(performanceWidth(25)).toBe(14.5)
})

test('Нейтральное состояние сохраняет диапазон, усталость и травма не складываются дважды', () => {
  const neutral = createCurrentState()
  expect(getConditionImpact(neutral)).toEqual({ shift: 0, reasons: [] })
  const tired = { ...neutral, energy: 25, accumulatedFatigue: 75 }
  const impact = getConditionImpact(tired)
  expect(impact.shift).toBe(-6)
  expect(impact.reasons).toEqual(['energy', 'accumulatedFatigue'])
  expect(getConditionImpact({ ...tired, energy: 100 }).shift).toBe(impact.shift)
  expect(getConditionImpact({ ...tired, injuryState: 'limited' }).shift).toBe(-7)
  expect(
    getConditionImpact({
      ...tired,
      injuryState: 'injured',
      matchSharpness: 0,
      morale: 0,
      physicalCondition: 0,
    }).shift,
  ).toBe(CONDITION_IMPACT.minimum)
  expect(
    getConditionImpact({
      ...neutral,
      matchSharpness: 100,
      morale: 100,
      motivation: 100,
      confidence: 100,
    }).shift,
  ).toBe(CONDITION_IMPACT.maximum)
})

test('Текущее состояние и стабильность независимы от постоянных умений и опыта', () => {
  const profile = createDefaultProfile()
  profile.primaryPosition = 'CM'
  profile.positionFamiliarity = { CM: 100, DM: 72 }
  const original = clonePlayerProfile(profile)
  const neutral = createCurrentState()
  const tired = { ...neutral, energy: 30, physicalCondition: 50 }
  for (const position of RATED_POSITIONS) {
    const base = getPositionAssessment(profile, position, neutral)
    const current = getPositionAssessment(profile, position, tired)
    expect(current).toEqual(getPositionAssessment(profile, position, tired))
    expect(base.performanceRange).toEqual(base.currentRange)
    expect(current.performanceRange).toEqual(base.performanceRange)
    expect(current.positionalRating).toBe(base.positionalRating)
    expect(current.currentRange.lowerBound).toBeGreaterThanOrEqual(1)
    expect(current.currentRange.upperBound).toBeLessThanOrEqual(100)
    expect(current.currentRange.lowerBound).toBeLessThanOrEqual(current.currentRange.upperBound)
    expect(current.currentRange.upperBound).toBeLessThanOrEqual(base.currentRange.upperBound)
  }
  expect(profile).toEqual(original)
  const first = getPositionAssessment(profile, 'CM')
  profile.personality.consistency = 100
  const next = getPositionAssessment(profile, 'CM')
  expect(next.positionalRating).toBe(first.positionalRating)
  expect(next.performanceRange.lowerBound).toBeGreaterThan(first.performanceRange.lowerBound)
  expect(next.performanceRange.upperBound).toBeLessThan(first.performanceRange.upperBound)
})

test('Скаут получает свою оценку без точного центра и без изменения игровой вариативности', () => {
  const profile = createDefaultProfile()
  profile.positionFamiliarity = { DM: 100 }
  const before = getPositionAssessment(profile, 'DM')
  const rating = before.positionalRating
  const low = presentRating(rating, 'RANGES', {
    scoutingKnowledge: 0,
    evaluatorQuality: 0,
    observationCount: 0,
    assessmentConfidence: 0,
  })
  const high = presentRating(rating, 'RANGES', {
    scoutingKnowledge: 100,
    evaluatorQuality: 100,
    observationCount: 10,
    assessmentConfidence: 100,
  })
  if (low.kind !== 'range' || high.kind !== 'range') throw new Error('range')
  expect(high.max - high.min).toBeLessThan(low.max - low.min)
  expect(high.max).toBeGreaterThan(high.min)
  expect(presentRating(89.2, 'RANGES')).toEqual(presentRating(91.3, 'RANGES'))
  expect(presentRating(89.2, 'DESCRIPTIVE').kind).toBe('description')
  expect(
    presentRating(89.2, 'RANGES', {
      scoutingKnowledge: 70,
      evaluatorQuality: 70,
      observationCount: 7,
      assessmentConfidence: 70,
    }),
  ).toEqual({ kind: 'range', min: 87, max: 93 })
  expect(getPositionAssessment(profile, 'DM')).toEqual(before)
  profile.personality.consistency = 98
  expect(presentRating(getPositionAssessment(profile, 'DM').positionalRating, 'RANGES')).toEqual(
    presentRating(rating, 'RANGES'),
  )
})

test('Словесная оценка OVR использует собственные уровни с переводами на обоих языках', () => {
  for (const [threshold, band] of RATING_BANDS) {
    expect(presentRating(threshold, 'DESCRIPTIVE')).toEqual({
      kind: 'description',
      labelKey: 'attributes.ratingBands.' + band,
    })
    for (const dictionary of [ru, en]) expect(dictionary.ratingBands[band].trim()).toBeTruthy()
  }
  expect(presentRating(100, 'DESCRIPTIVE')).toEqual(presentRating(96, 'DESCRIPTIVE'))
})
