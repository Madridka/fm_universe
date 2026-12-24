import { CanvasTexture, Color, SRGBColorSpace } from 'three'
import type { PlayerAppearance, PlayerKit, WristbandType } from '../player.config'

// Центры ячеек 64 × 64 в свободном углу атласа. Грани одной зоны читают
// один цвет, поэтому тело и бутсы можно переиспользовать у разных игроков.
export const paintUV = {
  white: [928, 928],
  skin: [864, 864],
  left: [928, 864],
  right: [992, 864],
  leather: [864, 992],
  trim: [928, 992],
  panel: [992, 992],
} satisfies Record<string, [number, number]>

function paints({ skinTone, accessories }: PlayerAppearance) {
  const { wristbandLeft, wristbandRight, wristbandColor, bootsColor } = accessories
  const bands: Record<WristbandType, string> = {
    none: '#ffffff',
    white: '#f5f5f5',
    black: '#191919',
    colored: wristbandColor,
  }
  return {
    skin: skinTone,
    leather: bootsColor,
    left: bands[wristbandLeft],
    right: bands[wristbandRight],
  }
}

export function kitTextureKey(kit: PlayerKit, appearance: PlayerAppearance) {
  return JSON.stringify([kit, paints(appearance)])
}

// Наносим печать на UV самой ткани. Верхняя половина атласа — перед и спина,
// ниже — развёртки двух штанин и рукавов, справа от них — палитра.
export function createKitTexture(kit: PlayerKit, appearance: PlayerAppearance) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  const { shirtColor, shortsColor, accentColor, numberColor, shirtNumber } = kit

  function rect(fill: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
  }

  function lettering(text: string, x: number, y: number, w: number, h: number) {
    ctx.save()
    ctx.font = '160px Impact, "Arial Black", system-ui'
    ctx.letterSpacing = '9px'
    ctx.fillStyle = numberColor
    ctx.textBaseline = 'alphabetic'
    const metrics = ctx.measureText(text)
    ctx.translate(x, y + h)
    ctx.scale(w / metrics.width, h / (metrics.actualBoundingBoxAscent || 116))
    ctx.fillText(text, -metrics.width / 2, 0)
    ctx.restore()
  }

  function number(x: number, y: number, h: number) {
    const text = String(shirtNumber)
    const w = h * (text.length === 1 ? 0.57 : 1.04)
    if (text !== '7') {
      lettering(text, x, y, w, h)
      return
    }
    // Угловатая семёрка с короткой засечкой на перекладине.
    ctx.save()
    ctx.translate(x - w / 2, y)
    ctx.scale(w, h)
    ctx.fillStyle = numberColor
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(1, 0)
    ctx.lineTo(1, 0.18)
    ctx.lineTo(0.47, 1)
    ctx.lineTo(0.12, 1)
    ctx.lineTo(0.69, 0.17)
    ctx.lineTo(0.28, 0.17)
    ctx.lineTo(0.28, 0.26)
    ctx.lineTo(0, 0.26)
    ctx.fill()
    ctx.restore()
  }

  rect('#fff', 0, 0, 1024, 1024)
  rect(shirtColor, 0, 0, 1024, 512)
  const name = kit.shirtName.trim().toUpperCase()
  if (name) lettering(name, 768, 89, Math.min(246, name.length * 33), 41)
  number(768, 149, 232)
  number(256, 210, 136)

  // Небольшой вымышленный щит с шевроном, без спонсорской графики.
  ctx.fillStyle = accentColor
  ctx.beginPath()
  ctx.moveTo(319, 119)
  ctx.lineTo(358, 119)
  ctx.lineTo(356, 149)
  ctx.lineTo(339, 161)
  ctx.lineTo(321, 149)
  ctx.fill()
  ctx.fillStyle = shirtColor
  ctx.beginPath()
  ctx.moveTo(325, 129)
  ctx.lineTo(339, 139)
  ctx.lineTo(352, 129)
  ctx.lineTo(351, 138)
  ctx.lineTo(339, 147)
  ctx.lineTo(326, 138)
  ctx.fill()

  rect(shortsColor, 0, 516, 1024, 308)
  for (const x of [256, 768]) {
    rect(accentColor, x - 14, 516, 10, 285)
    rect(accentColor, x + 4, 516, 10, 285)
  }
  number(158, 707, 77)
  rect(shirtColor, 0, 830, 806, 182)
  rect(accentColor, 330, 830, 14, 146)
  rect(accentColor, 356, 830, 14, 146)
  rect(accentColor, 0, 981, 806, 4)
  rect('rgba(10,14,32,.08)', 0, 988, 806, 10)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  updateKitColors(texture, appearance)
  return texture
}

// Вызывается для отдельного атласа игрока или перед его помещением в кеш.
export function updateKitColors(texture: CanvasTexture, appearance: PlayerAppearance) {
  const ctx = texture.image.getContext('2d')!
  const colors = paints(appearance)
  const highlight = new Color(0x8992a2)
  const palette = {
    ...colors,
    trim: '#' + new Color(colors.leather).lerp(highlight, 0.09).getHexString(),
    panel: '#' + new Color(colors.leather).lerp(highlight, 0.25).getHexString(),
  }
  for (const zone of Object.keys(palette) as (keyof typeof palette)[]) {
    const [u, v] = paintUV[zone]
    ctx.fillStyle = palette[zone]
    ctx.fillRect(u - 32, v - 32, 64, 64)
  }
  texture.needsUpdate = true
}
