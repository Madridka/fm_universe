import { getCurrentInstance } from 'vue'

import { retainAssets } from '@/game/player/kit/assets'

import type { GameSession } from '@/game/core/Game'
import type { App } from 'vue'

// Сцену освобождаем при каждом переходе. Черновик, изображения комплектов
// и отчёты диагностики принадлежат конкретному приложению до его закрытия.
const sessions = new WeakMap<App, GameSession>()

/** Сохраняет черновик сцены в пределах приложения и освобождает ресурсы при размонтировании. */
export const useSceneSession = () => {
  const instance = getCurrentInstance()
  if (!instance) throw new Error('useSceneSession requires setup')
  const app = instance.appContext.app
  const existing = sessions.get(app)
  if (existing) return existing
  const session: GameSession = {}
  sessions.set(app, session)
  app.onUnmount(() => {
    retainAssets(session)
    sessions.delete(app)
  })
  return session
}
