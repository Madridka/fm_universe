import { expect, test } from 'bun:test'

import { parsePlayerJSON, resolveAppearance } from '@/game/player/appearance'
import { armEquipment } from '@/game/player/geometry/ArmEquipment'
import { bodyGeometryKey, createBodyGeometry } from '@/game/player/geometry/BodyGeometry'
import { updateKit } from '@/game/player/kit/config'
import { kitTextureKey, paintUV } from '@/game/player/materials/KitTexture'
import {
  bodyTypes,
  gloveDesigns,
  playerConfig,
  sleeveTypes,
  sockHeights,
} from '@/game/player/player.config'
import { createRig } from '@/game/player/PlayerSkeleton'

import type { PlayerConfig } from '@/game/player/player.config'

test('Фиксаторы перчаток временно заменяют напульсники и тейпы. Термобельё скрыто под длинным рукавом', () => {
  const appearance = resolveAppearance({
    accessories: {
      fieldGloves: true,
      thermal: true,
      tapeLeft: true,
      tapeLeftWidth: 35,
      tapeRight: true,
      wristbandLeft: 'colored',
      wristbandWidth: 65,
      captain: true,
      captainSide: 'right',
    },
  })
  const config = { ...playerConfig, appearance }
  const left = armEquipment(config, 1)
  expect(left.layers.map(layer => layer.zone)).toEqual(['left', 'tapeLeft'])
  expect(left.layers[1].end).toBeLessThan(left.layers[0].start)
  expect(left.gloves).toBe('field')
  expect(left.thermal).toBe(true)
  expect(left.captain).toBe(false)
  expect(armEquipment(config, -1).captain).toBe(true)
  const keeper = { ...config, kit: { ...config.kit, goalkeeper: true } }
  for (const sign of [-1, 1]) {
    const equipment = armEquipment(keeper, sign)
    expect(equipment.layers).toHaveLength(0)
    expect(equipment.sleeveType).toBe('long')
    expect(equipment.thermal).toBe(false)
    expect(equipment.gloves).toBe(appearance.accessories.gloveDesign)
  }
  expect(armEquipment(config, 1)).toEqual(left)
  expect(
    parsePlayerJSON(JSON.stringify({ accessories: appearance.accessories })).appearance,
  ).toEqual(appearance)
  for (const values of [
    { fieldGloves: 'true' },
    { gloveDesign: 'invalid' },
    { captainSide: 'both' },
    { tapeRightWidth: 36 },
    { wristbandWidth: 19 },
    { bootsLaces: 'red' },
    { sockHeight: null },
  ]) {
    expect(() => parsePlayerJSON(JSON.stringify({ accessories: values }))).toThrow()
  }
})

test('У всех вариантов перчаток есть ладонь, защита, запястье и привязка к обеим кистям', () => {
  for (const bodyType of bodyTypes) {
    for (const goalkeeperSleeveType of sleeveTypes) {
      for (const gloveDesign of gloveDesigns) {
        const appearance = resolveAppearance({
          bodyType,
          accessories: { goalkeeperSleeveType, gloveDesign },
        })
        const config = { appearance, kit: { ...playerConfig.kit, goalkeeper: true } }
        const rig = createRig(appearance)
        const geometry = createBodyGeometry(rig, config)
        const { position, uv, uv1, skinIndex, skinWeight } = geometry.attributes
        expect(position.array.every(Number.isFinite)).toBe(true)
        for (const coords of [uv, uv1]) {
          expect(coords.array.every(v => v >= 0 && v <= 1)).toBe(true)
        }
        for (const { sign, hand } of rig.sides) {
          const regions = new Set<number>()
          let bound = 0
          for (let i = 0; i < uv.count; i++) {
            if (sign * position.getX(i) <= 0 || (1 - uv.getY(i)) * 1024 !== 912) continue
            regions.add(uv.getX(i) * 1024)
            if (skinIndex.getY(i) === hand.index && skinWeight.getY(i) === 1) bound++
          }
          for (const key of ['glove', 'padding', 'palm', 'strap', 'detail'] as const) {
            expect(regions.has(paintUV[key][0])).toBe(true)
          }
          expect(bound).toBeGreaterThan(200)
        }
        geometry.dispose()
        rig.skeleton.dispose()
      }
    }
  }
})

test('Ключи геометрии учитывают высоту гетр и фасон перчаток, перекраска меняет только палитру', () => {
  const config: PlayerConfig = structuredClone(playerConfig)
  const { appearance, kit } = config
  const body = bodyGeometryKey(config)
  const paint = kitTextureKey(kit, appearance)
  appearance.accessories.bootsLaces = '#23efea'
  expect(bodyGeometryKey(config)).toBe(body)
  expect(kitTextureKey(kit, appearance)).not.toBe(paint)
  expect(
    new Set(
      sockHeights.map(height => {
        appearance.accessories.sockHeight = height
        return bodyGeometryKey(config)
      }),
    ).size,
  ).toBe(3)
  kit.goalkeeper = true
  expect(
    new Set(
      gloveDesigns.map(design => {
        appearance.accessories.gloveDesign = design
        return bodyGeometryKey(config)
      }),
    ).size,
  ).toBe(3)
  const before = bodyGeometryKey(config)
  kit.design = updateKit(kit.design, {
    colors: { primary: '#0099ff' },
    printing: { name: { arc: true } },
  })
  expect(bodyGeometryKey(config)).toBe(before)
})
