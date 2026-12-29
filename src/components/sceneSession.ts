import { getCurrentInstance, type App } from 'vue'
import type { GameSession } from '../game/core/Game'
import { retainAssets } from '../game/player/kit/assets'

// Сцену освобождаем при каждом переходе. Черновик, изображения комплектов
// и отчёты диагностики принадлежат конкретному приложению до его закрытия.
const sessions = new WeakMap<App, GameSession>()

export function useSceneSession() {
  const app = getCurrentInstance()!.appContext.app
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
