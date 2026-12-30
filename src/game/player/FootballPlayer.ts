import { Group } from 'three'

import { lookAngle, motionSpeed, movementAngle } from '@/game/movement/PlayerMotion'
import { AnimationMarkers } from '@/game/player/animations/AnimationMarkers'
import { AnimationPreview } from '@/game/player/animations/AnimationPreview'
import { PlayerAnimation } from '@/game/player/animations/PlayerAnimation'
import { setStance } from '@/game/player/animations/Poses'
import { PlayerModel } from '@/game/player/PlayerModel'
import { ankleZ } from '@/game/player/PlayerSkeleton'

import type { PlayerMotion } from '@/game/movement/PlayerMotion'
import type { AnimationCommand } from '@/game/player/animations/AnimationView'
import type { PlayerAnimationInput } from '@/game/player/animations/PlayerAnimation'
import type { Pose } from '@/game/player/animations/Poses'
import type { EquipmentLayers } from '@/game/player/geometry/ArmEquipment'
import type { PlayerConfig } from '@/game/player/player.config'
import type { PlayerResources } from '@/game/player/PlayerResources'
import type { BufferGeometry, Scene } from 'three'

export class FootballPlayer {
  // Начало координат — на газоне между стопами, взгляд вдоль локальной +Z.
  readonly group = new Group()
  readonly model
  private readonly footprints
  private readonly restShadow
  private movingShadow?: BufferGeometry
  private readonly markers
  private pose?: Exclude<Pose, 'idle'>
  private referenceTime = 0
  private controller?: PlayerAnimation
  private playback?: AnimationPreview
  private motionInput?: PlayerAnimationInput

  constructor(
    config: PlayerConfig,
    resources: PlayerResources,
    private seed = 7,
  ) {
    this.model = new PlayerModel(config, resources)
    this.footprints = resources.createFootprints()
    this.restShadow = this.footprints.geometry
    this.markers = new AnimationMarkers(this.group, this.model.mesh)
    this.group.name = 'FootballPlayer'
    this.group.add(this.model.mesh, this.footprints)
    setStance(this.model.rig, 0)
  }

  // Нагрузочная сцена сохраняет старый цикл и не создаёт инструменты редактора.
  get animation() {
    return (this.controller ??= new PlayerAnimation(this.model.rig, this.seed))
  }
  get preview() {
    return (this.playback ??= new AnimationPreview(this.animation, this.group, this.markers))
  }

  /** Подключает объект к родительскому узлу. */
  attach(scene: Scene) {
    scene.add(this.group)
    this.markers.attach()
  }

  /** Отсоединяет объект от родителя. */
  detach() {
    this.group.removeFromParent()
    this.markers.detach()
  }

  /** Применяет выбранные параметры к модели. */
  apply(config: PlayerConfig, seed = this.seed) {
    const previousRig = this.model.rig
    const shadowChanged = this.model.apply(config)
    if (previousRig !== this.model.rig || seed !== this.seed) {
      this.seed = seed
      if (this.controller) {
        this.controller.rebind(this.model.rig, seed)
        this.showPose()
      } else setStance(this.model.rig, this.referenceTime)
      if (previousRig !== this.model.rig) this.markers.rebuild()
    }
    return shadowChanged
  }

  get position() {
    return this.group.position
  }
  get yaw() {
    return this.group.rotation.y
  }
  get height() {
    return this.model.height
  }

  /** Согласует видимость элементов модели со слоями сцены. */
  setLayers(
    options: EquipmentLayers & { face: boolean; hair: boolean; beard: boolean },
    shadows: boolean,
  ) {
    this.model.setLayers(options)
    if (this.model.hair) this.model.hair.visible = options.hair
    if (this.model.beard) this.model.beard.visible = options.beard
    this.footprints.material.visible = shadows
  }

  /** Актуализирует опорное состояние. */
  updateReference(delta: number) {
    this.referenceTime += delta
    setStance(this.model.rig, this.referenceTime)
  }

  /** Обновляет состояние текущего кадра. */
  update(input: number | PlayerAnimationInput) {
    if (this.pose || this.animation.paused) return false
    const moving =
      typeof input === 'number' ? this.preview.update(input) : this.animation.update(input) > 0
    this.details()
    return moving
  }

  // Готовый снимок симуляции. Ни перемещение, ни ускорение повторно не интегрируются.
  /** Переносит рассчитанное движение на визуальную модель. */
  applyMotion(state: PlayerMotion, deltaTime: number) {
    const input = (this.motionInput ??= { deltaTime, speed: 0, facingAngle: 0, movementAngle: 0 })
    this.position.set(state.positionX, 0, state.positionZ)
    this.group.rotation.y = state.facingAngle
    input.deltaTime = deltaTime
    input.speed = motionSpeed(state)
    input.movementAngle = movementAngle(state)
    input.facingAngle = state.facingAngle
    input.lookAngle = lookAngle(state)
    input.acceleration = state.acceleration
    input.turnRate = state.turnRate
    input.defensive = state.defensive
    this.update(input)
  }

  /** Обновляет анимируемые элементы сцены. */
  animate(command: AnimationCommand) {
    if (this.pose && !['marker', 'diagnostics', 'rate', 'mode', 'follow'].includes(command.type)) {
      this.pose = undefined
      this.animation.rebind(this.model.rig, this.seed)
    }
    this.preview.command(command)
    this.details()
  }

  /** Показывает диагностическую позу. */
  private showPose() {
    const { rig } = this.model
    if (this.pose === 'bind') rig.skeleton.pose()
    else if (this.pose === 'test') setStance(rig, 0, true)
    this.details()
  }

  /** Обновляет детализацию модели. */
  private details() {
    const { animation, footprints, restShadow } = this
    this.model.setBlink(this.pose ? 0 : animation.blink)
    this.markers.update(animation.feet, !this.pose)
    footprints.visible = this.pose !== 'test'
    // Общий шаблон теней остаётся общим для всех стоящих игроков.
    // Движущемуся игроку достаточно одного малого буфера на обе стопы.
    const moving = !this.pose && (animation.speed > 0 || !!this.motionInput)
    if (!moving) {
      if (footprints.geometry !== restShadow) {
        footprints.geometry = restShadow
        footprints.frustumCulled = true
      }
      return
    }
    this.movingShadow ??= restShadow.clone()
    footprints.geometry = this.movingShadow
    footprints.frustumCulled = false
    const { position, color } = footprints.geometry.attributes
    const base = restShadow.attributes
    const count = position.count / 2
    for (let side = 0; side < 2; side++) {
      const foot = animation.feet[side]
      const x = foot.position.x - base.position.getX(side * count)
      const z = foot.position.z - ankleZ
      const strength = Math.max(0, 1 - foot.clearance / 0.16)
      for (let i = side * count; i < (side + 1) * count; i++) {
        position.setX(i, base.position.getX(i) + x)
        position.setZ(i, base.position.getZ(i) + z)
      }
      color.setW(side * count, strength * base.color.getW(side * count))
    }
    position.needsUpdate = color.needsUpdate = true
  }

  /** Переключает диагностическую позу. */
  togglePose(requested: 'bind' | 'test') {
    this.pose = this.pose === requested ? undefined : requested
    this.animation.rebind(this.model.rig, this.seed)
    this.showPose()
  }

  /** Переключает каркасное отображение модели. */
  toggleWireframe() {
    this.model.toggleWireframe()
  }

  /** Переключает видимость костей. */
  toggleSkeleton() {
    this.markers.toggle()
  }

  get diagnostics() {
    const { triangles, bones, materials, meshes, height } = this.model.stats
    const { state, paused } = this.animation
    const lines = [
      `${height.toFixed(2)} м   △ ${triangles}   ${this.pose ?? state}${paused ? ' (пауза)' : ''}`,
      `Кости ${bones}   Меши ${meshes}   Материалы ${materials}`,
    ]
    if (this.playback?.diagnostics) {
      const info = this.playback.view()
      lines.push(
        `${state} → ${info.target} · ${(info.blend * 100).toFixed(0)}% · ${info.updateMs.toFixed(3)} мс`,
        `${info.speed.toFixed(2)} м/с · ${info.cadence.toFixed(2)} шаг/с · ${info.stepLength.toFixed(2)} м`,
        `Фаза ${info.phase.toFixed(3)} · опора ${info.support}`,
      )
    }
    return lines.join('\n')
  }

  /** Освобождает графический контекст. */
  releaseContext() {
    this.model.rig.skeleton.dispose()
    this.movingShadow?.dispose()
    this.markers.releaseContext()
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.detach()
    this.controller?.dispose()
    this.markers.dispose()
    this.movingShadow?.dispose()
    this.model.dispose()
  }
}
