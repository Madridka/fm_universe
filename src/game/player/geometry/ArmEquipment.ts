import { sleeveTypeFor } from '@/game/player/player.config'

import type { PlayerAccessories, PlayerConfig } from '@/game/player/player.config'

interface WristLayer {
  start: number
  end: number
  zone: 'left' | 'right' | 'tapeLeft' | 'tapeRight'
}

export type GloveType = PlayerAccessories['gloveDesign'] | 'field' | 'none'

export const allEquipment = { accessories: true, gloves: true, extras: true }
export type EquipmentLayers = typeof allEquipment

// И ключ кеша, и построение сетки используют один расчёт видимых деталей.
// Расстояния отсчитываются от плеча в метрах выкройки эталонной модели.
/** Добавляет экипировку руки. */
export const armEquipment = (config: PlayerConfig, sign: number, enabled = allEquipment) => {
  const { accessories: a } = config.appearance
  const keeper = config.kit.goalkeeper
  const sleeveType = sleeveTypeFor(config)
  const left = sign > 0
  const side = left ? 'left' : 'right'
  const layers: WristLayer[] = []
  let end = 0.588
  /** Определяет слой отрисовки. */
  const layer = (width: number, zone: WristLayer['zone']) => {
    const start = end - width / 1000
    layers.push({ start, end, zone })
    end = start - 0.002
  }
  if (!keeper && enabled.accessories) {
    if ((left ? a.wristbandLeft : a.wristbandRight) !== 'none') layer(a.wristbandWidth, side)
    if (left && a.tapeLeft) layer(a.tapeLeftWidth, 'tapeLeft')
    if (!left && a.tapeRight) layer(a.tapeRightWidth, 'tapeRight')
  }
  const keeperGloves = keeper && enabled.gloves
  const gloves: GloveType = keeperGloves
    ? a.gloveDesign
    : !keeper && enabled.extras && a.fieldGloves
      ? 'field'
      : 'none'
  const cuffInset = sleeveType === 'short' ? 0 : keeperGloves ? 0.01 : Math.max(0, 0.57 - end)
  return {
    sleeveType,
    layers,
    cuffInset,
    gloves,
    thermal: enabled.extras && sleeveType === 'short' && a.thermal,
    captain: enabled.accessories && a.captain && a.captainSide === side,
    otherCaptain: enabled.accessories && a.captain && a.captainSide !== side,
  }
}

export type ArmEquipment = ReturnType<typeof armEquipment>
