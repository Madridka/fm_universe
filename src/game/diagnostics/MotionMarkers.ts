import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
} from 'three'

import { motionSpeed, movementAngle } from '@/game/movement/PlayerMotion'

import type { PlayerMotion } from '@/game/movement/PlayerMotion'

/** Размещает диагностический маркер. */
const marker = (geometry: BufferGeometry, color: number) => {
  return new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide, toneMapped: false }))
}

// Один комплект на всю сцену. Разные длины позволяют видеть все три
// наконечника при совпадении направления взгляда, корпуса и движения.
export class MotionMarkers extends Group {
  private readonly arrow = new BufferGeometry()
    .setAttribute(
      'position',
      new Float32BufferAttribute(
        [
          -0.02, 0, 0.22, 0.02, 0, 0.22, -0.02, 0, 0.8, 0.02, 0, 0.8, -0.1, 0, 0.79, 0.1, 0, 0.79,
          0, 0, 1,
        ],
        3,
      ),
    )
    .setIndex([0, 2, 1, 1, 2, 3, 4, 6, 5])
  private readonly movement = marker(this.arrow, 0x47ff74)
  private readonly body = marker(this.arrow, 0x287aff)
  private readonly gaze = marker(this.arrow, 0xffe445)
  private readonly selection = marker(new RingGeometry(0.47, 0.52, 48), 0x54edd7)
  private readonly target = marker(new RingGeometry(0.21, 0.27, 24), 0xffe445)

  constructor(team: boolean) {
    super()
    this.add(this.movement, this.body, this.gaze, this.selection, this.target)
    this.movement.scale.z = 1.65
    this.body.scale.z = 1.22
    this.gaze.scale.z = 0.88
    this.movement.position.y = 0.012
    this.body.position.y = 0.036
    this.gaze.position.y = 0.06
    this.selection.visible = team
    this.selection.rotation.x = this.target.rotation.x = -Math.PI / 2
  }

  /** Обновляет видимость объекта. */
  show(state: PlayerMotion, gaze: number, arrows: boolean) {
    this.position.set(state.positionX, 0.015, state.positionZ)
    this.selection.scale.setScalar(arrows ? 1.15 : 1)
    this.movement.visible = arrows && motionSpeed(state) > 0
    this.body.visible = this.gaze.visible = arrows
    this.movement.rotation.y = movementAngle(state)
    this.body.rotation.y = state.facingAngle
    this.gaze.rotation.y = gaze
    const point = state.lookPoint
    this.target.visible = !!point
    if (point) this.target.position.set(point.x - state.positionX, 0, point.z - state.positionZ)
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.removeFromParent()
    this.arrow.dispose()
    this.selection.geometry.dispose()
    this.target.geometry.dispose()
    for (const mesh of [this.selection, this.target, this.movement, this.body, this.gaze])
      mesh.material.dispose()
  }
}
