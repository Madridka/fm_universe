import { Benchmark, difference } from '@/game/diagnostics/Benchmark'
import { MemoryTest } from '@/game/diagnostics/MemoryTest'
import { heap, Monitor } from '@/game/diagnostics/Monitor'
import { MovementDemo } from '@/game/diagnostics/MovementDemo'
import { applySceneOptions, defaultOptions, inventory } from '@/game/diagnostics/SceneDiagnostics'
import { TestSquad } from '@/game/diagnostics/TestSquad'

import diagnosticsRu from '@/locales/ru/diagnostics.json'

import type { CameraManager } from '@/game/camera/CameraManager'
import type { TestCamera } from '@/game/config/camera.config'
import type { createScene } from '@/game/core/Scene'
import type { Plan, Result, Scenario } from '@/game/diagnostics/Benchmark'
import type { MemoryMode, MemorySample } from '@/game/diagnostics/MemoryTest'
import type { MovementCommand } from '@/game/diagnostics/MovementDemo'
import type { Inventory, RenderOptions } from '@/game/diagnostics/SceneDiagnostics'
import type { PlayerGroup } from '@/game/player/PlayerGroup'
import type { WebGLRenderer } from 'three'

export type Report = {
  date: string
  plan: Plan
  results: Result[]
  complete: boolean
  skipped?: Scenario[]
}
export type MemoryReport = { mode: MemoryMode; samples: MemorySample[]; complete: boolean }
export type DiagnosticReports = { report?: Report; memory?: MemoryReport }
export type DiagnosticState = ReturnType<Diagnostics['state']>
export type LiveStats = ReturnType<Diagnostics['snapshot']>

// Управляет только временной сценой. В редакторе сохраняются те же модели,
// фазы Idle, данные формы и общие ресурсы, даже при отмене серии.
export class Diagnostics {
  readonly squad = new TestSquad()
  readonly monitor: Monitor
  movement?: MovementDemo
  options: RenderOptions = defaultOptions
  private manual = { seed: 231, count: 22, camera: 'Broadcast' as TestCamera }
  private restoreEditor?: () => void
  private restoreScene?: () => void
  private run?: Benchmark | MemoryTest
  private issue = ''
  private structure?: Inventory
  private textureCount = 0
  private size?: string
  private started = ''

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly world: ReturnType<typeof createScene>,
    private readonly group: PlayerGroup,
    private readonly cameras: CameraManager,
    private readonly resize: () => void,
    private readonly announce: () => void,
    private readonly reports: DiagnosticReports = {},
  ) {
    this.monitor = new Monitor(renderer, world.keyLight)
  }

  get testing() {
    return !!this.restoreEditor || this.running
  }

  get running() {
    return !!this.run
  }

  /** Формирует текущее состояние для наблюдателей. */
  state() {
    return {
      options: this.options,
      manual: this.manual,
      testing: this.testing,
      movement: this.movement?.snapshot(),
      progress: this.run?.progress,
      report: this.reports.report,
      memory: this.reports.memory,
      issue: this.issue,
    }
  }

  /** Снимает состояние для интерфейса. */
  snapshot() {
    const players = this.testing ? this.squad : this.group
    const { x, y, z } = this.cameras.camera.position
    // У ранее невидимого скелета Three.js может создать boneTexture
    // при первом попадании в кадр после смены камеры.
    const { textures } = this.renderer.info.memory
    if (!this.structure || textures !== this.textureCount) {
      this.structure = inventory(this.world.scene, players.first?.group)
      this.textureCount = textures
    }
    return {
      snapshot: this.monitor.snapshot(this.options.scale),
      inventory: this.structure,
      players: this.options.players ? players.count : 0,
      camera: this.cameras.name,
      position: [x, y, z].map(n => n.toFixed(2)).join(' · '),
      diagnostics:
        this.movement?.current.diagnostics ?? (this.testing ? undefined : this.group.diagnostics),
      generationMs: players.generation.groupMs,
      singleMs: players.generation.singleMs,
    }
  }

  /** Помечает предыдущий результат как устаревший. */
  invalidate() {
    this.structure = undefined
  }

  /** Применяет видимость слоёв к объектам сцены. */
  refreshLayers() {
    this.invalidate()
    const { shadows, grass, stadium } = this.options
    const players = this.testing ? this.squad : this.group
    for (const player of players.activePlayers)
      player.setLayers(this.options, shadows && (grass || stadium))
  }

  /** Применяет выбранные параметры к модели. */
  private apply(options: RenderOptions) {
    const previous = this.options
    this.options = options
    this.squad.root.visible = options.players
    if (
      !this.testing &&
      (options.players !== previous.players || !!this.group.current !== options.players)
    ) {
      this.group.showPlayers(options.players)
    }
    applySceneOptions(this.world, this.renderer, options)
    this.refreshLayers()
    if (options.scale !== previous.scale || options.pixelRatioLimit !== previous.pixelRatioLimit)
      this.resize()
    this.renderer.shadowMap.needsUpdate = true
    this.monitor.reset()
  }

  /** Применяет параметры текущего режима. */
  configure(options: RenderOptions) {
    if (this.running) return
    this.apply(options)
    this.announce()
  }

  /** Фиксирует параметры для последующего восстановления. */
  private save() {
    const options = this.options
    const restoreCamera = this.cameras.saveView()
    const manual = this.testing
    if (!manual) {
      this.group.showPlayers(false)
      this.world.scene.add(this.squad.root)
    }
    return () => {
      if (manual) this.squad.generate(this.manual.count, this.manual.seed)
      else this.squad.dispose()
      this.apply(options)
      restoreCamera()
      this.resize()
    }
  }

  /** Включает демонстрацию движения. */
  startMovement(team: boolean) {
    if (this.testing) return
    this.issue = ''
    this.restoreEditor = this.save()
    try {
      const seed = team ? this.manual.seed : this.group.players[this.group.selected].seed
      this.squad.generate(team ? 22 : 1, seed, team ? undefined : this.group.selectedConfig)
      this.movement = new MovementDemo(this.squad, this.cameras, seed)
      this.apply({ ...this.options, players: true })
      this.resize()
      this.announce()
    } catch (error) {
      this.issue = String(error)
      this.exit()
    }
  }

  /** Передаёт команду перемещения. */
  move(command: MovementCommand) {
    if (!this.movement) return
    if (command.type === 'exit') return this.exit()
    this.movement.command(command)
    this.renderer.shadowMap.needsUpdate = true
    this.announce()
  }

  /** Обновляет видимость объекта. */
  show(count = this.manual.count, seed = this.manual.seed, camera = this.manual.camera) {
    if (this.running || this.movement) return
    this.issue = ''
    this.restoreEditor ??= this.save()
    try {
      this.squad.generate(count, seed)
      if (!count && camera === 'Character') camera = 'Broadcast'
      this.manual = { count, seed, camera }
      this.apply({ ...this.options, players: true })
      this.cameras.test(camera, this.squad.first)
      this.resize()
      this.announce()
    } catch (error) {
      this.issue = String(error)
      this.exit()
    }
  }

  /** Выбирает активную камеру. */
  camera(camera: TestCamera) {
    if (this.running || this.movement || (camera === 'Character' && !this.manual.count)) return
    if (!this.testing) return this.show(undefined, undefined, camera)
    this.manual = { ...this.manual, camera }
    this.cameras.test(camera, this.squad.first)
    this.monitor.reset()
    this.announce()
  }

  /** Возвращает управление из демонстрационного режима. */
  exit() {
    if (this.running || !this.restoreEditor) return
    this.movement?.dispose()
    this.movement = undefined
    const restore = this.restoreEditor
    this.restoreEditor = undefined
    restore()
    this.announce()
  }

  /** Открывает очередной интервал измерения. */
  private begin(run: Benchmark | MemoryTest) {
    this.issue = ''
    this.restoreScene = this.save()
    this.run = run
    this.started = new Date().toISOString()
    this.size = this.viewport()
    this.resize()
    this.announce()
  }

  /** Запускает последовательность сравнительных измерений. */
  benchmark(plan: Plan) {
    if (this.running || this.movement || !plan.groups.length) return
    const { seed, scale, pixelRatioLimit } = plan
    const run = new Benchmark(
      plan,
      this.monitor,
      scenario => {
        this.squad.generate(scenario.players, seed)
        this.apply({ ...defaultOptions, scale, pixelRatioLimit, ...scenario.changes })
        this.cameras.test(scenario.camera, this.squad.first)
      },
      (scenario, sample): Result => {
        const environment = this.monitor.environment(this.options.scale)
        return {
          ...scenario,
          ...sample,
          ...this.squad.generation,
          environment,
          options: this.options,
          scale: this.options.scale,
          resolution: environment.resolution,
          ...difference(run.results, scenario, sample.frameMs),
        }
      },
      ({ changes }) => {
        const { audience, stands, boards, keyLight, canopy } = this.world
        if (changes.audience === false && !audience.children.length) return false
        if (changes.stands === false && !stands.children.length) return false
        if (changes.boards === false && !boards.children.length) return false
        if (changes.shadows === false && !keyLight.shadow) return false
        if (changes.stadium === false && !canopy.children.length && !stands.children.length)
          return false
        return true
      },
    )
    this.begin(run)
  }

  /** Запускает серию измерений памяти. */
  memoryTest(mode: MemoryMode) {
    if (this.running || this.movement) return
    const { scale, pixelRatioLimit } = this.options
    const options = { ...defaultOptions, scale, pixelRatioLimit }
    this.begin(
      new MemoryTest(
        mode,
        count => {
          this.squad.generate(count, this.manual.seed)
          this.apply(options)
          this.cameras.test('Tactical')
        },
        cycle => {
          this.squad.changeAppearanceAndKit(cycle)
          this.apply(options)
        },
        () => {
          const { memory, programs } = this.renderer.info
          return {
            geometries: memory.geometries,
            textures: memory.textures,
            programs: programs?.length ?? null,
            materials: inventory(this.world.scene).materials,
            heap: heap()?.used ?? null,
          }
        },
      ),
    )
  }

  /** Определяет доступную область кадра. */
  private viewport() {
    return [window.innerWidth, window.innerHeight, window.devicePixelRatio].join('/')
  }

  /** Обрабатывает изменение размеров области вывода. */
  resized() {
    if (this.running && this.size !== this.viewport())
      this.stop(diagnosticsRu.windowSizeOrDprChangedRestart)
  }

  /** Согласует активность с видимостью. */
  visibility(hidden: boolean) {
    this.monitor.reset()
    this.run?.visibility(hidden)
    this.announce()
  }

  /** Обновляет состояние за прошедшее время. */
  tick(now: number) {
    if (!this.run) return
    try {
      if (this.run.tick(now)) this.stop('', true)
    } catch (e) {
      this.stop(String(e))
    }
  }

  /** Останавливает активный сценарий. */
  stop(issue = '', complete = false) {
    if (!this.run) return
    this.monitor.cancelMeasurement()
    this.issue = issue
    this.finish(complete)
    this.restoreScene?.()
    this.restoreScene = undefined
    this.announce()
  }

  /** Завершает текущий этап работы. */
  private finish(complete: boolean) {
    if (!this.run) return
    if (this.run instanceof Benchmark) {
      const { plan, results, skipped } = this.run
      this.reports.report = { date: this.started, plan, complete, results, skipped }
    } else {
      const { mode, samples } = this.run
      this.reports.memory = { mode, samples, complete }
    }
    this.run = undefined
  }

  /** Очищает накопленные данные. */
  clear() {
    if (this.running) return
    this.reports.report = undefined
    this.reports.memory = undefined
    this.issue = ''
    this.announce()
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    // При уходе со страницы оставляем итог завершённых сценариев, без
    // восстановления временной сцены и повторной генерации игроков.
    this.finish(false)
    this.movement?.dispose()
    this.monitor.dispose()
    this.squad.dispose()
  }
}
