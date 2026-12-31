import { expect, test } from 'bun:test'

import { attributeColor } from '@/components/football/attributes/indicator'
import {
  ABILITY_IDS,
  ATTRIBUTE_CATEGORIES,
  ATTRIBUTE_IDS,
  ATTRIBUTE_SOURCES,
  ATTRIBUTES,
  clonePlayerProfile,
  createCurrentState,
  createDefaultProfile,
  getAttribute,
  getSource,
  INJURY_STATES,
  isAttributeValue,
  isPlayerAttributeProfile,
  isPlayerCurrentState,
  POTENTIAL_IDS,
  setAttribute,
  SPECIAL_SKILL_IDS,
  SPECIAL_SKILLS,
  STATE_IDS,
} from '@/football/domain/attributes'
import { ARCHETYPES, generatePlayerAttributes } from '@/football/domain/generation'
import { RATED_POSITIONS } from '@/football/domain/ratings'
import { presentAttribute, VISIBILITY_MODES } from '@/football/domain/scouting'
import { readProfile, writeProfile } from '@/football/infrastructure/playerProfiles'

import en from '@/locales/en/attributes.json'
import ru from '@/locales/ru/attributes.json'

const COUNTS = {
  technical: 17,
  physical: 9,
  mental: 13,
  goalkeeper: 11,
  tendencies: 18,
  personality: 15,
}

test('Все категории и уникальные идентификаторы выводятся из одного справочника', () => {
  expect(new Set([...ATTRIBUTE_IDS, ...SPECIAL_SKILL_IDS]).size).toBe(83 + 12)
  expect(Object.keys(ATTRIBUTES)).toEqual([...ATTRIBUTE_IDS])
  expect(ABILITY_IDS).toHaveLength(50)
  for (const group of ATTRIBUTE_CATEGORIES) {
    const rows = ATTRIBUTE_IDS.map(id => ATTRIBUTES[id]).filter(row => row.category === group)
    expect(rows).toHaveLength(COUNTS[group])
    rows.forEach((row, i) => {
      expect(row.displayOrder).toBe(i + 1)
      expect(row.relevantSystems.length).toBeGreaterThan(0)
      expect(row.min).toBe(1)
      expect(row.max).toBe(100)
    })
  }
})

test('Зарегистрированное поле сразу доступно в фабрике, редакторе значений и валидаторе', () => {
  const profile = createDefaultProfile()
  for (const id of ATTRIBUTE_IDS) {
    expect(getAttribute(profile, id)).toBe(ATTRIBUTES[id].defaultValue)
    expect(getSource(profile, id)).toBe('DEFAULT')
    for (const value of [1, 76.18, 100]) {
      setAttribute(profile, id, value, 'ESTIMATED')
      expect(getAttribute(profile, id)).toBe(value)
      expect(getSource(profile, id)).toBe('ESTIMATED')
      expect(isPlayerAttributeProfile(profile)).toBe(true)
    }
  }
})

test('Пропуски, неизвестные поля, NaN, бесконечность и нулевое владение отвергаются', () => {
  const p = createDefaultProfile()
  for (const bad of [0, -1, 100.01, NaN, Infinity, -Infinity, '83', null, undefined]) {
    expect(isAttributeValue(bad)).toBe(false)
    expect(isPlayerAttributeProfile({ ...p, abilities: { ...p.abilities, curve: bad } })).toBe(false)
    expect(isPlayerAttributeProfile({ ...p, specialSkills: { volley: bad } })).toBe(false)
  }
  expect(() => setAttribute(p, 'curve', 0, 'MANUAL')).toThrow()
  expect(getSource(p, 'curve')).toBe('DEFAULT')
  for (const changes of [
    { personality: {} },
    { tendencies: { ...p.tendencies, invented: 20 } },
    { source: 'OFFICIAL' },
    { sources: { volley: 'MANUAL' } },
    { specialSkills: { wrong: 15 } },
    { potential: { ...p.potential, estimatedMin: 70 } },
    { weakFootAbility: 0 },
    { version: 3 },
    { overallRating: 100 },
  ])
    expect(isPlayerAttributeProfile({ ...p, ...changes })).toBe(false)
})

test('Модель различает позицию и линию, проверяет опыт, ориентир и репутацию', () => {
  const p = createDefaultProfile()
  expect(p.version).toBe(2)
  p.source = 'HISTORICAL'
  p.primaryPosition = 'CM'
  p.secondaryPositions = ['AM', 'DM']
  p.positionFamiliarity = { CM: 100, AM: 82.5, DM: 0 }
  p.reputation = 90
  p.referenceRating = [85, 87]
  expect(isPlayerAttributeProfile(p)).toBe(true)
  const copy = clonePlayerProfile(p)
  copy.secondaryPositions!.pop()
  copy.positionFamiliarity!.AM = 0
  if (Array.isArray(copy.referenceRating)) copy.referenceRating[0] = 79
  expect(p.secondaryPositions).toEqual(['AM', 'DM'])
  expect(p.positionFamiliarity.AM).toBe(82.5)
  expect(p.referenceRating).toEqual([85, 87])
  for (const changes of [
    { primaryPosition: 'MF' },
    { primaryPosition: undefined },
    { secondaryPositions: ['CM'] },
    { secondaryPositions: ['AM', 'AM'] },
    { secondaryPositions: ['FW'] },
    { positionFamiliarity: { DF: 80 } },
    { positionFamiliarity: { CM: 101 } },
    { positionFamiliarity: { AM: NaN } },
    { referenceRating: [86, 85] },
    { referenceRating: [87] },
    { referenceRating: -1 },
    { archetype: 'unknown' },
    { reputation: Infinity },
  ])
    expect(isPlayerAttributeProfile({ ...p, ...changes })).toBe(false)
})

test('Документ первой версии читается без генерации и замены сохранённых значений', () => {
  const profile = createDefaultProfile()
  profile.version = 1
  setAttribute(profile, 'dribbling', 77.29, 'MANUAL')
  const document = { profile, currentState: { ...createCurrentState(), confidence: 1 } }
  expect(readProfile(writeProfile(document))).toEqual(document)
})

test('Временные состояния допускают ноль и не допускают неизвестные статусы травм', () => {
  const current = createCurrentState()
  expect(isPlayerCurrentState(current)).toBe(true)
  for (const key of STATE_IDS) {
    expect(isPlayerCurrentState({ ...current, [key]: 0 })).toBe(true)
    expect(isPlayerCurrentState({ ...current, [key]: 100.01 })).toBe(false)
  }
  expect(isPlayerCurrentState({ ...current, injuryState: 'unknown' })).toBe(false)
})

test('Оригинал, копия, навыки и ограничения генерации независимы', () => {
  const { profile } = generatePlayerAttributes({
    playerId: 'player-example',
    position: 'DM',
    seed: 33,
    targetRating: 75,
    overrides: { vision: 87.42 },
  })
  const copy = clonePlayerProfile(profile)
  expect(isPlayerAttributeProfile({ ...profile, generation: undefined })).toBe(false)
  copy.generation!.overrides.vision = 42
  setAttribute(copy, 'vision', 92, 'ESTIMATED')
  copy.specialSkills.bicycleKick = 70
  copy.potential.confidence = 0
  expect(profile.generation!.overrides.vision).toBe(87.42)
  expect(profile.abilities.vision).toBe(87.42)
  expect(profile.sources.vision).toBe('MANUAL')
  expect(copy.specialSkills).not.toBe(profile.specialSkills)
  expect(copy.potential).not.toBe(profile.potential)
  expect(createDefaultProfile().specialSkills.volley).toBeUndefined()
})

test('Скаутские оценки стабильны и не раскрывают закрытые качества без доступа', () => {
  const p = createDefaultProfile()
  setAttribute(p, 'shortPassing', 87.42, 'MANUAL')
  const before = clonePlayerProfile(p)
  for (const mode of VISIBILITY_MODES) {
    expect(presentAttribute(p, 'loyalty', mode)).toEqual({ kind: 'hidden' })
    expect(presentAttribute(p, 'shortPassing', mode)).toEqual(
      presentAttribute(p, 'shortPassing', mode),
    )
  }
  expect(presentAttribute(p, 'loyalty', 'EXACT', true)).toEqual({ kind: 'exact', value: 50 })
  const observation = {
    scoutingKnowledge: 80,
    evaluatorQuality: 70,
    assessmentConfidence: 90,
    observationCount: 6,
  }
  const range = presentAttribute(p, 'shortPassing', 'RANGES', false, observation)
  expect(range).toEqual(presentAttribute(p, 'shortPassing', 'RANGES', false, { ...observation }))
  if (range.kind !== 'range') throw new Error('range')
  expect(range.min).toBeLessThan(87.42)
  expect(range.max).toBeGreaterThan(87.42)
  expect(presentAttribute(p, 'riskTaking', 'DESCRIPTIVE')).toEqual({
    kind: 'description',
    labelKey: 'attributes.frequency.sometimes',
  })
  expect(attributeColor(95, 'negative')).toBe(attributeColor(6))
  expect(attributeColor(95, 'neutral')).toBe(attributeColor(5, 'neutral'))
  expect(p).toEqual(before)
})

test('Переносимый JSON сохраняет значения и не подменяет исходный профиль при ошибке', () => {
  const profile = createDefaultProfile()
  profile.specialSkills.volley = 91.07
  setAttribute(profile, 'stamina', 87.42, 'VERIFIED_MEASUREMENT')
  const document = { profile, currentState: { ...createCurrentState(), energy: 0 } }
  const json = writeProfile(document)
  expect(readProfile(json)).toEqual(document)
  expect(readProfile(json).profile).not.toBe(profile)
  for (const broken of [
    '{',
    'null',
    '[]',
    '{}',
    json.replace('87.42', '1e500'),
    json.replace('91.07', '0'),
    json.replace('healthy', 'unknown'),
    json.replace('stamina', 'other'),
  ])
    expect(() => readProfile(broken)).toThrow()
  expect(writeProfile(document)).toBe(json)
})

test('Все динамические ключи, названия и описания есть в обоих словарях', () => {
  for (const dictionary of [ru, en]) {
    for (const item of [...Object.values(ATTRIBUTES), ...Object.values(SPECIAL_SKILLS)]) {
      expect(item.labelKey).toBe('attributes.labels.' + item.id)
      expect(item.descriptionKey).toBe('attributes.descriptions.' + item.id)
    }
    const ids = [
      ...ATTRIBUTE_IDS,
      ...SPECIAL_SKILL_IDS,
      ...STATE_IDS,
      ...POTENTIAL_IDS,
      'weakFootAbility',
      'injuryState',
    ] as const
    for (const id of ids) {
      expect(dictionary.labels[id].trim()).toBeTruthy()
      expect(dictionary.descriptions[id].trim()).toBeTruthy()
    }
    for (const id of ATTRIBUTE_SOURCES) expect(dictionary.sources[id]).toBeTruthy()
    for (const id of RATED_POSITIONS) expect(dictionary.positions[id]).toBeTruthy()
    for (const id of INJURY_STATES) expect(dictionary.injuries[id]).toBeTruthy()
    for (const id of VISIBILITY_MODES) expect(dictionary.modes[id]).toBeTruthy()
    for (const id of Object.keys(ARCHETYPES)) expect(dictionary.archetypes).toHaveProperty(id)
    for (const id of ATTRIBUTE_CATEGORIES) expect(dictionary.categories[id]).toBeTruthy()
  }
})
