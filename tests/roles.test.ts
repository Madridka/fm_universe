import { expect, test } from 'bun:test'
import {
  createDemoTeam,
  isGoalkeeper,
  parsePlayerJSON,
  serializePlayer,
} from '../src/game/player/appearance'
import { defaultKit, updateKit } from '../src/game/player/kit/config'
import { makeSavedKit } from '../src/game/player/kit/kitFile'
import {
  goalkeeperPresets,
  kitPresets,
  randomKit,
  withMarkings,
} from '../src/game/player/kit/presets'

test('Явная роль важнее позиции, а позиция важнее номера', () => {
  const player = createDemoTeam()[6]
  expect(isGoalkeeper(player)).toBe(false)
  const first = { ...player, number: 1 }
  expect(isGoalkeeper(first)).toBe(true)
  expect(isGoalkeeper({ ...first, position: 'forward' })).toBe(false)
  expect(isGoalkeeper({ ...first, position: 'goalkeeper', role: 'outfield' })).toBe(false)
  for (const number of [7, 12, 16, 23, 25, 30, 99]) {
    const next = { ...first, number }
    expect(isGoalkeeper(next)).toBe(false)
    expect(isGoalkeeper({ ...next, position: 'goalkeeper' })).toBe(true)
    expect(isGoalkeeper({ ...next, position: 'defender', role: 'goalkeeper' })).toBe(true)
  }
})

test('JSON игрока хранит роль, позицию и надпись отдельно от фамилии, старый формат даёт Авто', () => {
  const original = createDemoTeam()[6]
  const { firstName, surname, number, seed, appearance } = original
  expect(parsePlayerJSON(JSON.stringify({ firstName, surname, number, seed, appearance }))).toEqual(
    original,
  )
  const player = {
    ...original,
    shirtName: "O'CONNOR",
    role: 'goalkeeper',
    position: 'midfielder',
  } as const
  expect(parsePlayerJSON(serializePlayer(player))).toEqual(player)
  expect(parsePlayerJSON(JSON.stringify(appearance), player)).toEqual(player)
  for (const patch of [{ role: null }, { position: 'fake' }, { shirtName: 8 }, { number: 100 }]) {
    expect(() => parsePlayerJSON(JSON.stringify({ ...player, ...patch }))).toThrow()
  }
})

test('Вратарские комплекты поддерживают библиотеку и генерацию с сохранением нанесений', () => {
  expect(new Set(goalkeeperPresets.map((preset) => preset.id)).size).toBe(6)
  const custom = updateKit(defaultKit, {
    branding: defaultKit.branding.map((slot) => ({ ...slot, enabled: true })),
    printing: { name: { arc: true }, back: { font: 'retro' } },
  })
  for (const preset of goalkeeperPresets) {
    const kit = withMarkings(preset, custom)
    expect(kit.printing).toEqual(custom.printing)
    expect(kit.branding).toEqual(custom.branding)
    expect(makeSavedKit(kit, kit.name, 'goalkeeperHome', true).config.colors).toEqual(preset.colors)
    for (const field of kitPresets) {
      const generated = randomKit(kit, field, true)
      expect(generated.colors.primary).not.toEqual(field.colors.primary)
      expect(generated.printing).toEqual(custom.printing)
      expect(generated.branding).toEqual(custom.branding)
    }
  }
})
