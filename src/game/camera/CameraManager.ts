import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { cameras, optics } from '../config/camera.config'
import { pitch } from '../config/pitch.config'

type PreviewTarget = { position: Vector3; height: number; yaw: number }
type TeamBounds = PreviewTarget & { width: number }

export class CameraManager {
  readonly camera = new PerspectiveCamera(40, 1, optics.near, optics.far)
  private readonly controls: OrbitControls
  private active = 0
  private width = 1
  private height = 1
  private inset = 0
  private bottom = 0

  constructor(
    canvas: HTMLCanvasElement,
    private player: PreviewTarget,
    private team: TeamBounds,
  ) {
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = optics.damping
    this.controls.maxPolarAngle = Math.PI / 2 - 0.001
    this.reset()
  }

  get name() {
    return cameras[this.active].name
  }

  update() {
    if (this.controls.enabled) this.controls.update()
  }

  select(index: number) {
    if (!cameras[index]) return
    this.active = index
    this.reset()
  }

  follow(player: PreviewTarget, team: TeamBounds) {
    const previous = this.player
    this.player = player
    this.team = team
    if (this.name === 'Team Preview') {
      this.fitTeam()
      return
    }
    if (this.name !== 'Player Preview') return
    const { controls, camera } = this
    // Сохраняем направление, масштаб и высоту точки осмотра относительно роста.
    const ratio = player.height / previous.height
    for (const point of [camera.position, controls.target, controls.cursor]) {
      point.sub(previous.position).multiplyScalar(ratio).add(player.position)
    }
    controls.maxTargetRadius = player.height * 0.51
    controls.update()
  }

  focusFace() {
    if (this.name !== 'Player Preview') return
    const { camera, controls, player } = this
    const offset = camera.position.clone().sub(controls.target).setLength(0.66)
    controls.target.copy(player.position)
    controls.target.y += player.height - 0.15
    controls.target.x += 0.055 * Math.sin(player.yaw)
    controls.target.z += 0.055 * Math.cos(player.yaw)
    camera.position.copy(controls.target).add(offset)
    controls.update()
  }

  reset() {
    const preset = cameras[this.active]
    const preview = preset.name === 'Player Preview'
    const { camera, controls } = this
    controls.enabled = preset.name === 'Free' || preview
    camera.position.fromArray(preset.position)
    controls.target.fromArray(preset.target)
    if (preview) {
      const { position, height, yaw } = this.player
      camera.position.multiplyScalar(height).applyAxisAngle(camera.up, yaw).add(position)
      controls.target.multiplyScalar(height).applyAxisAngle(camera.up, yaw).add(position)
    }
    camera.lookAt(controls.target)
    if (controls.enabled) {
      const limits = preview ? optics.preview : optics
      controls.minDistance = limits.minDistance
      controls.maxDistance = limits.maxDistance
      controls.zoomSpeed = limits.zoomSpeed
      controls.screenSpacePanning = preview
      controls.zoomToCursor = preview
      // При осмотре можно сместить центр вращения от пояса к лицу или бутсам.
      controls.cursor.copy(controls.target)
      controls.maxTargetRadius = preview ? this.player.height * 0.51 : Infinity
      controls.saveState()
      controls.reset()
    }
    this.resize(this.width, this.height, this.inset, this.bottom)
  }

  private fitTeam() {
    const { width, height, position, yaw } = this.team
    const usable = this.height - this.bottom
    const aspect = (this.width - this.inset) / usable
    const halfSpan = Math.max(width / aspect, height) * 0.54
    // В портретной ориентации увеличиваем угол обзора, чтобы камера
    // не отъезжала за рекламные щиты и внутрь трибун.
    const base = Math.tan(MathUtils.degToRad(cameras[this.active].fov / 2))
    const tangent = Math.max(base, halfSpan / 28)
    const distance = 0.65 + halfSpan / tangent
    this.camera.fov = MathUtils.radToDeg(2 * Math.atan(tangent * this.height / usable))
    this.camera.updateProjectionMatrix()
    this.controls.target.copy(position)
    this.controls.target.y += height / 2
    this.camera.position
      .set(0, Math.min(distance * 0.075, 2.4), distance)
      .applyAxisAngle(this.camera.up, yaw)
      .add(this.controls.target)
    this.camera.lookAt(this.controls.target)
  }

  resize(width: number, height: number, inset = 0, bottom = 0) {
    this.width = width
    this.height = height
    this.inset = inset
    this.bottom = bottom
    const aspect = width / height
    const camera = this.camera
    camera.clearViewOffset()
    camera.aspect = aspect
    const baseFov = cameras[this.active].fov
    const tan = Math.tan(MathUtils.degToRad(baseFov / 2))
    if (this.name === 'Tactical') {
      // Для перспективы ближние углы ограничивают ширину кадра сильнее дальних.
      camera.updateMatrixWorld()
      let needed = 0
      for (const z of [-pitch.width / 2, pitch.width / 2]) {
        const p = camera.worldToLocal(new Vector3(pitch.length / 2, 0, z))
        needed = Math.max(needed, Math.max(Math.abs(p.y), p.x / aspect) / -p.z)
      }
      camera.fov = MathUtils.radToDeg(2 * Math.atan(needed * optics.tacticalMargin))
    } else if (this.name === 'Team Preview') {
      this.fitTeam()
    } else {
      const preview = this.name === 'Player Preview'
      const minAspect = preview ? optics.preview.minAspect : 16 / 9
      const scale = preview
        ? Math.max(height / (height - bottom), minAspect * height / (width - inset))
        : Math.max(1, minAspect / aspect)
      camera.fov = Math.min(optics.portraitFovLimit, MathUtils.radToDeg(2 * Math.atan(tan * scale)))
    }
    if ((inset || bottom) && (this.name === 'Player Preview' || this.name === 'Team Preview')) {
      camera.setViewOffset(width, height, inset / 2, bottom / 2, width, height)
    }
    camera.updateProjectionMatrix()
  }

  dispose() {
    this.controls.dispose()
  }
}
