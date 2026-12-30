import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { cameras, optics, testBounds, testCameras } from '@/game/config/camera.config'
import { pitch } from '@/game/config/pitch.config'

import equipmentRu from '@/locales/ru/equipment.json'
import sceneRu from '@/locales/ru/scene.json'

import type { MovementView, TestCamera } from '@/game/config/camera.config'

type PreviewTarget = { position: Vector3; height: number; yaw: number }
type TeamBounds = PreviewTarget & { width: number }

/** Фиксирует состояние на момент измерения. */
const snapshot = ({ position, height, yaw }: PreviewTarget) => {
  return { position: position.clone(), height, yaw }
}

export const directions = {
  front: sceneRu.front,
  back: sceneRu.rear,
  left: sceneRu.left,
  right: sceneRu.right,
  angle: sceneRu.value45Angle,
}
export const closeUps = {
  torso: sceneRu.upperBody,
  print: equipmentRu.back,
  hands: sceneRu.handAndGlove,
  feet: sceneRu.legsAndBoots,
}
export type PreviewView = keyof typeof directions | keyof typeof closeUps

export { movementViews, type MovementView } from '@/game/config/camera.config'

const movementPresets: Record<MovementView, TestCamera> = {
  broadcast: 'Broadcast',
  tactical: 'Tactical',
  back: 'Character',
  field: 'Pitch level',
  free: 'Free',
  front: 'Character',
  all: 'All 22',
  side: 'Character',
  close: 'Character',
}

const movementOffsets = { front: 0, back: Math.PI, side: Math.PI / 2, close: 0, field: Math.PI / 4 }

export class CameraManager {
  readonly camera = new PerspectiveCamera(40, 1, optics.near, optics.far)
  private readonly controls: OrbitControls
  private active = 0
  private testView?: TestCamera
  private movementView?: MovementView
  private arrows = false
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

  /** Выбирает ракурс нагрузочной сцены с учётом доступности игрока. */
  test(view: TestCamera, player?: PreviewTarget) {
    this.movementView = undefined
    this.testView = view
    this.character = player && snapshot(player)
    this.reset()
  }

  /** Определяет параметры текущего движения. */
  movement(view: MovementView, player: PreviewTarget) {
    this.movementView = view
    this.testView = movementPresets[view]
    this.character = snapshot(player)
    this.reset()
  }

  // Храним собственный снимок, чтобы слежение не меняло ракурс редактора.
  /** Обновляет слежение за движущимся игроком. */
  trackMovement({ position, height, yaw }: PreviewTarget, arrows = false) {
    const { character, movementView } = this
    if (!movementView || !character) return
    const resize = this.arrows !== arrows
    this.arrows = arrows
    if (movementView === 'tactical' || movementView === 'all') return
    if (movementView === 'free') this.moveOrbit(character.position, position)
    character.position.copy(position)
    character.height = height
    character.yaw = yaw
    if (movementView !== 'free') {
      this.frameMovement(movementView, character)
      this.camera.lookAt(this.controls.target)
      if (resize) this.resize(this.width, this.height, this.inset, this.bottom)
    }
  }

  // Переносим орбиту целиком с сохранением ручного поворота, сдвига и масштаба.
  /** Переносит центр орбитального обзора. */
  private moveOrbit(from: Vector3, to: Vector3) {
    this.camera.position.sub(from).add(to)
    this.controls.target.sub(from).add(to)
    this.controls.cursor.sub(from).add(to)
  }

  /** Подбирает кадр для демонстрации движения. */
  private frameMovement(view: MovementView, { position, height, yaw }: PreviewTarget) {
    if (view === 'tactical' || view === 'all') return
    const { camera, controls } = this
    const target = controls.target
    if (view === 'broadcast' || view === 'free') {
      target.copy(position)
      target.y += height / 2
      if (view === 'free') camera.position.set(-4, 2.3, 4).add(target)
    } else {
      let scale = view === 'field' ? 1 : height
      if (view === 'close') {
        camera.position.set(0, 0.8, 1.15)
        target.set(0, 0.72, 0)
      } else if (this.arrows && view !== 'field') {
        // В кадре должна помещаться вся окружность стрелок радиусом 1,65 м.
        scale = 1
        camera.position.set(0, 1.8, 5.3)
        target.set(0, 0.36 * height, 0)
      } else {
        camera.position.fromArray(this.preset.position)
        target.fromArray(this.preset.target)
        // Дополнительная глубина кадра для выноса ноги в сторону камеры.
        if (view !== 'field') camera.position.z += 0.32
      }
      camera.position
        .multiplyScalar(scale)
        .applyAxisAngle(camera.up, yaw + movementOffsets[view])
        .add(position)
      target.multiplyScalar(scale).add(position)
    }
  }

  // Возвращаем и точку вращения, и смещённый центр крупного плана.
  /** Запоминает положение камеры и точку наблюдения. */
  saveView() {
    const { active, testView, movementView, arrows, character, controls, camera } = this
    const position = camera.position.clone()
    const target = controls.target.clone()
    const cursor = controls.cursor.clone()
    const tracked = this.tracked.clone()
    return () => {
      this.active = active
      this.testView = testView
      this.movementView = movementView
      this.arrows = arrows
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

  /** Обновляет состояние текущего кадра. */
  update() {
    if (this.controls.enabled) this.controls.update()
  }

  /** Устанавливает текущий выбор. */
  select(index: number) {
    if (!cameras[index]) return
    this.movementView = undefined
    this.testView = undefined
    this.character = undefined
    this.active = index
    this.reset()
  }

  /** Сдвигает точку наблюдения вслед за игроком. */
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
  /** Переносит камеру вслед за игроком при включённом слежении. */
  track(position: Vector3, follow: boolean) {
    this.player.position.copy(position)
    if (!follow || this.tracked.equals(position)) return
    if (this.testView || (this.name !== 'Player Preview' && this.name !== 'Free')) return
    this.moveOrbit(this.tracked, position)
    this.tracked.copy(position)
  }

  /** Переводит камеру в портретный режим. */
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
  /** Наводит камеру на выбранную часть модели. */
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

  /** Завершает переход к целевому состоянию. */
  private settle() {
    // Завершаем инерцию предыдущего жеста перед установкой точного ракурса.
    this.controls.enableDamping = false
    this.controls.update()
    this.controls.enableDamping = true
  }

  /** Возвращает исходные параметры режима. */
  reset() {
    if (this.controls.enabled) this.settle()
    this.tracked.copy(this.player.position)
    const preset = this.preset
    const preview = preset.name === 'Player Preview'
    const { camera, controls } = this
    controls.enabled = preset.name === 'Free' || preview
    camera.position.fromArray(preset.position)
    controls.target.fromArray(preset.target)
    if (this.movementView && this.character) {
      this.frameMovement(this.movementView, this.character)
    } else if (preview || this.testView === 'Character') {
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

  /** Подбирает расстояние камеры для всей команды. */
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

  /** Согласует размеры изображения с областью вывода. */
  resize(width: number, height: number, inset = 0, bottom = 0) {
    this.width = width
    this.height = height
    this.inset = inset
    this.bottom = bottom
    const available = this.movementView ? height - bottom : height
    const aspect = this.movementView ? (width - inset) / available : width / height
    const verticalScale = height / available
    const camera = this.camera
    camera.clearViewOffset()
    camera.aspect = width / height
    const baseFov = this.preset.fov
    const tan = Math.tan(MathUtils.degToRad(baseFov / 2))
    if (this.testView === 'Full stadium' || this.testView === 'All 22') {
      const [x, height, staticDepth] = testBounds[this.testView]
      const depth = this.movementView ? pitch.width / 2 : staticDepth
      camera.updateMatrixWorld()
      let needed = 0
      for (const y of [0, height]) {
        for (const z of [-depth, depth]) {
          const point = camera.worldToLocal(new Vector3(x, y, z))
          needed = Math.max(needed, Math.max(Math.abs(point.y), point.x / aspect) / -point.z)
        }
      }
      camera.fov = MathUtils.radToDeg(2 * Math.atan(needed * 1.055 * verticalScale))
    } else if (this.testView === 'Pitch level' && !this.movementView) {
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
      camera.fov = MathUtils.radToDeg(2 * Math.atan(needed * optics.tacticalMargin * verticalScale))
    } else if (this.name === 'Team Preview') {
      this.fitTeam()
    } else {
      const preview =
        this.name === 'Player Preview' ||
        this.testView === 'Character' ||
        this.movementView === 'field'
      const movementAspect = this.arrows && this.movementView !== 'close' ? 1.2 : 0.8
      const minAspect = preview
        ? this.movementView
          ? movementAspect
          : optics.preview.minAspect
        : 16 / 9
      const scale = preview
        ? Math.max(height / (height - bottom), (minAspect * height) / (width - inset))
        : Math.max(1, minAspect / aspect) * verticalScale
      camera.fov = Math.min(optics.portraitFovLimit, MathUtils.radToDeg(2 * Math.atan(tan * scale)))
    }
    if (
      (inset || bottom) &&
      (this.movementView || this.name === 'Player Preview' || this.name === 'Team Preview')
    ) {
      camera.setViewOffset(width, height, inset / 2, bottom / 2, width, height)
    }
    camera.updateProjectionMatrix()
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.controls.dispose()
  }
}
