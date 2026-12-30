import { resolveColor } from '@/game/player/kit/config'

import type { PlayerAppearance, PlayerKit, WristbandType } from '@/game/player/player.config'
import type { CanvasTexture } from 'three'

// Сетка 32 × 32 в свободном углу персонального атласа. Пустая ячейка
// white оставляет видимым общий слой формы и цвет вершин.
export const paintUV = {
  skin: [864, 848],
  left: [832, 848],
  right: [896, 848],
  tapeLeft: [928, 848],
  tapeRight: [960, 848],
  thermal: [992, 848],
  leather: [832, 880],
  trim: [896, 880],
  panel: [928, 880],
  sole: [960, 880],
  laces: [992, 880],
  glove: [832, 912],
  padding: [896, 912],
  palm: [928, 912],
  strap: [960, 912],
  detail: [992, 912],
  white: [928, 944],
} satisfies Record<string, [number, number]>

// Персональная повязка занимает свободную полосу под шортами. D — расстояние
// от плеча в выкройке рукава, не зависящее от длины руки.
/** Определяет координаты текстуры повязки. */
export const captainUV = (index: number, d: number, sign: number): [number, number] => {
  const u = 8 + (sign > 0 ? index : 12 - index) * 65
  const v = 840 + (Math.max(0.133, Math.min(0.26, d)) - 0.133) * 1300
  return [u, v]
}

/** Подбирает цвета элементов. */
const paints = (
  { skinTone, accessories: a }: PlayerAppearance,
  { design, goalkeeper }: PlayerKit,
) => {
  const bands: Record<WristbandType, string> = {
    none: '#ffffff',
    white: '#f5f5f5',
    black: '#191919',
    colored: a.wristbandColor,
  }
  return {
    skin: skinTone,
    left: bands[a.wristbandLeft],
    right: bands[a.wristbandRight],
    tapeLeft: a.tapeLeftColor,
    tapeRight: a.tapeRightColor,
    thermal:
      a.thermal && a.thermalLinked
        ? resolveColor(design.colors, design.jersey.color)
        : a.thermalColor,
    leather: a.bootsColor,
    trim: a.bootsSecondary,
    panel: a.bootsDetail,
    sole: a.bootsSole,
    laces: a.bootsLaces,
    glove: goalkeeper ? a.glovePrimary : a.fieldGloveColor,
    padding: a.gloveSecondary,
    palm: a.glovePalm,
    strap: a.gloveStrap,
    detail: a.gloveDetail,
  }
}

/** Строит ключ палитры. */
export const paletteKey = (appearance: PlayerAppearance, kit: PlayerKit) => {
  const a = appearance.accessories
  return [
    paints(appearance, kit),
    a.captain && [
      a.captainSide,
      a.captainColor,
      a.captainSecondary,
      a.captainLetter && a.captainInk,
    ],
  ]
}

/** Обновляет палитру комплекта. */
export const updateKitColors = (
  texture: CanvasTexture,
  appearance: PlayerAppearance,
  kit: PlayerKit,
) => {
  const ctx = texture.image.getContext('2d')!
  const palette = paints(appearance, kit)
  for (const zone of Object.keys(palette) as (keyof typeof palette)[]) {
    const [u, v] = paintUV[zone]
    ctx.fillStyle = palette[zone]
    ctx.fillRect(u - 16, v - 16, 32, 32)
  }
  const a = appearance.accessories
  ctx.clearRect(0, 832, 800, 192)
  if (a.captain) {
    const [x, y] = captainUV(3, 0.205, a.captainSide === 'left' ? 1 : -1)
    ctx.fillStyle = a.captainSecondary
    ctx.fillRect(0, y - 39, 800, 78)
    ctx.fillStyle = a.captainColor
    ctx.fillRect(0, y - 32, 800, 64)
    if (a.captainLetter) {
      ctx.save()
      ctx.strokeStyle = a.captainInk
      ctx.lineWidth = 11
      ctx.beginPath()
      ctx.ellipse(x, y, 21, 17, 0, 0.21 * Math.PI, 1.79 * Math.PI)
      ctx.stroke()
      ctx.restore()
    }
  }
  texture.needsUpdate = true
}
