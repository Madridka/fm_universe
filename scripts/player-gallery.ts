import { Vector3 } from 'three'

import { CameraManager } from '@/game/camera/CameraManager'
import { createRenderer } from '@/game/core/Renderer'
import { createScene, disposeResources } from '@/game/core/Scene'
import { PlayerGroup } from '@/game/player/PlayerGroup'

// Отдельная точка входа для документации. Снимаем один и тот же кадр Idle,
// без цикла приложения, панелей, изменения настроек стадиона и внешних ассетов.
/** Сохраняет кадр ракурса. */
const capture = () => {
  const renderer = createRenderer()
  const canvas = renderer.domElement
  const { scene } = createScene()
  const group = new PlayerGroup(scene)
  const player = group.current!
  const cameras = new CameraManager(canvas, group.target, group.bounds)
  const camera = cameras.camera
  const frames: Record<string, string> = {}
  renderer.setSize(1920, 1080, false)
  cameras.resize(1920, 1080)

  /** Подготавливает кадр выбранного ракурса. */
  const shot = (name: string) => {
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    if (renderer.getContext().isContextLost()) throw new Error('Потерян контекст WebGL.')
    frames[name] = canvas.toDataURL('image/jpeg', 0.96)
  }

  /** Управляет орбитой камеры. */
  const orbit = (angle: number, y: number, distance: number, lift: number, forward = 0) => {
    const target = new Vector3(0, y, forward)
      .applyAxisAngle(camera.up, player.yaw)
      .add(player.position)
    camera.position
      .set(0, lift, distance)
      .applyAxisAngle(camera.up, player.yaw + angle)
      .add(target)
    camera.lookAt(target)
  }

  shot('broadcast')
  cameras.select(5)
  shot('front')
  const distance = 1.82 * player.height
  const middle = player.height / 2
  orbit(Math.PI / 4, middle, distance, 0.36)
  shot('angle')
  orbit(Math.PI / 2, middle, distance, 0.36)
  shot('side')
  orbit(Math.PI, middle, distance, 0.36)
  shot('back')
  orbit(0.23, player.height - 0.153, 0.62, 0.035, 0.05)
  shot('head')
  orbit(0.48, 0.115, 0.58, 0.19, 0.04)
  shot('boots')
  cameras.select(5)
  player.toggleSkeleton()
  shot('skeleton')
  player.toggleSkeleton()
  player.togglePose('test')
  orbit(-0.49, middle, distance, 0.36)
  shot('joints')
  player.togglePose('test')
  group.showTeam(true)
  cameras.follow(group.target, group.bounds)
  cameras.select(6)
  shot('team')
  cameras.dispose()
  group.dispose()
  disposeResources(scene)
  renderer.dispose()
  return frames
}

const result = document.createElement('pre')
try {
  result.id = 'gallery'
  result.textContent = JSON.stringify(capture())
} catch (reason) {
  result.id = 'error'
  result.textContent = String(reason)
}
document.body.replaceChildren(result)
