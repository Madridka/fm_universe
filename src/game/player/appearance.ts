import {
  armSides,
  baseAppearance,
  beardStyles,
  bodyTypes,
  bootsColors,
  eyebrowStyles,
  eyeColors,
  faceShapes,
  gloveDesigns,
  hairColors,
  hairStyles,
  jawShapes,
  noseShapes,
  playerConfig,
  shoulderFields,
  skinTones,
  sleeveTypes,
  sockHeights,
  wristbandTypes,
} from '@/game/player/player.config'

import type {
  BeardStyle,
  BodyType,
  HairStyle,
  PlayerAccessories,
  PlayerAppearance,
  WristbandType,
} from '@/game/player/player.config'

/** Проверяет структуру записи. */
const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Ожидался объект с параметрами игрока.')
  }
  return value as Record<string, unknown>
}

/** Проверяет числовое значение. */
const numeric = (value: unknown, name: string, min: number, max: number, units = 1) => {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    Math.round(value * units) / units !== value
  ) {
    throw new Error(
      `Проверьте поле «${name}». Допустимый диапазон от ${min} до ${max}, шаг ${1 / units}.`,
    )
  }
  return value
}

/** Определяет цвет элемента. */
const color = (value: unknown) => {
  if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value)) {
    throw new Error('Укажите цвет в формате #RRGGBB.')
  }
  return value
}

/** Проверяет вариант по списку допустимых значений. */
const variant = <T extends string>(allowed: readonly T[], value: unknown, name: string) => {
  const choice = allowed.find(item => item === value)
  if (!choice) throw new Error(`Недопустимое значение поля «${name}».`)
  return choice
}

/** Восстанавливает индивидуальные аксессуары. */
const readAccessories = (input: unknown, base: PlayerAccessories): PlayerAccessories => {
  const data = record(input)
  /** Находит запись по ключу. */
  const get = (key: keyof PlayerAccessories) => (data[key] === undefined ? base[key] : data[key])
  /** Форматирует логическое состояние. */
  const flag = (key: keyof PlayerAccessories) => {
    const value = get(key)
    if (typeof value !== 'boolean') throw new Error(`Укажите true или false для «${key}».`)
    return value
  }
  return {
    sleeveType: variant(sleeveTypes, get('sleeveType'), 'Рукава'),
    goalkeeperSleeveType: variant(sleeveTypes, get('goalkeeperSleeveType'), 'Рукава вратаря'),
    bootsColor: color(get('bootsColor')),
    bootsSecondary: color(get('bootsSecondary')),
    bootsSole: color(get('bootsSole')),
    bootsLaces: color(get('bootsLaces')),
    bootsDetail: color(get('bootsDetail')),
    wristbandLeft: variant(wristbandTypes, get('wristbandLeft'), 'Левый напульсник'),
    wristbandRight: variant(wristbandTypes, get('wristbandRight'), 'Правый напульсник'),
    wristbandColor: color(get('wristbandColor')),
    wristbandWidth: numeric(get('wristbandWidth'), 'Ширина напульсника', 20, 65),
    tapeLeft: flag('tapeLeft'),
    tapeRight: flag('tapeRight'),
    tapeLeftColor: color(get('tapeLeftColor')),
    tapeRightColor: color(get('tapeRightColor')),
    tapeLeftWidth: numeric(get('tapeLeftWidth'), 'Ширина левого тейпа', 10, 35),
    tapeRightWidth: numeric(get('tapeRightWidth'), 'Ширина правого тейпа', 10, 35),
    captain: flag('captain'),
    captainSide: variant(armSides, get('captainSide'), 'Рука с повязкой'),
    captainColor: color(get('captainColor')),
    captainSecondary: color(get('captainSecondary')),
    captainLetter: flag('captainLetter'),
    captainInk: color(get('captainInk')),
    thermal: flag('thermal'),
    thermalLinked: flag('thermalLinked'),
    thermalColor: color(get('thermalColor')),
    fieldGloves: flag('fieldGloves'),
    fieldGloveColor: color(get('fieldGloveColor')),
    gloveDesign: variant(gloveDesigns, get('gloveDesign'), 'Дизайн перчаток'),
    glovePrimary: color(get('glovePrimary')),
    gloveSecondary: color(get('gloveSecondary')),
    glovePalm: color(get('glovePalm')),
    gloveStrap: color(get('gloveStrap')),
    gloveDetail: color(get('gloveDetail')),
    sockHeight: variant(sockHeights, get('sockHeight'), 'Высота гетр'),
  }
}

// Считываем только известные поля. Отсутствующие параметры получают значения
// пресета, а явные null, некорректные типы и неизвестные варианты отклоняем.
/** Разбирает параметры внешности. */
const readAppearance = (input: unknown, base: PlayerAppearance): PlayerAppearance => {
  const {
    height = base.height,
    weight = base.weight,
    bodyType = base.bodyType,
    shoulders = {},
    skinTone = base.skinTone,
    face = {},
    hair = {},
    beard = {},
    accessories = {},
  } = record(input)
  const changes = record(shoulders)
  const defaults = bodyType === base.bodyType ? base.shoulders : baseAppearance.shoulders
  /** Рассчитывает поправку к профилю. */
  const adjustment = (key: keyof typeof shoulderFields) => {
    const { title, limit } = shoulderFields[key]
    const value = changes[key] === undefined ? defaults[key] : changes[key]
    return numeric(value, title, -limit, limit)
  }
  const {
    shape = base.face.shape,
    jaw = base.face.jaw,
    nose = base.face.nose,
    eyebrows = base.face.eyebrows,
    eyeColor = base.face.eyeColor,
  } = record(face)
  const { style: cut = base.hair.style, color: hairColor = base.hair.color } = record(hair)
  const {
    style: growth = base.beard.style,
    color: beardColor = base.beard.color === base.hair.color ? hairColor : base.beard.color,
  } = record(beard)
  return {
    height: numeric(height, 'Рост', 1.6, 2.05, 100),
    weight: numeric(weight, 'Вес', 45, 140),
    bodyType: variant(bodyTypes, bodyType, 'Телосложение'),
    shoulders: {
      width: adjustment('width'),
      slope: adjustment('slope'),
      deltoid: adjustment('deltoid'),
      sleeveAllowance: adjustment('sleeveAllowance'),
    },
    skinTone: color(skinTone),
    face: {
      shape: variant(faceShapes, shape, 'Форма лица'),
      jaw: variant(jawShapes, jaw, 'Челюсть'),
      nose: variant(noseShapes, nose, 'Нос'),
      eyebrows: variant(eyebrowStyles, eyebrows, 'Брови'),
      eyeColor: color(eyeColor),
    },
    hair: { style: variant(hairStyles, cut, 'Причёска'), color: color(hairColor) },
    beard: { style: variant(beardStyles, growth, 'Борода'), color: color(beardColor) },
    accessories: readAccessories(accessories, base.accessories),
  }
}

/** Определяет итоговые параметры внешности. */
export const resolveAppearance = (
  overrides: AppearanceOverrides = {},
  base: PlayerAppearance = baseAppearance,
) => {
  return readAppearance(overrides, base)
}

/** Восстанавливает исходную модель игрока. */
const originalPlayer = (): PlayerData => {
  return {
    ...identityDefaults,
    firstName: 'Алекс',
    surname: playerConfig.kit.shirtName,
    number: playerConfig.kit.shirtNumber,
    seed: 7,
    appearance: resolveAppearance(),
  }
}

export const shirtNumbers = { min: 1, max: 99 }
export const roles = ['auto', 'outfield', 'goalkeeper'] as const
export const positions = ['auto', 'goalkeeper', 'defender', 'midfielder', 'forward'] as const
export interface PlayerIdentity {
  firstName: string
  surname: string
  shirtName: string
  number: number
  role: (typeof roles)[number]
  position: (typeof positions)[number]
}

export interface PlayerData extends PlayerIdentity {
  seed: number
  appearance: PlayerAppearance
}

const identityDefaults = { role: 'auto', position: 'auto', shirtName: '' } as const

/** Учитывает явную роль и автоматический выбор вратаря. */
export const isGoalkeeper = ({ role, position, number }: PlayerIdentity) => {
  if (role !== 'auto') return role === 'goalkeeper'
  if (position !== 'auto') return position === 'goalkeeper'
  return number === 1
}

export type AppearanceOverrides = {
  [K in keyof PlayerAppearance]?: PlayerAppearance[K] extends object
    ? Partial<PlayerAppearance[K]>
    : PlayerAppearance[K]
}

export const generatorVersion = 1
export const maxSeed = 0xffffffff

/** Сериализует конфигурацию игрока. */
export const serializePlayer = (player: PlayerData) => {
  return JSON.stringify(player, null, 2)
}

/** Определяет отображаемое имя игрока. */
const playerName = (value: unknown, label: string) => {
  if (typeof value !== 'string' || value.length > 32 || /[\p{Cc}]/u.test(value)) {
    throw new Error(`Поле «${label}» должно содержать до 32 печатных символов.`)
  }
  return value
}

// Импорт одного объекта внешности сохраняет имя, номер и seed выбранного игрока.
/** Разбирает и нормализует JSON игрока. */
export const parsePlayerJSON = (
  text: string,
  current: PlayerData = originalPlayer(),
): PlayerData => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Ошибка синтаксиса JSON. Проверьте кавычки и запятые.')
  }
  const data = record(parsed)
  const full = Object.hasOwn(data, 'appearance')
  const appearance = full ? record(data.appearance) : data
  if (!Object.keys(baseAppearance).some(key => Object.hasOwn(appearance, key))) {
    throw new Error('Не найдены параметры внешности.')
  }
  const {
    firstName,
    surname,
    number,
    seed,
    shirtName = '',
    role = 'auto',
    position = 'auto',
  } = full ? data : current
  return {
    firstName: playerName(firstName, 'Имя'),
    surname: playerName(surname, 'Фамилия'),
    shirtName: playerName(shirtName, 'Имя на футболке'),
    role: variant(roles, role, 'Роль'),
    position: variant(positions, position, 'Позиция'),
    number: numeric(number, 'Номер', shirtNumbers.min, shirtNumbers.max),
    seed: numeric(seed, 'Seed', 0, maxSeed),
    appearance: readAppearance(appearance, baseAppearance),
  }
}

/** Генерирует начальное значение для повторяемой серии. */
export const randomSeed = () => {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]
}

// Mulberry32. Состояние принадлежит одному вызову, результат не зависит от
// порядка создания игроков. Диапазон генератора [0, 1).
/** Создаёт воспроизводимую последовательность по начальному значению. */
export const seededRandom = (seed: number) => {
  let state = numeric(seed, 'Seed', 0, maxSeed)
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000
  }
}

const hairWeights: Record<HairStyle, number> = {
  bald: 5,
  buzzCut: 12,
  short: 18,
  shortFade: 15,
  sidePart: 8,
  slickBack: 5,
  spiky: 4,
  medium: 6,
  messy: 7,
  curlyShort: 8,
  curlyMedium: 4,
  afro: 2,
  mohawk: 1,
  long: 3,
  ponytail: 2,
  manBun: 2,
  receding: 3,
}
const beardWeights: Record<BeardStyle, number> = {
  clean: 38,
  stubble: 21,
  heavyStubble: 13,
  shortBeard: 12,
  fullBeard: 6,
  goatee: 3,
  mustache: 4,
  mustacheGoatee: 3,
}
const buildWeights: Record<BodyType, number> = {
  slim: 16,
  normal: 34,
  athletic: 30,
  strong: 13,
  stocky: 7,
}
const bandWeights: Record<WristbandType, number> = { none: 72, white: 14, black: 9, colored: 5 }
const commonHairColors = hairColors.slice(0, 6)
const brownEyes = eyeColors.slice(0, 3)
const bandColors = bootsColors.slice(2)

/** Создаёт воспроизводимую внешность по начальному значению генератора. */
export const generatePlayerAppearance = (seed: number, overrides: AppearanceOverrides = {}) => {
  const random = seededRandom(seed)
  /** Выбирает элемент набора. */
  const pick = <T>(values: readonly T[]) => {
    return values[Math.floor(random() * values.length)]
  }
  /** Вычисляет вклад с учётом веса. */
  const weighted = <T extends string>(values: readonly T[], weights: Record<T, number>) => {
    let roll = random() * values.reduce((sum, item) => sum + weights[item], 0)
    for (const value of values) {
      roll -= weights[value]
      if (roll < 0) return value
    }
    return values[values.length - 1]
  }

  const hairColor = pick(random() < 0.7 ? commonHairColors : hairColors)
  // Сумма трёх равномерных величин даёт максимум плотности около 1,82 м.
  const height = Math.round(160 + (random() + random() + random()) * 15) / 100
  const generated: PlayerAppearance = {
    height,
    weight: baseAppearance.weight,
    bodyType: weighted(bodyTypes, buildWeights),
    shoulders: baseAppearance.shoulders,
    skinTone: pick(skinTones),
    face: {
      shape: pick(faceShapes),
      jaw: pick(jawShapes),
      nose: pick(noseShapes),
      eyebrows: pick(eyebrowStyles),
      eyeColor: pick(random() < 0.5 ? brownEyes : eyeColors),
    },
    hair: { style: weighted(hairStyles, hairWeights), color: hairColor },
    beard: { style: weighted(beardStyles, beardWeights), color: hairColor },
    accessories: {
      ...baseAppearance.accessories,
      sleeveType: random() < 0.75 ? 'short' : 'long',
      bootsColor: pick(bootsColors),
      wristbandLeft: weighted(wristbandTypes, bandWeights),
      wristbandRight: weighted(wristbandTypes, bandWeights),
      wristbandColor: pick(bandColors),
    },
  }
  // Переопределения накладываются после всех случайных выборов.
  return resolveAppearance(overrides, generated)
}

// Фиксируем силуэты, остальные параметры берём из независимых seed.
const lineup: [string, string, AppearanceOverrides][] = [
  [
    'Лев',
    'Громов',
    {
      height: 2.02,
      bodyType: 'strong',
      skinTone: '#dfae8d',
      hair: { style: 'bald', color: '#493124' },
      beard: { style: 'fullBeard' },
      accessories: { sleeveType: 'long', bootsColor: '#191919' },
    },
  ],
  [
    'Ян',
    'Вест',
    {
      height: 1.64,
      bodyType: 'slim',
      skinTone: '#f6dccd',
      hair: { style: 'sidePart', color: '#d8b576' },
      beard: { style: 'clean' },
    },
  ],
  [
    'Лука',
    'Маро',
    {
      height: 1.87,
      bodyType: 'normal',
      skinTone: '#573529',
      hair: { style: 'curlyMedium', color: '#151315' },
      beard: { style: 'goatee' },
    },
  ],
  [
    'Илья',
    'Северин',
    {
      height: 1.77,
      bodyType: 'stocky',
      skinTone: '#e9bfa5',
      hair: { style: 'buzzCut', color: '#a24d29' },
      beard: { style: 'mustache' },
      face: { shape: 'square', jaw: 'square' },
    },
  ],
  [
    'Рой',
    'Ланге',
    {
      height: 1.93,
      bodyType: 'slim',
      skinTone: '#d69d7c',
      hair: { style: 'long', color: '#785236' },
      beard: { style: 'stubble' },
    },
  ],
  [
    'Дани',
    'Росса',
    {
      height: 1.75,
      bodyType: 'athletic',
      skinTone: '#38231e',
      hair: { style: 'afro', color: '#241b17' },
      beard: { style: 'clean' },
    },
  ],
  ['Алекс', 'PLAYER', {}],
  [
    'Тим',
    'Остин',
    {
      height: 1.8,
      bodyType: 'normal',
      skinTone: '#684130',
      hair: { style: 'shortFade', color: '#151315' },
      beard: { style: 'shortBeard' },
      accessories: { wristbandLeft: 'white', wristbandRight: 'black' },
    },
  ],
  [
    'Мартин',
    'Скай',
    {
      height: 1.96,
      bodyType: 'strong',
      skinTone: '#efcbb6',
      hair: { style: 'manBun', color: '#9c8058' },
      beard: { style: 'heavyStubble' },
    },
  ],
  [
    'Нико',
    'Санти',
    {
      height: 1.71,
      bodyType: 'normal',
      skinTone: '#a96f51',
      hair: { style: 'mohawk', color: '#ebdbb9' },
      beard: { style: 'mustacheGoatee' },
    },
  ],
  [
    'Феликс',
    'Грант',
    {
      height: 1.82,
      bodyType: 'athletic',
      skinTone: '#b97e5b',
      hair: { style: 'ponytail', color: '#493124' },
      beard: { style: 'stubble' },
      accessories: { sleeveType: 'long', wristbandRight: 'colored' },
    },
  ],
]

/** Формирует команду для демонстрации. */
export const createDemoTeam = (): PlayerData[] => {
  return lineup.map(([firstName, surname, overrides], index) => {
    const number = index + 1
    if (number === playerConfig.kit.shirtNumber) return originalPlayer()
    const seed = 1100 + number
    return {
      ...identityDefaults,
      firstName,
      surname,
      number,
      seed,
      appearance: generatePlayerAppearance(seed, overrides),
    }
  })
}
