import { expect, test } from 'bun:test'

import { loadFootballDatabase } from '@/football'
import {
  ABILITY_IDS,
  ATTRIBUTES,
  getSource,
  GOALKEEPER_IDS,
  isPlayerAttributeProfile,
  PERSONALITY_IDS,
} from '@/football/domain/attributes'
import {
  ARCHETYPES,
  defaultArchetype,
  generatePlayerAttributes,
  GENERATOR_VERSION,
  resolvePlayerProfile,
} from '@/football/domain/generation'
import { createTestProfile } from '@/football/domain/generation/fixtures'
import { calculatePositionRating, RATED_POSITIONS } from '@/football/domain/ratings'

import type { ArchetypeId, PlayerGenerationInput } from '@/football/domain/generation'

const INPUT = {
  playerId: 'player-example',
  position: 'CM',
  targetRating: 72,
  seed: 12345,
  age: 24,
} satisfies PlayerGenerationInput

test('Одинаковые параметры воспроизводят независимый профиль после других вызовов', () => {
  const first = generatePlayerAttributes(INPUT)
  const varied = generatePlayerAttributes({ ...INPUT, seed: 0 })
  const second = generatePlayerAttributes(INPUT)
  expect(second).toEqual(first)
  expect(varied.profile.abilities).not.toEqual(first.profile.abilities)
  expect(varied.profile.tendencies).not.toEqual(first.profile.tendencies)
  expect(first.profile.generation?.generatorVersion).toBe(GENERATOR_VERSION)
  expect(first.profile.generation?.seed).toBe(INPUT.seed)
  first.profile.abilities.firstTouch = 1
  first.profile.specialSkills.backheelPass = 100
  expect(second.profile.abilities.firstTouch).toBeGreaterThan(1)
  expect(second.profile.specialSkills.backheelPass).not.toBe(100)
})

test('Все архетипы и позиции имеют рабочие шаблоны от начального до предельного уровня', () => {
  for (const position of RATED_POSITIONS) {
    expect(ARCHETYPES[defaultArchetype(position)]).toBeDefined()
  }
  for (const archetype of Object.keys(ARCHETYPES) as ArchetypeId[]) {
    const { position, strong, weak, skills } = ARCHETYPES[archetype]
    expect(strong.some(key => weak.includes(key))).toBe(false)
    for (const targetRating of [1, 26, 55.25, 77, 89, 96, 100]) {
      const { profile, actualRating, warning } = generatePlayerAttributes({
        ...INPUT,
        position,
        archetype,
        targetRating,
      })
      expect(isPlayerAttributeProfile(profile)).toBe(true)
      expect(warning).toBeUndefined()
      expect(actualRating).toBe(calculatePositionRating(profile, position))
      expect(Math.abs(actualRating - targetRating)).toBeLessThanOrEqual(2)
      expect(profile.generation?.archetype).toBe(archetype)
      for (const id of Object.keys(profile.specialSkills)) expect(skills).toContain(id)
    }
  }
})

test('Смена шаблона на той же позиции меняет распределение способностей и склонностей', () => {
  const deep = generatePlayerAttributes({ ...INPUT, archetype: 'deepLyingPlaymaker' }).profile
  const running = generatePlayerAttributes({ ...INPUT, archetype: 'boxToBoxMidfielder' }).profile
  expect(deep.tendencies.switchPlay).toBeGreaterThan(running.tendencies.switchPlay)
  expect(deep.abilities.sprintSpeed).toBeLessThan(running.abilities.sprintSpeed)
  expect(running.abilities.recovery).toBeGreaterThan(deep.abilities.recovery)
  for (const key of GOALKEEPER_IDS) expect(deep.abilities[key]).toBeLessThan(20)
})

test('Возраст и физические данные влияют на неизвестные значения только при генерации', () => {
  const young = generatePlayerAttributes({ ...INPUT, weightKg: 65, age: 18 }).profile
  const veteran = generatePlayerAttributes({ ...INPUT, weightKg: 90, age: 35 }).profile
  expect(young.abilities.sprintSpeed).toBeGreaterThan(veteran.abilities.sprintSpeed)
  expect(young.abilities.strength).toBeLessThan(veteran.abilities.strength)
  expect(young.potential.expectedRating).toBeGreaterThan(veteran.potential.expectedRating)
  expect(getSource(young, 'potential')).toBe('ESTIMATED')
  const fictional = generatePlayerAttributes({ ...INPUT, fictional: true }).profile
  for (const key of PERSONALITY_IDS) {
    expect(young.personality[key]).toBe(ATTRIBUTES[key].defaultValue)
    expect(getSource(young, key)).toBe('DEFAULT')
  }
  expect(fictional.personality).not.toEqual(young.personality)
})

test('Дробные переопределения, включая ключевой пас, не участвуют в калибровке', () => {
  const overrides = { shortPassing: 87.42, freeKicks: 89, curve: 86, switchPlay: 20, workRate: 37 }
  const { profile, actualRating } = generatePlayerAttributes({ ...INPUT, overrides })
  expect(profile.abilities.shortPassing).toBe(87.42)
  expect(profile.abilities.freeKicks).toBe(89)
  expect(profile.abilities.curve).toBe(86)
  expect(profile.tendencies.switchPlay).toBe(20)
  expect(profile.personality.workRate).toBe(37)
  expect(getSource(profile, 'shortPassing')).toBe('MANUAL')
  expect(profile.generation?.overrides).toEqual(overrides)
  overrides.shortPassing = 1
  expect(profile.generation?.overrides.shortPassing).toBe(87.42)
  expect(actualRating).toBeCloseTo(INPUT.targetRating)
})

test('Недостижимая цель возвращает фактическую оценку и предупреждение', () => {
  const overrides = Object.fromEntries(ABILITY_IDS.map(id => [id, 30.25]))
  const result = generatePlayerAttributes({ ...INPUT, overrides, targetRating: 90 })
  expect(result.warning).toBe('targetUnreachable')
  expect(result.actualRating).toBeCloseTo(30.25)
  expect(result.profile.abilities).toEqual(overrides)
  const partial = generatePlayerAttributes({
    ...INPUT,
    overrides: { shortPassing: 1 },
    targetRating: 100,
  })
  expect(partial.warning).toBe('targetUnreachable')
  expect(partial.profile.abilities.shortPassing).toBe(1)
  expect(partial.actualRating).toBeLessThan(100)
})

test('Генератор отбрасывает недопустимые параметры и значения до калибровки', () => {
  for (const value of [0, -1, 101, NaN, Infinity]) {
    expect(() => generatePlayerAttributes({ ...INPUT, targetRating: value })).toThrow()
    expect(() => generatePlayerAttributes({ ...INPUT, overrides: { vision: value } })).toThrow()
  }
  for (const seed of [-1, 0x100000000, 1.5, NaN, Infinity]) {
    expect(() => generatePlayerAttributes({ ...INPUT, seed })).toThrow()
  }
})

test('Каждый срез получает воспроизводимый профиль без обращения к будущим сезонам', async () => {
  const db = await loadFootballDatabase()
  for (const snapshot of db.data.playerSnapshots) {
    const age = db.getPlayerAgeAtDate(snapshot.playerId, snapshot.effectiveFrom)
    const profile = resolvePlayerProfile(snapshot, age)
    expect(isPlayerAttributeProfile(profile)).toBe(true)
    expect(profile).toEqual(resolvePlayerProfile(snapshot, age))
    if (snapshot.attributeProfile) {
      expect(profile).toEqual(snapshot.attributeProfile)
      expect(profile.abilities).not.toBe(snapshot.attributeProfile.abilities)
      expect(profile.source).toBe('TEST_FIXTURE')
    } else {
      expect(profile.source).toBe('GENERATED')
      expect(profile.generation).toBeDefined()
    }
  }
  const [early, late] = db.getPlayerSnapshots('player-cristiano-ronaldo')
  expect(resolvePlayerProfile(early).abilities).not.toEqual(resolvePlayerProfile(late).abilities)
})

test('Частичный срез фиксирует известные оценки и заполняет только пропуски', async () => {
  const db = await loadFootballDatabase()
  const snapshot = db.getPlayerSnapshot('player-eden-hazard', '2019-05-29')!
  const profile = resolvePlayerProfile({
    ...snapshot,
    attributeEstimates: { targetRating: 78, values: { dribbling: 90.75, riskTaking: 30 } },
  })
  expect(profile.abilities.dribbling).toBe(90.75)
  expect(profile.tendencies.riskTaking).toBe(30)
  expect(getSource(profile, 'dribbling')).toBe('ESTIMATED')
  expect(getSource(profile, 'vision')).toBe('GENERATED')
  expect(profile.generation?.targetRating).toBe(78)
  expect(snapshot.attributeEstimates).toBeUndefined()
})

test('Исторические срезы подключают авторские столбцы и специализированного вратаря', async () => {
  const db = await loadFootballDatabase()
  const players = [
    ['player-luka-modric', 'modric', 94, 71, 96],
    ['player-toni-kroos', 'kroos', 99, 97, undefined],
    ['player-casemiro', 'casemiro', 83, 52, undefined],
  ] as const
  for (const [id, column, passing, preference, skill] of players) {
    const profile = db.getPlayerSnapshot(id, '2018-05-26')?.attributeProfile
    expect(profile).toEqual(createTestProfile(column))
    expect(profile?.abilities.longPassing).toBe(passing)
    expect(profile?.tendencies.switchPlay).toBe(preference)
    expect(profile?.specialSkills.outsideFootPass).toBe(skill)
  }
  const keeper = db.getPlayerSnapshot('player-andriy-lunin', '2026-10-25')
  expect(keeper?.primaryPosition).toBe('GK')
  expect(keeper?.attributeProfile).toEqual(createTestProfile('keeper'))
})
