import { generatePlayerAppearance } from '@/game/player/appearance'
import { updateKit } from '@/game/player/kit/config'
import { goalkeeperPresets, kitPresets } from '@/game/player/kit/presets'

import type { ClubSnapshot, PlayerId, PlayerIdentity, PlayerSnapshot } from '@/football/domain'
import type { AppearanceOverrides } from '@/game/player/appearance'
import type { SavedKit } from '@/game/player/kit/kitFile'
import type { PlayerAccessories, PlayerConfig, PlayerKit } from '@/game/player/player.config'

export interface VisualProfiles {
  appearances?: ReadonlyMap<string, AppearanceOverrides>
  equipment?: ReadonlyMap<string, { shirtName?: string; accessories?: Partial<PlayerAccessories> }>
  kits?: ReadonlyMap<string, Pick<SavedKit, 'config' | 'goalkeeper'>>
}

export interface PlayerVisualInput {
  player: PlayerIdentity
  snapshot: PlayerSnapshot
  club: ClubSnapshot
  shirtNumber?: number
  kit?: 'home' | 'away' | 'third'
  goalkeeperKit?: 'home' | 'away'
}

// FNV-1a даёт стабильный 32-битный seed по постоянному ID, независимо от языка и сезона.
/** Определяет начальное значение генератора внешности. */
const appearanceSeed = (id: PlayerId) => {
  let seed = 0x811c9dc5
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 0x01000193)
  return seed >>> 0
}

/** Согласует внешность игрока с историческими данными. */
export const resolvePlayerAppearance = (
  snapshot: PlayerSnapshot,
  profiles: VisualProfiles = {},
) => {
  const { playerId, heightCm, weightKg, appearanceProfileId, equipmentProfileId } = snapshot
  const seed = appearanceSeed(playerId)
  const profile = profiles.appearances?.get(appearanceProfileId ?? playerId)
  const gear = profiles.equipment?.get(equipmentProfileId ?? playerId)
  const overrides: AppearanceOverrides = {
    ...profile,
    accessories: { ...profile?.accessories, ...gear?.accessories },
  }
  // Диапазоны конструктора относятся только к геометрии модели.
  if (heightCm !== undefined)
    overrides.height = Math.max(160, Math.min(205, Math.round(heightCm))) / 100
  if (weightKg !== undefined) overrides.weight = Math.max(45, Math.min(140, Math.round(weightKg)))
  return { seed, appearance: generatePlayerAppearance(seed, overrides) }
}

const fieldDefaults = { home: kitPresets[0], away: kitPresets[6], third: kitPresets[4] }

/** Выбирает экипировку игрока. */
export const resolvePlayerEquipment = (
  { player, snapshot, club, shirtNumber, kit = 'home', goalkeeperKit }: PlayerVisualInput,
  profiles: VisualProfiles = {},
): PlayerKit => {
  const { primaryPosition, positions, equipmentProfileId } = snapshot
  const goalkeeper = primaryPosition
    ? primaryPosition === 'GK'
    : positions.length
      ? positions.every(position => position === 'GK')
      : shirtNumber === 1
  const keeperIndex = (goalkeeperKit ?? kit) === 'away' ? 1 : 0
  const id = goalkeeper ? club.goalkeeperKitIds?.[keeperIndex] : club[`${kit}KitId`]
  const custom = id ? profiles.kits?.get(id) : undefined
  const presets = goalkeeper ? goalkeeperPresets : kitPresets
  const fallback = goalkeeper ? goalkeeperPresets[keeperIndex] : fieldDefaults[kit]
  const design =
    custom?.goalkeeper === goalkeeper
      ? custom.config
      : (presets.find(preset => preset.id === id) ?? fallback)
  const gear = profiles.equipment?.get(equipmentProfileId ?? player.id)
  return {
    goalkeeper,
    shirtName: gear?.shirtName?.trim() || player.lastName || player.displayName,
    // PlayerKit требует число. Без номера отключаем все три места его печати.
    shirtNumber: shirtNumber ?? 0,
    design:
      shirtNumber === undefined
        ? updateKit(design, {
            printing: {
              back: { enabled: false },
              chest: { enabled: false },
              shorts: { enabled: false },
            },
          })
        : design,
  }
}

/** Преобразует футбольную запись в параметры визуальной модели. */
export const createPlayerVisualConfig = (
  input: PlayerVisualInput,
  profiles: VisualProfiles = {},
) => {
  if (input.player.id !== input.snapshot.playerId) {
    throw new Error('Срез внешности относится к другому футболисту.')
  }
  const { seed, appearance } = resolvePlayerAppearance(input.snapshot, profiles)
  const config: PlayerConfig = { appearance, kit: resolvePlayerEquipment(input, profiles) }
  return { seed, config }
}
