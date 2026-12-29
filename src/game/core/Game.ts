import { Vector3 } from 'three'
import { CameraManager, type PreviewView } from '../camera/CameraManager'
import { testCameraNames } from '../config/camera.config'
import { Diagnostics, type DiagnosticState, type LiveStats } from '../diagnostics/Diagnostics'
import { PlayerGroup } from '../player/PlayerGroup'
import type { AnimationCommand, AnimationView } from '../player/animations/AnimationView'
import { resolveAppearance, type PlayerData } from '../player/appearance'
import type { FootballKitConfig } from '../player/kit/config'
import { randomKit, randomColors } from '../player/kit/presets'
import { animationShortcuts } from './AnimationShortcuts'
import { movementShortcuts } from './MovementShortcuts'
import { createRenderer } from './Renderer'
import { createScene, disposeResources } from './Scene'
import { ShortcutRegistry, type CommandHint, type Gesture, type Shortcut } from './Shortcuts'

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

export class Game {
  private readonly renderer = createRenderer()
  private readonly world = createScene()
  private readonly group = new PlayerGroup(this.world.scene)
  private readonly cameras = new CameraManager(
    this.renderer.domElement,
    this.group.target,
    this.group.bounds,
  )
  private readonly observer = new ResizeObserver(() => this.resize())
  readonly diagnostics = new Diagnostics(
    this.renderer,
    this.world,
    this.group,
    this.cameras,
    () => this.resize(),
    () => this.announce(),
  )
  private debug = false
  private editor = false
  private help = false
  private hidden = false
  private beforeTest?: { debug: boolean; hidden: boolean }
  private beforeRun?: { debug: boolean; hidden: boolean }
  private readonly registries = this.createCommands()
  private get commands() {
    return this.diagnostics.movement ? this.registries.movement : this.registries.normal
  }
  private lastSample = 0
  private lastFrame = 0
  private animationVisible = false
  private lastAnimationSample = 0

  constructor(
    private readonly container: HTMLElement,
    private readonly publish: (state: GameState) => void,
    private readonly report: (info: LiveStats | null) => void,
  ) {}

  start() {
    const canvas = this.renderer.domElement
    this.container.appendChild(canvas)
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
    this.announce()
    this.renderer.info.autoReset = false
    this.renderer.setAnimationLoop(this.render)
  }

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
    this.diagnostics.stop('Контекст WebGL потерян. Повторите тест после восстановления.')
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
  }

  private visibility = () => {
    this.releaseControls()
    this.diagnostics.visibility(document.hidden)
    this.lastFrame = 0
  }

  private resizeWindow = () => this.resize()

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
    const right = panel?.offsetWidth && width >= 660 ? width - panel.offsetLeft + 12 : 0
    const bottom =
      panel?.offsetHeight && width < 660 ? Math.min(height * 0.55, height - panel.offsetTop) : 0
    this.cameras.resize(width, height, right, bottom)
  }

  toggleEditor() {
    if (this.diagnostics.testing) return
    this.hidden = false
    this.editor = !this.editor
    this.announce()
  }

  toggleHelp() {
    this.releaseControls()
    this.help = !this.help
    this.announce()
  }

  showAnimation(visible: boolean) {
    this.animationVisible = visible
    if (visible) this.announce()
  }

  animate(command: AnimationCommand) {
    const player = this.group.current
    if (!player || this.diagnostics.testing || (this.group.team && command.type === 'mode')) return
    player.animate(command)
    this.cameras.track(player.position, player.preview.follow)
    this.diagnostics.invalidate()
    this.renderer.shadowMap.needsUpdate = true
    this.announce()
  }

  private refresh(shadowChanged: boolean, follow = true) {
    this.diagnostics.refreshLayers()
    if (shadowChanged) this.renderer.shadowMap.needsUpdate = true
    if (follow) this.cameras.follow(this.group.target, this.group.bounds)
    this.announce()
  }

  mode(team: boolean) {
    this.group.showTeam(team)
    this.refresh(true)
    this.cameras.select(team ? 6 : 5)
    this.restartSample()
  }

  focusFace() {
    if (this.cameras.name !== 'Player Preview') this.mode(false)
    this.cameras.focusFace()
  }

  inspect(view: PreviewView) {
    if (this.cameras.name !== 'Player Preview') this.mode(false)
    const hand = this.group.current?.model.rig.sides[0].hand
    this.cameras.inspect(view, hand?.getWorldPosition(new Vector3()))
  }

  select(index: number) {
    this.refresh(this.group.select(index))
  }

  change(player: PlayerData) {
    if (this.diagnostics.testing) return
    const previous = this.group.players[this.group.selected]
    this.refresh(this.group.change(player), previous.appearance.height !== player.appearance.height)
  }

  changeKit(kit: FootballKitConfig, goalkeeper = this.group.goalkeeper) {
    if (this.diagnostics.testing) return
    this.refresh(this.group.changeKit(kit, goalkeeper), false)
  }

  generate(all: boolean) {
    this.refresh(this.group.generate(all))
  }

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

  private createCommands() {
    const group = this.group
    const diagnostics = this.diagnostics
    const editorMode = () => !diagnostics.testing
    const selected = () => group.players[group.selected]
    const playerVisible = () => !!group.current
    const editing = () => editorMode() && this.editor && !this.hidden
    const orbit = () => ['Free', 'Player Preview'].includes(this.cameras.name)
    const move = (step: number) =>
      this.select((group.selected + step + group.players.length) % group.players.length)
    const pose = (type: 'bind' | 'test') => {
      group.current?.togglePose(type)
      diagnostics.invalidate()
      this.renderer.shadowMap.needsUpdate = true
    }
    const cameras = [
      ['Broadcast', 'Телевизионный план'],
      ['Tactical', 'Всё поле сверху'],
      ['Behind Goal', 'Из-за ворот'],
      ['Corner', 'От углового флажка'],
      ['Free', 'Свободный осмотр'],
      ['Player Preview', 'Игрок в полный рост'],
      ['Team Preview', 'Команда в один ряд'],
    ].map(([label, description], i): Shortcut => ({
      code: 'Digit' + (i + 1),
      get label() {
        return diagnostics.testing ? testCameraNames[i] : label
      },
      get description() {
        return diagnostics.testing
          ? [
              'Центр поля',
              'Всё поле сверху',
              'Стадион целиком',
              'С уровня поля',
              'Свободный осмотр',
              'Первый игрок',
              'Все 22 в кадре',
            ][i]
          : description
      },
      category: 'Камера',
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
        code: 'KeyH',
        category: 'Общие',
        label: 'Управление',
        description: 'Показать или скрыть справку',
        context: 'global',
        action: () => this.toggleHelp(),
      },
      {
        code: 'Escape',
        category: 'Общие',
        label: 'Закрыть справку',
        description: 'Вернуться к сцене',
        context: 'help',
        action: () => this.toggleHelp(),
      },
      {
        code: 'KeyU',
        category: 'Общие',
        label: 'Интерфейс',
        description: 'Скрыть или вернуть панели',
        action: () => {
          this.hidden = !this.hidden
          if (this.debug) this.restartSample()
          this.announce()
        },
      },
      {
        code: 'KeyF',
        category: 'Общие',
        label: 'На весь экран',
        description: 'Войти или выйти из режима',
        enabled: () =>
          !diagnostics.running && (document.fullscreenEnabled || !!document.fullscreenElement),
        action: () => {
          if (document.fullscreenElement) void document.exitFullscreen()
          else void this.container.requestFullscreen()
        },
      },
      ...cameras,
      {
        code: 'KeyC',
        category: 'Камера',
        label: 'Лицо',
        enabled: editorMode,
        description: 'Приблизить выбранного игрока',
        action: () => this.focusFace(),
      },
      {
        code: 'KeyX',
        category: 'Персонаж',
        label: 'Разворот',
        description: 'Повернуть игрока на 180°',
        enabled: playerVisible,
        action: () => {
          this.group.turnAround()
          this.refresh(true)
        },
      },
      {
        code: 'KeyR',
        category: 'Камера',
        label: 'Сброс',
        enabled: () => !diagnostics.running,
        description: 'Вернуть исходный ракурс камеры',
        action: () => this.cameras.reset(),
      },
      {
        gesture: 'ЛКМ',
        category: 'Камера',
        label: 'Вращение',
        description: 'Тяните мышью или одним пальцем',
        enabled: orbit,
      },
      {
        gesture: 'ПКМ',
        category: 'Камера',
        label: 'Перенос',
        description: 'Сместить центр обзора',
        enabled: orbit,
      },
      {
        gesture: 'Колесо',
        category: 'Камера',
        label: 'Масштаб',
        description: 'Приблизить или отдалить',
        enabled: orbit,
      },
      {
        gesture: '2 пальца',
        category: 'Камера',
        label: 'Жесты',
        description: 'Масштаб и перенос',
        enabled: orbit,
      },
      {
        code: 'KeyE',
        category: 'Персонаж',
        label: 'Редактор',
        enabled: editorMode,
        description: 'Внешность, экипировка и анимации',
        action: () => this.toggleEditor(),
      },
      {
        code: 'ArrowLeft',
        category: 'Персонаж',
        label: 'Предыдущий',
        enabled: editorMode,
        description: 'Выбрать игрока слева',
        action: () => move(-1),
      },
      {
        code: 'ArrowRight',
        category: 'Персонаж',
        label: 'Следующий',
        enabled: editorMode,
        description: 'Выбрать игрока справа',
        action: () => move(1),
      },
      {
        gesture: 'ЛКМ',
        category: 'Персонаж',
        label: 'Выбор игрока',
        description: 'Нажмите на фигуру в ряду',
        enabled: () => this.cameras.name === 'Team Preview' && playerVisible(),
      },
      {
        code: 'KeyG',
        category: 'Персонаж',
        label: 'Случайный игрок',
        enabled: editorMode,
        description: 'Обновить внешность выбранного',
        action: () => this.generate(false),
      },
      {
        code: 'KeyG',
        shift: true,
        category: 'Персонаж',
        label: 'Случайный состав',
        enabled: editorMode,
        description: 'Обновить внешность всех',
        action: () => this.generate(true),
      },
      {
        code: 'KeyK',
        category: 'Экипировка',
        label: 'Случайная форма',
        enabled: editorMode,
        description: 'Сменить рисунок и цвета',
        action: () => this.changeKit(randomKit(group.kit, group.otherKit, group.goalkeeper)),
      },
      {
        code: 'KeyK',
        shift: true,
        category: 'Экипировка',
        label: 'Случайные цвета',
        enabled: editorMode,
        description: 'Сохранить текущий рисунок',
        action: () => this.changeKit(randomColors(group.kit, group.otherKit, group.goalkeeper)),
      },
      {
        code: 'KeyO',
        category: 'Экипировка',
        label: 'Роль',
        enabled: editorMode,
        description: 'Полевой игрок или вратарь',
        action: () =>
          this.change({ ...selected(), role: group.goalkeeper ? 'outfield' : 'goalkeeper' }),
      },
      {
        code: 'KeyL',
        category: 'Экипировка',
        label: 'Рукава',
        enabled: editorMode,
        description: 'Короткие или длинные',
        action: () => {
          const player = selected()
          const key = group.goalkeeper ? 'goalkeeperSleeveType' : 'sleeveType'
          const next = player.appearance.accessories[key] === 'long' ? 'short' : 'long'
          const appearance = resolveAppearance({ accessories: { [key]: next } }, player.appearance)
          this.change({ ...player, appearance })
        },
      },
      {
        code: 'Enter',
        category: 'Редактор',
        label: 'Завершить ввод',
        description: 'В однострочном поле',
        enabled: editing,
        context: 'editor',
        action: (event) => (event.target as HTMLInputElement).blur(),
      },
      {
        code: 'Escape',
        category: 'Редактор',
        label: 'Закрыть редактор',
        description: 'Когда фокус внутри панели',
        enabled: editing,
        context: 'editor',
        action: () => this.toggleEditor(),
      },
      {
        code: 'KeyH',
        shift: true,
        category: 'Диагностика',
        label: 'Производительность',
        get description() {
          return diagnostics.movement
            ? 'Показать или скрыть монитор'
            : 'Монитор, слои сцены и тесты'
        },
        context: 'global',
        action: () => this.toggleMonitor(),
      },
      {
        code: 'KeyM',
        category: 'Диагностика',
        label: 'Нагрузочная сцена',
        get description() {
          return diagnostics.testing ? 'Вернуться в редактор' : 'Войти в нагрузочную сцену'
        },
        enabled: () => !diagnostics.running,
        action: () => {
          if (diagnostics.testing) diagnostics.exit()
          else diagnostics.show()
        },
      },
      {
        code: 'KeyB',
        category: 'Диагностика',
        label: 'Скелет',
        description: 'Кости и суставы',
        enabled: playerVisible,
        action: () => {
          group.current?.toggleSkeleton()
          diagnostics.invalidate()
          this.announce()
        },
      },
      {
        code: 'KeyV',
        category: 'Диагностика',
        label: 'Сетка',
        description: 'Каркас модели',
        enabled: playerVisible,
        action: () => {
          group.current?.toggleWireframe()
          diagnostics.invalidate()
        },
      },
      {
        code: 'KeyT',
        category: 'Диагностика',
        label: 'Привязка',
        description: 'Исходная поза скелета',
        enabled: playerVisible,
        action: () => pose('bind'),
      },
      {
        code: 'KeyJ',
        category: 'Диагностика',
        label: 'Суставы',
        description: 'Проверочная поза',
        enabled: playerVisible,
        action: () => pose('test'),
      },
      ...animationShortcuts(
        (cmd) => this.animate(cmd),
        playerVisible,
        () => !group.team,
      ),
    ]
    // Удержание E/D управляет игроком только в отдельном контексте.
    // Справка и обработчик клавиатуры читают один и тот же активный реестр.
    const common = commands.filter(
      (command) =>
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

  private restartSample() {
    if (!this.diagnostics.running) this.diagnostics.monitor.reset()
    this.lastSample = 0
    this.report(null)
  }

  private render = () => {
    if (document.hidden) return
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

  dispose() {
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
    this.cameras.dispose()
    this.diagnostics.dispose()
    this.group.dispose()
    disposeResources(this.world.scene)
    this.world.scene.clear()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
