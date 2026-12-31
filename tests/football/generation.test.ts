import { expect, test } from 'bun:test'

import { loadFootballDatabase } from '@/football'
import {
  ABILITY_IDS,
  ATTRIBUTES,
  createDefaultProfile,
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
  withProfilePositions,
} from '@/football/domain/generation'
import { calculatePositionRating, RATED_POSITIONS } from '@/football/domain/ratings'

import type { ArchetypeId, PlayerGenerationInput } from '@/football/domain/generation'
import type { PlayerSnapshot } from '@/football/domain/history'

const INPUT = {
  playerId: 'player-example',
  position: 'CM',
  targetRating: 72,
  seed: 12345,
  age: 24,
} satisfies PlayerGenerationInput

const PARTIAL = {
  id: 'ps-example',
  seasonId: 'season-2024',
  playerId: INPUT.playerId,
  effectiveFrom: '2024-02-01',
  effectiveTo: '2024-03-01',
  positions: ['MF'],
  positionGroup: 'MF',
} satisfies PlayerSnapshot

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

test('Линия ограничивает выбор позиции, конкретная позиция имеет приоритет над архетипом', () => {
  const options = [
    ['MF', 'holdingMidfielder', 'DM'],
    ['FW', 'traditionalWinger', 'RW'],
    ['DF', 'attackingFullBack', 'RB'],
    ['LW', 'completeForward', 'LW'],
  ] as const
  for (const [position, archetype, expected] of options) {
    const { profile } = generatePlayerAttributes({ ...INPUT, position, archetype })
    expect(profile.primaryPosition).toBe(expected)
    expect(profile.positionFamiliarity?.[expected]).toBe(100)
  }
  expect(resolvePlayerProfile({ ...PARTIAL, positions: ['MF', 'AM'] }).primaryPosition).toBe('AM')
})

test('Начальная цель учитывает только известные данные и явно отмечает неполный профиль', () => {
  const empty = resolvePlayerProfile(PARTIAL)
  expect(empty.generation?.kind).toBe('REAL')
  expect(empty.generation?.incomplete).toBe(true)
  expect(empty.generation?.neutralFallback).toBe(true)
  expect(empty.generation?.targetRating).toBeCloseTo(50)
  expect(empty).toEqual(resolvePlayerProfile(PARTIAL))
  const context = { clubLevel: 80, competitionLevel: 70, minutesShare: 100 }
  const key = resolvePlayerProfile({
    ...PARTIAL,
    attributeEstimates: { ...context, squadStatus: 'KEY_PLAYER', performanceEstimate: 80 },
  })
  expect(key.generation?.targetRating).toBeCloseTo(82)
  expect(key.generation?.neutralFallback).toBe(false)
  const reserve = resolvePlayerProfile({
    ...PARTIAL,
    attributeEstimates: { ...context, squadStatus: 'RESERVE' },
  })
  expect(reserve.generation?.targetRating).toBeCloseTo(73)
  const reference = resolvePlayerProfile({
    ...PARTIAL,
    attributeEstimates: { ...context, referenceRating: [86, 88], targetRating: 50 },
  })
  expect(reference.generation?.targetRating).toBe(87)
  for (const kind of ['LABORATORY', 'FICTIONAL'] as const) {
    const { profile } = generatePlayerAttributes({ ...INPUT, kind })
    expect(profile.generation?.kind).toBe(kind)
    expect(profile.generation?.incomplete).toBe(false)
  }
})

test('Полный срез приоритетнее оценок, измерения и оценки уточняют только применимую базу', () => {
  const profile = createDefaultProfile()
  profile.abilities.vision = 98.75
  profile.primaryPosition = 'DM'
  const baseProfile = {
    playerId: PARTIAL.playerId,
    effectiveFrom: '2024-01-01',
    effectiveTo: '2024-03-01',
    profile,
  }
  const attributeEstimates = {
    values: { dribbling: 89.5, sprintSpeed: 45 },
    measurements: { sprintSpeed: 84.5 },
    baseProfile,
  }
  const partial = resolvePlayerProfile({ ...PARTIAL, attributeEstimates })
  expect(partial.abilities.vision).toBe(98.75)
  expect(partial.abilities.dribbling).toBe(89.5)
  expect(getSource(partial, 'dribbling')).toBe('ESTIMATED')
  expect(partial.abilities.sprintSpeed).toBe(84.5)
  expect(getSource(partial, 'sprintSpeed')).toBe('VERIFIED_MEASUREMENT')
  expect(partial.generation).toBeUndefined()
  const full = resolvePlayerProfile({ ...PARTIAL, attributeEstimates, attributeProfile: profile })
  expect(full).toEqual(profile)
  expect(full.abilities).not.toBe(profile.abilities)
  for (const invalid of [
    { effectiveFrom: '2024-02-02' },
    { effectiveTo: '2024-02-01' },
    { playerId: 'player-other' as const },
  ]) {
    const fallback = resolvePlayerProfile({
      ...PARTIAL,
      attributeEstimates: { ...attributeEstimates, baseProfile: { ...baseProfile, ...invalid } },
    })
    expect(fallback.generation?.incomplete).toBe(true)
    expect(fallback.abilities.sprintSpeed).toBe(84.5)
  }
})

test('Обновление модели оставляет ручные значения и нулевое знакомство без изменений', () => {
  const old = createDefaultProfile()
  old.version = 1
  old.abilities.vision = 76.18
  old.sources.vision = 'MANUAL'
  const history = createDefaultProfile()
  history.primaryPosition = 'AM'
  history.positionFamiliarity = { AM: 100, CM: 90 }
  history.secondaryPositions = ['CM']
  const snapshot = { ...PARTIAL, attributeProfile: history }
  const copy = withProfilePositions(old, snapshot)
  expect(copy.version).toBe(2)
  expect(copy.primaryPosition).toBe('AM')
  expect(copy.abilities).toEqual(old.abilities)
  expect(copy.sources).toEqual(old.sources)
  expect(old.primaryPosition).toBeUndefined()
  copy.positionFamiliarity!.AM = 0
  copy.secondaryPositions = []
  expect(withProfilePositions(copy, snapshot)).toEqual(copy)
  expect(history.positionFamiliarity.AM).toBe(100)
})

test('Каждый срез получает воспроизводимый профиль без обращения к будущим сезонам', async () => {
  const db = await loadFootballDatabase()
  for (const snapshot of db.data.playerSnapshots) {
    const age = db.getPlayerAgeAtDate(snapshot.playerId, snapshot.effectiveFrom)
    const profile = resolvePlayerProfile(snapshot, age)
    expect(isPlayerAttributeProfile(profile)).toBe(true)
    expect(profile).toEqual(resolvePlayerProfile(snapshot, age))
    expect(profile).toEqual(snapshot.attributeProfile)
    expect(profile.abilities).not.toBe(snapshot.attributeProfile?.abilities)
    expect(profile.source).toBe('HISTORICAL')
    expect(profile.primaryPosition).toBe(snapshot.primaryPosition)
    expect(profile.generation).toBeUndefined()
  }
  const [early, late] = db.getPlayerSnapshots('player-cristiano-ronaldo')
  expect(resolvePlayerProfile(early).abilities).not.toEqual(resolvePlayerProfile(late).abilities)
})

test('Частичный срез фиксирует известные оценки и заполняет только пропуски', async () => {
  const db = await loadFootballDatabase()
  const snapshot = db.getPlayerSnapshot('player-eden-hazard', '2019-05-29')!
  const profile = resolvePlayerProfile({
    ...snapshot,
    attributeProfile: undefined,
    attributeEstimates: { targetRating: 78, values: { dribbling: 90.75, riskTaking: 30 } },
  })
  expect(profile.abilities.dribbling).toBe(90.75)
  expect(profile.tendencies.riskTaking).toBe(30)
  expect(getSource(profile, 'dribbling')).toBe('ESTIMATED')
  expect(getSource(profile, 'vision')).toBe('GENERATED')
  expect(profile.generation?.targetRating).toBe(78)
  expect(snapshot.attributeEstimates).toBeUndefined()
})

test('Исторические срезы сохраняют авторские передачи, склонности и особые приёмы', async () => {
  const db = await loadFootballDatabase()
  const players = [
    ['player-luka-modric', 94, 71, 96],
    ['player-toni-kroos', 99, 97, undefined],
    ['player-casemiro', 83, 52, undefined],
  ] as const
  for (const [id, passing, preference, skill] of players) {
    const profile = db.getPlayerSnapshot(id, '2018-05-26')?.attributeProfile
    expect(profile?.source).toBe('HISTORICAL')
    expect(profile?.abilities.longPassing).toBe(passing)
    expect(profile?.tendencies.switchPlay).toBe(preference)
    expect(profile?.specialSkills.outsideFootPass).toBe(skill)
  }
})
