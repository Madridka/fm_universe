import { CameraManager } from '../camera/CameraManager'
import { lighting } from '../config/lighting.config'
import { PlayerGroup } from '../player/PlayerGroup'
import type { PlayerData } from '../player/appearance'
import type { FootballKitConfig } from '../player/kit/config'
import { createRenderer } from './Renderer'
import { createScene, disposeResources } from './Scene'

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
    audience: true, shadows: true, boards: true, stands: true, players: true, scale: 1,
  }
  private debug = false
  private editor = false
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
    const { players, selected, team, kit } = this.group
    this.publish({ players, selected, team, kit, editor: this.editor, debug: this.debug, options: this.options })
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
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
      this.renderer.setSize(width, height, false)
    }
    const panel = this.container.querySelector<HTMLElement>('.appearance-editor')
    const right = panel && width >= 660 ? width - panel.offsetLeft + 12 : 0
    const bottom = panel && width < 660 ? Math.min(height * 0.55, height - panel.offsetTop) : 0
    this.cameras.resize(width, height, right, bottom)
  }

  toggleEditor() {
    this.editor = !this.editor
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

  select(index: number) {
    this.refresh(this.group.select(index))
  }

  change(player: PlayerData) {
    const previous = this.group.players[this.group.selected]
    this.refresh(this.group.change(player), previous.appearance.height !== player.appearance.height)
  }

  changeKit(kit: FootballKitConfig) {
    this.refresh(this.group.changeKit(kit), false)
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

  private handleKey = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    if (
      event.target instanceof HTMLElement &&
      (event.target.isContentEditable ||
        event.target.closest('input:not([type=checkbox]), textarea, select'))
    ) return
    const player = this.group.current
    switch (event.code) {
      case 'KeyE':
        this.toggleEditor()
        break
      case 'KeyC':
        this.focusFace()
        break
      case 'KeyG':
        this.generate(event.shiftKey)
        break
      case 'ArrowLeft':
      case 'ArrowRight': {
        event.preventDefault()
        const { selected, players } = this.group
        const step = event.code === 'ArrowLeft' ? -1 : 1
        this.select((selected + step + players.length) % players.length)
        break
      }
      case 'KeyB':
        player?.toggleSkeleton()
        break
      case 'KeyV':
        player?.toggleWireframe()
        break
      case 'KeyT':
      case 'KeyJ':
        player?.togglePose(event.code === 'KeyT' ? 'bind' : 'test')
        this.renderer.shadowMap.needsUpdate = true
        break
      case 'KeyP':
        if (player) player.paused = !player.paused
        break
      case 'KeyR':
        this.cameras.reset()
        break
      case 'KeyH':
        this.debug = !this.debug
        this.restartSample()
        this.announce()
        break
      case 'KeyF':
        if (document.fullscreenElement) void document.exitFullscreen()
        else if (document.fullscreenEnabled) void this.container.requestFullscreen()
        break
      default:
        if (/^(Digit|Numpad)[1-7]$/.test(event.code)) {
          const number = Number(event.code.at(-1))
          if (number >= 6) this.mode(number === 7)
          else this.cameras.select(number - 1)
        }
    }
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
