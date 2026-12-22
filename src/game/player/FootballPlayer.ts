import { Color, Group, Mesh, Points, PointsMaterial, SkeletonHelper } from 'three'
import { contactShadow } from '../world/ContactShadow'
import { setStance, type Pose } from './animations/Poses'
import type { PlayerModel, ShirtPrint } from './PlayerModel'

export class FootballPlayer {
  // Начало координат — на газоне между стопами, взгляд вдоль локальной +Z.
  readonly group = new Group()
  readonly model
  private readonly footprints = contactShadow(
    [0.16, 0, 0.104, 0.21, 0.65],
    [-0.16, 0, 0.104, 0.21, 0.65],
  )
  private helper?: SkeletonHelper
  private joints?: PointsMaterial
  private time = 0
  private pose: Pose = 'idle'
  paused = false

  constructor(template: PlayerModel, print?: ShirtPrint) {
    this.model = template.create(print)
    this.group.name = 'FootballPlayer'
    this.footprints.scale.copy(this.model.mesh.scale)
    this.group.add(this.model.mesh, this.footprints)
    setStance(this.model.rig, 0)
  }

  get position() {
    return this.group.position
  }
  get yaw() {
    return this.group.rotation.y
  }
  get height() {
    return this.model.stats.height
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
    const enabled = !this.model.mesh.material.wireframe
    this.model.mesh.traverse((part) => {
      if (part instanceof Mesh) part.material.wireframe = enabled
    })
  }

  toggleSkeleton() {
    const scene = this.group.parent
    if (!scene) return
    if (!this.helper) {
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
    }
    if (this.helper.parent) this.helper.removeFromParent()
    else scene.add(this.helper)
  }

  get diagnostics() {
    const { triangles, bones, materials, meshes, height } = this.model.stats
    return `Player  ${height.toFixed(2)} m  △ ${triangles}  ${this.pose}${this.paused ? ' (pause)' : ''}\nBones ${bones}  Mesh ${meshes}  Materials ${materials}`
  }

  release() {
    this.joints?.dispose()
    this.helper?.dispose()
    this.model.rig.skeleton.dispose()
  }
}
