import { Mesh, MeshBasicMaterial, Raycaster, RingGeometry, Vector2, Vector3 } from 'three'
import type { Camera, Scene } from 'three'
import {
  createDemoTeam,
  generatePlayerAppearance,
  isGoalkeeper,
  randomSeed,
  type PlayerData,
} from './appearance'
import { FootballPlayer } from './FootballPlayer'
import type { FootballKitConfig } from './kit/config'
import { goalkeeperPresets } from './kit/presets'
import { retainAssets } from './kit/assets'
import { playerConfig, playerStart } from './player.config'
import { PlayerResources } from './PlayerResources'

const spacing = 1.55
const center = new Vector3(playerStart.x, 0, playerStart.z)
const across = new Vector3(Math.cos(playerStart.yaw), 0, -Math.sin(playerStart.yaw))

function configuration(data: PlayerData, design: FootballKitConfig) {
  return {
    appearance: data.appearance,
    kit: {
      design,
      goalkeeper: isGoalkeeper(data),
      shirtName: data.shirtName.trim() || data.surname,
      shirtNumber: data.number,
    },
  }
}

function randomize(player: PlayerData): PlayerData {
  const seed = randomSeed()
  return { ...player, seed, appearance: generatePlayerAppearance(seed) }
}

export interface PlayerDraft {
  players: PlayerData[]
  selected: number
  fieldKit: FootballKitConfig
  keeperKit: FootballKitConfig
}

export class PlayerGroup {
  players: PlayerData[]
  private fieldKit: FootballKitConfig
  private keeperKit: FootballKitConfig
  selected: number
  team = false
  generation: { singleMs: number | null; groupMs: number | null } = {
    singleMs: null,
    groupMs: null,
  }
  private visible = true
  private readonly resources = new PlayerResources()
  private readonly models = new Map<
    number,
    {
      data: PlayerData
      player: FootballPlayer
      kit: FootballKitConfig
    }
  >()
  private readonly active = new Map<number, FootballPlayer>()
  private readonly marker = new Mesh(
    new RingGeometry(0.39, 0.428, 48),
    new MeshBasicMaterial({ color: 0x36ffdf, toneMapped: false, transparent: true, opacity: 0.92 }),
  )

  constructor(
    private readonly scene: Scene,
    private readonly session?: { draft?: PlayerDraft },
  ) {
    const draft = session?.draft
    this.players = draft?.players ?? createDemoTeam()
    this.selected =
      draft?.selected ?? this.players.findIndex((p) => p.number === playerConfig.kit.shirtNumber)
    this.fieldKit = draft?.fieldKit ?? playerConfig.kit.design
    this.keeperKit = draft?.keeperKit ?? goalkeeperPresets[0]
    this.marker.rotation.x = -Math.PI / 2
    this.marker.position.y = 0.01
    this.synchronize()
  }

  get current() {
    return this.active.get(this.selected)
  }

  get selectedConfig() {
    return configuration(this.players[this.selected], this.kit)
  }

  get count() {
    return this.active.size
  }

  get activePlayers() {
    return this.active.values()
  }

  get first() {
    return this.current
  }

  get goalkeeper() {
    return isGoalkeeper(this.players[this.selected])
  }

  private designFor(player: PlayerData) {
    return isGoalkeeper(player) ? this.keeperKit : this.fieldKit
  }

  get kit() {
    return this.designFor(this.players[this.selected])
  }

  get otherKit() {
    return this.goalkeeper ? this.fieldKit : this.keeperKit
  }

  get target() {
    return {
      position: this.current?.position.clone() ?? this.position(this.selected),
      height: this.players[this.selected].appearance.height,
      yaw: this.current?.yaw ?? playerStart.yaw,
    }
  }

  get bounds() {
    return {
      position: center,
      yaw: playerStart.yaw,
      width: (this.players.length - 1) * spacing + 1.65,
      height: Math.max(...this.players.map((player) => player.appearance.height)) + 0.12,
    }
  }

  private position(index: number) {
    const offset = this.team ? (index - (this.players.length - 1) / 2) * spacing : 0
    return center.clone().addScaledVector(across, offset)
  }

  private updateModel(index: number, data: PlayerData) {
    const entry = this.models.get(index)
    if (!entry) return false
    const kit = this.designFor(data)
    const sameKit = entry.kit === kit
    if (entry.data === data && sameKit) return false
    const previous = entry.data
    entry.data = data
    entry.kit = kit
    if (
      sameKit &&
      previous.seed === data.seed &&
      previous.appearance === data.appearance &&
      isGoalkeeper(previous) === isGoalkeeper(data) &&
      previous.shirtName === data.shirtName &&
      previous.surname === data.surname &&
      previous.number === data.number
    )
      return false
    return entry.player.apply(configuration(data, kit), data.seed)
  }

  // Данные всей команды существуют сразу. Модели создаются только при показе,
  // скрытые игроки не участвуют даже в обходе графа сцены и пересчёте матриц.
  private synchronize() {
    let shadowChanged = false
    for (const [index, player] of this.active) {
      if (this.visible && (this.team || index === this.selected)) continue
      player.detach()
      this.active.delete(index)
      shadowChanged = true
    }
    this.marker.removeFromParent()
    if (!this.visible) return shadowChanged
    // Время последней сборки новых моделей, без повторного показа из кеша.
    let singleMs: number | null = null
    let groupMs = 0
    for (const [index, data] of this.players.entries()) {
      if (!this.team && this.selected !== index) continue
      let entry = this.models.get(index)
      if (!entry) {
        const started = performance.now()
        const kit = this.designFor(data)
        entry = {
          data,
          kit,
          player: new FootballPlayer(configuration(data, kit), this.resources, data.seed),
        }
        entry.player.group.rotation.y = playerStart.yaw
        entry.player.update(0)
        this.models.set(index, entry)
        const elapsed = performance.now() - started
        singleMs ??= elapsed
        groupMs += elapsed
      }
      const { player } = entry
      if (this.updateModel(index, data)) shadowChanged = true
      if (!this.active.has(index)) {
        this.active.set(index, player)
        player.attach(this.scene)
        shadowChanged = true
      }
      if (!player.preview.demo.distance) player.position.copy(this.position(index))
    }
    if (singleMs !== null) this.generation = { singleMs, groupMs }
    if (this.team) this.current?.group.add(this.marker)
    return shadowChanged
  }

  showTeam(team: boolean) {
    if (team && !this.team) {
      for (const { player } of this.models.values()) {
        player.preview.demo.clear()
        player.preview.straight = false
      }
    }
    this.team = team
    this.synchronize()
  }

  turnAround() {
    const player = this.current
    if (!player) return
    player.preview.demo.turn()
    player.group.rotation.y =
      player.yaw === playerStart.yaw ? playerStart.yaw + Math.PI : playerStart.yaw
  }

  showPlayers(visible: boolean) {
    this.visible = visible
    this.synchronize()
  }

  select(index: number) {
    if (!this.players[index] || this.selected === index) return false
    this.selected = index
    if (this.team) {
      this.current?.group.add(this.marker)
      return false
    }
    return this.synchronize()
  }

  pick(x: number, y: number, camera: Camera) {
    if (!this.team || !this.visible) return
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(x, y), camera)
    for (const [index, player] of this.active) {
      if (ray.intersectObject(player.model.mesh, true).length) return index
    }
  }

  private replace(players: PlayerData[]) {
    this.players = players
    let shadowChanged = false
    for (const index of this.active.keys()) {
      if (this.updateModel(index, players[index])) shadowChanged = true
    }
    return shadowChanged
  }

  change(player: PlayerData) {
    const previous = this.players[this.selected]
    const players = this.players.map((item, index) => {
      if (index === this.selected) return player
      if (item.number === player.number) return { ...item, number: previous.number }
      return item
    })
    return this.replace(players)
  }

  changeKit(kit: FootballKitConfig, goalkeeper = this.goalkeeper) {
    if (goalkeeper) this.keeperKit = kit
    else this.fieldKit = kit
    retainAssets(this.session ?? this, this.fieldKit, this.keeperKit)
    // При загрузке формы другой роли применяем её сразу без промежуточного кадра.
    if (this.goalkeeper !== goalkeeper) {
      return this.change({
        ...this.players[this.selected],
        role: goalkeeper ? 'goalkeeper' : 'outfield',
      })
    }
    // У скрытых игроков новый комплект применится при следующем показе.
    return this.replace(this.players)
  }

  generate(all: boolean) {
    if (!all) return this.change(randomize(this.players[this.selected]))
    return this.replace(this.players.map(randomize))
  }

  update(delta: number) {
    let moving = false
    for (const player of this.active.values()) if (player.update(delta)) moving = true
    return moving
  }

  get diagnostics() {
    let meshes = 0
    let skeletons = 0
    for (const player of this.active.values()) {
      meshes += player.model.stats.meshes
      if (player.model.mesh.skeleton) skeletons++
    }
    return [
      `Игроки ${this.active.size}   Скелеты ${skeletons}   Меши ${meshes}`,
      this.current?.diagnostics,
    ]
      .filter(Boolean)
      .join('\n')
  }

  releaseContext() {
    // Потерян весь GPU-контекст, включая ранее показанные, сейчас скрытые модели.
    // Владельцы ресурсов и состояние анимации остаются неизменными.
    for (const { player } of this.models.values()) player.releaseContext()
    return Array.from(this.models.values(), ({ player }) => player.group)
  }

  dispose() {
    this.marker.removeFromParent()
    this.marker.material.dispose()
    this.marker.geometry.dispose()
    for (const { player } of this.models.values()) player.dispose()
    this.active.clear()
    this.models.clear()
    this.resources.dispose()
    // В черновике нет моделей, материалов и ссылок на объекты сцены.
    // Загруженными нашивками продолжает владеть сессия приложения.
    if (this.session) {
      const { players, selected, fieldKit, keeperKit } = this
      this.session.draft = { players, selected, fieldKit, keeperKit }
    } else retainAssets(this)
  }
}
