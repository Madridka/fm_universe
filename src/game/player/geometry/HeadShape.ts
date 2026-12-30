import { MathUtils } from 'three'

import type { FaceShape, JawShape } from '@/game/player/player.config'

// Смещения внешних контуров в мм. Макушка и точка крепления головы лежат
// на прежней высоте. Уши сдвигаются целиком, внутренний контур губ не растягивается.
const shapes = {
  oval: { temple: 0, cheek: 0, chin: 0, length: 0, volume: 0 },
  round: { temple: 3, cheek: 6, chin: 3, length: -6, volume: 3 },
  square: { temple: 5, cheek: 3, chin: 7, length: -1, volume: 1 },
  long: { temple: -2, cheek: -3, chin: -2, length: 9, volume: 0 },
  wide: { temple: 7, cheek: 9, chin: 4, length: 0, volume: 2 },
  narrow: { temple: -6, cheek: -6, chin: -5, length: 3, volume: 0 },
}

const jaws = {
  standard: { width: 0, corner: 0, depth: 0 },
  wide: { width: 6, corner: 2, depth: 1 },
  narrow: { width: -6, corner: -1, depth: -1 },
  square: { width: 7, corner: 7, depth: 3 },
}

export type Coordinates = [x: number, y: number, z: number]

/** Деформирует координаты в миллиметрах относительно сустава головы. Симметричная маска по оси X сохраняет форму внутренних контуров глаз и губ. */
export const headContour = (shape: FaceShape, jaw: JawShape = 'standard') => {
  const { temple, cheek, chin, length, volume } = shapes[shape]
  const { width, corner, depth } = jaws[jaw]
  const { smoothstep, lerp } = MathUtils
  return (x: number, y: number, z: number): Coordinates => {
    if (shape === 'oval' && jaw === 'standard') return [x, y, z]
    const side = Math.abs(x)
    const jawMask = (1 - smoothstep(y, -26, 19)) * smoothstep(z, -30, 18)
    const outer = smoothstep(side, 25, 68)
    const bone = lerp(cheek, temple, smoothstep(y, 48, 116))
    const sideShift = bone * (1 - 0.65 * smoothstep(y, 120, 179))
    const chinShift = (chin + width) * smoothstep(side, 0, 40)
    const lower = 1 - smoothstep(y, -18, 30)
    const offset = lerp(sideShift * outer, chinShift, jawMask)
    // Внутренние контуры перемещаются целиком. В переходных полосах
    // к ним плавно подводим скулы, лоб и челюсть.
    const mouth =
      smoothstep(z, 74, 80) *
      (1 - smoothstep(side, 25, 33)) *
      smoothstep(y, -18, -9) *
      (1 - smoothstep(y, 6, 12))
    const eye =
      smoothstep(z, 67, 79) *
      smoothstep(side, 7, 16) *
      (1 - smoothstep(side, 48, 61)) *
      smoothstep(y, 49, 57) *
      (1 - smoothstep(y, 77, 89))
    const ear =
      smoothstep(side, 64, 68) *
      smoothstep(z, -30, -20) *
      (1 - smoothstep(z, 14, 21)) *
      smoothstep(y, 17, 23) *
      (1 - smoothstep(y, 84, 101))
    const shift = lerp(lerp(offset, cheek * 0.18, eye), cheek, ear)
    // Сохраняем объём боковой поверхности от рта до скулы и плавно
    // переходим в неизменённую область глазницы выше неё.
    const cheekMask =
      smoothstep(side, 24, 45) *
      smoothstep(z, 29, 65) *
      smoothstep(y, -13, 16) *
      (1 - smoothstep(y, 28, 56))
    return [
      x + Math.sign(x) * shift * (1 - mouth),
      y -
        (length * lerp(lower, 0.7, mouth) * smoothstep(z, -31, 51) + corner * jawMask * outer) *
          (1 - ear),
      z + (volume * cheekMask + depth * jawMask * (1 - outer)) * (1 - mouth),
    ]
  }
}
