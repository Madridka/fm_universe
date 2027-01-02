import { afterEach, beforeEach, expect, test } from 'bun:test'
import { createPinia } from 'pinia'

import { settingsKey, useSettingsStore } from '@/stores/settings'

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
const memory = new Map<string, string>()
/** Создаёт хранилище настроек для теста. */
const openSettings = () => useSettingsStore(createPinia())

beforeEach(() => {
  memory.clear()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
    },
  })
})

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original)
  else Reflect.deleteProperty(globalThis, 'localStorage')
})

test('Первый запуск и восстановление всех групп настроек до отрисовки', () => {
  const settings = openSettings()
  expect(settings.interface.mainMenuTheme).toBe('panorama')
  expect(settings.developer.showTools).toBe(false)
  expect(settings.interface.positionLabels).toBe('auto')
  settings.interface.positionLabels = 'en'
  settings.interface.mainMenuTheme = 'tactics'
  settings.interface.reducedMotion = true
  settings.graphics.scale = 0.5
  settings.graphics.antialias = false
  settings.developer.showTools = true
  const restored = openSettings()
  expect(restored.interface).toEqual(settings.interface)
  expect(restored.graphics).toEqual(settings.graphics)
  expect(restored.developer.showTools).toBe(true)
})

test('Некорректные поля, оборванный JSON и другая версия не ломают запуск', () => {
  for (const raw of ['{', 'null', '{"version":99,"interface":{"mainMenuTheme":"retro"}}']) {
    memory.set(settingsKey, raw)
    expect(openSettings().interface.mainMenuTheme).toBe('panorama')
  }
  memory.set(
    settingsKey,
    JSON.stringify({
      version: 1,
      interface: { mainMenuTheme: 'old', showHints: false, showFps: 'false', scale: -1 },
      graphics: { scale: 0.01, audience: false, shadowResolution: 8192, obsolete: 1 },
      developer: null,
    }),
  )
  const restored = openSettings()
  expect(restored.interface).toMatchObject({
    mainMenuTheme: 'panorama',
    showHints: false,
    showFps: false,
    scale: 1,
  })
  expect(restored.graphics).toMatchObject({ scale: 1, audience: false, shadowResolution: 4096 })
  expect(restored.graphics).not.toHaveProperty('obsolete')
  expect(restored.developer.showTools).toBe(false)
})

test('Частичный и полный сброс сохраняют остальные данные пользователя', () => {
  memory.set('other', 'keep')
  const settings = openSettings()
  settings.interface.mainMenuTheme = 'retro'
  settings.graphics.animateBoards = true
  settings.developer.showTools = true
  settings.reset('graphics')
  const partial = openSettings()
  expect(partial.graphics.animateBoards).toBe(false)
  expect(partial.interface.mainMenuTheme).toBe('retro')
  expect(partial.developer.showTools).toBe(true)
  settings.reset()
  const reset = openSettings()
  expect(reset.interface.mainMenuTheme).toBe('panorama')
  expect(reset.developer.showTools).toBe(false)
  expect(memory.get('other')).toBe('keep')
  settings.interface.scale = 1.15
  expect(openSettings().interface.scale).toBe(1.15)
})

test('Лаборатория запоминает режим и ограничение срезов, старые настройки совместимы', () => {
  memory.set(settingsKey, JSON.stringify({ version: 1, developer: { showTools: true } }))
  const settings = openSettings()
  expect(settings.developer).toEqual({
    showTools: true,
    decisionMode: 'experiments',
    globalSnapshots: false,
  })
  settings.developer.decisionMode = 'diagnostics'
  settings.developer.globalSnapshots = true
  expect(openSettings().developer).toEqual(settings.developer)
  memory.set(settingsKey, JSON.stringify({ developer: { decisionMode: 'unknown' } }))
  expect(openSettings().developer.decisionMode).toBe('experiments')
})

test('При блокировке localStorage настройки действуют до конца сеанса', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('Storage disabled')
    },
  })
  const settings = openSettings()
  settings.interface.mainMenuTheme = 'retro'
  expect(settings.interface.mainMenuTheme).toBe('retro')
  expect(settings.persistenceFailed).toBe(true)
})

test('Язык сохраняется, сбрасывается и проверяется при чтении старых настроек', () => {
  const settings = openSettings()
  expect(settings.interface.language).toBe('ru')
  settings.interface.language = 'en'
  expect(openSettings().interface.language).toBe('en')
  settings.reset('interface')
  expect(openSettings().interface.language).toBe('ru')
  memory.set(
    settingsKey,
    JSON.stringify({ version: 1, interface: { language: 'xx', mainMenuTheme: 'retro' } }),
  )
  expect(openSettings().interface).toMatchObject({ language: 'ru', mainMenuTheme: 'retro' })
})
