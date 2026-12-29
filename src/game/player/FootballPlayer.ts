import { Group, type BufferGeometry, type Scene } from 'three'
import { lookAngle, motionSpeed, movementAngle, type PlayerMotion } from '../movement/PlayerMotion'
import { AnimationMarkers } from './animations/AnimationMarkers'
import { AnimationPreview } from './animations/AnimationPreview'
import type { AnimationCommand } from './animations/AnimationView'
import { PlayerAnimation, type PlayerAnimationInput } from './animations/PlayerAnimation'
import { setStance, type Pose } from './animations/Poses'
import { PlayerModel } from './PlayerModel'
import { ankleZ } from './PlayerSkeleton'
import type { PlayerResources } from './PlayerResources'
import type { PlayerConfig } from './player.config'
import type { EquipmentLayers } from './geometry/ArmEquipment'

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

  attach(scene: Scene) {
    scene.add(this.group)
    this.markers.attach()
  }

  detach() {
    this.group.removeFromParent()
    this.markers.detach()
  }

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

  setLayers(
    options: EquipmentLayers & { face: boolean; hair: boolean; beard: boolean },
    shadows: boolean,
  ) {
    this.model.setLayers(options)
    if (this.model.hair) this.model.hair.visible = options.hair
    if (this.model.beard) this.model.beard.visible = options.beard
    this.footprints.material.visible = shadows
  }

  updateReference(delta: number) {
    this.referenceTime += delta
    setStance(this.model.rig, this.referenceTime)
  }

  update(input: number | PlayerAnimationInput) {
    if (this.pose || this.animation.paused) return false
    const moving =
      typeof input === 'number' ? this.preview.update(input) : this.animation.update(input) > 0
    this.details()
    return moving
  }

  // Готовый снимок симуляции. Ни перемещение, ни ускорение повторно не интегрируются.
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

  animate(command: AnimationCommand) {
    if (this.pose && !['marker', 'diagnostics', 'rate', 'mode', 'follow'].includes(command.type)) {
      this.pose = undefined
      this.animation.rebind(this.model.rig, this.seed)
    }
    this.preview.command(command)
    this.details()
  }

  private showPose() {
    const { rig } = this.model
    if (this.pose === 'bind') rig.skeleton.pose()
    else if (this.pose === 'test') setStance(rig, 0, true)
    this.details()
  }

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

  togglePose(requested: 'bind' | 'test') {
    this.pose = this.pose === requested ? undefined : requested
    this.animation.rebind(this.model.rig, this.seed)
    this.showPose()
  }

  toggleWireframe() {
    this.model.toggleWireframe()
  }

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

  releaseContext() {
    this.model.rig.skeleton.dispose()
    this.movingShadow?.dispose()
    this.markers.releaseContext()
  }

  dispose() {
    this.detach()
    this.controller?.dispose()
    this.markers.dispose()
    this.movingShadow?.dispose()
    this.model.dispose()
  }
}
