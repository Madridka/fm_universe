import equipmentRu from '@/locales/ru/equipment.json'
import sceneRu from '@/locales/ru/scene.json'

import type { KitColorSource } from '@/game/player/kit/config'

/** Проверяет соответствие условию. */
const matches = (value: unknown, shape: object): value is Record<string, unknown> => {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === Object.keys(shape).length &&
    Object.keys(shape).every(key => Object.hasOwn(value, key))
  )
}

/** Задаёт допустимый диапазон. */
const range = (value: unknown, min: number, max: number) => {
  return typeof value === 'number' && value >= min && value <= max
}

/** Определяет цвет элемента. */
const color = (value: unknown) => {
  return (
    value === 'primary' ||
    value === 'secondary' ||
    value === 'accent' ||
    (matches(value, { custom: '' }) &&
      typeof value.custom === 'string' &&
      /^#[a-f0-9]{6}$/i.test(value.custom))
  )
}

/** Определяет размещение детали. */
const placement = (value: Record<string, unknown>) => {
  return (
    typeof value.enabled === 'boolean' &&
    range(value.offsetX, -100, 100) &&
    range(value.offsetY, -100, 100)
  )
}

export const kitFonts = {
  classic: 'Classic',
  modern: 'Modern',
  condensed: 'Condensed',
  retro: 'Retro',
}

export interface PrintStyle {
  enabled: boolean
  font: keyof typeof kitFonts
  size: number
  spacing: number
  outline: number
  outlineColor: KitColorSource | 'auto'
  offsetX: number
  offsetY: number
}

// Существующие numberColor и shortsNumberColor остаются источниками
// цвета. Печать на груди и фамилия могут иметь собственные чернила.
export interface KitPrinting {
  back: PrintStyle
  chest: PrintStyle & { color: KitColorSource | 'number' }
  shorts: PrintStyle
  name: PrintStyle & { color: KitColorSource | 'number'; uppercase: boolean; arc: boolean }
}

const print: PrintStyle = {
  enabled: true,
  font: 'classic',
  size: 100,
  spacing: 7,
  outline: 2,
  outlineColor: 'auto',
  offsetX: 0,
  offsetY: 0,
}

export const defaultPrinting: KitPrinting = {
  back: { ...print },
  chest: { ...print, color: 'number' },
  shorts: { ...print },
  name: { ...print, color: 'number', uppercase: true, arc: false, spacing: 9, outline: 3 },
}

export const demoAssets = {
  'demo:shield': sceneRu.clubShield,
  'demo:orbit': 'ORVIA',
  'demo:rush': sceneRu.threeRays,
  'demo:circuit': sceneRu.meridianCup,
}

export const crestPlacements = {
  leftChest: sceneRu.leftChest,
  rightChest: sceneRu.rightChest,
  centerChest: sceneRu.centreChest,
  shorts: equipmentRu.shorts,
}

export const sleevePlacements = { leftSleeve: sceneRu.leftSleeve, rightSleeve: sceneRu.rightSleeve }

export const sponsorLabels = {
  technical: sceneRu.kitSupplier,
  main: sceneRu.shirtCentre,
  extra: sceneRu.extraChestSponsor,
  back: sceneRu.belowBackNumber,
  rightSleeve: sceneRu.rightSleeve,
  leftSleeve: sceneRu.leftSleeve,
  tournament: sceneRu.competitionPatch,
  shorts: equipmentRu.shorts,
}

type Sponsor = keyof typeof sponsorLabels
export interface KitBrandingElement {
  id: 'crest' | Sponsor
  type: 'crest' | 'sponsor' | 'patch'
  placement: keyof typeof crestPlacements | Exclude<Sponsor, 'tournament'>
  assetId: string
  enabled: boolean
  scale: number
  offsetX: number
  offsetY: number
  keepAspect: boolean
}

/** Определяет место элемента. */
const slot = (
  id: KitBrandingElement['id'],
  placement: KitBrandingElement['placement'],
  assetId: keyof typeof demoAssets,
): KitBrandingElement => {
  return {
    id,
    type: id === 'crest' ? 'crest' : id === 'tournament' ? 'patch' : 'sponsor',
    placement,
    assetId,
    enabled: id === 'crest',
    scale: 100,
    offsetX: 0,
    offsetY: 0,
    keepAspect: true,
  }
}

export const defaultBranding = [
  slot('crest', 'leftChest', 'demo:shield'),
  slot('technical', 'technical', 'demo:rush'),
  slot('main', 'main', 'demo:orbit'),
  slot('extra', 'extra', 'demo:circuit'),
  slot('back', 'back', 'demo:orbit'),
  slot('rightSleeve', 'rightSleeve', 'demo:rush'),
  slot('leftSleeve', 'leftSleeve', 'demo:orbit'),
  slot('tournament', 'rightSleeve', 'demo:circuit'),
  slot('shorts', 'shorts', 'demo:rush'),
]

/** Проверяет параметры печати. */
export const isKitPrinting = (value: unknown): value is KitPrinting => {
  if (!matches(value, defaultPrinting)) return false
  return Object.entries(defaultPrinting).every(([key, shape]) => {
    const part = value[key]
    return (
      matches(part, shape) &&
      placement(part) &&
      typeof part.font === 'string' &&
      Object.hasOwn(kitFonts, part.font) &&
      range(part.size, 30, 160) &&
      range(part.spacing, 0, 40) &&
      range(part.outline, 0, 8) &&
      (part.outlineColor === 'auto' || color(part.outlineColor)) &&
      (!('color' in shape) || part.color === 'number' || color(part.color)) &&
      (key !== 'name' || (typeof part.arc === 'boolean' && typeof part.uppercase === 'boolean'))
    )
  })
}

/** Проверяет описание эмблем и спонсоров. */
export const isKitBranding = (value: unknown): value is KitBrandingElement[] => {
  if (!Array.isArray(value) || value.length !== defaultBranding.length) return false
  return defaultBranding.every((shape, i) => {
    const element: unknown = value[i]
    if (
      !matches(element, shape) ||
      element.id !== shape.id ||
      element.type !== shape.type ||
      typeof element.placement !== 'string' ||
      typeof element.assetId !== 'string'
    )
      return false
    const validSlot =
      shape.id === 'crest'
        ? Object.hasOwn(crestPlacements, element.placement)
        : shape.id === 'tournament'
          ? Object.hasOwn(sleevePlacements, element.placement)
          : element.placement === shape.placement
    return (
      validSlot &&
      (Object.hasOwn(demoAssets, element.assetId) || /^[a-f0-9]{32}$/.test(element.assetId)) &&
      placement(element) &&
      range(element.scale, 20, 180) &&
      typeof element.keepAspect === 'boolean'
    )
  })
}
