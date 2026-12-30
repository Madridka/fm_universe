import { CanvasTexture, SRGBColorSpace } from 'three'

import { brandSurface, drawBranding } from '@/game/player/kit/branding'
import { resolveColor, supportsSleevePattern } from '@/game/player/kit/config'
import {
  atlasSize,
  rightSleeveOffset,
  sleeveLayout,
  sleevePatternHeight,
  sleevePatternTop,
  sleeveTop,
  sleeveWidth,
  sockUV,
} from '@/game/player/kit/layout'
import { drawJersey, drawPattern } from '@/game/player/kit/patterns'

import type {
  CuffConfig,
  FootballKitConfig,
  KitColors,
  ShoulderConfig,
} from '@/game/player/kit/config'
import type { SleeveType } from '@/game/player/player.config'

type Context = CanvasRenderingContext2D

/** Рисует последовательность полос. */
const stripes = (
  ctx: Context,
  colors: KitColors,
  config: Omit<ShoulderConfig, 'length'>,
  center: number,
  y: number,
  height: number,
  scale = 1,
) => {
  const { type, color, width, gap } = config
  if (type === 'none') return
  const count = type === 'triple' ? 3 : type === 'double' ? 2 : 1
  const w = width * scale * (type === 'panel' ? 5 : 1)
  const step = w + gap * scale
  ctx.fillStyle = resolveColor(colors, color)
  for (let i = 0; i < count; i++) {
    ctx.fillRect(center - w / 2 + (i - (count - 1) / 2) * step, y, w, height)
  }
}

/** Определяет границу участка. */
const edge = (
  ctx: Context,
  colors: KitColors,
  config: CuffConfig,
  x: number,
  width: number,
  bottom: number,
  scale = 1,
) => {
  const { type, color, secondary, thickness, gap } = config
  if (type === 'none') return
  const h = thickness * scale * (type === 'wide' ? 3 : 1)
  ctx.fillStyle = resolveColor(colors, color)
  ctx.fillRect(x, bottom - h, width, h + 10)
  if (type === 'double') {
    ctx.fillStyle = resolveColor(colors, secondary)
    ctx.fillRect(x, bottom - 2 * h - gap * scale, width, h)
  }
}

/** Формирует пару рукавов. */
const sleeves = (ctx: Context, kit: FootballKitConfig, type: SleeveType) => {
  const { colors, jersey } = kit
  const { sleeves, shoulder, pattern } = jersey
  const { x, length } = sleeveLayout[type]
  const top = sleeveTop
  const margin = 12
  const left = x - margin
  const width = sleeveWidth + 2 * margin
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top - margin, width, length + 2 * margin)
  ctx.clip()
  ctx.fillStyle = resolveColor(colors, sleeves.color)
  ctx.fillRect(left, top - margin, width, length + 2 * margin)
  if (sleeves.repeat && supportsSleevePattern(pattern.type)) {
    ctx.save()
    ctx.translate(x, top - sleevePatternTop)
    // На окате горизонтальные полосы начинаются на уровне проймы.
    const gradient = pattern.type === 'gradient' && pattern.direction !== 'vertical'
    const quarter = sleeveWidth / 4
    if (gradient) ctx.translate(quarter, 0)
    ctx.scale((gradient ? sleeveWidth / 2 : sleeveWidth) / 512, sleevePatternHeight / 512)
    drawPattern(ctx, kit, (100 * (length + sleevePatternTop + margin)) / sleevePatternHeight)
    ctx.restore()
    // Замыкаем рисунок на цилиндре даже при нецелом шаге клеток,
    // горизонтальном градиенте или смещении полос.
    if (
      gradient ||
      pattern.type === 'checker' ||
      pattern.type === 'vertical' ||
      pattern.type === 'pinstripes'
    ) {
      ctx.save()
      ctx.translate(x, top)
      ctx.scale(-1, 1)
      for (const [from, to] of [
        [quarter, -quarter],
        [2 * quarter, -sleeveWidth],
      ]) {
        ctx.drawImage(
          ctx.canvas,
          x + from,
          top - margin,
          quarter,
          length + 2 * margin,
          to,
          -margin,
          quarter,
          length + 2 * margin,
        )
      }
      ctx.restore()
    }
    // Под фильтр копируем противоположные края цилиндрической выкройки.
    for (const [from, to] of [
      [x, x + sleeveWidth],
      [x + sleeveWidth - margin, left],
    ]) {
      ctx.drawImage(
        ctx.canvas,
        from,
        top - margin,
        margin,
        length + 2 * margin,
        to,
        top - margin,
        margin,
        length + 2 * margin,
      )
    }
  }
  stripes(
    ctx,
    colors,
    shoulder,
    x + sleeveWidth / 4,
    top - 4,
    4 + (sleeveLayout.short.length * shoulder.length) / 100,
  )
  edge(ctx, colors, sleeves.cuff, left, width, top + length)
  ctx.restore()
}

/** Формирует элементы шорт. */
const shorts = (ctx: Context, { colors, shorts }: FootballKitConfig) => {
  ctx.fillStyle = resolveColor(colors, shorts.color)
  ctx.fillRect(0, 512, 1024, 314)
  // Центры развёрток соответствуют наружным швам, а не середине переда.
  for (const x of [256, 768]) stripes(ctx, colors, shorts.side, x, 512, 302, 0.7)
  if (shorts.waist) {
    ctx.fillStyle = resolveColor(colors, shorts.waistColor)
    ctx.fillRect(0, 512, 1024, 37 + shorts.waistWidth * 0.78)
  }
  edge(ctx, colors, shorts.hem, 0, 1024, 804, 0.78)
}

/** Формирует гетры. */
const socks = (ctx: Context, { socks, colors }: FootballKitConfig) => {
  const { type, thickness, gap } = socks
  const [, top] = sockUV(0.446)
  ctx.fillStyle = resolveColor(colors, socks.color)
  ctx.fillRect(0, top - 16, 120, 420)
  if (type === 'solid') return
  if (type === 'top') {
    ctx.fillStyle = resolveColor(colors, socks.topColor)
    ctx.fillRect(0, top - 16, 120, 16 + thickness * 3)
    return
  }
  const hoops = type === 'hoops'
  const count = hoops ? socks.count : type === 'triple' ? 3 : type === 'double' ? 2 : 1
  const step = hoops ? 340 / count : thickness + gap
  const h = Math.min(step - 3, thickness)
  for (let i = 0; i < count; i++) {
    const y = top + (hoops ? 8 : 23) + step * i
    ctx.fillStyle = resolveColor(colors, !hoops && i === 1 ? socks.accent : socks.secondary)
    ctx.fillRect(0, y, 120, h)
    if (hoops) {
      const accent = Math.min(0.35 * h, (step - h) / 3)
      ctx.fillStyle = resolveColor(colors, socks.accent)
      ctx.fillRect(0, y + h + Math.min(gap, step - h - accent - 1), 120, accent)
    }
  }
}

// Отдельные ключи участков позволяют перекрасить, например, только гетры.
// Ключи принадлежат самой текстуре и исчезают при освобождении слота.
/** Разбивает поверхность на области. */
const regions = ({ colors, jersey, shorts, socks, badgeColor, branding }: FootballKitConfig) => {
  const { color, pattern, back, side, collar, sleeves, shoulder } = jersey
  const repeat = sleeves.repeat && supportsSleevePattern(pattern.type)
  /** Наносит отметки. */
  const marks = (region: ReturnType<typeof brandSurface>) => {
    const active = branding.filter(item => item.enabled && brandSurface(item) === region)
    return active.some(item => item.assetId === 'demo:shield')
      ? [active, badgeColor, color]
      : active
  }
  // В ключ попадают только те цвета палитры, на которые ссылается участок.
  /** Формирует ключ для поиска. */
  const key = (...fields: unknown[]) => {
    return JSON.stringify(fields, (_, value: unknown) =>
      value === 'primary' || value === 'secondary' || value === 'accent' ? colors[value] : value,
    )
  }
  return {
    jersey: key(color, pattern, back, side, marks('jersey')),
    collar: key(collar.color, collar.trim && collar.trimColor),
    sleeves: key(
      sleeves.cuff,
      shoulder,
      repeat ? [color, pattern] : sleeves.color,
      marks('sleeves'),
    ),
    shorts: key(shorts, marks('shorts')),
    socks: key(socks),
  }
}

/** Перерисовывает общую текстуру команды. */
export const updateTeamTexture = (texture: CanvasTexture, kit: FootballKitConfig) => {
  const ctx = texture.image.getContext('2d')!
  const before = texture.userData.regions as ReturnType<typeof regions> | undefined
  const next = regions(kit)
  if (before?.jersey !== next.jersey) {
    drawJersey(ctx, kit)
    drawBranding(ctx, kit, 'jersey')
  }
  if (before?.collar !== next.collar) {
    const { collar } = kit.jersey
    ctx.fillStyle = resolveColor(kit.colors, collar.color)
    ctx.fillRect(844, 1260, 180, 120)
    ctx.fillStyle = resolveColor(kit.colors, collar.trim ? collar.trimColor : collar.color)
    ctx.fillRect(844, 1380, 180, 120)
  }
  if (before?.sleeves !== next.sleeves) {
    sleeves(ctx, kit, 'long')
    sleeves(ctx, kit, 'short')
    // Дублируем готовую ткань до нанесения отдельных нашивок.
    for (const { x, length } of Object.values(sleeveLayout)) {
      ctx.drawImage(
        ctx.canvas,
        x - 12,
        sleeveTop - 12,
        sleeveWidth + 24,
        length + 24,
        x - 12,
        sleeveTop + rightSleeveOffset - 12,
        sleeveWidth + 24,
        length + 24,
      )
    }
    drawBranding(ctx, kit, 'sleeves')
  }
  if (before?.shorts !== next.shorts) {
    shorts(ctx, kit)
    drawBranding(ctx, kit, 'shorts')
  }
  if (before?.socks !== next.socks) socks(ctx, kit)
  texture.userData.regions = next
  texture.needsUpdate = true
}

/** Строит ключ общей текстуры команды. */
export const teamTextureKey = (kit: FootballKitConfig) => {
  return Object.values(regions(kit)).join('\n')
}

/** Создаёт общую текстуру формы команды. */
export const createTeamTexture = (kit: FootballKitConfig) => {
  const canvas = document.createElement('canvas')
  canvas.width = atlasSize.width
  canvas.height = atlasSize.height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const texture = new CanvasTexture(canvas)
  texture.channel = 1
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  updateTeamTexture(texture, kit)
  return texture
}
