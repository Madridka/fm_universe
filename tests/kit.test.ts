import { expect, test } from 'bun:test'
import {
  bodyGeometryKey,
  createBodyGeometry,
  updateBodyCollar,
} from '../src/game/player/geometry/BodyGeometry'
import {
  currentTemplate,
  defaultKit,
  resolveColor,
  setTemplate,
  templates,
  updateKit,
} from '../src/game/player/kit/config'
import {
  kitPresets,
  randomColors,
  randomDesign,
  randomKit,
  swapColors,
} from '../src/game/player/kit/presets'
import { kitTextureKey } from '../src/game/player/materials/KitTexture'
import { teamTextureKey } from '../src/game/player/materials/TeamTexture'
import { playerConfig } from '../src/game/player/player.config'
import { createRig } from '../src/game/player/PlayerSkeleton'

test('Комплекты сериализуются, покрывают все шаблоны и редактируются независимо', () => {
  expect(kitPresets).toHaveLength(12)
  expect(new Set(kitPresets.map((p) => p.id)).size).toBe(12)
  expect(kitPresets.map(currentTemplate)).toEqual([...templates])
  expect(kitPresets[0]).toEqual(defaultKit)
  for (const kit of kitPresets) {
    const initial = JSON.stringify(kit)
    expect(JSON.parse(initial)).toEqual(kit)
    const custom = { custom: '#3d3260' }
    const changed = updateKit(kit, {
      colors: { primary: '#016cc0' },
      jersey: { sleeves: { cuff: { color: custom } } },
      shorts: { side: { gap: 7 } },
    })
    expect(changed.jersey.sleeves.cuff).toEqual({ ...kit.jersey.sleeves.cuff, color: custom })
    expect(changed.shorts.side).toEqual({ ...kit.shorts.side, gap: 7 })
    expect(changed.socks).toBe(kit.socks)
    const swapped = swapColors(changed)
    expect(resolveColor(swapped.colors, swapped.jersey.sleeves.cuff.color)).toBe(custom.custom)
    expect(resolveColor(swapped.colors, 'secondary')).toBe('#016cc0')
    expect(swapColors(swapped)).toEqual(changed)
    expect(JSON.stringify(kit)).toBe(initial)
  }
})

test('Контрастные рукава можно оставить на другом рисунке или вернуть в тон ткани', () => {
  const contrast = setTemplate(defaultKit, 'contrast')
  expect(contrast.jersey.pattern.type).toBe('solid')
  expect(contrast.jersey.sleeves.color).toBe('secondary')
  const striped = setTemplate(contrast, 'horizontal')
  expect(striped.jersey.sleeves.color).toBe('secondary')
  const solid = setTemplate(
    updateKit(striped, { jersey: { color: { custom: '#012345' } } }),
    'solid',
  )
  expect(currentTemplate(JSON.parse(JSON.stringify(solid)))).toBe('solid')
})

test('Случайная палитра сохраняет раскрой, случайный дизайн сохраняет палитру', () => {
  for (let i = 0; i < 120; i++) {
    const kit = kitPresets[i % kitPresets.length]
    const colored = randomColors(kit)
    expect(colored.colors.primary).not.toBe(kit.colors.primary)
    expect(colored.jersey).toBe(kit.jersey)
    expect(colored.shorts).toBe(kit.shorts)
    expect(colored.socks).toBe(kit.socks)
    const design = randomDesign(kit)
    expect(design.colors).toEqual(kit.colors)
    expect(currentTemplate(design)).not.toBe(currentTemplate(kit))
    const both = randomKit(kit)
    expect(both.colors.primary).not.toBe(both.colors.secondary)
    expect(currentTemplate(both)).not.toBe(currentTemplate(kit))
    for (const [bg, fg] of [
      [both.jersey.color, both.numberColor],
      [both.shorts.color, both.shortsNumberColor],
    ]) {
      expect(resolveColor(both.colors, bg)).not.toBe(resolveColor(both.colors, fg))
    }
  }
})

test('Атлас команды не зависит от игрока, маска номера и геометрия не зависят от цвета', () => {
  const config = structuredClone(playerConfig)
  const { appearance, kit } = config
  const body = bodyGeometryKey(config)
  const print = kitTextureKey(kit, appearance)
  const atlas = teamTextureKey(kit.design)
  kit.design = updateKit(kit.design, {
    jersey: { collar: { color: 'secondary' }, sleeves: { cuff: { type: 'double' } } },
    socks: { type: 'hoops' },
    colors: { primary: '#174432' },
  })
  expect(bodyGeometryKey(config)).toBe(body)
  expect(kitTextureKey(kit, appearance)).toBe(print)
  const recolored = teamTextureKey(kit.design)
  expect(recolored).not.toBe(atlas)
  kit.design.numberColor = 'accent'
  kit.design.shortsNumberColor = 'primary'
  expect(teamTextureKey(kit.design)).toBe(recolored)
  expect(kitTextureKey(kit, appearance)).toBe(print)
  kit.shirtNumber = 24
  expect(kitTextureKey(kit, appearance)).not.toBe(print)
  expect(teamTextureKey(kit.design)).toBe(recolored)
  expect(bodyGeometryKey(config)).toBe(body)
})

test('Локальная замена воротника даёт те же буферы, что и сборка с нуля', () => {
  const config = structuredClone(playerConfig)
  const rig = createRig(config.appearance)
  const body = createBodyGeometry(rig, config)
  const position = body.attributes.position
  for (const type of ['polo', 'v', 'round'] as const) {
    for (const thickness of [0.7, 1.4]) {
      config.kit.design.jersey.collar = { ...defaultKit.jersey.collar, type, thickness }
      updateBodyCollar(body, rig, config)
      expect(body.attributes.position).toBe(position)
      const fresh = createBodyGeometry(rig, config)
      expect(body.index!.array).toEqual(fresh.index!.array)
      for (const key of Object.keys(fresh.attributes)) {
        expect(body.attributes[key].array).toEqual(fresh.attributes[key].array)
      }
      fresh.dispose()
    }
  }
  body.dispose()
  rig.skeleton.dispose()
})
