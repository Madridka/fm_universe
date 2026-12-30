import { fitPrint, letteringAreas } from '@/game/player/kit/printLayout'

import type { PrintStyle } from '@/game/player/kit/markings'
import type { PrintArea } from '@/game/player/kit/printLayout'
import type { PlayerKit } from '@/game/player/player.config'

type Context = CanvasRenderingContext2D
const fonts = {
  classic: '900 100px Impact, "Arial Black", Arial, sans-serif',
  modern: 'bold 100px "Trebuchet MS", Verdana, sans-serif',
  condensed: 'bold 100px "Arial Narrow", "DejaVu Sans Condensed", sans-serif',
  retro: 'bold 100px Georgia, "Times New Roman", serif',
}

// Два начертания с собственными контурами. Ширина штрихов и фасок
// задаётся при построении глифа, без растяжения готовой маски текста.
/** Определяет разряды числа. */
const digits = (w: number, t: number, c: number) => {
  const end = w - c
  const right = w - t
  const frame = `M0 ${c} L${c} 0 H${end} L${w} ${c} V${100 - c} L${end} 100 H${c} L0 ${100 - c} Z`
  const top = `M${t} 17 H${right} V42 H${t} Z`
  const bottom = `M${t} 58 H${right} V83 H${t} Z`
  return [
    frame + `M${t} 17 H${right} V83 H${t} Z`,
    `M0 19 L${w - t} 0 H${w} V100 H${right} V23 L0 40 Z`,
    `M0 ${c} L${c} 0 H${end} L${w} ${c} V52 L${t} 68 V83 H${w} V100 H0 V55 L${right} 39 V17 H${t} V29 H0 Z`,
    `M0 0 H${end} L${w} ${c} V42 L${end} 50 L${w} 58 V${100 - c} L${end} 100 H0 V83 H${right} V58 H${t} V42 H${right} V17 H0 Z`,
    `M0 57 L${t} 0 H${2 * t} L${t} 57 H${right} V30 H${w} V100 H${right} V73 H0 Z`,
    `M0 0 H${w} V17 H${t} V40 H${end} L${w} 52 V${100 - c} L${end} 100 H0 V83 H${right} V57 H0 Z`,
    `M0 ${c} L${c} 0 H${w} V17 H${t} V42 H${end} L${w} 53 V${100 - c} L${end} 100 H${c} L0 ${100 - c} Z` +
      bottom,
    `M0 0 H${w} V17 L${t} 100 H0 L${right} 17 H0 Z`,
    frame + top + bottom,
    `M0 ${c} L${c} 0 H${end} L${w} ${c} V${100 - c} L${end} 100 H0 V83 H${right} V58 H${c} L0 47 Z` +
      top,
  ]
}

const modern = digits(70, 19, 13)
const condensed = digits(44, 13, 5)

/** Обрабатывает отдельную цифру. */
const digit = (font: PrintStyle['font'], char: string) => {
  const n = Number(char)
  if (font === 'modern') return { width: 70, path: modern[n] }
  if (font === 'condensed') return { width: 44, path: condensed[n] }
  if (font === 'classic' && n === 7) {
    // Угловатая семёрка исходного комплекта.
    return { width: 57, path: 'M0 0 H57 V18 L27 100 H7 L39 17 H16 V26 H0 Z' }
  }
}

/** Строит знак для печати. */
const glyph = (ctx: Context, font: PrintStyle['font'], char: string, number: boolean) => {
  const shape = number ? digit(font, char) : undefined
  if (shape) {
    return {
      char,
      width: shape.width,
      left: 0,
      ascent: 100,
      descent: 0,
      path: new Path2D(shape.path),
    }
  }
  const m = ctx.measureText(char)
  return {
    char,
    width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight || m.width,
    left: m.actualBoundingBoxLeft,
    ascent: m.actualBoundingBoxAscent,
    descent: m.actualBoundingBoxDescent,
    path: undefined,
  }
}

/** Проводит линию между точками. */
const drawLine = (
  ctx: Context,
  text: string,
  style: PrintStyle,
  area: PrintArea,
  height: number,
  number = true,
  arc = false,
) => {
  if (!text || !style.enabled) return
  ctx.save()
  ctx.font = fonts[style.font]
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const vector = number && (style.font !== 'classic' || text === '7')
  const letters = Array.from(text.normalize('NFC'), char => glyph(ctx, style.font, char, vector))
  const ascent = Math.max(...letters.map(m => m.ascent))
  const descent = Math.max(0, ...letters.map(m => m.descent))
  const lineHeight = Math.max(1, ascent + descent)
  const outline = (lineHeight * style.outline) / 100
  const gap = 2 * outline + (lineHeight * style.spacing) / 100
  const width = Math.max(
    1,
    letters.reduce((sum, m) => sum + m.width, 0) + gap * (letters.length - 1),
  )
  const bend = arc ? Math.min(lineHeight * 0.38, width * 0.08) : 0
  const aim = (height * style.size) / (100 * lineHeight)
  const frame = fitPrint(
    area,
    (width + 2 * outline) * aim,
    (lineHeight + 2 * outline + bend) * aim,
    style,
  )
  const scale = frame.height / (lineHeight + 2 * outline + bend)
  ctx.translate(frame.x - frame.width / 2, frame.y - frame.height / 2)
  ctx.scale(scale, scale)
  ctx.lineWidth = outline * 2
  ctx.lineJoin = 'round'
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#000'
  let x = 0
  for (const m of letters) {
    const y = bend * ((2 * x + m.width) / width - 1) ** 2
    const start = x + outline + m.left
    const baseline = y + outline + ascent
    if (m.path) {
      ctx.save()
      ctx.translate(start, baseline - m.ascent)
      if (outline) ctx.stroke(m.path)
      ctx.fill(m.path, 'evenodd')
      ctx.restore()
    } else {
      if (outline) ctx.strokeText(m.char, start, baseline)
      ctx.fillText(m.char, start, baseline)
    }
    x += m.width + gap
  }
  ctx.restore()
}

/** Наносит надпись на ткань. */
export const drawLettering = (ctx: Context, { design, shirtName, shirtNumber }: PlayerKit) => {
  const { printing, branding } = design
  const { name } = printing
  const area = letteringAreas(branding)
  const number = String(shirtNumber)
  const text = shirtName.trim()
  drawLine(ctx, name.uppercase ? text.toUpperCase() : text, name, area.name, 41, false, name.arc)
  drawLine(ctx, number, printing.back, area.back, 232)
  drawLine(ctx, number, printing.chest, area.chest, 136)
  drawLine(ctx, number, printing.shorts, area.shorts, 77)
}
