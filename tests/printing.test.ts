import { expect, test } from 'bun:test'

import { defaultKit, updateKit } from '@/game/player/kit/config'
import { crestPlacements, kitFonts } from '@/game/player/kit/markings'
import { brandingArea, fitPrint, letteringAreas } from '@/game/player/kit/printLayout'
import { inkKey, kitTextureKey } from '@/game/player/materials/KitTexture'
import { teamTextureKey } from '@/game/player/materials/TeamTexture'
import { playerConfig } from '@/game/player/player.config'

import type { KitPrinting } from '@/game/player/kit/markings'

test('При крайних смещениях и масштабе печать не выходит за границы своего участка', () => {
  const branding = defaultKit.branding.map(b => ({ ...b, enabled: true }))
  for (const placement of Object.keys(crestPlacements) as (keyof typeof crestPlacements)[]) {
    const crest = branding.find(b => b.id === 'crest')!
    crest.placement = placement
    const print = letteringAreas(branding)
    const areas = branding.map(b => brandingArea(b, branding))
    const main = brandingArea(
      branding.find(b => b.id === 'main')!,
      branding,
    )
    expect(main.y + main.height / 2).toBeLessThan(print.chest.y - print.chest.height / 2)
    expect(print.name.y + print.name.height / 2).toBeLessThan(print.back.y - print.back.height / 2)
    for (const area of [...areas, ...Object.values(print)]) {
      for (const offset of [-100, 0, 100]) {
        for (const [width, height] of [
          [4, 8],
          [1, 2048],
          [2048, 1],
          [800, 700],
        ]) {
          const fit = fitPrint(area, width, height, { offsetX: offset, offsetY: -offset })
          expect(fit.width / fit.height).toBeCloseTo(width / height, 5)
          expect(2 * Math.abs(fit.x - area.x) + fit.width).toBeLessThanOrEqual(area.width + 1e-6)
          expect(2 * Math.abs(fit.y - area.y) + fit.height).toBeLessThanOrEqual(area.height + 1e-6)
        }
      }
    }
  }
})

test('Участки печати независимы, цвета обновляются без перерисовки маски, эмблема общая', () => {
  const { appearance, kit } = playerConfig
  /** Формирует маску участка. */
  const mask = (design: typeof defaultKit) => kitTextureKey({ ...kit, design }, appearance)
  const initial = mask(defaultKit)
  const atlas = teamTextureKey(defaultKit)
  for (const part of Object.keys(defaultKit.printing) as (keyof KitPrinting)[]) {
    const hide = updateKit(defaultKit, { printing: { [part]: { enabled: false } } })
    expect(mask(hide)).not.toEqual(initial)
    expect(teamTextureKey(hide)).toBe(atlas)
    const colored = updateKit(defaultKit, { printing: { [part]: { outlineColor: 'accent' } } })
    expect(mask(colored)).toBe(initial)
    expect(inkKey(colored)).not.toBe(inkKey(defaultKit))
    expect(
      new Set(
        Object.keys(kitFonts).map(font =>
          mask(updateKit(defaultKit, { printing: { [part]: { font } } })),
        ),
      ).size,
    ).toBe(4)
  }
  const branding = defaultKit.branding.map(b => ({ ...b, scale: 50 }))
  const crest = updateKit(defaultKit, { branding })
  expect(teamTextureKey(crest)).not.toBe(atlas)
  expect(mask(crest)).toBe(initial)
  const sponsors = updateKit(crest, { branding: branding.map(b => ({ ...b, enabled: true })) })
  expect(mask(sponsors)).not.toBe(initial)
})
