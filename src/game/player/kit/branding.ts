import { getAsset } from '@/game/player/kit/assets'
import { resolveColor } from '@/game/player/kit/config'
import {
  jerseyMargin,
  jerseyWidth,
  rightSleeveOffset,
  sleeveLayout,
  sleeveTop,
  sleeveWidth,
} from '@/game/player/kit/layout'
import { brandingArea, fitPrint } from '@/game/player/kit/printLayout'

import type { FootballKitConfig } from '@/game/player/kit/config'
import type { KitBrandingElement } from '@/game/player/kit/markings'

type Surface = 'jersey' | 'shorts' | 'sleeves'
type Context = CanvasRenderingContext2D

// Не более одного небольшого холста на каждый встроенный рисунок.
const samples = new Map<string, { palette: string; canvas: HTMLCanvasElement }>()

/** Выбирает изображение для нанесения. */
export const brandingImage = (kit: FootballKitConfig, id: string) => {
  if (!id.startsWith('demo:')) return getAsset(id)
  const gold = resolveColor(kit.colors, kit.badgeColor)
  const base = resolveColor(kit.colors, kit.jersey.color)
  const palette = id === 'demo:shield' ? gold + base : ''
  const previous = samples.get(id)
  if (previous?.palette === palette) return previous.canvas
  const canvas = document.createElement('canvas')
  const orbit = id === 'demo:orbit'
  canvas.width = orbit ? 512 : 160
  canvas.height = id === 'demo:rush' ? 100 : 160
  const ctx = canvas.getContext('2d')!
  const navy = '#101d43'
  const aqua = '#53efcf'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 9
  ctx.strokeStyle = '#ffffff'
  ctx.fillStyle = navy
  switch (id) {
    case 'demo:shield': {
      ctx.scale(3.5, 3.5)
      ctx.translate(-316, -117)
      ctx.fillStyle = gold
      ctx.strokeStyle = base
      ctx.lineWidth = 3
      const shield = new Path2D('M319 119 H358 L356 149 L339 161 L321 149 Z')
      ctx.stroke(shield)
      ctx.fill(shield)
      ctx.fillStyle = base
      ctx.fill(new Path2D('M325 129 L339 139 L352 129 L351 138 L339 147 L326 138 Z'))
      break
    }
    case 'demo:rush':
      for (let i = 0; i < 3; i++) {
        const ray = new Path2D('M8 87 L49 13 H80 L39 87 Z')
        ctx.stroke(ray)
        ctx.fillStyle = i === 2 ? '#f54b38' : navy
        ctx.fill(ray)
        ctx.translate(36, 0)
      }
      break
    case 'demo:orbit':
      ctx.font = 'italic 900 124px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.strokeText('ORVIA', 256, 124, 465)
      ctx.fillText('ORVIA', 256, 124, 465)
      ctx.fillStyle = '#179bd5'
      ctx.fill(new Path2D('M6 156 Q165 124 502 15 Q230 126 6 156 Z'))
      break
    case 'demo:circuit': {
      const plate = new Path2D('M80 8 L143 44 V116 L80 152 L17 116 V44 Z')
      ctx.stroke(plate)
      ctx.fill(plate)
      ctx.strokeStyle = aqua
      ctx.stroke(new Path2D('M49 105 V56 L80 88 L111 56 V105'))
      ctx.fillStyle = '#ffc761'
      ctx.fill(new Path2D('M80 34 L94 47 L80 61 L66 47 Z'))
    }
  }
  samples.set(id, { palette, canvas })
  return canvas
}

/** Определяет поверхность логотипа. */
export const brandSurface = ({ placement }: KitBrandingElement): Surface => {
  if (placement === 'shorts') return 'shorts'
  if (placement === 'leftSleeve' || placement === 'rightSleeve') return 'sleeves'
  return 'jersey'
}

/** Наносит элемент на текстуру. */
const stamp = (ctx: Context, kit: FootballKitConfig, item: KitBrandingElement, mirror = false) => {
  const image = brandingImage(kit, item.assetId)
  if (!image) return
  const area = brandingArea(item, kit.branding)
  const scale = (item.scale / 100) * (item.type === 'crest' ? 0.67 : 0.82)
  const width = area.width * scale
  const height = area.height * scale
  const ratio = image.width / image.height
  const frame = fitPrint(
    area,
    item.keepAspect ? Math.min(width, height * ratio) : width,
    item.keepAspect ? Math.min(height, width / ratio) : height,
    item,
  )
  ctx.save()
  ctx.translate(frame.x, frame.y)
  if (mirror) ctx.scale(-1, 1)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, -frame.width / 2, -frame.height / 2, frame.width, frame.height)
  ctx.restore()
}

/** Наносит эмблемы и спонсоров. */
export const drawBranding = (ctx: Context, kit: FootballKitConfig, surface: Surface) => {
  for (const item of kit.branding) {
    if (!item.enabled || brandSurface(item) !== surface) continue
    if (surface === 'sleeves') {
      const right = item.placement === 'rightSleeve'
      for (const { x } of Object.values(sleeveLayout)) {
        ctx.save()
        ctx.translate(x + sleeveWidth / 4, sleeveTop + (right ? rightSleeveOffset : 0))
        stamp(ctx, kit, item, right)
        ctx.restore()
      }
    } else if (surface === 'jersey') {
      ctx.save()
      ctx.translate(jerseyMargin + (item.placement === 'back' ? 2 * jerseyMargin : 0), 0)
      ctx.scale(jerseyWidth / 512, 1)
      stamp(ctx, kit, item)
      ctx.restore()
    } else {
      // Передняя часть правой штанины развёрнута зеркально.
      stamp(ctx, kit, item, true)
    }
  }
}
