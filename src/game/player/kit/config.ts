import { defaultBranding, defaultPrinting } from '@/game/player/kit/markings'

import type { KitBrandingElement, KitPrinting } from '@/game/player/kit/markings'

export interface KitColors {
  primary: string
  secondary: string
  accent: string
}

export type KitColorSource = keyof KitColors | { custom: string }

/** Разрешает ссылку на палитру или собственный цвет. */
export const resolveColor = (colors: KitColors, source: KitColorSource) => {
  return typeof source === 'string' ? colors[source] : source.custom
}

export const templates = [
  'solid',
  'vertical',
  'horizontal',
  'halves',
  'sash',
  'center',
  'chest',
  'contrast',
  'checker',
  'gradient',
  'pinstripes',
  'chevron',
] as const
export type TemplateType = (typeof templates)[number]
export type PatternType = Exclude<TemplateType, 'contrast'>

// Положение и размеры заданы в процентах развёртки. У повторяющихся полос
// ширина и интервал измеряются в процентах одного шага.
export interface JerseyPatternConfig {
  type: PatternType
  color: KitColorSource
  count: number
  width: number
  ratio: number
  gap: number
  offsetX: number
  offsetY: number
  invert: boolean
  direction: 'vertical' | 'horizontal' | 'diagonal' | 'reverse'
  border: boolean
  borderColor: KitColorSource
  borderWidth: number
  columns: number
  rows: number
  scale: number
  start: number
  end: number
  double: boolean
  depth: number
}

export interface CollarConfig {
  type: 'round' | 'v' | 'polo'
  color: KitColorSource
  trim: boolean
  trimColor: KitColorSource
  thickness: number
}

// Размеры отделки в мм на выкройке базового игрока.
export interface CuffConfig {
  type: 'none' | 'single' | 'double' | 'wide'
  color: KitColorSource
  secondary: KitColorSource
  thickness: number
  gap: number
}

export interface SleeveConfig {
  color: KitColorSource
  repeat: boolean
  cuff: CuffConfig
}

export interface ShoulderConfig {
  type: 'none' | 'single' | 'double' | 'triple' | 'panel'
  color: KitColorSource
  width: number
  gap: number
  length: number // % от горловины до края короткого рукава
}

export interface SidePanelConfig {
  type: 'none' | 'stripe' | 'panel'
  color: KitColorSource
  width: number // % ширины половины развёртки
}

export interface JerseyConfig {
  color: KitColorSource
  back: 'repeat' | 'solid' | 'patch'
  pattern: JerseyPatternConfig
  collar: CollarConfig
  sleeves: SleeveConfig
  shoulder: ShoulderConfig
  side: SidePanelConfig
}

export interface ShortsConfig {
  color: KitColorSource
  waist: boolean
  waistColor: KitColorSource
  waistWidth: number
  side: Omit<ShoulderConfig, 'length'>
  hem: CuffConfig
}

export interface SocksConfig {
  type: 'solid' | 'top' | 'single' | 'double' | 'triple' | 'hoops'
  color: KitColorSource
  secondary: KitColorSource
  accent: KitColorSource
  topColor: KitColorSource
  thickness: number
  count: number
  gap: number
}

/** Сериализуемое оформление одного комплекта с палитрой и разметкой. */
export interface FootballKitConfig {
  id: string
  name: string
  version: number
  colors: KitColors
  jersey: JerseyConfig
  shorts: ShortsConfig
  socks: SocksConfig
  numberColor: KitColorSource
  shortsNumberColor: KitColorSource
  badgeColor: KitColorSource
  printing: KitPrinting
  branding: KitBrandingElement[]
}

/** Задаёт исходные параметры рисунка. */
export const patternDefaults = (type: PatternType): JerseyPatternConfig => {
  const options: Partial<Record<PatternType, Partial<JerseyPatternConfig>>> = {
    vertical: { width: 100 },
    sash: { width: 15, direction: 'diagonal' },
    center: { width: 20 },
    chest: { width: 21, offsetY: 38 },
    pinstripes: { width: 8, count: 10, gap: 92 },
    chevron: { width: 10, offsetY: 22 },
  }
  return {
    type,
    color: 'secondary',
    count: 5,
    width: 50,
    gap: 50,
    ratio: 50,
    offsetX: 0,
    offsetY: 0,
    invert: false,
    direction: 'vertical',
    border: false,
    borderColor: 'accent',
    borderWidth: 2,
    columns: 8,
    rows: 8,
    scale: 100,
    start: 12,
    end: 90,
    depth: 20,
    double: false,
    ...options[type],
  }
}

export const defaultKit: FootballKitConfig = {
  id: 'white-gold',
  name: 'White Gold',
  version: 1,
  colors: { primary: '#f5f5f5', secondary: '#161616', accent: '#c6a15b' },
  jersey: {
    color: 'primary',
    pattern: patternDefaults('solid'),
    back: 'repeat',
    collar: { type: 'round', color: 'primary', trim: true, trimColor: 'accent', thickness: 1 },
    sleeves: {
      color: 'primary',
      repeat: false,
      cuff: { type: 'single', color: 'accent', secondary: 'secondary', thickness: 5, gap: 6 },
    },
    shoulder: { type: 'double', color: 'accent', width: 12, gap: 10, length: 83 },
    side: { type: 'none', color: 'accent', width: 4 },
  },
  shorts: {
    color: 'primary',
    waist: false,
    waistColor: 'accent',
    waistWidth: 26,
    side: { type: 'double', color: 'accent', width: 14, gap: 12 },
    hem: { type: 'none', color: 'accent', secondary: 'secondary', thickness: 8, gap: 6 },
  },
  socks: {
    type: 'single',
    color: 'primary',
    secondary: 'accent',
    accent: 'secondary',
    topColor: 'accent',
    thickness: 15,
    count: 6,
    gap: 9,
  },
  numberColor: 'secondary',
  shortsNumberColor: 'secondary',
  badgeColor: 'accent',
  printing: defaultPrinting,
  branding: defaultBranding,
}

type Patch<T> = T extends { custom: string } | unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: Patch<T[K]> }
    : T
export type KitPatch = Patch<FootballKitConfig>

// Снимки конфигурации неизменяемы при редактировании. Неизменившиеся ветви
// сохраняют ссылки, в том числе при передаче формы другому игроку.
/** Возвращает новый комплект с частичными изменениями. */
export const updateKit = (kit: FootballKitConfig, changes: KitPatch): FootballKitConfig => {
  const { jersey, shorts, socks } = kit
  const j = changes.jersey
  const s = changes.shorts
  const p = changes.printing
  return {
    ...kit,
    ...changes,
    printing: p
      ? {
          back: { ...kit.printing.back, ...p.back },
          chest: { ...kit.printing.chest, ...p.chest },
          shorts: { ...kit.printing.shorts, ...p.shorts },
          name: { ...kit.printing.name, ...p.name },
        }
      : kit.printing,
    colors: changes.colors ? { ...kit.colors, ...changes.colors } : kit.colors,
    jersey: j
      ? {
          ...jersey,
          ...j,
          pattern: j.pattern ? { ...jersey.pattern, ...j.pattern } : jersey.pattern,
          collar: j.collar ? { ...jersey.collar, ...j.collar } : jersey.collar,
          sleeves: j.sleeves
            ? {
                ...jersey.sleeves,
                ...j.sleeves,
                cuff: j.sleeves.cuff
                  ? { ...jersey.sleeves.cuff, ...j.sleeves.cuff }
                  : jersey.sleeves.cuff,
              }
            : jersey.sleeves,
          shoulder: j.shoulder ? { ...jersey.shoulder, ...j.shoulder } : jersey.shoulder,
          side: j.side ? { ...jersey.side, ...j.side } : jersey.side,
        }
      : jersey,
    shorts: s
      ? {
          ...shorts,
          ...s,
          side: s.side ? { ...shorts.side, ...s.side } : shorts.side,
          hem: s.hem ? { ...shorts.hem, ...s.hem } : shorts.hem,
        }
      : shorts,
    socks: changes.socks ? { ...socks, ...changes.socks } : socks,
  }
}

/** Определяет возможность продолжить рисунок на рукавах. */
export const supportsSleevePattern = (type: PatternType) => {
  return ['horizontal', 'vertical', 'checker', 'gradient', 'pinstripes'].includes(type)
}

/** Определяет шаблон по параметрам футболки. */
export const currentTemplate = ({ jersey }: FootballKitConfig): TemplateType => {
  if (jersey.pattern.type !== 'solid') return jersey.pattern.type
  const sleeve = jersey.sleeves.color
  const body = jersey.color
  const same =
    sleeve === body ||
    (typeof sleeve === 'object' && typeof body === 'object' && sleeve.custom === body.custom)
  return same ? 'solid' : 'contrast'
}

/** Применяет шаблон рисунка формы. */
export const setTemplate = (kit: FootballKitConfig, type: TemplateType) => {
  const color = kit.jersey.color
  const pattern = patternDefaults(type === 'contrast' ? 'solid' : type)
  if (color === 'secondary') pattern.color = 'primary'
  return updateKit(kit, {
    jersey: {
      pattern,
      sleeves: {
        color:
          type === 'contrast' ? pattern.color : type === 'solid' ? color : kit.jersey.sleeves.color,
        repeat: supportsSleevePattern(pattern.type) && kit.jersey.sleeves.repeat,
      },
    },
  })
}
