import { CameraManager } from '../camera/CameraManager'
import { lighting } from '../config/lighting.config'
import { createRenderer } from './Renderer'
import { createScene, disposeResources } from './Scene'

export class Game {
  private readonly renderer = createRenderer()
  private readonly cameras = new CameraManager(this.renderer.domElement)
  private readonly scene = createScene()
  private readonly observer = new ResizeObserver(() => this.resize())
  private debug = false
  private frames = 0
  private lastSample = 0

  constructor(
    private readonly container: HTMLElement,
    private readonly report: (info: string) => void,
  ) {}

  start() {
    this.container.appendChild(this.renderer.domElement)
    this.resize()
    this.observer.observe(this.container)
    window.addEventListener('keydown', this.handleKey)
    this.renderer.domElement.addEventListener('webglcontextlost', this.release)
    this.renderer.domElement.addEventListener('webglcontextrestored', this.restore)
    this.renderer.setAnimationLoop(this.render)
  }

  // Освобождаем привязки старого контекста до его восстановления. Данные сцены
  // остаются в памяти, Three.js заново загрузит их на GPU при отрисовке.
  private release = () => {
    disposeResources(this.scene)
  }

  private restore = () => {
    this.renderer.shadowMap.needsUpdate = true
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, lighting.pixelRatioLimit))
    this.renderer.setSize(width, height, false)
    this.cameras.resize(width / height)
  }

  private handleKey = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    switch (event.code) {
      case 'KeyR':
        this.cameras.reset()
        break
      case 'KeyH':
        this.debug = !this.debug
        this.frames = 0
        this.lastSample = performance.now()
        if (!this.debug) this.report('')
        break
      case 'KeyF':
        if (document.fullscreenElement) void document.exitFullscreen()
        else if (document.fullscreenEnabled) void this.container.requestFullscreen()
        break
      default:
        if (/^(Digit|Numpad)[1-5]$/.test(event.code)) {
          this.cameras.select(Number(event.code.at(-1)) - 1)
        }
    }
  }

  private render = (now: number) => {
    this.cameras.update()
    this.renderer.render(this.scene, this.cameras.camera)
    if (!this.debug) return
    this.frames++
    const dt = now - this.lastSample
    if (dt < 350) return

    const { calls, triangles } = this.renderer.info.render
    const { x, y, z } = this.cameras.camera.position
    this.report(
      [
        `${this.cameras.name}  ·  ${Math.round((this.frames * 1000) / dt)} FPS`,
        `Draw calls  ${calls}   △ ${triangles.toLocaleString('ru-RU')}`,
        `X ${x.toFixed(2)}   Y ${y.toFixed(2)}   Z ${z.toFixed(2)}`,
      ].join('\n'),
    )
    this.frames = 0
    this.lastSample = now
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.observer.disconnect()
    window.removeEventListener('keydown', this.handleKey)
    this.renderer.domElement.removeEventListener('webglcontextlost', this.release)
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.restore)
    this.cameras.dispose()
    this.release()
    this.scene.clear()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
