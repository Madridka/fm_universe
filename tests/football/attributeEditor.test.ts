import { expect, test } from 'bun:test'
import { createPinia } from 'pinia'

import { useGameWorldStore } from '@/stores/football/gameWorld'
import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { createGameWorld, loadFootballDatabase } from '@/football'
import { getSource } from '@/football/domain/attributes'
import { calculatePositionRating } from '@/football/domain/ratings'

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
  expect(getSource(editor.session!.draft.profile, 'standingTackle')).toBe('TEST_FIXTURE')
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
  expect(getSource(profile, 'firstTouch')).toBe('TEST_FIXTURE')
  editor.mode = 'RANGES'
  editor.changeAttribute('firstTouch', 42)
  expect(editor.session!.draft.profile.abilities.firstTouch).toBe(96)
  expect(editor.exportJson()).toBeUndefined()
  editor.mode = 'EXACT'
  editor.developer = false
  expect(editor.canEdit).toBe(false)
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
  editor.changeState('energy', 90)
  editor.changeAttribute('standingTackle', 80)
  expect(player.currentState.energy).toBe(34.75)
  expect(game.applyProfile(player.id, editor.session!.draft, false)).toBe(true)
  expect(player.currentState.energy).toBe(34.75)
  expect(player.attributeProfile.abilities.standingTackle).toBe(80)
  expect(game.applyProfile(player.id, editor.session!.draft, true)).toBe(true)
  expect(player.currentState.energy).toBe(90)
  expect(player.attributeProfile).not.toBe(editor.session!.draft.profile)
  expect(game.changed).toBe(true)
})
