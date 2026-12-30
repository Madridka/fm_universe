import { Group } from 'three'

import { pitch } from '@/game/config/pitch.config'
import { generatePlayerAppearance, maxSeed } from '@/game/player/appearance'
import { FootballPlayer } from '@/game/player/FootballPlayer'
import { defaultKit, updateKit } from '@/game/player/kit/config'
import { goalkeeperPresets, kitPresets } from '@/game/player/kit/presets'
import { PlayerResources } from '@/game/player/PlayerResources'

import type { PlayerConfig } from '@/game/player/player.config'

export const playerCounts = [0, 1, 5, 11, 22, 25, 44] as const

// Только тестовые позиции. В начале списка — центральный нападающий,
// чтобы один игрок был виден на общем плане. Вторая команда развёрнута на π.
const formation = [
  [9, 0.05, 0],
  [11, 0.09, -0.29],
  [7, 0.09, 0.29],
  [8, 0.2, -0.19],
  [6, 0.24, 0],
  [10, 0.2, 0.19],
  [3, 0.32, -0.36],
  [4, 0.36, -0.13],
  [5, 0.36, 0.13],
  [2, 0.32, 0.36],
  [1, 0.5 - pitch.goalArea.depth / (2 * pitch.length), 0],
] as const

const fieldKits = [kitPresets[6], kitPresets[7]]
const keeperKits = [goalkeeperPresets[0], goalkeeperPresets[3]]
const officialKit = updateKit(defaultKit, {
  id: 'official',
  name: 'Бригада',
  colors: { primary: '#ffd71f', secondary: '#151622', accent: '#232333' },
  shorts: { color: 'secondary' },
  socks: { color: 'secondary' },
  shortsNumberColor: 'primary',
})

/** Проверяет расположение элемента. */
export const testPlacement = (index: number) => {
  if (index < 22) {
    const team = Math.floor(index / 11)
    const direction = team === 0 ? 1 : -1
    const [number, depth, lateral] = formation[index % 11]
    return {
      x: -direction * pitch.length * depth,
      z: direction * pitch.width * lateral,
      yaw: (direction * Math.PI) / 2,
      number: number + team * 11,
      goalkeeper: number === 1,
      design: number === 1 ? keeperKits[team] : fieldKits[team],
    }
  }
  if (index < 25) {
    const flank = index - 23
    return {
      x: (flank * pitch.length) / 4,
      z: flank ? flank * (pitch.width / 2 - 1) : -pitch.circleRadius,
      yaw: flank > 0 ? Math.PI : 0,
      number: index + 1,
      goalkeeper: false,
      design: officialKit,
    }
  }
  // Стресс-тест сохраняет первые 25 моделей и добавляет два ряда по 10 и 9.
  const team = index < 35 ? 0 : 1
  const direction = team === 0 ? 1 : -1
  return {
    x: -direction * pitch.length * 0.145,
    z: ((((index - 25) % 10) + 1) / (11 - team) - 0.5) * pitch.width,
    yaw: (direction * Math.PI) / 2,
    number: index + 1,
    goalkeeper: false,
    design: fieldKits[team],
  }
}

// Номер слота определяет независимый seed. Численность и порядок прошлых
// запусков не участвуют в выборе внешности, экипировки или координат.
/** Формирует тестового игрока. */
export const testPlayer = (index: number, seed: number) => {
  const { x, z, yaw, number, goalkeeper, design } = testPlacement(index)
  const playerSeed = (seed + Math.imul(index, 0x9e3779b9)) >>> 0
  const appearance = generatePlayerAppearance(playerSeed, {
    accessories: {
      captain: index === 4 || index === 15,
      gloveDesign: index === 10 ? 'classic' : 'modern',
      fieldGloves: index % 11 === 8,
      tapeLeft: index % 4 === 0,
      tapeRight: index % 5 === 2,
      thermal: index % 3 === 1,
      sockHeight: index % 5 === 0 ? 'low' : index % 5 === 1 ? 'high' : 'standard',
    },
  })
  const config: PlayerConfig = {
    appearance,
    kit: {
      goalkeeper,
      design,
      shirtName: design === officialKit ? 'CREW' : 'UNIVERSE',
      shirtNumber: number,
    },
  }
  return { config, x, z, yaw, playerSeed }
}

export class TestSquad {
  readonly root = new Group()
  generation: { singleMs: number | null; groupMs: number | null } = {
    singleMs: null,
    groupMs: null,
  }
  private readonly players: FootballPlayer[] = []
  private resources?: PlayerResources
  private seed = 0

  get count() {
    return this.players.length
  }

  get activePlayers() {
    return this.players.values()
  }

  get first(): FootballPlayer | undefined {
    return this.players[0]
  }

  /** Создаёт нагрузочный состав указанного размера с воспроизводимым seed. */
  generate(count: number, seed: number, single?: PlayerConfig) {
    if (!playerCounts.some(n => n === count)) throw new Error('Недопустимое число игроков.')
    if (!Number.isInteger(seed) || seed < 0 || seed > maxSeed) throw new Error('Недопустимый seed.')
    this.clear()
    if (!count) return
    this.seed = seed
    // Все атласы создаются синхронно из встроенных образцов. Загрузка
    // текстур на GPU попадёт в первый рендер до прогрева сценария.
    const start = performance.now()
    this.resources = new PlayerResources()
    let singleMs = 0
    try {
      for (let i = 0; i < count; i++) {
        const { config, x, z, yaw, playerSeed } =
          count === 1 && single
            ? { config: single, x: 0, z: 0, yaw: 0, playerSeed: seed }
            : testPlayer(i, seed)
        const player = new FootballPlayer(config, this.resources, playerSeed)
        this.players.push(player)
        player.position.set(x, 0, z)
        player.group.rotation.y = yaw
        player.updateReference(i * 1.37)
        this.root.add(player.group)
        if (i === 0) singleMs = performance.now() - start
      }
      this.generation = { singleMs, groupMs: performance.now() - start }
    } catch (error) {
      this.clear()
      throw error
    }
  }

  /** Обновляет состояние текущего кадра. */
  update(delta: number) {
    if (!this.root.visible) return
    for (const player of this.players) player.updateReference(delta)
  }

  /** Согласует новую внешность с экипировкой. */
  changeAppearanceAndKit(cycle: number) {
    const goalkeeper = cycle % 2 === 1
    const presets = goalkeeper ? goalkeeperPresets : kitPresets
    const preset = presets[Math.floor(cycle / 2) % presets.length]
    const design = updateKit(preset, {
      branding: preset.branding.map(item =>
        item.type === 'crest'
          ? { ...item, assetId: goalkeeper ? 'demo:circuit' : 'demo:rush' }
          : item,
      ),
    })
    for (const [i, player] of this.players.entries()) {
      const appearance = generatePlayerAppearance((this.seed + 1 + i + cycle * 44) >>> 0, {
        accessories: {
          captain: !goalkeeper,
          tapeRight: !goalkeeper,
          wristbandLeft: goalkeeper ? 'none' : 'colored',
        },
      })
      player.apply({
        appearance,
        kit: { design, goalkeeper, shirtName: 'UNIVERSE', shirtNumber: ((cycle + i) % 99) + 1 },
      })
    }
  }

  /** Освобождает графический контекст. */
  releaseContext() {
    for (const player of this.players) player.releaseContext()
  }

  /** Очищает накопленные данные. */
  clear() {
    for (const player of this.players) player.dispose()
    this.players.length = 0
    this.resources?.dispose()
    this.resources = undefined
    this.generation = { singleMs: null, groupMs: null }
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.clear()
    this.root.removeFromParent()
  }
}
