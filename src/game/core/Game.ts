import { Vector3 } from 'three'

import { CameraManager } from '@/game/camera/CameraManager'
import { testCameraNames } from '@/game/config/camera.config'
import { animationShortcuts } from '@/game/core/AnimationShortcuts'
import { movementShortcuts } from '@/game/core/MovementShortcuts'
import { createRenderer } from '@/game/core/Renderer'
import { createScene, disposeResources } from '@/game/core/Scene'
import { sceneCameras, sceneKeys as keys, testCameras } from '@/game/core/SceneShortcuts'
import { ShortcutRegistry } from '@/game/core/Shortcuts'
import { Diagnostics } from '@/game/diagnostics/Diagnostics'
import { resolveAppearance } from '@/game/player/appearance'
import { randomColors, randomKit } from '@/game/player/kit/presets'
import { PlayerGroup } from '@/game/player/PlayerGroup'

import diagnosticsRu from '@/locales/ru/diagnostics.json'

import type { PreviewView } from '@/game/camera/CameraManager'
import type { CommandHint, Gesture, Shortcut } from '@/game/core/Shortcuts'
import type { DiagnosticReports, DiagnosticState, LiveStats } from '@/game/diagnostics/Diagnostics'
import type { AnimationCommand, AnimationView } from '@/game/player/animations/AnimationView'
import type { PlayerData } from '@/game/player/appearance'
import type { FootballKitConfig } from '@/game/player/kit/config'
import type { PlayerDraft } from '@/game/player/PlayerGroup'
import type { GraphicsSettings } from '@/stores/settings'

export type GameState = {
  animation: AnimationView | null
  kit: FootballKitConfig
  otherKit: FootballKitConfig
  help: boolean
  hidden: boolean
  hints: CommandHint[]
  players: PlayerData[]
  selected: number
  team: boolean
  editor: boolean
  debug: boolean
  diagnostics: DiagnosticState
}

export type GameSession = DiagnosticReports & { draft?: PlayerDraft }

interface GameOptions {
  mode: 'editor' | 'laboratory'
  graphics: GraphicsSettings
  session: GameSession
  ready: () => void
  failure: (error: unknown) => void
  fps?: (value: number) => void
}

export class Game {
  private readonly renderer
  private readonly world
  private readonly group
  private readonly cameras
  private readonly observer = new ResizeObserver(() => this.resize())
  readonly diagnostics
  private debug = false
  private editor = false
  private help = false
  private hidden = false
  private beforeTest?: { debug: boolean; hidden: boolean }
  private beforeRun?: { debug: boolean; hidden: boolean }
  private readonly registries
  private get commands() {
    return this.diagnostics.movement ? this.registries.movement : this.registries.normal
  }
  private lastSample = 0
  private lastFrame = 0
  private animationVisible = false
  private lastAnimationSample = 0
  private ready = false
  private disposed = false
  private fpsStart = 0
  private frames = 0

  constructor(
    private readonly container: HTMLElement,
    private readonly publish: (state: GameState) => void,
    private readonly report: (info: LiveStats | null) => void,
    private readonly options: GameOptions,
  ) {
    const { graphics, session } = options
    this.renderer = createRenderer(graphics.antialias)
    try {
      this.world = createScene(graphics)
      this.world.keyLight.shadow.mapSize.setScalar(graphics.shadowResolution)
      this.group = new PlayerGroup(this.world.scene, session)
      this.cameras = new CameraManager(
        this.renderer.domElement,
        this.group.target,
        this.group.bounds,
      )
      this.diagnostics = new Diagnostics(
        this.renderer,
        this.world,
        this.group,
        this.cameras,
        () => this.resize(),
        () => this.announce(),
        session,
      )
      this.registries = this.createCommands()
    } catch (reason) {
      this.dispose()
      throw reason
    }
  }

  /** Начинает выбранный сценарий. */
  start() {
    const { mode, graphics } = this.options
    this.editor = mode === 'editor'
    this.debug = mode === 'laboratory'
    if (this.editor) this.cameras.select(5)
    const canvas = this.renderer.domElement
    this.container.appendChild(canvas)
    const { scale, pixelRatioLimit, shadows, audience, boards } = graphics
    this.diagnostics.configure({
      ...this.diagnostics.options,
      scale,
      pixelRatioLimit,
      shadows,
      audience,
      boards,
    })
    this.resize()
    this.observer.observe(this.container)
    document.addEventListener('visibilitychange', this.visibility)
    window.addEventListener('resize', this.resizeWindow)
    window.addEventListener('keydown', this.handleKey)
    window.addEventListener('keyup', this.releaseKey)
    window.addEventListener('blur', this.releaseControls)
    document.addEventListener('focusin', this.focusInput)
    canvas.addEventListener('click', this.pick)
    canvas.addEventListener('webglcontextlost', this.releaseContext)
    canvas.addEventListener('webglcontextrestored', this.restore)
    this.renderer.info.autoReset = false
    this.renderer.setAnimationLoop(this.frame)
  }

  /** Уведомляет подписчика об изменении состояния. */
  private announce() {
    if (this.diagnostics.testing && !this.beforeTest) {
      this.beforeTest = { debug: this.debug, hidden: this.hidden }
      this.debug = !this.diagnostics.movement
      this.hidden = false
    }
    if (this.diagnostics.running) {
      this.beforeRun ??= { debug: this.debug, hidden: this.hidden }
    } else if (this.beforeRun) {
      Object.assign(this, this.beforeRun)
      this.beforeRun = undefined
    }
    if (!this.diagnostics.testing && this.beforeTest) {
      Object.assign(this, this.beforeTest)
      this.beforeTest = undefined
    }
    const { players, selected, team, kit, otherKit } = this.group
    this.publish({
      animation: this.group.current?.preview.view() ?? null,
      players,
      selected,
      team,
      kit,
      otherKit,
      editor: this.editor,
      debug: this.debug,
      diagnostics: this.diagnostics.state(),
      hidden: this.hidden,
      help: this.help,
      hints: this.help ? this.commands.hints() : [],
    })
  }

  private releaseContext = () => {
    this.renderer.setAnimationLoop(null)
    this.diagnostics.stop(diagnosticsRu.webglContextLostRetryAfterRecovery)
    this.diagnostics.squad.releaseContext()
    disposeResources(this.world.scene, this.group.releaseContext())
  }

  private restore = () => {
    this.renderer.info.autoReset = false
    this.diagnostics.monitor.restore()
    this.diagnostics.invalidate()
    this.renderer.shadowMap.needsUpdate = true
    this.resize()
    this.restartSample()
    this.lastFrame = this.fpsStart = 0
    this.renderer.setAnimationLoop(this.frame)
  }

  private visibility = () => {
    this.releaseControls()
    this.diagnostics.visibility(document.hidden)
    this.lastFrame = this.fpsStart = 0
  }

  private resizeWindow = () => this.resize()

  /** Согласует размеры изображения с областью вывода. */
  resize() {
    this.diagnostics.resized()
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    const { scale, pixelRatioLimit } = this.diagnostics.options
    const ratio = Math.min(window.devicePixelRatio, pixelRatioLimit) * scale
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio)
    const canvas = this.renderer.domElement
    if (
      canvas.width !== Math.floor(width * ratio) ||
      canvas.height !== Math.floor(height * ratio)
    ) {
      this.renderer.setSize(width, height, false)
    }
    const panel =
      this.diagnostics.testing && !this.diagnostics.movement
        ? null
        : this.container.querySelector<HTMLElement>('.appearance-editor')
    const rect = panel?.getBoundingClientRect()
    const right = rect?.width && width >= 660 ? rect.width + 28 : 0
    const bottom = rect?.height && width < 660 ? Math.min(height * 0.55, rect.height + 8) : 0
    this.cameras.resize(width, height, right, bottom)
  }

  /** Открывает или скрывает редактор. */
  toggleEditor() {
    if (this.diagnostics.testing) return
    this.hidden = false
    this.editor = !this.editor
    this.announce()
  }

  /** Открывает раздел управления анимацией. */
  openAnimations() {
    if (this.diagnostics.testing) return
    this.debug = this.hidden = false
    this.editor = true
    this.mode(false)
  }

  /** Переключает панель подсказок. */
  toggleHelp() {
    this.releaseControls()
    this.help = !this.help
    this.announce()
  }

  /** Переключает показ выбранной анимации. */
  showAnimation(visible: boolean) {
    this.animationVisible = visible
    if (visible) this.announce()
  }

  /** Обновляет анимируемые элементы сцены. */
  animate(command: AnimationCommand) {
    const player = this.group.current
    if (!player || this.diagnostics.testing || (this.group.team && command.type === 'mode')) return
    player.animate(command)
    this.cameras.track(player.position, player.preview.follow)
    this.diagnostics.invalidate()
    this.renderer.shadowMap.needsUpdate = true
    this.announce()
  }

  /** Согласует представление с текущим состоянием. */
  private refresh(shadowChanged: boolean, follow = true) {
    this.diagnostics.refreshLayers()
    if (shadowChanged) this.renderer.shadowMap.needsUpdate = true
    if (follow) this.cameras.follow(this.group.target, this.group.bounds)
    this.announce()
  }

  /** Переключает режим отображения. */
  mode(team: boolean) {
    this.group.showTeam(team)
    this.refresh(true)
    this.cameras.select(team ? 6 : 5)
    this.restartSample()
  }

  /** Переводит камеру в портретный режим. */
  focusFace() {
    if (this.cameras.name !== 'Player Preview') this.mode(false)
    this.cameras.focusFace()
  }

  /** Наводит камеру на выбранную часть модели. */
  inspect(view: PreviewView) {
    if (this.cameras.name !== 'Player Preview') this.mode(false)
    const hand = this.group.current?.model.rig.sides[0].hand
    this.cameras.inspect(view, hand?.getWorldPosition(new Vector3()))
  }

  /** Устанавливает текущий выбор. */
  select(index: number) {
    this.refresh(this.group.select(index))
  }

  /** Обновляет параметры выбранного объекта. */
  change(player: PlayerData) {
    if (this.diagnostics.testing) return
    const previous = this.group.players[this.group.selected]
    this.refresh(this.group.change(player), previous.appearance.height !== player.appearance.height)
  }

  /** Применяет комплект к моделям текущей роли. */
  changeKit(kit: FootballKitConfig, goalkeeper = this.group.goalkeeper) {
    if (this.diagnostics.testing) return
    this.refresh(this.group.changeKit(kit, goalkeeper), false)
  }

  /** Создаёт новую конфигурацию внешности. */
  generate(all: boolean) {
    this.refresh(this.group.generate(all))
  }

  /** Переключает монитор производительности. */
  toggleMonitor() {
    this.debug = this.help || this.hidden || !this.debug
    this.help = false
    this.hidden = false
    this.restartSample()
    this.announce()
  }

  private pick = (event: MouseEvent) => {
    if (this.cameras.name !== 'Team Preview') return
    const rect = this.renderer.domElement.getBoundingClientRect()
    const index = this.group.pick(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
      this.cameras.camera,
    )
    if (index !== undefined) this.select(index)
  }

  private handleKey = (event: KeyboardEvent) => this.commands.dispatch(event, this.help)
  private releaseKey = (event: KeyboardEvent) => {
    this.diagnostics.movement?.single?.keys.delete(event.code)
  }
  private releaseControls = () => this.diagnostics.movement?.single?.keys.clear()
  private focusInput = (event: FocusEvent) => {
    if (
      event.target instanceof Element &&
      event.target.matches('input,textarea,[contenteditable=true]')
    )
      this.releaseControls()
  }

  /** Связывает доступные действия сцены с клавишами. */
  private createCommands() {
    const group = this.group
    const diagnostics = this.diagnostics
    /** Выбирает режим редактора. */
    const editorMode = () => !diagnostics.testing
    /** Определяет выбранный элемент. */
    const selected = () => group.players[group.selected]
    /** Учитывает видимость игрока. */
    const playerVisible = () => !!group.current
    /** Определяет режим ввода. */
    const editing = () => editorMode() && this.editor && !this.hidden
    /** Управляет орбитой камеры. */
    const orbit = () => ['Free', 'Player Preview'].includes(this.cameras.name)
    /** Перемещает выбранный объект. */
    const move = (step: number) =>
      this.select((group.selected + step + group.players.length) % group.players.length)
    /** Рассчитывает позу скелета. */
    const pose = (type: 'bind' | 'test') => {
      group.current?.togglePose(type)
      diagnostics.invalidate()
      this.renderer.shadowMap.needsUpdate = true
    }
    const cameras = sceneCameras.map((camera, i): Shortcut => ({
      ...camera,
      get label() {
        return diagnostics.testing ? testCameras[i].label : camera.label
      },
      get description() {
        return diagnostics.testing ? testCameras[i].description : camera.description
      },
      enabled: () =>
        !diagnostics.running && !(diagnostics.testing && i === 5 && !diagnostics.squad.count),
      action: () => {
        if (diagnostics.testing) diagnostics.camera(testCameraNames[i])
        else if (i >= 5) this.mode(i === 6)
        else this.cameras.select(i)
      },
    }))

    const commands: (Gesture | Shortcut)[] = [
      {
        ...keys.help,
        action: () => this.toggleHelp(),
      },
      {
        ...keys.closeHelp,
        action: () => this.toggleHelp(),
      },
      {
        ...keys.hide,
        action: () => {
          this.hidden = !this.hidden
          if (this.debug) this.restartSample()
          this.announce()
        },
      },
      {
        ...keys.fullscreen,
        enabled: () =>
          !diagnostics.running && (document.fullscreenEnabled || !!document.fullscreenElement),
        action: () => {
          if (document.fullscreenElement) void document.exitFullscreen()
          else void this.container.requestFullscreen()
        },
      },
      ...cameras,
      {
        ...keys.face,
        enabled: editorMode,
        action: () => this.focusFace(),
      },
      {
        ...keys.turn,
        enabled: playerVisible,
        action: () => {
          this.group.turnAround()
          this.refresh(true)
        },
      },
      {
        ...keys.reset,
        enabled: () => !diagnostics.running,
        action: () => this.cameras.reset(),
      },
      {
        ...keys.rotate,
        enabled: orbit,
      },
      {
        ...keys.pan,
        enabled: orbit,
      },
      {
        ...keys.zoom,
        enabled: orbit,
      },
      {
        ...keys.touch,
        enabled: orbit,
      },
      {
        ...keys.editor,
        enabled: editorMode,
        action: () => this.toggleEditor(),
      },
      {
        ...keys.previous,
        enabled: editorMode,
        action: () => move(-1),
      },
      {
        ...keys.next,
        enabled: editorMode,
        action: () => move(1),
      },
      {
        ...keys.select,
        enabled: () => this.cameras.name === 'Team Preview' && playerVisible(),
      },
      {
        ...keys.player,
        enabled: editorMode,
        action: () => this.generate(false),
      },
      {
        ...keys.team,
        enabled: editorMode,
        action: () => this.generate(true),
      },
      {
        ...keys.kit,
        enabled: editorMode,
        action: () => this.changeKit(randomKit(group.kit, group.otherKit, group.goalkeeper)),
      },
      {
        ...keys.colors,
        enabled: editorMode,
        action: () => this.changeKit(randomColors(group.kit, group.otherKit, group.goalkeeper)),
      },
      {
        ...keys.role,
        enabled: editorMode,
        action: () =>
          this.change({ ...selected(), role: group.goalkeeper ? 'outfield' : 'goalkeeper' }),
      },
      {
        ...keys.sleeves,
        enabled: editorMode,
        action: () => {
          const player = selected()
          const key = group.goalkeeper ? 'goalkeeperSleeveType' : 'sleeveType'
          const next = player.appearance.accessories[key] === 'long' ? 'short' : 'long'
          const appearance = resolveAppearance({ accessories: { [key]: next } }, player.appearance)
          this.change({ ...player, appearance })
        },
      },
      {
        ...keys.enter,
        enabled: editing,
        action: event => (event.target as HTMLInputElement).blur(),
      },
      {
        ...keys.closeEditor,
        enabled: editing,
        action: () => this.toggleEditor(),
      },
      {
        ...keys.monitor,
        get description() {
          return diagnostics.movement ? diagnosticsRu.toggleMonitor : keys.monitor.description
        },
        action: () => this.toggleMonitor(),
      },
      {
        ...keys.test,
        get description() {
          return diagnostics.testing ? diagnosticsRu.returnToEditor : keys.test.description
        },
        enabled: () => !diagnostics.running,
        action: () => {
          if (diagnostics.testing) diagnostics.exit()
          else diagnostics.show()
        },
      },
      {
        ...keys.skeleton,
        enabled: playerVisible,
        action: () => {
          group.current?.toggleSkeleton()
          diagnostics.invalidate()
          this.announce()
        },
      },
      {
        ...keys.mesh,
        enabled: playerVisible,
        action: () => {
          group.current?.toggleWireframe()
          diagnostics.invalidate()
        },
      },
      {
        ...keys.bind,
        enabled: playerVisible,
        action: () => pose('bind'),
      },
      {
        ...keys.joints,
        enabled: playerVisible,
        action: () => pose('test'),
      },
      ...animationShortcuts(
        cmd => this.animate(cmd),
        playerVisible,
        () => !group.team,
      ),
    ]
    // Удержание E/D управляет игроком только в отдельном контексте.
    // Справка и обработчик клавиатуры читают один и тот же активный реестр.
    const common = commands.filter(
      command =>
        command.category === 'Общие' ||
        ('code' in command
          ? command.code === 'KeyR' || command.code === 'KeyH' || command.code === 'KeyM'
          : command.category === 'Камера'),
    )
    return {
      normal: new ShortcutRegistry(commands),
      movement: new ShortcutRegistry([...common, ...movementShortcuts(diagnostics)]),
    }
  }

  /** Начинает прерванный замер заново. */
  private restartSample() {
    if (!this.diagnostics.running) this.diagnostics.monitor.reset()
    this.lastSample = 0
    this.report(null)
  }

  private frame = () => {
    if (document.hidden || this.disposed) return
    try {
      this.render()
      if (!this.ready) {
        this.ready = true
        this.options.ready()
      }
    } catch (reason) {
      this.dispose()
      this.options.failure(reason)
    }
  }

  /** Отрисовывает сцену активной камерой. */
  private render() {
    const now = performance.now()
    const { diagnostics, renderer } = this
    if (diagnostics.running) diagnostics.tick(now)
    const measure = (this.debug && !this.hidden) || diagnostics.running
    const start = measure ? performance.now() : 0
    const delta = this.lastFrame ? Math.min((now - this.lastFrame) / 1000, 0.1) : 0
    this.lastFrame = now
    if (diagnostics.options.players) {
      if (diagnostics.movement) {
        if (diagnostics.movement.update(delta)) renderer.shadowMap.needsUpdate = true
      } else if (diagnostics.testing) diagnostics.squad.update(delta)
      else if (this.group.update(delta)) {
        renderer.shadowMap.needsUpdate = true
        const player = this.group.current
        if (player?.preview.straight) this.cameras.track(player.position, player.preview.follow)
      }
    }
    const afterPlayers = measure ? performance.now() : 0
    this.world.updateStadium(delta)
    this.cameras.update()
    const afterUpdate = measure ? performance.now() : 0
    // Один сброс перед всеми проходами кадра, включая теневую карту.
    renderer.info.reset()
    if (measure) diagnostics.monitor.beginRender()
    const submit = measure ? performance.now() : 0
    renderer.render(this.world.scene, this.cameras.camera)
    if (measure)
      diagnostics.monitor.endRender(
        now,
        afterUpdate - start,
        afterPlayers - start,
        afterUpdate - afterPlayers,
        performance.now() - submit,
      )
    // Компактный счётчик без инвентаризации сцены и замеров GPU.
    if (this.options.fps) {
      if (!this.fpsStart) {
        this.fpsStart = now
        this.frames = 0
      } else {
        this.frames++
        const elapsed = now - this.fpsStart
        if (elapsed >= 500) {
          this.options.fps(Math.round((this.frames * 1000) / elapsed))
          this.fpsStart = now
          this.frames = 0
        }
      }
    }
    if (
      (diagnostics.movement || (this.animationVisible && !diagnostics.testing)) &&
      this.editor &&
      !this.hidden &&
      !this.help &&
      now - this.lastAnimationSample >= 100
    ) {
      this.lastAnimationSample = now
      this.announce()
    }
    if (!measure || now - this.lastSample < 250) return
    this.lastSample = now
    if (diagnostics.running) this.announce()
    else if (this.debug && !this.hidden) this.report(diagnostics.snapshot())
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.renderer.setAnimationLoop(null)
    this.observer.disconnect()
    document.removeEventListener('visibilitychange', this.visibility)
    window.removeEventListener('resize', this.resizeWindow)
    window.removeEventListener('keydown', this.handleKey)
    window.removeEventListener('keyup', this.releaseKey)
    window.removeEventListener('blur', this.releaseControls)
    document.removeEventListener('focusin', this.focusInput)
    this.renderer.domElement.removeEventListener('click', this.pick)
    this.renderer.domElement.removeEventListener('webglcontextlost', this.releaseContext)
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.restore)
    this.cameras?.dispose()
    this.diagnostics?.dispose()
    this.group?.dispose()
    if (this.world) {
      disposeResources(this.world.scene)
      this.world.scene.clear()
    }
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
