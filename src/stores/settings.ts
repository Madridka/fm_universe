import { defineStore } from 'pinia'
import { reactive, ref, toRefs, watch } from 'vue'

import { lighting } from '@/game/config/lighting.config'

import { menuThemes } from '@/config/menuThemes'

import type { MainMenuTheme } from '@/config/menuThemes'

export const settingsKey = 'fm-universe-settings'
export const interfaceScales = [0.9, 0.95, 1, 1.05, 1.1, 1.15]
export const renderScales = [0.25, 0.5, 0.75, 1] as const
export const pixelRatioLimits = [1, 1.25, 1.5, 1.75, 2, 3, 4]
export const shadowResolutions = [512, 1024, 2048, 4096]

/** Сохраняемые параметры отрисовки, применяемые при входе в сцену. */
export interface GraphicsSettings {
  scale: (typeof renderScales)[number]
  pixelRatioLimit: number
  shadows: boolean
  shadowResolution: number
  audience: boolean
  animateAudience: boolean
  boards: boolean
  animateBoards: boolean
  antialias: boolean
}

/** Версионная структура настроек браузера с независимым сбросом разделов. */
export interface GameSettings {
  version: number
  interface: {
    language: 'ru' | 'en'
    mainMenuTheme: MainMenuTheme
    scale: number
    positionLabels: 'auto' | 'ru' | 'en'
    showHints: boolean
    reducedMotion: boolean
    showFps: boolean
  }
  graphics: GraphicsSettings
  developer: {
    showTools: boolean
    decisionMode: 'experiments' | 'diagnostics'
    globalSnapshots: boolean
  }
}

export type SettingsSection = Exclude<keyof GameSettings, 'version'>

/** Создаёт независимые настройки по умолчанию. */
const defaults = (): GameSettings => {
  return {
    version: 1,
    interface: {
      language: 'ru',
      mainMenuTheme: 'panorama',
      scale: 1,
      positionLabels: 'auto',
      showHints: true,
      reducedMotion: false,
      showFps: false,
    },
    graphics: {
      scale: 1,
      pixelRatioLimit: lighting.pixelRatioLimit,
      shadows: true,
      shadowResolution: lighting.shadow.resolution,
      audience: true,
      animateAudience: false,
      boards: true,
      animateBoards: false,
      antialias: true,
    },
    developer: { showTools: false, decisionMode: 'experiments', globalSnapshots: false },
  }
}

// Берём только известные ключи. Для чисел и строк действуют те же списки,
// которые видны при выборе значений в настройках.
/** Переносит только известные допустимые настройки раздела. */
const restoreSection = <T extends object>(
  target: T,
  source: unknown,
  choices: Partial<{ [K in keyof T]: readonly T[K][] }> = {},
) => {
  if (!source || typeof source !== 'object') return
  const saved = source as Partial<T>
  for (const key of Object.keys(target) as (keyof T)[]) {
    const value = saved[key]
    if (value === undefined) continue
    const valid =
      typeof target[key] === 'boolean' ? typeof value === 'boolean' : choices[key]?.includes(value)
    if (valid) target[key] = value
  }
}

/** Восстанавливает совместимые поля настроек, сохраняя умолчания для новых параметров. */
const load = (raw: string | null) => {
  const state = defaults()
  if (!raw) return state
  let saved: Partial<GameSettings> | null
  try {
    saved = JSON.parse(raw)
  } catch {
    return state
  }
  if (!saved || (saved.version !== undefined && saved.version !== state.version)) return state
  restoreSection(state.interface, saved.interface, {
    language: ['ru', 'en'],
    positionLabels: ['auto', 'ru', 'en'],
    mainMenuTheme: menuThemes.map(theme => theme.id),
    scale: interfaceScales,
  })
  restoreSection(state.graphics, saved.graphics, {
    scale: renderScales,
    pixelRatioLimit: pixelRatioLimits,
    shadowResolution: shadowResolutions,
  })
  restoreSection(state.developer, saved.developer, {
    decisionMode: ['experiments', 'diagnostics'],
  })
  return state
}

/** Синхронно сохраняет настройки и допускает работу при запрете localStorage. */
export const useSettingsStore = defineStore('settings', () => {
  const persistenceFailed = ref(false)
  let raw: string | null = null
  try {
    raw = localStorage.getItem(settingsKey)
  } catch {
    persistenceFailed.value = true
  }
  const state = reactive(load(raw))
  watch(
    state,
    () => {
      try {
        localStorage.setItem(settingsKey, JSON.stringify(state))
        persistenceFailed.value = false
      } catch {
        persistenceFailed.value = true
      }
    },
    { flush: 'sync' },
  )

  /** Восстанавливает исходное состояние. */
  const reset = (section?: SettingsSection) => {
    const initial = defaults()
    if (section) Object.assign(state[section], initial[section])
    else Object.assign(state, initial)
  }

  return { ...toRefs(state), persistenceFailed, reset }
})
