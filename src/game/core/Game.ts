import { Vector3 } from 'three'
import { CameraManager, type PreviewView } from '../camera/CameraManager'
import { lighting } from '../config/lighting.config'
import { PlayerGroup } from '../player/PlayerGroup'
import { resolveAppearance, type PlayerData } from '../player/appearance'
import type { FootballKitConfig } from '../player/kit/config'
import { randomKit, randomColors } from '../player/kit/presets'
import { createRenderer } from './Renderer'
import { createScene, disposeResources } from './Scene'
import { ShortcutRegistry, type CommandHint, type Shortcut } from './Shortcuts'

export type RenderOptions = {
  audience: boolean
  shadows: boolean
  boards: boolean
  stands: boolean
  players: boolean
  scale: 1 | 0.75 | 0.5
}

export type GameState = {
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
  options: RenderOptions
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
  private options: RenderOptions = {
    audience: true,
    shadows: true,
    boards: true,
    stands: true,
    players: true,
    scale: 1,
  }
  private debug = false
  private editor = false
  private help = false
  private hidden = false
  private readonly commands = this.createCommands()
  private frames = 0
  private lastSample = 0
  private lastFrame = 0

  constructor(
    private readonly container: HTMLElement,
    private readonly publish: (state: GameState) => void,
    private readonly report: (info: string) => void,
  ) {}

  start() {
    const canvas = this.renderer.domElement
    this.container.appendChild(canvas)
    this.resize()
    this.observer.observe(this.container)
    window.addEventListener('keydown', this.handleKey)
    canvas.addEventListener('click', this.pick)
    canvas.addEventListener('webglcontextlost', this.releaseContext)
    canvas.addEventListener('webglcontextrestored', this.restore)
    this.announce()
    this.renderer.setAnimationLoop(this.render)
  }

  private announce() {
    const { players, selected, team, kit, otherKit } = this.group
    this.publish({
      players,
      selected,
      team,
      kit,
      otherKit,
      editor: this.editor,
      debug: this.debug,
      options: this.options,
      hidden: this.hidden,
      help: this.help,
      hints: this.help ? this.commands.hints() : [],
    })
  }

  private releaseContext = () => {
    disposeResources(this.world.scene, this.group.releaseContext())
  }

  private restore = () => {
    this.renderer.shadowMap.needsUpdate = true
    this.resize()
    this.restartSample()
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    const ratio = Math.min(window.devicePixelRatio, lighting.pixelRatioLimit) * this.options.scale
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio)
    const canvas = this.renderer.domElement
    if (
      canvas.width !== Math.floor(width * ratio) ||
      canvas.height !== Math.floor(height * ratio)
    ) {
      this.renderer.setSize(width, height, false)
    }
    const panel = this.container.querySelector<HTMLElement>('.appearance-editor')
    const right = panel?.offsetWidth && width >= 660 ? width - panel.offsetLeft + 12 : 0
    const bottom =
      panel?.offsetHeight && width < 660 ? Math.min(height * 0.55, height - panel.offsetTop) : 0
    this.cameras.resize(width, height, right, bottom)
  }

  toggleEditor() {
    this.hidden = false
    this.editor = !this.editor
    this.announce()
  }

  toggleHelp() {
    this.help = !this.help
    this.announce()
  }

  private refresh(shadowChanged: boolean, follow = true) {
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
    const previous = this.group.players[this.group.selected]
    this.refresh(this.group.change(player), previous.appearance.height !== player.appearance.height)
  }

  changeKit(kit: FootballKitConfig, goalkeeper = this.group.goalkeeper) {
    this.refresh(this.group.changeKit(kit, goalkeeper), false)
  }

  generate(all: boolean) {
    this.refresh(this.group.generate(all))
  }

  configure(options: RenderOptions) {
    const previous = this.options
    this.options = options
    this.world.audience.visible = options.audience
    this.world.stands.visible = options.stands
    this.world.boards.visible = options.boards
    // Меняется и состав теневых источников для уже скомпилированных материалов.
    this.world.keyLight.castShadow = options.shadows
    this.renderer.shadowMap.enabled = options.shadows
    if (options.players !== previous.players) this.group.showPlayers(options.players)
    if (options.scale !== previous.scale) this.resize()
    this.renderer.shadowMap.needsUpdate = true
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

  private createCommands() {
    const group = this.group
    const selected = () => group.players[group.selected]
    const playerVisible = () => !!group.current
    const editing = () => this.editor && !this.hidden
    const orbit = () => ['Free', 'Player Preview'].includes(this.cameras.name)
    const move = (step: number) =>
      this.select((group.selected + step + group.players.length) % group.players.length)
    const pose = (type: 'bind' | 'test') => {
      group.current?.togglePose(type)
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
      label,
      description,
      category: 'Камера',
      action: () => (i >= 5 ? this.mode(i === 6) : this.cameras.select(i)),
    }))

    return new ShortcutRegistry([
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
          this.announce()
        },
      },
      {
        code: 'KeyF',
        category: 'Общие',
        label: 'На весь экран',
        description: 'Войти или выйти из режима',
        enabled: () => document.fullscreenEnabled || !!document.fullscreenElement,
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
        description: 'Внешность и экипировка',
        action: () => this.toggleEditor(),
      },
      {
        code: 'ArrowLeft',
        category: 'Персонаж',
        label: 'Предыдущий',
        description: 'Выбрать игрока слева',
        action: () => move(-1),
      },
      {
        code: 'ArrowRight',
        category: 'Персонаж',
        label: 'Следующий',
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
        description: 'Обновить внешность выбранного',
        action: () => this.generate(false),
      },
      {
        code: 'KeyG',
        shift: true,
        category: 'Персонаж',
        label: 'Случайный состав',
        description: 'Обновить внешность всех',
        action: () => this.generate(true),
      },
      {
        code: 'KeyK',
        category: 'Экипировка',
        label: 'Случайная форма',
        description: 'Сменить рисунок и цвета',
        action: () => this.changeKit(randomKit(group.kit, group.otherKit, group.goalkeeper)),
      },
      {
        code: 'KeyK',
        shift: true,
        category: 'Экипировка',
        label: 'Случайные цвета',
        description: 'Сохранить текущий рисунок',
        action: () => this.changeKit(randomColors(group.kit, group.otherKit, group.goalkeeper)),
      },
      {
        code: 'KeyO',
        category: 'Экипировка',
        label: 'Роль',
        description: 'Полевой игрок или вратарь',
        action: () =>
          this.change({ ...selected(), role: group.goalkeeper ? 'outfield' : 'goalkeeper' }),
      },
      {
        code: 'KeyL',
        category: 'Экипировка',
        label: 'Рукава',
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
        description: 'Статистика и слои сцены',
        action: () => {
          this.hidden = false
          this.debug = !this.debug
          this.restartSample()
          this.announce()
        },
      },
      {
        code: 'KeyB',
        category: 'Диагностика',
        label: 'Скелет',
        description: 'Кости и суставы',
        enabled: playerVisible,
        action: () => group.current?.toggleSkeleton(),
      },
      {
        code: 'KeyV',
        category: 'Диагностика',
        label: 'Сетка',
        description: 'Каркас модели',
        enabled: playerVisible,
        action: () => group.current?.toggleWireframe(),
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
      {
        code: 'KeyP',
        category: 'Диагностика',
        label: 'Дыхание',
        description: 'Пауза или продолжение',
        enabled: playerVisible,
        action: () => {
          const player = group.current
          if (player) player.paused = !player.paused
        },
      },
    ])
  }

  private restartSample() {
    this.frames = 0
    this.lastSample = performance.now()
    this.report('')
  }

  private render = (now: number) => {
    this.group.update(Math.min((now - this.lastFrame) / 1000, 0.1))
    this.lastFrame = now
    this.cameras.update()
    this.renderer.render(this.world.scene, this.cameras.camera)
    if (!this.debug) return
    this.frames++
    const dt = now - this.lastSample
    if (dt < 350) return

    const { render, memory } = this.renderer.info
    const { x, y, z } = this.cameras.camera.position
    const { width, height } = this.renderer.domElement
    this.report(
      [
        `${this.cameras.name}  ·  ${Math.round((this.frames * 1000) / dt)} FPS  ·  ${(dt / this.frames).toFixed(1)} мс`,
        `Draw calls ${render.calls}   △ ${render.triangles.toLocaleString('ru-RU')}`,
        `Геометрии ${memory.geometries}   Текстуры ${memory.textures}`,
        `${width} × ${height}   pixelRatio ${this.renderer.getPixelRatio().toFixed(2)}`,
        `X ${x.toFixed(2)}   Y ${y.toFixed(2)}   Z ${z.toFixed(2)}`,
        this.group.diagnostics,
      ].join('\n'),
    )
    this.frames = 0
    this.lastSample = now
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.observer.disconnect()
    window.removeEventListener('keydown', this.handleKey)
    this.renderer.domElement.removeEventListener('click', this.pick)
    this.renderer.domElement.removeEventListener('webglcontextlost', this.releaseContext)
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.restore)
    this.cameras.dispose()
    this.group.dispose()
    disposeResources(this.world.scene)
    this.world.scene.clear()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
