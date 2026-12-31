import { expect, test } from 'bun:test'
import { createPinia } from 'pinia'

import { useGameWorldStore } from '@/stores/football/gameWorld'
import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { ratingPreview } from '@/components/football/attributes/indicator'
import { createGameWorld, loadFootballDatabase } from '@/football'
import {
  ATTRIBUTE_SOURCES,
  createCurrentState,
  createDefaultProfile,
  getSource,
  PROFILE_VERSION,
  STATE_IDS,
} from '@/football/domain/attributes'
import { calculatePositionRating, RATED_POSITIONS, RATING_GROUPS } from '@/football/domain/ratings'

import editorEn from '@/locales/en/attributeEditor.json'
import attributesEn from '@/locales/en/attributes.json'
import editorRu from '@/locales/ru/attributeEditor.json'
import attributesRu from '@/locales/ru/attributes.json'

const db = await loadFootballDatabase(['season-2017-2018'])
const modric = db.getPlayerSnapshot('player-luka-modric', '2018-05-26')!
const kroos = db.getPlayerSnapshot('player-toni-kroos', '2018-05-26')!

/** Открывает тестовую копию в собственном экземпляре Pinia без браузерного хранилища. */
const openEditor = async () => {
  const editor = usePlayerAttributesStore(createPinia())
  await editor.select(modric, db.getPlayerAgeAtDate(modric.playerId, modric.effectiveFrom))
  return editor
}

test('Применение, отмена и смена футболиста не меняют исходный срез', async () => {
  const editor = await openEditor()
  const original = modric.attributeProfile!
  editor.changeAttribute('standingTackle', 85)
  editor.changeAttribute('standingTackle')
  expect(editor.changed).toBe(false)
  editor.changeAttribute('standingTackle', 87.42)
  const draft = editor.session!.draft.profile
  expect(calculatePositionRating(draft, 'CB')).toBeGreaterThan(calculatePositionRating(original, 'CB'))
  expect(calculatePositionRating(draft, 'ST')).toBe(calculatePositionRating(original, 'ST'))
  expect(getSource(draft, 'standingTackle')).toBe('MANUAL')
  editor.apply()
  editor.changeAttribute('standingTackle', 44)
  await editor.select(kroos)
  expect(editor.session!.draft.profile).toEqual(kroos.attributeProfile!)
  await editor.select(modric)
  expect(editor.session!.draft.profile.abilities.standingTackle).toBe(44)
  editor.cancel()
  expect(editor.session!.draft.profile.abilities.standingTackle).toBe(87.42)
  expect(editor.changed).toBe(false)
  editor.resetCategory()
  expect(editor.session!.draft.profile.abilities.standingTackle).toBe(76)
  expect(getSource(editor.session!.draft.profile, 'standingTackle')).toBe('HISTORICAL')
  expect(original.abilities.standingTackle).toBe(76)
})

test('Блокировки ограничивают генерацию, просмотр не изменяет чисел', async () => {
  const editor = await openEditor()
  editor.changeState('energy', 0)
  editor.changeAttribute('switchPlay', 30.75)
  editor.toggleLock('switchPlay')
  editor.toggleLock('firstTouch')
  editor.generate('boxToBoxMidfielder', 124, 77)
  const { currentState, profile } = editor.session!.draft
  expect(currentState.energy).toBe(0)
  expect(profile.generation?.overrides).toEqual({ firstTouch: 96, switchPlay: 30.75 })
  expect(profile.tendencies.switchPlay).toBe(30.75)
  expect(getSource(profile, 'firstTouch')).toBe('HISTORICAL')
  expect(profile.generation?.kind).toBe('LABORATORY')
  editor.mode = 'RANGES'
  const preview = editor.session!.draft
  editor.changeAttribute('firstTouch', 42)
  editor.setPrimary('ST')
  editor.neutralize()
  editor.toggleLock('switchPlay')
  editor.refreshOriginal()
  editor.apply()
  editor.cancel()
  expect(editor.session!.draft).toBe(preview)
  expect(editor.changed).toBe(true)
  expect(editor.session!.locks.has('switchPlay')).toBe(true)
  expect(editor.session!.draft.profile.abilities.firstTouch).toBe(96)
  expect(editor.exportJson()).toBeUndefined()
  editor.mode = 'EXACT'
  editor.developer = false
  expect(editor.canEdit).toBe(false)
})

test('Смена позиции, опыт и восстановление среза оставляют способности прежними', async () => {
  const editor = await openEditor()
  const original = editor.session!.original.profile
  editor.category = 'positions'
  editor.changeFamiliarity('GK', 33)
  editor.changeFamiliarity('GK')
  expect(editor.session!.draft.profile.positionFamiliarity).not.toHaveProperty('GK')
  editor.position = 'ST'
  const previous = editor.selected!
  editor.changeFamiliarity('ST', 79.5)
  expect(editor.selected!.positionalRating).toBeGreaterThan(previous.positionalRating)
  expect(editor.selected!.abilityRating).toBe(previous.abilityRating)
  editor.toggleSecondary('ST')
  expect(editor.selected!.availability).toBe('SECONDARY')
  editor.setPrimary('ST')
  expect(editor.primary!.position).toBe('ST')
  expect(editor.primary!.familiarity).toBe(100)
  expect(editor.session!.draft.profile.secondaryPositions).not.toContain('ST')
  expect(editor.session!.draft.profile.abilities).toEqual(original.abilities)
  editor.resetCategory()
  expect(editor.primary!.position).toBe(original.primaryPosition!)
  expect(editor.session!.draft.profile.positionFamiliarity).toEqual(original.positionFamiliarity)
  expect(editor.changed).toBe(false)
})

test('Генерация черновика сохраняет нулевой опыт и назначенные позиции', async () => {
  const editor = await openEditor()
  editor.setPrimary('LM')
  editor.toggleSecondary('ST')
  editor.changeFamiliarity('LM', 0)
  editor.changeFamiliarity('ST', 55.25)
  editor.generate('traditionalWinger', 51, 70)
  expect(editor.primary!.position).toBe('LM')
  expect(editor.primary!.familiarity).toBe(0)
  const { profile } = editor.session!.draft
  expect(profile.secondaryPositions).toContain('ST')
  expect(profile.positionFamiliarity?.ST).toBe(55.25)
  expect(profile.generation?.kind).toBe('LABORATORY')
  expect(editor.session!.origin).toBe('generated')
})

test('Стабильность, усталость и нейтральное состояние обновляют только свои диапазоны', async () => {
  const editor = await openEditor()
  const original = editor.primary!
  editor.changeAttribute('consistency', 25)
  const result = editor.primary!
  expect(result.positionalRating).toBe(original.positionalRating)
  expect(result.performanceRange.lowerBound).toBeLessThan(original.performanceRange.lowerBound)
  editor.changeState('energy', 15)
  expect(editor.primary!.reasons).toContain('energy')
  expect(editor.primary!.currentRange.lowerBound).toBeLessThan(result.performanceRange.lowerBound)
  editor.changeState('accumulatedFatigue', 100)
  editor.changeState('confidence', 10)
  expect(editor.primary!.reasons).toContain('accumulatedFatigue')
  expect(editor.primary!.reasons).toContain('confidence')
  expect(editor.primary!.positionalRating).toBe(original.positionalRating)
  expect(editor.primary!.performanceRange).toEqual(result.performanceRange)
  editor.neutralize()
  expect(editor.primary!.currentRange).toEqual(result.performanceRange)
  expect(editor.primary!.reasons).toEqual([])
  expect(editor.session!.draft.currentState).toEqual(createCurrentState())
  expect(editor.session!.draft.profile.personality.consistency).toBe(25)
})

test('Старая пользовательская копия сохраняет правки до явного обновления источника', async () => {
  const editor = await openEditor()
  const profile = createDefaultProfile()
  profile.version = 1
  profile.source = 'GENERATED'
  profile.generation = {
    generatorVersion: 1,
    archetype: 'balancedMidfielder',
    targetRating: 68,
    seed: 5,
    overrides: { finishing: 63.27 },
  }
  profile.abilities.finishing = 63.27
  profile.sources.finishing = 'MANUAL'
  const currentState = { ...createCurrentState(), energy: 13.5 }
  await editor.importJson(new Blob([JSON.stringify({ profile, currentState })]))
  expect(editor.session!.origin).toBe('imported')
  expect(editor.session!.draft.profile.version).toBe(PROFILE_VERSION)
  expect(editor.session!.draft.profile.sources.finishing).toBe('MANUAL')
  expect(editor.session!.draft.profile.generation?.generatorVersion).toBe(1)
  expect(editor.session!.draft.profile.abilities.finishing).toBe(63.27)
  expect(editor.primary!.position).toBe('CM')
  editor.apply()
  await editor.select(kroos)
  await editor.select(modric)
  expect(editor.session!.draft.profile.abilities.finishing).toBe(63.27)
  editor.refreshOriginal()
  expect(editor.session!.origin).toBe('database')
  expect(editor.session!.draft.profile).toEqual(modric.attributeProfile!)
  expect(editor.session!.draft.currentState).toEqual(currentState)
  editor.cancel()
  expect(editor.session!.origin).toBe('imported')
  expect(editor.session!.draft.profile.abilities.finishing).toBe(63.27)
})

test('Предпросмотр селекторов не возвращает число OVR, штраф и скрытые исходные поля', () => {
  const performance = { baseRating: 88.23, lowerBound: 85, upperBound: 91 }
  expect(ratingPreview(performance, 'EXACT')).toEqual({ kind: 'range', min: 85, max: 91 })
  expect(ratingPreview(performance, 'DESCRIPTIVE').kind).toBe('description')
  const range = ratingPreview(performance, 'RANGES')
  expect(range.kind).toBe('range')
  expect(range).not.toHaveProperty('baseRating')
  expect(range).not.toHaveProperty('value')
  expect(ratingPreview({ ...performance, lowerBound: 80 }, 'RANGES')).toEqual(range)
  expect(ratingPreview({ ...performance, baseRating: 88.8 }, 'RANGES')).toEqual(range)
})

test('Локали редактора покрывают позиции, калибровку, источники и причины сдвига', () => {
  expect(Object.keys(editorRu).sort()).toEqual(Object.keys(editorEn).sort())
  for (const editor of [editorRu, editorEn]) {
    expect(Object.keys(editor.availability).sort()).toEqual([
      'PRIMARY',
      'RELATED',
      'SECONDARY',
      'UNFAMILIAR',
    ])
    expect(Object.keys(editor.calibration).sort()).toEqual([
      'NOT_CALIBRATED',
      'OK',
      'REVIEW_REQUIRED',
      'WARNING',
    ])
    expect(Object.keys(editor.origin).sort()).toEqual([
      'database',
      'generated',
      'imported',
      'saved',
      'world',
    ])
    for (const group of RATING_GROUPS) expect(editor.groups[group].trim()).toBeTruthy()
    expect(editor.belowNeutral).toContain('{name}')
    expect(editor.aboveNeutral).toContain('{name}')
    expect(editor.confirmRefresh.trim()).toBeTruthy()
  }
  for (const attributes of [attributesRu, attributesEn]) {
    expect(attributes.categories.positions.trim()).toBeTruthy()
    for (const id of RATED_POSITIONS) expect(attributes.positions[id].trim()).toBeTruthy()
    for (const id of ATTRIBUTE_SOURCES) expect(attributes.sources[id].trim()).toBeTruthy()
    for (const id of STATE_IDS) expect(attributes.labels[id].trim()).toBeTruthy()
    expect(attributes.labels.injuryState.trim()).toBeTruthy()
  }
})

test('Навыки и прогноз проходят перенос JSON без потери точности или записи повреждённых данных', async () => {
  const editor = await openEditor()
  editor.changeSkill('outsideFootPass')
  editor.changeSkill('chipShot', 88.23)
  editor.changeInjury('limited')
  editor.changePotential('confidence', 0)
  const json = editor.exportJson()!
  const previous = editor.session!.draft
  expect(previous.profile.specialSkills.outsideFootPass).toBeUndefined()
  editor.reset()
  await editor.importJson(new Blob([json]))
  expect(editor.session!.draft).toEqual(previous)
  await editor.importJson(new Blob(['{"profile":{}}']))
  expect(editor.failed).toBe(true)
  expect(editor.session!.draft).toEqual(previous)
  editor.changePotential('estimatedMin', 99)
  expect(editor.valid).toBe(false)
  expect(editor.exportJson()).toBeUndefined()
  editor.category = 'potential'
  editor.resetCategory()
  expect(editor.valid).toBe(true)
})

test('Изменение экземпляра мира сохраняет его состояние до явного выбора переноса', async () => {
  const editor = await openEditor()
  const game = useGameWorldStore(createPinia())
  const world = createGameWorld(db, {
    mode: 'career',
    seasonId: 'season-2017-2018',
    databaseSnapshotId: 'snapshot-2018-final',
    startDate: '2018-05-26',
    seed: 1,
  })
  const player = world.players.find(item => item.playerSnapshotId === modric.id)!
  game.activate(world)
  player.currentState.energy = 34.75
  editor.copyFromWorld({ profile: player.attributeProfile, currentState: player.currentState })
  expect(editor.session!.origin).toBe('world')
  editor.setPrimary('AM')
  editor.changeState('energy', 90)
  editor.changeAttribute('standingTackle', 80)
  expect(player.primaryPosition).toBe('CM')
  expect(player.currentState.energy).toBe(34.75)
  expect(game.applyProfile(player.id, editor.session!.draft, false)).toBe(true)
  expect(player.primaryPosition).toBe('AM')
  expect(player.attributeProfile.primaryPosition).toBe('AM')
  expect(player.currentState.energy).toBe(34.75)
  expect(player.attributeProfile.abilities.standingTackle).toBe(80)
  expect(game.applyProfile(player.id, editor.session!.draft, true)).toBe(true)
  expect(player.currentState.energy).toBe(90)
  expect(player.attributeProfile).not.toBe(editor.session!.draft.profile)
  expect(game.changed).toBe(true)
})
