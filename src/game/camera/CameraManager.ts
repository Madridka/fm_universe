import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { cameras, optics } from '../config/camera.config'
import { pitch } from '../config/pitch.config'

export class CameraManager {
  readonly camera = new PerspectiveCamera(40, 1, optics.near, optics.far)
  private readonly controls: OrbitControls
  private active = 0

  constructor(canvas: HTMLCanvasElement) {
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.minDistance = optics.minDistance
    this.controls.maxDistance = optics.maxDistance
    this.controls.zoomSpeed = optics.zoomSpeed
    this.controls.enableDamping = true
    this.controls.dampingFactor = optics.damping
    this.controls.screenSpacePanning = false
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

  reset() {
    const preset = cameras[this.active]
    this.controls.enabled = preset.name === 'Free'
    this.camera.position.fromArray(preset.position)
    this.controls.target.fromArray(preset.target)
    this.camera.lookAt(this.controls.target)
    if (this.controls.enabled) {
      this.controls.saveState()
      this.controls.reset()
    }
    this.resize(this.camera.aspect)
  }

  resize(aspect: number) {
    const camera = this.camera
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
    } else {
      const scale = Math.max(1, 16 / 9 / aspect)
      camera.fov = Math.min(optics.portraitFovLimit, MathUtils.radToDeg(2 * Math.atan(tan * scale)))
    }
    camera.updateProjectionMatrix()
  }

  dispose() {
    this.controls.dispose()
  }
}
