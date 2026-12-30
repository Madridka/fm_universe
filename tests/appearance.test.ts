import { expect, test } from 'bun:test'

import {
  createDemoTeam,
  generatePlayerAppearance,
  maxSeed,
  parsePlayerJSON,
  resolveAppearance,
  serializePlayer,
} from '@/game/player/appearance'
import {
  baseAppearance,
  beardStyles,
  bodyTypes,
  hairStyles,
  skinTones,
} from '@/game/player/player.config'

test('Одинаковые seed дают независимые копии независимо от порядка вызовов', () => {
  const first = generatePlayerAppearance(100)
  const other = generatePlayerAppearance(200)
  const again = generatePlayerAppearance(100)
  expect(first).toEqual(again)
  expect(other).not.toEqual(first)
  first.hair.color = '#010101'
  first.face.shape = first.face.shape === 'round' ? 'oval' : 'round'
  first.shoulders.width = 5
  expect(again.shoulders.width).toBe(0)
  expect(again).toEqual(generatePlayerAppearance(100))
  expect(generatePlayerAppearance(0)).not.toEqual(generatePlayerAppearance(maxSeed))
})

test('Частичное переопределение не сдвигает последовательность остальных параметров', () => {
  const initial = generatePlayerAppearance(12345)
  const changed = generatePlayerAppearance(12345, {
    height: 1.91,
    bodyType: 'strong',
    hair: { style: 'bald' },
    accessories: { wristbandLeft: 'black' },
  })
  expect(changed).toEqual({
    ...initial,
    height: 1.91,
    bodyType: 'strong',
    hair: { ...initial.hair, style: 'bald' },
    accessories: { ...initial.accessories, wristbandLeft: 'black' },
  })
})

test('Цвет бороды следует за волосами до независимой настройки', () => {
  const first = generatePlayerAppearance(34, { hair: { color: '#202a30' } })
  expect(first.beard.color).toBe('#202a30')
  const second = resolveAppearance({ beard: { color: '#9c731e' } }, first)
  const third = resolveAppearance({ hair: { color: '#333333' } }, second)
  expect(third.beard.color).toBe('#9c731e')
  expect(third.hair.color).toBe('#333333')
})

test('Правки плеч независимы, при смене телосложения и сбросе используются его пропорции', () => {
  const slim = resolveAppearance({ bodyType: 'slim', shoulders: { width: -10, slope: 8 } })
  const edited = resolveAppearance({ shoulders: { deltoid: -8, sleeveAllowance: 4 } }, slim)
  expect(edited.shoulders).toEqual({ width: -10, slope: 8, deltoid: -8, sleeveAllowance: 4 })
  expect(resolveAppearance({ shoulders: baseAppearance.shoulders }, edited)).toEqual(
    resolveAppearance({ bodyType: 'slim' }),
  )
  expect(resolveAppearance({ bodyType: 'strong' }, edited).shoulders).toEqual(
    baseAppearance.shoulders,
  )
  for (const bodyType of bodyTypes) {
    const generated = generatePlayerAppearance(12345, { bodyType })
    expect(generated.shoulders).toEqual(baseAppearance.shoulders)
    const legacy = parsePlayerJSON(JSON.stringify({ bodyType }))
    expect(legacy.appearance.bodyType).toBe(bodyType)
    expect(legacy.appearance.shoulders).toEqual(baseAppearance.shoulders)
  }
})

test('Рост задан в сантиметрах, обычные значения и стрижки встречаются чаще крайних', () => {
  const samples = Array.from({ length: 2048 }, (_, seed) => generatePlayerAppearance(seed))
  expect(
    samples.every(
      ({ height }) => height >= 1.6 && height <= 2.05 && Math.round(height * 100) / 100 === height,
    ),
  ).toBe(true)
  expect(samples.filter(({ height }) => height >= 1.75 && height <= 1.9).length).toBeGreaterThan(
    samples.length / 2,
  )
  /** Подсчитывает элементы выборки. */
  const count = (style: string) => samples.filter(a => a.hair.style === style).length
  expect(count('short')).toBeGreaterThan(count('mohawk'))
  expect(new Set(samples.map(a => a.bodyType))).toEqual(new Set(bodyTypes))
  expect(new Set(samples.map(a => a.hair.style))).toEqual(new Set(hairStyles))
  expect(new Set(samples.map(a => a.beard.style))).toEqual(new Set(beardStyles))
  expect(new Set(samples.map(a => a.skinTone))).toEqual(new Set(skinTones))
  expect(resolveAppearance({ height: 1.6 }).height).toBe(1.6)
  expect(resolveAppearance({ height: 2.05 }).height).toBe(2.05)
})

test('Демонстрационная группа имеет один независимый базовый пресет и 11 разных силуэтов', () => {
  const team = createDemoTeam()
  expect(team.map(p => p.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  expect(new Set(team.map(p => p.surname)).size).toBe(11)
  expect(new Set(team.map(p => p.appearance.hair.style)).size).toBe(11)
  expect(new Set(team.map(p => p.appearance.bodyType))).toEqual(new Set(bodyTypes))
  expect(team[6].appearance).toEqual(baseAppearance)
  team[6].appearance.hair.style = 'bald'
  expect(baseAppearance.hair.style).toBe('short')
  expect(createDemoTeam()[6].appearance.hair.style).toBe('short')
})

test('JSON восстанавливает ручные изменения без повторной генерации по seed', () => {
  const player = createDemoTeam()[0]
  player.appearance = resolveAppearance({
    height: 1.69,
    shoulders: { width: 10, slope: -8, deltoid: 8, sleeveAllowance: -4 },
    skinTone: '#ab5678',
    face: { eyebrows: 'arched', eyeColor: '#335577' },
    hair: { style: 'curlyShort', color: '#234567' },
    beard: { style: 'goatee', color: '#432165' },
    accessories: { wristbandRight: 'colored', wristbandColor: '#7fa899' },
  })
  const saved = serializePlayer(player)
  expect(parsePlayerJSON(saved)).toEqual(player)
  expect(parsePlayerJSON(JSON.stringify(player.appearance), player)).toEqual(player)
  const legacy = parsePlayerJSON('{"height":1.95,"hair":{"style":"long"}}', player)
  expect(legacy.number).toBe(player.number)
  expect(legacy.appearance.face).toEqual(baseAppearance.face)
  expect(legacy.appearance.hair.style).toBe('long')
})

test('Некорректный ввод не меняет ни данные выбранного игрока, ни пресет', () => {
  const player = createDemoTeam()[6]
  const saved = serializePlayer(player)
  for (const bad of [
    '{',
    '[]',
    '{}',
    'null',
    'true',
    '{"height":null}',
    '{"height":1.601}',
    '{"height":2.06}',
    '{"weight":-90}',
    '{"bodyType":"other"}',
    '{"face":null}',
    '{"hair":[]}',
    '{"beard":{"style":"other"}}',
    '{"hair":{"color":"red"}}',
    '{"skinTone":"#abc"}',
    '{"face":{"eyeColor":33}}',
    '{"accessories":{"wristbandLeft":"green"}}',
    '{"accessories":{"sleeveType":false}}',
    '{"appearance":{}}',
    '{"shoulders":null}',
    '{"shoulders":{"width":11}}',
    '{"shoulders":{"slope":-9}}',
    '{"shoulders":{"deltoid":9}}',
    '{"shoulders":{"sleeveAllowance":-5}}',
    '{"shoulders":{"width":0.5}}',
    '{"shoulders":{"slope":null}}',
  ]) {
    expect(() => parsePlayerJSON(bad, player)).toThrow()
  }
  for (const bad of [{ number: 0 }, { surname: [] }, { firstName: 'a'.repeat(33) }, { seed: -1 }]) {
    expect(() => parsePlayerJSON(JSON.stringify({ ...player, ...bad }), player)).toThrow()
  }
  for (const seed of [NaN, Infinity, -1, 1.5, maxSeed + 1]) {
    expect(() => generatePlayerAppearance(seed)).toThrow()
  }
  expect(serializePlayer(player)).toBe(saved)
  expect(player.appearance).toEqual(baseAppearance)
})
