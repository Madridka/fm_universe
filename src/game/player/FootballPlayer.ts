import { Color, Group, Points, PointsMaterial, SkeletonHelper, type Scene } from 'three'
import { setStance, type Pose } from './animations/Poses'
import { PlayerModel } from './PlayerModel'
import type { PlayerResources } from './PlayerResources'
import type { PlayerConfig } from './player.config'
import type { EquipmentLayers } from './geometry/ArmEquipment'

export class FootballPlayer {
  // Начало координат — на газоне между стопами, взгляд вдоль локальной +Z.
  readonly group = new Group()
  readonly model
  private readonly footprints
  private helper?: SkeletonHelper
  private joints?: PointsMaterial
  private time = 0
  private pose: Pose = 'idle'
  paused = false

  constructor(config: PlayerConfig, resources: PlayerResources) {
    this.model = new PlayerModel(config, resources)
    this.footprints = resources.createFootprints()
    this.group.name = 'FootballPlayer'
    this.group.add(this.model.mesh, this.footprints)
    setStance(this.model.rig, 0)
  }

  attach(scene: Scene) {
    scene.add(this.group)
    if (this.helper) scene.add(this.helper)
  }

  detach() {
    this.group.removeFromParent()
    this.helper?.removeFromParent()
  }

  apply(config: PlayerConfig) {
    const previousRig = this.model.rig
    const shadowChanged = this.model.apply(config)
    if (previousRig !== this.model.rig) {
      if (this.pose !== 'bind') setStance(this.model.rig, this.time, this.pose === 'test')
      if (this.helper) {
        this.disposeHelper()
        this.toggleSkeleton()
      }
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
    // У стоп есть собственный флаг visible, зависящий от позы.
    this.footprints.material.visible = shadows
  }

  update(delta: number) {
    if (this.paused || this.pose !== 'idle') return
    this.time += delta
    setStance(this.model.rig, this.time)
  }

  togglePose(requested: 'bind' | 'test') {
    this.pose = this.pose === requested ? 'idle' : requested
    const { rig } = this.model
    rig.skeleton.pose()
    if (this.pose !== 'bind') setStance(rig, this.time, this.pose === 'test')
    this.footprints.visible = this.pose !== 'test'
  }

  toggleWireframe() {
    this.model.toggleWireframe()
  }

  toggleSkeleton() {
    if (this.helper) {
      this.disposeHelper()
    } else {
      this.helper = new SkeletonHelper(this.model.mesh)
      this.helper.setColors(new Color(0xe60944), new Color(0x0044ff))
      this.helper.renderOrder = 10
      this.helper.frustumCulled = false
      // Точки в концах отрезков помогают видеть суставы на светлой ткани.
      this.joints = new PointsMaterial({
        color: 0x00ebd2,
        size: 5,
        sizeAttenuation: false,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        toneMapped: false,
      })
      const markers = new Points(this.helper.geometry, this.joints)
      markers.frustumCulled = false
      markers.renderOrder = 11
      this.helper.add(markers)
      this.group.parent?.add(this.helper)
    }
  }

  get diagnostics() {
    const { triangles, bones, materials, meshes, height } = this.model.stats
    return [
      `${height.toFixed(2)} м   △ ${triangles}   ${this.pose}${this.paused ? ' (пауза)' : ''}`,
      `Кости ${bones}   Меши ${meshes}   Материалы ${materials}`,
    ].join('\n')
  }

  releaseContext() {
    this.model.rig.skeleton.dispose()
    this.joints?.dispose()
    this.helper?.dispose()
  }

  private disposeHelper() {
    this.helper?.removeFromParent()
    this.joints?.dispose()
    this.helper?.dispose()
    this.helper = undefined
    this.joints = undefined
  }

  dispose() {
    this.detach()
    this.disposeHelper()
    this.model.dispose()
  }
}
