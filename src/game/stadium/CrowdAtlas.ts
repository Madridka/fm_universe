import { CanvasTexture, Color, SRGBColorSpace } from 'three'

import { crowdConfig as palette } from '@/game/config/crowd.config'

// Соседние ячейки каждой пары показывают одного человека спереди и со спины.
export const atlas = { columns: 10, rows: 10, width: 88, height: 184, sole: 180 }

const shade = 'rgba(11, 12, 39, .33)'
const glint = 'rgba(255, 246, 230, .17)'
type Pose = 'lap' | 'clap' | 'cheer' | 'scarf' | 'wave'

/** Выбирает позу для текущего режима. */
const choosePose = (roll: number): Pose => {
  if (roll < 0.025) return 'scarf'
  if (roll < 0.08) return 'cheer'
  if (roll < 0.18) return 'wave'
  if (roll < 0.36) return 'clap'
  return 'lap'
}

/** Подбирает оформление зрителя. */
const fanStyle = (random: () => number) => {
  /** Выбирает элемент набора. */
  const pick = (items: string[]) => items[Math.floor(random() * items.length)]
  const pose = choosePose(random())
  const shirt = pick(random() < 0.05 ? palette.accents : palette.shirts)
  const { r, g, b } = new Color(shirt)
  const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722
  return {
    pose,
    shirt,
    trim: luminance > 0.4 ? '#2241af' : '#f5f4fa',
    stripes: random() < 0.17,
    skin: pick(palette.skin),
    hair: pick(palette.hair),
    haircut: Math.floor(random() * 5),
    lean: random() * 6 - 3,
    mirror: random() < 0.5,
  }
}

/** Рисует зрителя в атласе. */
const drawFan = (
  ctx: CanvasRenderingContext2D,
  fan: ReturnType<typeof fanStyle>,
  back: boolean,
) => {
  const { shirt, trim, skin, hair, pose } = fan
  /** Формирует многоугольник. */
  const polygon = (color: string, ...points: number[]) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
    ctx.fill()
  }
  /** Формирует прямоугольную область. */
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  /** Собирает сегменты конечности. */
  const limb = (color: string, width: number, x: number, y: number, ex: number, ey: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(ex, ey)
    ctx.stroke()
  }

  ctx.scale(fan.mirror === back ? 1 : -1, 1)
  // Нижняя часть силуэта совпадает со сгибами профиля на уровне колен и талии.
  for (const sign of [-1, 1]) {
    ctx.save()
    ctx.scale(sign, 1)
    polygon('#282e4c', -1, 120, 15, 118, 20, 133, 16, 174, 7, 174, 5, 140, -1, 134)
    polygon('#535573', 1, 124, 15, 122, 19, 134, 5, 137)
    polygon(shade, 5, 137, 11, 135, 11, 174, 7, 174)
    polygon('#121525', 7, 170, 17, 170, 23, 176, 21, 179, 7, 178)
    ctx.restore()
  }

  polygon(shirt, -21, 81, -7, 74, 7, 74, 21, 81, 16, 103, 17, 126, -17, 126, -16, 101)
  if (fan.stripes && !back) {
    rect(trim, -12, 79, 6, 46)
    rect(trim, 6, 79, 6, 46)
  }
  polygon(shade, -18, 86, -9, 111, 12, 123, -17, 126)
  polygon(shade, 19, 83, 16, 107, 17, 126, 8, 124)
  polygon(glint, -16, 79, 10, 77, -2, 106)
  polygon(trim, -9, 75, 0, 83, 9, 75)
  if (!back) polygon(trim, 7, 85, 12, 85, 12, 90, 9, 92, 7, 90)
  polygon(skin, -5, 66, 5, 66, 6, 76, 0, 80, -6, 76)
  polygon(shade, -5, 66, 5, 66, 6, 76, 0, 80, -6, 76)

  ctx.save()
  ctx.translate(fan.lean, 0)
  rect(skin, -10, 58, 20, 6)
  polygon(skin, -9, 52, -5, 47, 6, 47, 9, 54, 7, 67, 3, 72, -4, 72, -8, 66)
  polygon(shade, -8, 54, -3, 61, -2, 68, 3, 72, -4, 72, -8, 66)
  if (!back) {
    rect('#332331', -6, 58, 4, 2)
    rect('#332331', 2, 58, 4, 2)
    polygon(shade, 0, 59, 2, 64, -1, 64)
    rect('#562c2a', -2, 66, 5, pose === 'lap' ? 1 : 3)
  }
  const edge = back ? 68 : 54
  polygon(hair, -9, 59, -10, 50, -5, 45, 6, 45, 10, 50, 9, 59, 6, edge, -7, edge)
  if (fan.haircut === 1) polygon(hair, -10, 52, -6, 42, 0, 45, 7, 41, 10, 52, -4, 56)
  if (fan.haircut === 2) polygon(hair, -11, 52, -7, 44, 3, 43, 9, 50, -9, 57, -8, 74, -12, 77)
  if (fan.haircut === 3 && !back)
    polygon(hair, -8, 61, -4, 69, 4, 69, 8, 61, 6, 70, 2, 73, -4, 72, -7, 69)
  if (fan.haircut === 4) {
    polygon(trim, -10, 54, -8, 46, 1, 44, 9, 47, 10, 54)
    rect(shirt, -11, 52, 23, 3)
  }
  polygon(glint, -9, 49, -4, 45, 6, 46, 0, 50)
  ctx.restore()

  for (const sign of [-1, 1]) {
    ctx.save()
    ctx.scale(sign, 1)
    const raised = pose === 'cheer' || pose === 'scarf' || (pose === 'wave' && sign > 0)
    const clap = pose === 'clap'
    const elbow = raised ? 30 : 23
    const elbowY = raised ? 57 : 105
    const fist = raised ? (pose === 'scarf' ? 31 : 36) : clap ? 4 : 15
    const fistY = raised ? 30 : clap ? 88 : 130
    limb(skin, 8, 17, 81, elbow, elbowY)
    limb(shirt, 13, 16, 80, (elbow + 16) / 2, (elbowY + 80) / 2)
    limb(
      trim,
      2,
      (elbow + 16) / 2 - 5,
      (elbowY + 80) / 2 + (raised ? -2 : 2),
      (elbow + 16) / 2 + 5,
      (elbowY + 80) / 2 + (raised ? 2 : -2),
    )
    if (!back || raised) {
      limb(skin, 8, elbow, elbowY, fist, fistY)
      limb(shade, 3, elbow - 3, elbowY, fist - 2, fistY)
      rect(skin, fist - 4, fistY - 5, 8, 10)
      rect(glint, fist - 4, fistY - 5, 6, 3)
    }
    ctx.restore()
  }
  if (pose === 'scarf') {
    rect('#1536bc', -36, 24, 72, 10)
    for (let x = -33; x < 36; x += 12) rect('#f3f6ff', x, 24, 6, 10)
  }
}

/** Объединяет варианты зрителей в атлас. */
export const createCrowdAtlas = (random: () => number) => {
  const canvas = document.createElement('canvas')
  canvas.width = atlas.width * atlas.columns * 2
  canvas.height = atlas.height * atlas.rows
  const ctx = canvas.getContext('2d')!
  ctx.lineCap = 'round'
  for (let row = 0; row < atlas.rows; row++) {
    for (let column = 0; column < atlas.columns; column++) {
      const style = fanStyle(random)
      for (const side of [0, 1]) {
        ctx.save()
        ctx.translate((column * 2 + side + 0.5) * atlas.width, row * atlas.height)
        drawFan(ctx, style, side === 1)
        ctx.restore()
      }
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}
