import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { cameras, optics } from '../config/camera.config'
import { pitch } from '../config/pitch.config'

type PreviewTarget = { position: Vector3; height: number; yaw: number }

export class CameraManager {
  readonly camera = new PerspectiveCamera(40, 1, optics.near, optics.far)
  private readonly controls: OrbitControls
  private active = 0

  constructor(
    canvas: HTMLCanvasElement,
    private readonly player: PreviewTarget,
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
      controls.maxTargetRadius = preview ? this.player.height * 0.47 : Infinity
      controls.saveState()
      controls.reset()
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
      const minAspect = this.name === 'Player Preview' ? optics.preview.minAspect : 16 / 9
      const scale = Math.max(1, minAspect / aspect)
      camera.fov = Math.min(optics.portraitFovLimit, MathUtils.radToDeg(2 * Math.atan(tan * scale)))
    }
    camera.updateProjectionMatrix()
  }

  dispose() {
    this.controls.dispose()
  }
}
