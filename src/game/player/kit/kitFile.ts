import { assetIds, maxImageBytes, newId, validateImage } from '@/game/player/kit/assets'
import { defaultKit, templates } from '@/game/player/kit/config'
import { isKitBranding, isKitPrinting } from '@/game/player/kit/markings'

import diagnosticsRu from '@/locales/ru/diagnostics.json'

import type { FootballKitConfig, JerseyPatternConfig } from '@/game/player/kit/config'

export const kitTypes = {
  home: diagnosticsRu.home,
  away: diagnosticsRu.away,
  third: diagnosticsRu.third,
  goalkeeperHome: diagnosticsRu.goalkeeperHome,
  goalkeeperAway: diagnosticsRu.goalkeeperAway,
  custom: diagnosticsRu.custom,
}
export type KitType = keyof typeof kitTypes
export interface SavedKit {
  config: FootballKitConfig
  type: KitType
  goalkeeper: boolean
  createdAt: number
  updatedAt: number
}

const fileVersion = 1
const maxFileBytes = 40 * 1024 * 1024
type Check = (value: unknown) => boolean
/** Проверяет структуру записи. */
const record = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Схемы полные. При расширении FootballKitConfig компилятор потребует
// добавить проверку нового поля. Неизвестные ключи из JSON не принимаются.
/** Проверяет поля объекта по схеме. */
const shape = <T extends object>(rules: { [K in keyof T]-?: Check }) => {
  const keys = Object.keys(rules) as (keyof T & string)[]
  return (value: unknown): value is T =>
    record(value) &&
    Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key) && rules[key](value[key]))
}
/** Проверяет принадлежность набору. */
const oneOf =
  (...values: string[]): Check =>
  v =>
    typeof v === 'string' && values.includes(v)
/** Задаёт допустимый диапазон. */
const range =
  (min: number, max: number, units = 1): Check =>
  v =>
    typeof v === 'number' && v >= min && v <= max && Math.round(v * units) / units === v
/** Принимает только логическое значение без преобразования строк. */
const flag: Check = v => typeof v === 'boolean'
/** Проверяет формат цвета с шестью шестнадцатеричными цифрами. */
const hex: Check = v => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v)
/** Формирует идентификатор записи. */
const id: Check = v => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)
/** Определяет отображаемое имя. */
const name: Check = v =>
  typeof v === 'string' && v.length <= 64 && !!v.trim() && !/[\p{Cc}]/u.test(v)
const custom = shape<{ custom: string }>({ custom: hex })
const palette = oneOf('primary', 'secondary', 'accent')
/** Определяет цвет элемента. */
const color: Check = v => palette(v) || custom(v)
type Jersey = FootballKitConfig['jersey']
type Shorts = FootballKitConfig['shorts']

const pattern = shape<JerseyPatternConfig>({
  type: oneOf(...templates.filter(t => t !== 'contrast')),
  color,
  count: range(2, 20),
  width: range(3, 150),
  ratio: range(10, 90),
  gap: range(10, 140),
  offsetX: range(-40, 40),
  offsetY: range(-40, 75),
  invert: flag,
  direction: oneOf('vertical', 'horizontal', 'diagonal', 'reverse'),
  border: flag,
  borderColor: color,
  borderWidth: range(0.5, 5, 4),
  columns: range(3, 18),
  rows: range(3, 18),
  scale: range(50, 170),
  start: range(0, 99),
  end: range(1, 100),
  double: flag,
  depth: range(4, 30),
})
const cuff = shape<Shorts['hem']>({
  type: oneOf('none', 'single', 'double', 'wide'),
  color,
  secondary: color,
  thickness: range(3, 18),
  gap: range(2, 12),
})
const stripes = {
  type: oneOf('none', 'single', 'double', 'triple', 'panel'),
  color,
  width: range(5, 18),
  gap: range(2, 12),
}
const config = shape<FootballKitConfig>({
  id,
  name,
  version: v => v === defaultKit.version,
  colors: shape<FootballKitConfig['colors']>({ primary: hex, secondary: hex, accent: hex }),
  jersey: shape<Jersey>({
    color,
    back: oneOf('repeat', 'solid', 'patch'),
    pattern: p =>
      pattern(p) && p.start < p.end && p.rows <= p.columns * 1.5 && p.columns <= p.rows * 1.5,
    collar: shape<Jersey['collar']>({
      type: oneOf('round', 'v', 'polo'),
      color,
      trim: flag,
      trimColor: color,
      thickness: range(0.7, 1.4, 20),
    }),
    sleeves: shape<Jersey['sleeves']>({ color, repeat: flag, cuff }),
    shoulder: shape<Jersey['shoulder']>({ ...stripes, length: range(10, 100) }),
    side: shape<Jersey['side']>({
      type: oneOf('none', 'stripe', 'panel'),
      color,
      width: range(1, 6),
    }),
  }),
  shorts: shape<Shorts>({
    color,
    waist: flag,
    waistColor: color,
    waistWidth: range(12, 45),
    side: shape<Shorts['side']>(stripes),
    hem: cuff,
  }),
  socks: shape<FootballKitConfig['socks']>({
    type: oneOf('solid', 'top', 'single', 'double', 'triple', 'hoops'),
    color,
    secondary: color,
    accent: color,
    topColor: color,
    thickness: range(5, 30),
    count: range(3, 10),
    gap: range(3, 18),
  }),
  numberColor: color,
  shortsNumberColor: color,
  badgeColor: color,
  printing: isKitPrinting,
  branding: isKitBranding,
})
const timestamp = range(0, 8_640_000_000_000_000)
const saved = shape<SavedKit>({
  config,
  type: oneOf(...Object.keys(kitTypes)),
  goalkeeper: flag,
  createdAt: timestamp,
  updatedAt: timestamp,
})

/** Проверяет структуру сохранённого комплекта. */
export const isSavedKit = (value: unknown): value is SavedKit => {
  return (
    saved(value) &&
    value.createdAt <= value.updatedAt &&
    (value.type === 'custom' || value.type.startsWith('goalkeeper') === value.goalkeeper)
  )
}

/** Собирает запись комплекта для хранения. */
export const makeSavedKit = (
  kit: FootballKitConfig,
  label: string,
  type: KitType,
  goalkeeper: boolean,
  previous?: SavedKit,
): SavedKit => {
  if (!name(label)) throw new Error(diagnosticsRu.enterAKitNameBetween1)
  const now = Date.now()
  const result = {
    config: { ...kit, id: previous?.config.id ?? newId(), name: label.trim() },
    type,
    goalkeeper,
    createdAt: previous?.createdAt ?? now,
    updatedAt: previous ? Math.max(now, previous.updatedAt + 1) : now,
  }
  if (!isSavedKit(result)) throw new Error(diagnosticsRu.checkKitSettingsAndType)
  return result
}

/** Кодирует изображение для встраивания. */
const dataUrl = (blob: Blob) => {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error(diagnosticsRu.imageReadError))
    reader.readAsDataURL(blob)
  })
}

/** Сериализует комплект для переноса. */
export const exportKit = async (kit: SavedKit, blobs: Map<string, Blob>) => {
  if (!isSavedKit(kit)) throw new Error(diagnosticsRu.invalidKitData)
  const images: Record<string, string> = {}
  for (const id of assetIds(kit.config)) {
    const blob = blobs.get(id)
    if (!blob) throw new Error(diagnosticsRu.missingKitImage)
    await validateImage(blob)
    images[id] = await dataUrl(blob)
  }
  return new Blob([JSON.stringify({ version: fileVersion, kit, images })], {
    type: 'application/json',
  })
}

/** Читает выбранное изображение. */
const readImage = (url: unknown) => {
  if (typeof url === 'string' && url.length <= (maxImageBytes * 4) / 3 + 32) {
    const parts = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(url)
    if (parts && parts[2].length % 4 === 0) {
      try {
        const bytes = atob(parts[2])
        const buffer = new Uint8Array(bytes.length)
        for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i)
        return new Blob([buffer], { type: parts[1] })
      } catch {
        throw new Error(diagnosticsRu.invalidImageEncoding)
      }
    }
  }
  throw new Error(diagnosticsRu.checkEmbeddedImageFormatsAndSizes)
}

/** Добавляет импортированный комплект. */
export const importKit = async (file: Blob) => {
  if (!file.size || file.size > maxFileBytes) throw new Error(diagnosticsRu.selectAJsonFileUpTo)
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error(diagnosticsRu.couldNotReadJsonCheckFile)
  }
  if (!record(data) || data.version !== fileVersion) {
    throw new Error(diagnosticsRu.unsupportedKitFileVersion)
  }
  const { kit, images } = data
  if (record(kit) && record(kit.config) && kit.config.version !== defaultKit.version) {
    throw new Error(diagnosticsRu.unsupportedKitConfigurationVersion)
  }
  if (Object.keys(data).length !== 3 || !isSavedKit(kit) || !record(images)) {
    throw new Error(diagnosticsRu.invalidKitStructureOrSettings)
  }
  const ids = assetIds(kit.config)
  if (Object.keys(images).length !== ids.length || !ids.every(key => Object.hasOwn(images, key))) {
    throw new Error(diagnosticsRu.imageListDoesNotMatchThe)
  }
  // Даже при повторном импорте внешние идентификаторы никогда не попадают
  // в ключи хранилища. Одна картинка в нескольких местах занимает одну запись.
  const mapped = new Map<string, string>()
  const blobs = new Map<string, Blob>()
  for (const oldId of ids) {
    const blob = readImage(images[oldId])
    await validateImage(blob)
    const id = newId()
    mapped.set(oldId, id)
    blobs.set(id, blob)
  }
  const { config, type, goalkeeper } = kit
  const branding = config.branding.map(b => ({
    ...b,
    assetId: mapped.get(b.assetId) ?? b.assetId,
  }))
  return { kit: makeSavedKit({ ...config, branding }, config.name, type, goalkeeper), blobs }
}
