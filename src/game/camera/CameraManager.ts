import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { cameras, optics, testBounds, testCameras, type TestCamera } from '../config/camera.config'
import { pitch } from '../config/pitch.config'

type PreviewTarget = { position: Vector3; height: number; yaw: number }
type TeamBounds = PreviewTarget & { width: number }

function snapshot({ position, height, yaw }: PreviewTarget) {
  return { position: position.clone(), height, yaw }
}

export const directions = {
  front: 'Спереди',
  back: 'Сзади',
  left: 'Слева',
  right: 'Справа',
  angle: 'Под углом 45°',
}
export const closeUps = {
  torso: 'Верх тела',
  print: 'Спина',
  hands: 'Кисть и перчатка',
  feet: 'Ноги и бутсы',
}
export type PreviewView = keyof typeof directions | keyof typeof closeUps

export class CameraManager {
  readonly camera = new PerspectiveCamera(40, 1, optics.near, optics.far)
  private readonly controls: OrbitControls
  private active = 0
  private testView?: TestCamera
  private character?: PreviewTarget
  private player: PreviewTarget
  private readonly tracked = new Vector3()
  private width = 1
  private height = 1
  private inset = 0
  private bottom = 0

  constructor(
    canvas: HTMLCanvasElement,
    player: PreviewTarget,
    private team: TeamBounds,
  ) {
    this.player = snapshot(player)
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = optics.damping
    this.controls.maxPolarAngle = Math.PI / 2 - 0.001
    this.reset()
  }

  get name() {
    return this.preset.name
  }

  private get preset() {
    return this.testView ? testCameras[this.testView] : cameras[this.active]
  }

  test(view: TestCamera, player?: PreviewTarget) {
    this.testView = view
    this.character = player && snapshot(player)
    this.reset()
  }

  // Возвращаем и точку вращения, и смещённый центр крупного плана.
  saveView() {
    const { active, testView, character, controls, camera } = this
    const position = camera.position.clone()
    const target = controls.target.clone()
    const cursor = controls.cursor.clone()
    const tracked = this.tracked.clone()
    return () => {
      this.active = active
      this.testView = testView
      this.character = character
      this.reset()
      this.tracked.copy(tracked)
      if (!controls.enabled) return
      camera.position.copy(position)
      controls.target.copy(target)
      controls.cursor.copy(cursor)
      controls.update()
    }
  }

  update() {
    if (this.controls.enabled) this.controls.update()
  }

  select(index: number) {
    if (!cameras[index]) return
    this.testView = undefined
    this.character = undefined
    this.active = index
    this.reset()
  }

  follow(player: PreviewTarget, team: TeamBounds) {
    const previous = this.player
    this.player = snapshot(player)
    this.team = team
    // При смене роста без слежения вид остаётся у прежней точки съёмки.
    const anchor = previous.position.equals(player.position) ? this.tracked : player.position
    if (this.name !== 'Player Preview') {
      this.tracked.copy(anchor)
      if (this.name === 'Team Preview') this.fitTeam()
      return
    }
    const { controls, camera } = this
    // Сохраняем направление, масштаб и высоту точки осмотра относительно роста.
    const ratio = player.height / previous.height
    for (const point of [camera.position, controls.target, controls.cursor]) {
      point.sub(this.tracked).multiplyScalar(ratio).add(anchor)
    }
    this.tracked.copy(anchor)
    controls.maxTargetRadius = player.height * 0.51
    controls.update()
  }

  // Координаты нужны для быстрых ракурсов даже при выключенном слежении.
  // При его включении переносим весь орбитальный вид на пропущенный путь.
  track(position: Vector3, follow: boolean) {
    this.player.position.copy(position)
    if (!follow || this.tracked.equals(position)) return
    if (this.testView || (this.name !== 'Player Preview' && this.name !== 'Free')) return
    this.camera.position.sub(this.tracked).add(position)
    this.controls.target.sub(this.tracked).add(position)
    this.controls.cursor.sub(this.tracked).add(position)
    this.tracked.copy(position)
  }

  focusFace() {
    if (this.name !== 'Player Preview') return
    this.track(this.player.position, true)
    const { camera, controls, player } = this
    const offset = camera.position.clone().sub(controls.target).setLength(0.66)
    controls.target.copy(player.position)
    controls.target.y += player.height - 0.15
    controls.target.x += 0.055 * Math.sin(player.yaw)
    controls.target.z += 0.055 * Math.cos(player.yaw)
    camera.position.copy(controls.target).add(offset)
    controls.update()
  }

  // Координаты в системе игрока. Для крупного плана используем положение
  // запястья в текущей позе, в том числе у игроков с нестандартными плечами.
  inspect(view: PreviewView, hand?: Vector3) {
    if (this.name !== 'Player Preview') return
    this.track(this.player.position, true)
    this.settle()
    const { camera, controls, player } = this
    const { height, position, yaw } = player
    const angle = Math.PI / 180
    const views: Record<PreviewView, [number, number, number, number]> = {
      front: [0, 0.5 * height, 1.82 * height, 0.12],
      back: [180, 0.5 * height, 1.82 * height, 0.12],
      left: [90, 0.5 * height, 1.82 * height, 0.12],
      right: [-90, 0.5 * height, 1.82 * height, 0.12],
      angle: [45, 0.5 * height, 1.82 * height, 0.12],
      torso: [0, 0.705 * height, 0.86 * height, 0.095],
      print: [180, 0.688 * height, 0.73 * height, 0.06],
      hands: [68, 0.455 * height, 0.54, 0.1],
      feet: [32, 0.155 * height, 0.68 * height, 0.24],
    }
    const [degrees, y, distance, elevation] = views[view]
    controls.target.copy(position)
    controls.target.y += y
    if (view === 'hands' && hand) {
      controls.target.copy(hand)
      controls.target.y -= 0.052
    }
    const azimuth = yaw + degrees * angle
    camera.position
      .set(Math.sin(azimuth), elevation, Math.cos(azimuth))
      .setLength(distance)
      .add(controls.target)
    controls.update()
  }

  private settle() {
    // Завершаем инерцию предыдущего жеста перед установкой точного ракурса.
    this.controls.enableDamping = false
    this.controls.update()
    this.controls.enableDamping = true
  }

  reset() {
    if (this.controls.enabled) this.settle()
    this.tracked.copy(this.player.position)
    const preset = this.preset
    const preview = preset.name === 'Player Preview'
    const { camera, controls } = this
    controls.enabled = preset.name === 'Free' || preview
    camera.position.fromArray(preset.position)
    controls.target.fromArray(preset.target)
    if (preview || this.testView === 'Character') {
      const { position, height, yaw } = this.character ?? this.player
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
    this.camera.fov = MathUtils.radToDeg(2 * Math.atan((tangent * this.height) / usable))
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
    const baseFov = this.preset.fov
    const tan = Math.tan(MathUtils.degToRad(baseFov / 2))
    if (this.testView === 'Full stadium' || this.testView === 'All 22') {
      const [x, height, depth] = testBounds[this.testView]
      camera.updateMatrixWorld()
      let needed = 0
      for (const y of [0, height]) {
        for (const z of [-depth, depth]) {
          const point = camera.worldToLocal(new Vector3(x, y, z))
          needed = Math.max(needed, Math.max(Math.abs(point.y), point.x / aspect) / -point.z)
        }
      }
      camera.fov = MathUtils.radToDeg(2 * Math.atan(needed * 1.055))
    } else if (this.testView === 'Pitch level') {
      // Два центральных нападающих стоят на одинаковом удалении от середины поля.
      camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.max(tan, 1.25 / aspect)))
    } else if (this.name === 'Tactical') {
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
      const preview = this.name === 'Player Preview' || this.testView === 'Character'
      const minAspect = preview ? optics.preview.minAspect : 16 / 9
      const scale = preview
        ? Math.max(height / (height - bottom), (minAspect * height) / (width - inset))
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
