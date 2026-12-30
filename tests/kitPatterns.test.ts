import { expect, test } from 'bun:test'

import { createBodyGeometry } from '@/game/player/geometry/BodyGeometry'
import {
  atlasSize,
  jerseyMargin,
  rightSleeveOffset,
  sleeveLayout,
  sleevePatternHeight,
  sleevePatternTop,
  sleeveTop,
  sleeveWidth,
} from '@/game/player/kit/layout'
import { bodyTypes, playerConfig, sleeveTypes } from '@/game/player/player.config'
import { createRig } from '@/game/player/PlayerSkeleton'

test('Оба края каждого бокового шва совпадают по положению, высоте рисунка и весам костей', () => {
  for (const bodyType of bodyTypes) {
    for (const height of [1.6, 2.05]) {
      const config = structuredClone(playerConfig)
      Object.assign(config.appearance, { bodyType, height })
      const rig = createRig(config.appearance)
      const geometry = createBodyGeometry(rig, config)
      const { uv1, position, skinIndex, skinWeight } = geometry.attributes
      /** Определяет границу участка. */
      const edge = (u: number) => {
        const points: number[][] = []
        for (let i = 0; i < uv1.count; i++) {
          if (uv1.getX(i) * atlasSize.width !== u || (1 - uv1.getY(i)) * atlasSize.height >= 512)
            continue
          points.push([
            uv1.getY(i),
            position.getX(i),
            position.getY(i),
            position.getZ(i),
            skinIndex.getX(i),
            skinIndex.getY(i),
            skinWeight.getX(i),
            skinWeight.getY(i),
          ])
        }
        return points.sort(([a], [b]) => a - b)
      }
      for (const u of [jerseyMargin, 512 - jerseyMargin]) {
        const front = edge(u)
        expect(front.length).toBeGreaterThan(1)
        expect(edge(atlasSize.width - u)).toEqual(front)
      }
      geometry.dispose()
      rig.skeleton.dispose()
    }
  }
})

test('Высота полос на окате и на груди совпадает у каждой парной вершины проймы', () => {
  for (const bodyType of bodyTypes) {
    for (const sleeveType of sleeveTypes) {
      const config = structuredClone(playerConfig)
      config.appearance.bodyType = bodyType
      config.appearance.accessories.sleeveType = sleeveType
      const rig = createRig(config.appearance)
      const geometry = createBodyGeometry(rig, config)
      const { uv, uv1, position } = geometry.attributes
      /** Определяет расположение объекта. */
      const location = (i: number) =>
        [position.getX(i), position.getY(i), position.getZ(i)].join('/')
      /** Вычисляет вертикальную координату узора. */
      const patternV = (i: number) => (1 - uv1.getY(i)) * atlasSize.height
      const torso = new Map<string, number>()
      for (let i = 0; i < position.count; i++) {
        if (patternV(i) < 512) torso.set(location(i), patternV(i))
      }
      let matches = 0
      for (let i = 0; i < position.count; i++) {
        if ((1 - uv.getY(i)) * 1024 !== 842) continue
        const v = torso.get(location(i))
        if (v === undefined) continue // Середина шва примыкает к воротнику.
        const top = sleeveTop + (position.getX(i) < 0 ? rightSleeveOffset : 0)
        const sleeveV = ((patternV(i) - top + sleevePatternTop) * 512) / sleevePatternHeight
        expect(sleeveV).toBeCloseTo(v, 3)
        matches++
      }
      expect(matches).toBe(24)
      geometry.dispose()
      rig.skeleton.dispose()
    }
  }
})

test('Треугольники не пересекают припуски, печать и оба варианта рукавов совмещены с тканью', () => {
  for (const sleeveType of sleeveTypes) {
    const config = structuredClone(playerConfig)
    config.appearance.accessories.sleeveType = sleeveType
    const rig = createRig(config.appearance)
    const geometry = createBodyGeometry(rig, config)
    const { uv, uv1, position } = geometry.attributes
    expect(uv1.count).toBe(position.count)
    expect(uv1.array.every(v => v >= 0 && v <= 1)).toBe(true)
    const { x, length } = sleeveLayout[sleeveType]
    let hems = 0
    const panels: number[] = []
    for (let i = 0; i < uv.count; i++) {
      const u = uv1.getX(i) * atlasSize.width
      const v = (1 - uv1.getY(i)) * atlasSize.height
      const printV = (1 - uv.getY(i)) * 1024
      const panel = Math.floor(u / 512)
      panels.push(v < 512 ? panel : -1)
      if (v < 512) {
        expect(u % 512).toBeGreaterThanOrEqual(jerseyMargin)
        expect(u % 512).toBeLessThanOrEqual(512 - jerseyMargin)
        const center = panel * 512 + 256
        const relativeU = (uv.getX(i) * 1024 - center) / 256
        expect(u).toBeCloseTo(center + relativeU * (256 - jerseyMargin), 4)
        expect(v).toBeCloseTo(printV, 3)
      }
      if (printV === 995) {
        expect(u).toBeGreaterThanOrEqual(x)
        expect(u).toBeLessThanOrEqual(x + sleeveWidth)
        const top = sleeveTop + (position.getX(i) < 0 ? rightSleeveOffset : 0)
        expect(v).toBeCloseTo(top + length, 3)
        hems++
      }
    }
    expect(hems).toBeGreaterThan(0)
    const indices = geometry.index!.array
    for (let i = 0; i < indices.length; i += 3) {
      expect(panels[indices[i]]).toBe(panels[indices[i + 1]])
      expect(panels[indices[i]]).toBe(panels[indices[i + 2]])
    }
    geometry.dispose()
    rig.skeleton.dispose()
  }
})
