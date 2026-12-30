import type { BodyType } from '@/game/player/player.config'

// Размеры в метрах для игрока 185 см / 80 кг. Ширина плеч измерена между
// суставами. Радиусы сечений заданы до припуска ткани, углы — в градусах.
export interface PlayerBodyProportions {
  shoulderWidth: number
  shoulderSlope: number
  deltoidRadius: number
  deltoidDepth: number
  chestWidth: number
  waistWidth: number
  hipWidth: number
  upperArmRadius: number
  upperArmDepth: number
  elbowRadius: number
  forearmRadius: number
  forearmDepth: number
  wristRadius: number
  thighRadius: number
  calfRadius: number
  shoulderAbduction: number
  shoulderExtension: number
  elbowFlexion: number
  wristRotation: number
  wristExtension: number
}

export const athleticBody: Readonly<PlayerBodyProportions> = {
  shoulderWidth: 0.382,
  shoulderSlope: 0.023,
  deltoidRadius: 0.063,
  deltoidDepth: 0.073,
  chestWidth: 0.414,
  waistWidth: 0.342,
  hipWidth: 0.402,
  upperArmRadius: 0.053,
  upperArmDepth: 0.058,
  elbowRadius: 0.044,
  forearmRadius: 0.05,
  forearmDepth: 0.052,
  wristRadius: 0.026,
  thighRadius: 0.081,
  calfRadius: 0.066,
  shoulderAbduction: 12,
  shoulderExtension: 4,
  elbowFlexion: 17,
  wristRotation: -7,
  wristExtension: 7,
}

// Выкройка короткого рукава. Длина измеряется до внешней кромки
// от плечевого сустава. Окат и середина общие для обоих вариантов.
export const sleeveFit = {
  length: 0.276,
  trimWidth: 0.016,
  upperRadius: 0.062,
  middleRadius: 0.064,
  lowerRadius: 0.068,
  clearance: 0.01,
} as const

export const upperArmLength = 0.32
export const bicepsLevel = upperArmLength - 0.06
export const foreArmLength = 0.27
export const reach = upperArmLength + foreArmLength

// Полуширина по центрам суставов, спуск от исходного уровня и припуск
// ткани заданы в метрах. Остальные величины — множители профиля.
export const builds = {
  slim: {
    shoulder: { width: 0.158, drop: 0.027, deltoid: 0.92, ease: 0.009 },
    chestWidth: 0.89,
    chestDepth: 0.87,
    waist: 0.86,
    hips: 0.91,
    arms: 0.81,
    legs: 0.84,
    neck: 0.9,
  },
  normal: {
    shoulder: { width: 0.176, drop: 0.025, deltoid: 0.96, ease: 0.01 },
    chestWidth: 0.95,
    chestDepth: 0.94,
    waist: 0.95,
    hips: 0.96,
    arms: 0.92,
    legs: 0.92,
    neck: 0.95,
  },
  athletic: {
    shoulder: {
      width: athleticBody.shoulderWidth / 2,
      drop: athleticBody.shoulderSlope,
      deltoid: 1,
      ease: sleeveFit.clearance,
    },
    chestWidth: 1,
    chestDepth: 1,
    waist: 1,
    hips: 1,
    arms: 1,
    legs: 1,
    neck: 1,
  },
  strong: {
    shoulder: { width: 0.214, drop: 0.022, deltoid: 0.92, ease: 0.011 },
    chestWidth: 1.11,
    chestDepth: 1.14,
    waist: 1.07,
    hips: 1.08,
    arms: 1.15,
    legs: 1.11,
    neck: 1.11,
  },
  stocky: {
    shoulder: { width: 0.193, drop: 0.025, deltoid: 0.89, ease: 0.009 },
    chestWidth: 1.06,
    chestDepth: 1.09,
    waist: 1.19,
    hips: 1.11,
    arms: 1.08,
    legs: 1.13,
    neck: 1.07,
  },
} satisfies Record<BodyType, object>
