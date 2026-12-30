import {
  currentTemplate,
  defaultKit,
  resolveColor,
  setTemplate,
  updateKit,
} from '@/game/player/kit/config'

import type {
  FootballKitConfig,
  KitColors,
  KitColorSource,
  KitPatch,
  TemplateType,
} from '@/game/player/kit/config'

/** Оценивает яркость цвета. */
const brightness = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Оценивает контраст цветов. */
const contrast = (first: string, second: string) => {
  const a = brightness(first) + 0.05
  const b = brightness(second) + 0.05
  return Math.max(a, b) / Math.min(a, b)
}

const white = '#f5f5f5'
const black = '#141821'
const red = '#d41631'
const blue = '#164ab3'
const gold = '#ffcb2f'

// Все образцы собираются из тех же настроек, которые доступны в редакторе.
/** Получает очередную выборку. */
const sample = (
  name: string,
  type: TemplateType,
  primary: string,
  secondary: string,
  accent: string,
  changes: KitPatch,
) => {
  const base = updateKit(defaultKit, {
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    colors: { primary, secondary, accent },
    jersey: { shoulder: { type: 'none' }, collar: { color: 'primary', trimColor: 'secondary' } },
    shorts: { side: { type: 'single', color: 'secondary' } },
    socks: { secondary: 'secondary', accent: 'accent' },
  })
  return updateKit(setTemplate(base, type), changes)
}

export const kitPresets: FootballKitConfig[] = [
  defaultKit,
  sample('Black White Stripes', 'vertical', black, white, '#f3bb35', {
    jersey: { back: 'patch', pattern: { count: 5, invert: true }, collar: { type: 'v' } },
    socks: { color: 'secondary', secondary: 'primary', type: 'double' },
    shorts: { side: { type: 'triple', width: 9, gap: 6 } },
  }),
  sample('Green Hoops', 'horizontal', '#008251', white, '#f1bf45', {
    jersey: { back: 'patch', sleeves: { repeat: true, cuff: { type: 'wide', thickness: 8 } } },
    shorts: { color: 'secondary', side: { color: 'primary' }, waist: true, waistColor: 'primary' },
    shortsNumberColor: 'primary',
    socks: { type: 'triple', thickness: 10 },
  }),
  sample('Blue White Halves', 'halves', blue, white, '#f55532', {
    jersey: { collar: { type: 'v' }, back: 'solid', sleeves: { cuff: { type: 'double' } } },
    socks: { type: 'top', color: 'secondary', topColor: 'primary' },
    shorts: { hem: { type: 'single', color: 'secondary' } },
  }),
  sample('Red Sash', 'sash', white, red, black, {
    jersey: {
      collar: { color: 'secondary', trim: false },
      sleeves: { cuff: { color: 'secondary' } },
    },
    shorts: { color: 'accent', side: { color: 'primary' } },
    numberColor: 'accent',
    shortsNumberColor: 'primary',
  }),
  sample('Parisian', 'center', '#101e48', '#da1938', white, {
    jersey: {
      pattern: { border: true, borderWidth: 2.5, width: 18 },
      back: 'solid',
      sleeves: { cuff: { type: 'double', thickness: 7, gap: 3 } },
    },
    numberColor: 'accent',
    shortsNumberColor: 'accent',
    socks: { type: 'double' },
  }),
  sample('Blue Gold', 'chest', '#123ca4', gold, white, {
    jersey: { pattern: { width: 24 }, shoulder: { type: 'single', color: 'secondary' } },
    numberColor: 'accent',
    shorts: { side: { type: 'panel' } },
    socks: { type: 'solid', color: 'secondary' },
  }),
  sample('Red White Sleeves', 'contrast', red, white, '#f8bf54', {
    jersey: {
      sleeves: { cuff: { type: 'wide', color: 'primary', thickness: 8 } },
      collar: { color: 'secondary', trimColor: 'accent' },
      side: { type: 'stripe', color: 'secondary', width: 3 },
    },
    shorts: { color: 'secondary', side: { color: 'primary' }, hem: { type: 'double' } },
    shortsNumberColor: 'primary',
    socks: { type: 'top', topColor: 'secondary' },
  }),
  sample('Red Checker', 'checker', '#da1537', white, '#132758', {
    jersey: {
      back: 'patch',
      collar: { type: 'v', color: 'accent' },
      sleeves: { repeat: true, cuff: { type: 'wide', thickness: 8 } },
    },
    shorts: { color: 'secondary', side: { type: 'none' } },
    numberColor: 'accent',
    shortsNumberColor: 'accent',
    socks: { type: 'double', color: 'secondary', secondary: 'primary', thickness: 10 },
  }),
  sample('Sunset', 'gradient', '#542399', '#ff7826', white, {
    jersey: {
      sleeves: { repeat: true, cuff: { type: 'none' } },
      collar: { trimColor: 'accent' },
    },
    shorts: { side: { type: 'none' }, hem: { type: 'wide', color: 'secondary', thickness: 6 } },
    numberColor: 'accent',
    shortsNumberColor: 'accent',
    socks: { type: 'top', color: 'secondary', topColor: 'primary' },
  }),
  sample('Retro Pinstripes', 'pinstripes', '#064935', white, '#dbb15e', {
    jersey: {
      collar: { type: 'polo', color: 'secondary', trimColor: 'accent' },
      sleeves: { cuff: { type: 'wide', color: 'secondary', thickness: 9 } },
    },
    shorts: { color: 'secondary', waist: true, waistColor: 'primary', side: { type: 'none' } },
    shortsNumberColor: 'primary',
    socks: { type: 'hoops', thickness: 12, count: 4 },
  }),
  sample('Chevron', 'chevron', white, blue, '#de3645', {
    jersey: {
      pattern: { border: true, borderWidth: 1.5, depth: 18 },
      collar: { type: 'v', color: 'secondary', trim: false },
      sleeves: { cuff: { color: 'secondary', thickness: 11 } },
    },
    shorts: { color: 'secondary', side: { color: 'primary' } },
    shortsNumberColor: 'primary',
    socks: { type: 'double' },
  }),
]

export const goalkeeperPresets = [
  sample('Lime Keeper', 'chevron', '#6ee72c', black, white, {
    jersey: {
      back: 'solid',
      pattern: { width: 6, offsetY: 12, depth: 8 },
      sleeves: { cuff: { color: 'secondary' } },
    },
    shorts: { color: 'secondary', side: { color: 'primary' } },
    shortsNumberColor: 'primary',
  }),
  sample('Tangerine', 'contrast', '#ff7218', black, white, {
    jersey: {
      collar: { type: 'v', color: 'secondary' },
      side: { type: 'stripe', color: 'secondary' },
    },
    shorts: { side: { type: 'double' } },
    socks: { type: 'double' },
  }),
  sample('Volt', 'solid', '#ffe337', '#172039', '#ff8723', {
    jersey: {
      shoulder: { type: 'triple', color: 'secondary' },
      sleeves: { cuff: { type: 'double' } },
    },
    shorts: { color: 'secondary', side: { color: 'primary' } },
    shortsNumberColor: 'primary',
    socks: { type: 'top', topColor: 'secondary' },
  }),
  sample('Violet', 'pinstripes', '#7336c6', white, '#cdaaff', {
    jersey: { back: 'patch', pattern: { color: 'accent' }, collar: { type: 'polo' } },
    socks: { type: 'triple' },
  }),
  sample('Glacier', 'gradient', '#64dafa', '#0a2856', white, {
    jersey: { back: 'solid', pattern: { start: 47 }, sleeves: { repeat: true } },
    shorts: { color: 'secondary', side: { color: 'primary' } },
    shortsNumberColor: 'primary',
    socks: { type: 'double' },
  }),
  sample('Night Watch', 'solid', '#151822', '#c4ff31', '#d2e7dc', {
    jersey: {
      collar: { type: 'v' },
      side: { type: 'panel', color: 'secondary' },
      shoulder: { type: 'single', color: 'secondary' },
      sleeves: { cuff: { color: 'secondary', type: 'wide' } },
    },
    shorts: { hem: { type: 'single', color: 'secondary' } },
  }),
]

// Смена выкройки не должна убирать загруженные логотипы или сбрасывать шрифты.
/** Переносит оформление между комплектами. */
export const withMarkings = (preset: FootballKitConfig, current: FootballKitConfig) => {
  const { branding, printing } = current
  if (preset.branding === branding && preset.printing === printing) return preset
  return { ...preset, branding, printing }
}

/** Выбирает вариант из набора. */
const choose = <T>(values: readonly T[]): T => {
  return values[Math.floor(Math.random() * values.length)]
}

/** Выбирает краску печати. */
const ink = (colors: KitColors, base: KitColorSource): KitColorSource => {
  const bg = resolveColor(colors, base)
  const options = ['primary', 'secondary', 'accent'] as const
  const best = options.reduce((a, b) => (contrast(bg, colors[a]) > contrast(bg, colors[b]) ? a : b))
  if (contrast(bg, colors[best]) >= 4) return best
  return { custom: brightness(bg) > 0.18 ? '#111111' : '#ffffff' }
}

/** Меняет местами основной и дополнительный цвета. */
export const swapColors = (kit: FootballKitConfig) => {
  const { primary, secondary } = kit.colors
  return updateKit(kit, { colors: { primary: secondary, secondary: primary } })
}

const palettes = [
  ...kitPresets.map(({ colors }) => colors),
  { primary: '#133d61', secondary: '#62f5d2', accent: white },
  { primary: '#6f1737', secondary: '#f5cc84', accent: white },
  { primary: '#fec637', secondary: '#131b2b', accent: '#c72d38' },
  { primary: '#222134', secondary: '#fa8ea6', accent: white },
  { primary: '#5caeec', secondary: '#101932', accent: '#fcf2d9' },
].filter(p => contrast(p.primary, p.secondary) >= 3)

/** Оценивает различие цветов. */
const colorDistance = (first: string, second: string) => {
  const channels = [1, 3, 5].map(
    i => parseInt(first.slice(i, i + 2), 16) - parseInt(second.slice(i, i + 2), 16),
  )
  return Math.hypot(...channels)
}

/** Меняет палитру с сохранением рисунка. */
export const randomColors = (kit: FootballKitConfig, other?: FootballKitConfig, keeper = false) => {
  const source = keeper ? goalkeeperPresets.map(p => p.colors) : palettes
  const choices = source.filter(p => p.primary !== kit.colors.primary)
  let candidates = choices
  if (other) {
    const shirt = resolveColor(other.colors, other.jersey.color)
    const pattern = resolveColor(other.colors, other.jersey.pattern.color)
    /** Вычисляет расстояние между точками. */
    const distance = (p: KitColors) =>
      Math.min(
        colorDistance(shirt, p.primary),
        other.jersey.pattern.type === 'solid' ? Infinity : colorDistance(pattern, p.primary),
      )
    const threshold = Math.min(150, Math.max(...choices.map(distance)))
    candidates = choices.filter(p => distance(p) >= threshold)
  }
  const colors = choose(candidates)
  return updateKit(kit, { colors })
}

/** Меняет рисунок с сохранением палитры. */
export const randomDesign = (kit: FootballKitConfig) => {
  // Выбираем согласованные сочетания деталей и меняем крой и ширину
  // повторяющихся элементов в пределах, при которых они не сливаются.
  const source = choose(kitPresets.filter(p => currentTemplate(p) !== currentTemplate(kit)))
  const { colors } = kit
  const pattern = source.jersey.pattern
  const base = source.jersey.color
  const bodyInk = ink(colors, base)
  const activeColor = resolveColor(colors, base)
  const patternColor = contrast(activeColor, colors.secondary) >= 2.5 ? 'secondary' : bodyInk
  const stripes = ['vertical', 'horizontal', 'pinstripes'].includes(pattern.type)
  return updateKit(withMarkings(source, kit), {
    id: 'random',
    name: 'Случайная форма',
    colors,
    numberColor: bodyInk,
    shortsNumberColor: ink(colors, source.shorts.color),
    jersey: {
      collar: { type: choose(['round', 'v', 'polo'] as const) },
      pattern: {
        color: patternColor,
        count: stripes ? choose([4, 5, 6, 7, 8]) : pattern.count,
        double: pattern.type === 'pinstripes' && Math.random() < 0.5,
      },
      sleeves: {
        color: currentTemplate(source) === 'contrast' ? patternColor : source.jersey.sleeves.color,
      },
    },
  })
}

/** Подбирает случайный комплект. */
export const randomKit = (kit: FootballKitConfig, other?: FootballKitConfig, keeper = false) => {
  return randomDesign(randomColors(kit, other, keeper))
}
