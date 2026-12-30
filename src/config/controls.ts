import { animationBindings } from '@/game/core/AnimationShortcuts'
import { movementBindings } from '@/game/core/MovementShortcuts'
import { sceneCameras, sceneKeys, testCameras } from '@/game/core/SceneShortcuts'
import { hint } from '@/game/core/Shortcuts'

import { databaseHints, navigation } from '@/config/navigation'

import type { CommandHint } from '@/game/core/Shortcuts'

/** Собирает команды без WebGL-контекста. */
export const allControlHints = (): CommandHint[] => {
  const scene = Object.values(sceneKeys).filter(
    key => key !== sceneKeys.help && key !== sceneKeys.closeHelp,
  )
  return [
    ...Object.values(navigation).map(hint),
    ...databaseHints,
    ...scene.map(hint),
    ...sceneCameras.map(hint),
    ...animationBindings.map(hint),
    ...movementBindings.map((binding): CommandHint => ({
      ...hint(binding),
      category: 'Движение',
    })),
    ...testCameras.map(hint),
  ]
}
