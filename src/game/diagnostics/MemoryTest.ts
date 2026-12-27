import type { Progress } from './Benchmark'

export const memoryTests = {
  lifecycle: 'Создание и удаление 22 игроков',
  changes: 'Смена формы, роли и внешности',
}
export type MemoryMode = keyof typeof memoryTests
export type MemorySample = {
  geometries: number
  textures: number
  materials: number
  programs: number | null
  heap: number | null
}

export const memoryLabels = {
  geometries: 'Геометрии',
  textures: 'Текстуры',
  materials: 'Материалы',
  programs: 'Программы',
  heap: 'Heap, МиБ',
}

export const memoryKeys = Object.keys(memoryLabels) as (keyof MemorySample)[]

export function sustainedGrowth(samples: MemorySample[]) {
  if (samples.length < 8) return []
  return memoryKeys
    .filter((key) => {
      const values = samples.slice(-5).map((s) => s[key])
      return values.every((value, i) => {
        const previous = values[i - 1]
        return value !== null && (i === 0 || (previous !== null && value > previous))
      })
    })
    .map((key) => memoryLabels[key])
}

type Phase = 'Подготовка' | 'Исходное состояние' | 'Отрисовка' | 'После удаления' | 'После замены'

export class MemoryTest {
  readonly samples: MemorySample[] = []
  private phase: Phase = 'Подготовка'
  private wait = 0
  private paused = false

  constructor(
    readonly mode: MemoryMode,
    private readonly generate: (count: number) => void,
    private readonly change: (step: number) => void,
    private readonly capture: () => MemorySample,
  ) {}

  get progress(): Progress {
    return {
      name: memoryTests[this.mode],
      phase: this.paused ? 'Пауза' : this.phase,
      total: 10,
      index: Math.max(0, this.samples.length - 1),
      fraction: this.phase === 'После удаления' ? 0.6 : 0,
    }
  }

  visibility(hidden: boolean) {
    this.paused = hidden
  }

  tick() {
    if (this.paused || --this.wait > 0) return false
    if (this.phase === 'Подготовка') {
      this.generate(this.mode === 'changes' ? 1 : 0)
      this.phase = 'Исходное состояние'
    } else if (this.phase === 'Отрисовка') {
      this.generate(0)
      this.phase = 'После удаления'
    } else {
      this.samples.push(this.capture())
      if (this.samples.length === 11) return true
      if (this.mode === 'lifecycle') {
        this.generate(22)
        this.phase = 'Отрисовка'
      } else {
        this.change(this.samples.length)
        this.phase = 'После замены'
      }
    }
    this.wait = 4
    return false
  }
}
