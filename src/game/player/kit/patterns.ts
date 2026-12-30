import { resolveColor, supportsSleevePattern } from '@/game/player/kit/config'
import { jerseyMargin, jerseyWidth } from '@/game/player/kit/layout'

import type { FootballKitConfig, JerseyPatternConfig } from '@/game/player/kit/config'

type Context = CanvasRenderingContext2D
const faceSize = 512

// Шаг задаётся относительно периода 1/count. При стандартном шаге раппорт
// занимает всё полотно, при меньшем полосы собираются ближе к центру.
/** Рисует последовательность полос. */
const stripes = (ctx: Context, pattern: JerseyPatternConfig, height: number) => {
  const { type, width, ratio, count, gap, offsetX, offsetY, double } = pattern
  const horizontal = type === 'horizontal'
  const pair = type === 'pinstripes' && double
  const span = type === 'vertical' ? width : width + gap
  const pitch = span / count
  const thickness = type === 'vertical' ? (pitch * ratio) / 100 : width / count
  const start = 50 + (horizontal ? offsetY : offsetX) - ((count - 1) * pitch) / 2
  // Продолжаем смещённый рисунок на противоположном краю. Если раппорт
  // увеличен сверх размера полотна, не накладываем его копии друг на друга.
  const repeat = Math.max(100, span)
  for (let shift = -repeat; shift < height + 50; shift += repeat) {
    for (let i = 0; i < count; i++) {
      const x = start + i * pitch + shift - thickness / 2
      if (horizontal) ctx.fillRect(0, x, 100, thickness)
      else if (pair) {
        const distance = Math.min(thickness, pitch * 0.24)
        ctx.fillRect(x - distance, 0, thickness, height)
        ctx.fillRect(x + distance, 0, thickness, height)
      } else ctx.fillRect(x, 0, thickness, height)
    }
  }
}

/** Формирует шахматный узор. */
const checker = (ctx: Context, pattern: JerseyPatternConfig, height: number) => {
  const { columns, rows, scale, offsetX, offsetY } = pattern
  const w = scale / columns
  const h = scale / rows
  if (w < 1 || h < 1) return
  // По умолчанию на боковой шов приходятся две половины одной клетки.
  const left = 50 - scale / 2 - w / 2 + offsetX
  const top = 50 - scale / 2 + offsetY
  for (let row = Math.floor(-top / h); top + row * h < height; row++) {
    for (let col = Math.floor(-left / w); left + col * w < 100; col++) {
      if ((col + row) % 2 !== 0) ctx.fillRect(left + col * w, top + row * h, w, h)
    }
  }
}

/** Задаёт переход цветов. */
const gradient = (
  ctx: Context,
  pattern: JerseyPatternConfig,
  base: string,
  ink: string,
  height: number,
) => {
  const { direction, start, end, invert } = pattern
  const from = invert ? 100 - start : start
  const to = invert ? 100 - end : end
  const dx = direction === 'vertical' ? 0 : 1
  const dy = direction === 'horizontal' ? 0 : 1
  const fill = ctx.createLinearGradient(from * dx, from * dy, to * dx, to * dy)
  fill.addColorStop(0, base)
  fill.addColorStop(1, ink)
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, 100, height)
}

// Линии выходят за границы выкройки, чтобы срез на боковом шве
// не зависел от угла диагонали или толщины окантовки.
/** Формирует полосу. */
const band = (ctx: Context, p: JerseyPatternConfig, ink: string, trim: string) => {
  const { type, width, border, borderWidth, offsetX, offsetY, depth, double } = p
  const edge = border ? borderWidth : 0
  ctx.beginPath()
  if (type === 'chest') {
    ctx.moveTo(0, offsetY)
    ctx.lineTo(100, offsetY)
  } else if (type === 'chevron') {
    const slope = depth / 38
    const distance = (width + 2 * edge + 3) * Math.hypot(1, slope)
    for (let i = 0; i < (double ? 2 : 1); i++) {
      const point = offsetY + depth + i * distance
      ctx.moveTo(-20, point - slope * 70)
      ctx.lineTo(50, point)
      ctx.lineTo(120, point - slope * 70)
    }
  } else {
    const slope = type === 'center' ? 0 : p.direction === 'reverse' ? -0.68 : 0.68
    ctx.moveTo(50 + offsetX - slope * 80, -30)
    ctx.lineTo(50 + offsetX + slope * 80, 130)
  }
  if (edge) {
    ctx.strokeStyle = trim
    ctx.lineWidth = width + 2 * edge
    ctx.stroke()
  }
  ctx.strokeStyle = ink
  ctx.lineWidth = width
  ctx.stroke()
}

// Одно полотно 512 × 512 в координатах атласа. Сами размеры рисунка —
// в процентах. Тот же генератор используется для рукавов и миниатюр.
/** Наносит узор формы. */
export const drawPattern = (ctx: Context, { colors, jersey }: FootballKitConfig, height = 100) => {
  const p = jersey.pattern
  const swap = p.invert && p.type !== 'gradient'
  const base = resolveColor(colors, swap ? p.color : jersey.color)
  const ink = resolveColor(colors, swap ? jersey.color : p.color)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, faceSize, (faceSize * height) / 100)
  ctx.clip()
  ctx.scale(faceSize / 100, faceSize / 100)
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 100, height)
  ctx.fillStyle = ink
  switch (p.type) {
    case 'solid':
      break
    case 'vertical':
    case 'horizontal':
    case 'pinstripes':
      stripes(ctx, p, height)
      break
    case 'halves':
      ctx.fillRect(50 + p.offsetX, 0, 50 - p.offsetX, 100)
      break
    case 'checker':
      checker(ctx, p, height)
      break
    case 'gradient':
      gradient(ctx, p, base, ink, height)
      break
    case 'chest':
    case 'center':
    case 'sash':
    case 'chevron':
      band(ctx, p, ink, resolveColor(colors, p.borderColor))
      break
  }
  ctx.restore()
}

/** Рисует развёртку футболки. */
export const drawJersey = (ctx: Context, kit: FootballKitConfig) => {
  const { colors, jersey } = kit
  const { side, back } = jersey
  const base = resolveColor(colors, jersey.color)
  const scale = jerseyWidth / faceSize
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.save()
  ctx.translate(jerseyMargin, 0)
  ctx.scale(scale, 1)
  drawPattern(ctx, kit)
  ctx.restore()

  // Продлеваем крайние столбцы на припуски под фильтрацию вблизи швов.
  const right = jerseyMargin + jerseyWidth
  ctx.drawImage(ctx.canvas, jerseyMargin, 0, 1, faceSize, 0, 0, jerseyMargin, faceSize)
  ctx.drawImage(ctx.canvas, right - 1, 0, 1, faceSize, right, 0, jerseyMargin, faceSize)

  ctx.fillStyle = base
  if (back === 'solid') ctx.fillRect(faceSize, 0, faceSize, faceSize)
  else {
    ctx.save()
    // На спине U направлена в обратную сторону. Копируем готовое полотно
    // зеркально, чтобы на обоих швах совпало даже сглаживание диагонали.
    ctx.translate(2 * faceSize, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(ctx.canvas, 0, 0, faceSize, faceSize, 0, 0, faceSize, faceSize)
    ctx.restore()
    if (back === 'patch') ctx.fillRect(768 - 150 * scale, 72, 300 * scale, 330)
  }
  if (side.type !== 'none') {
    const width = jerseyMargin + (jerseyWidth * side.width * (side.type === 'panel' ? 2 : 1)) / 100
    ctx.fillStyle = resolveColor(colors, side.color)
    ctx.fillRect(0, 0, width, faceSize)
    ctx.fillRect(faceSize - width, 0, 2 * width, faceSize)
    ctx.fillRect(2 * faceSize - width, 0, width, faceSize)
  }
  ctx.restore()
}

// Силуэт в координатах 160 × 140. Печать конкретного игрока не перекрывает
// рисунок в маленьких образцах.
/** Рисует миниатюру комплекта. */
export const drawKitThumbnail = (canvas: HTMLCanvasElement, kit: FootballKitConfig) => {
  const ctx = canvas.getContext('2d')!
  const { colors, jersey } = kit
  const { sleeves, side, collar, shoulder } = jersey
  const { cuff } = sleeves
  const shape = new Path2D(
    'M59 8 Q80 15 101 8 L128 19 Q134 22 137 28 L154 57 L130 71 L118 52 L120 130 Q80 136 40 130 L42 52 L30 71 L6 57 L23 28 Q26 22 32 19 Z',
  )
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.scale(canvas.width / 160, canvas.height / 140)
  ctx.strokeStyle = '#ffffff52'
  ctx.lineWidth = 2
  ctx.stroke(shape)
  ctx.clip(shape)
  ctx.save()
  ctx.translate(22, 6)
  ctx.scale(116 / faceSize, 130 / faceSize)
  drawPattern(ctx, kit)
  const repeat = sleeves.repeat && supportsSleevePattern(jersey.pattern.type)
  if (repeat) {
    ctx.translate(-faceSize, 0)
    drawPattern(ctx, kit)
    ctx.translate(2 * faceSize, 0)
    drawPattern(ctx, kit)
  }
  ctx.restore()
  for (const mirror of [false, true]) {
    ctx.save()
    if (mirror) {
      ctx.translate(160, 0)
      ctx.scale(-1, 1)
    }
    if (side.type !== 'none') {
      ctx.fillStyle = resolveColor(colors, side.color)
      ctx.fillRect(40, 52, 1 + side.width * (side.type === 'panel' ? 1.6 : 0.8), 82)
    }
    if (!repeat) {
      ctx.fillStyle = resolveColor(colors, sleeves.color)
      ctx.fill(new Path2D('M0 0 H51 Q39 28 42 53 L31 77 H0 Z'))
    }
    if (shoulder.type !== 'none') {
      ctx.save()
      ctx.strokeStyle = resolveColor(colors, shoulder.color)
      ctx.lineWidth = Math.max(2, shoulder.width / 4) * (shoulder.type === 'panel' ? 3 : 1)
      ctx.setLineDash([0.85 * shoulder.length, 100])
      const count = shoulder.type === 'triple' ? 3 : shoulder.type === 'double' ? 2 : 1
      const step = (ctx.lineWidth + shoulder.gap / 4) * 0.75
      const line = new Path2D('M60 10 L32 22 L8 63')
      for (let i = 0; i < count; i++) {
        ctx.stroke(line)
        ctx.translate(step, step)
      }
      ctx.restore()
    }
    if (cuff.type !== 'none') {
      ctx.translate(6, 57)
      ctx.rotate(Math.PI / 6)
      const height = Math.max(2, cuff.thickness / 4) * (cuff.type === 'wide' ? 2 : 1)
      ctx.fillStyle = resolveColor(colors, cuff.color)
      ctx.fillRect(-1, -height, 30, height)
      if (cuff.type === 'double') {
        ctx.fillStyle = resolveColor(colors, cuff.secondary)
        ctx.fillRect(-1, -2 * height - cuff.gap / 4, 30, height)
      }
    }
    ctx.restore()
  }
  const neck = new Path2D(collar.type === 'round' ? 'M59 7 Q80 43 101 7' : 'M59 7 L80 30 L101 7')
  ctx.lineWidth = 6 * collar.thickness
  if (collar.trim) {
    ctx.strokeStyle = resolveColor(colors, collar.trimColor)
    ctx.lineWidth += 5
    ctx.stroke(neck)
    ctx.lineWidth -= 5
  }
  ctx.strokeStyle = resolveColor(colors, collar.color)
  ctx.stroke(neck)
  ctx.fillStyle = '#101a32'
  ctx.fill(neck)
  if (collar.type === 'polo') {
    ctx.fillStyle = resolveColor(colors, collar.color)
    ctx.fill(new Path2D('M59 7 L55 28 L78 23 Z M101 7 L105 28 L82 23 Z'))
  }
  ctx.restore()
}
