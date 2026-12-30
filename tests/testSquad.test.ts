import { expect, test } from 'bun:test'

import { pitch } from '@/game/config/pitch.config'
import { playerCounts, testPlayer, TestSquad } from '@/game/diagnostics/TestSquad'
import { maxSeed } from '@/game/player/appearance'
import { armEquipment } from '@/game/player/geometry/ArmEquipment'

/** Собирает состав команды. */
const squad = (count: number, seed: number) => {
  return Array.from({ length: count }, (_, i) => testPlayer(i, seed))
}

test('Seed воспроизводит все параметры и сохраняет состав при увеличении нагрузки', () => {
  const baseline = squad(44, maxSeed)
  expect(squad(1, 0)[0].config.appearance).not.toEqual(baseline[0].config.appearance)
  for (const count of playerCounts) {
    expect(squad(count, maxSeed)).toEqual(baseline.slice(0, count))
  }
  for (const { x, z } of baseline) {
    expect(Math.abs(x)).toBeLessThan(pitch.length / 2)
    expect(Math.abs(z)).toBeLessThan(pitch.width / 2)
  }
  expect(new Set(baseline.map(({ x, z }) => [x, z].join('/'))).size).toBe(44)
  expect(new Set(baseline.map(({ config }) => config.kit.shirtNumber)).size).toBe(44)
  const players = baseline.slice(0, 22).map(({ config }) => config.appearance)
  expect(new Set(players.map(p => p.bodyType)).size).toBeGreaterThan(1)
  expect(new Set(players.map(p => p.hair.style)).size).toBeGreaterThan(1)
  expect(new Set(players.map(p => JSON.stringify(p.face))).size).toBeGreaterThan(1)
  expect(new Set(players.map(p => JSON.stringify(p.accessories))).size).toBeGreaterThan(1)
})

test('Две зеркальные 4-3-3, вратари с перчатками и три модели бригады в отдельной форме', () => {
  const models = squad(25, 1234)
  for (let i = 0; i < 11; i++) {
    const left = models[i]
    const right = models[i + 11]
    expect(left.x).toBeLessThan(0)
    expect(left.x).toBe(-right.x)
    expect(left.z).toBe(-right.z)
    expect(Math.sin(left.yaw)).toBe(1)
    expect(Math.sin(right.yaw)).toBe(-1)
  }
  for (const team of [models.slice(0, 11), models.slice(11, 22)]) {
    const depths = team.map(({ x }) => Math.abs(x))
    expect(Math.max(...depths.slice(0, 3))).toBeLessThan(Math.min(...depths.slice(3, 6)))
    expect(Math.max(...depths.slice(3, 6))).toBeLessThan(Math.min(...depths.slice(6, 10)))
    const keepers = team.filter(({ config }) => config.kit.goalkeeper)
    expect(keepers).toHaveLength(1)
    const [{ config, x, z }] = keepers
    expect(Math.abs(x)).toBeGreaterThan(pitch.length / 2 - pitch.goalArea.depth)
    expect(Math.abs(z)).toBeLessThan(pitch.goalWidth / 2)
    for (const sign of [-1, 1]) {
      expect(armEquipment(config, sign).gloves).toBe(config.appearance.accessories.gloveDesign)
    }
  }
  const colors = models.map(({ config }) => config.kit.design.colors.primary)
  expect(new Set(colors.slice(0, 22)).size).toBe(4)
  expect(new Set(colors.slice(22)).size).toBe(1)
  expect(new Set(colors).size).toBe(5)
})

test('Пустой состав не создаёт моделей и не подставляет время сборки', () => {
  const group = new TestSquad()
  group.generate(0, 0)
  expect(group.generation).toEqual({ singleMs: null, groupMs: null })
  expect(group.count).toBe(0)
  expect(group.first).toBeUndefined()
  for (const seed of [NaN, -1, maxSeed + 1, 2.5]) expect(() => group.generate(0, seed)).toThrow()
  expect(() => group.generate(100, 0)).toThrow()
  group.dispose()
})
