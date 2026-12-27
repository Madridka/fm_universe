<script setup lang="ts">
import { computed, ref, watchPostEffect } from 'vue'
import { historyMs, type HistoryPoint, type MonitorSnapshot } from '../game/diagnostics/Monitor'
import type { Inventory } from '../game/diagnostics/SceneDiagnostics'

const props = defineProps<{
  snapshot: MonitorSnapshot | null
  compact: boolean
  inventory: Inventory | null
  players: number
  camera: string
  position?: string
  diagnostics?: string
  generationMs?: number | null
  singleMs?: number | null
}>()
const showGraphs = ref(true)
const chart = ref<HTMLCanvasElement>()
const numbers = new Intl.NumberFormat('ru-RU')
const value = (n: number | null | undefined, digits = 1) => (n == null ? 'N/A' : n.toFixed(digits))
const ms = (n?: number | null) => (n == null ? 'N/A' : n.toFixed(2) + ' мс')
const bytes = (n?: number | null) => (n == null ? 'N/A' : value(n / 1048576) + ' МиБ')
const flag = (b: boolean | null) => (b === null ? 'N/A' : b ? 'да' : 'нет')

type Section = { title: string; rows: Record<string, string | number | null | undefined> }
const sections = computed<Section[]>(() => {
  if (!props.snapshot || props.compact) return []
  const {
    stats,
    costs,
    counters,
    environment: env,
    heap,
    recorded,
    uptimeMs,
    gpuMs,
  } = props.snapshot
  const scene = props.inventory
  return [
    {
      title: 'Кадры · окно до 600',
      rows: {
        'Время работы сцены': value(uptimeMs / 1000) + ' с',
        'Измерено с последнего сброса': recorded,
        'Кадров в окне': stats?.frames,
        'FPS мин. / макс.': value(stats?.minFps) + ' / ' + value(stats?.maxFps),
        '1% Low FPS': value(stats?.lowFps),
        'Среднее время': ms(stats?.frameMs),
        'P95 / P99': ms(stats?.p95Ms) + ' / ' + ms(stats?.p99Ms),
        'Самый долгий кадр': ms(stats?.maxMs),
        'Длиннее двух медиан': stats?.longFrames,
        'Свыше 16,67 мс': stats?.over16,
        'Свыше 33,33 мс': stats?.over33,
        'Свыше 50 мс': stats?.over50,
      },
    },
    {
      title: 'CPU и GPU',
      rows: {
        'CPU · обновление': ms(costs.updateMs),
        'Логика сцены': ms(costs.logicMs),
        Футболисты: ms(costs.playersMs),
        Зрители: 'N/A · статичны',
        'Рекламные панели': 'N/A · статичны',
        'CPU · отправка команд': ms(costs.renderMs),
        'GPU · последний замер': ms(gpuMs),
        'Создание одного игрока': ms(props.singleMs),
        'Создание группы': ms(props.generationMs),
      },
    },
    {
      title: 'Three.js · за кадр',
      rows: {
        'Вызовы отрисовки': counters.calls,
        Треугольники: counters.triangles,
        Линии: counters.lines,
        Точки: counters.points,
      },
    },
    {
      title: 'Объекты сцены',
      rows: {
        Всего: scene?.objects,
        'Логически видимы': scene?.visible,
        Mesh: scene?.meshes,
        SkinnedMesh: scene?.skinnedMeshes,
        InstancedMesh: scene?.instancedMeshes,
        'Экземпляры InstancedMesh': scene?.instances,
        'Источники света': scene?.lights,
        'Активные скелеты': scene?.skeletons,
        castShadow: scene?.castShadow,
        receiveShadow: scene?.receiveShadow,
      },
    },
    {
      title: 'Память и ресурсы',
      rows: {
        'Геометрии в renderer.info': counters.geometries,
        'Текстуры в renderer.info': counters.textures,
        'Шейдерные программы': counters.programs,
        'Материалы сцены': scene?.materials,
        'Геометрии сцены': scene?.geometries,
        'Текстуры сцены': scene?.textures,
        'Буферы сцены · оценка': bytes(scene?.geometryBytes),
        'Текстуры сцены · оценка': bytes(scene?.textureBytes),
        'JS Heap · занято': bytes(heap?.used),
        'JS Heap · выделено': bytes(heap?.total),
        'JS Heap · лимит': bytes(heap?.limit),
      },
    },
    {
      title: 'Окружение и качество',
      rows: {
        Браузер: env.browser,
        Система: env.os,
        'Логические процессоры': env.processors,
        WebGL: env.webgl,
        'GPU · производитель': env.gpuVendor,
        'GPU · рендерер': env.gpuRenderer,
        Окно: env.window,
        'Canvas в CSS': env.canvas,
        'Canvas в пикселях': env.canvasPixels,
        'DPR / pixel ratio': value(env.dpr, 2) + ' / ' + value(env.pixelRatio, 3),
        'Буфер отрисовки': env.resolution,
        Масштаб: env.scale * 100 + '%',
        Сглаживание: flag(env.antialias),
        Тени: flag(env.shadows),
        'Карта теней': env.shadowType,
        'Размер карты': env.shadowResolution,
        'Тональная компрессия': env.toneMapping,
        Экспозиция: env.exposure,
        'Цветовое пространство': env.outputColorSpace,
      },
    },
  ]
})

type Series = { key: Exclude<keyof HistoryPoint, 'time'>; label: string; color: string }
const series: Series[] = [
  { key: 'fps', label: 'FPS', color: '#54edd7' },
  { key: 'frameMs', label: 'Кадр, мс', color: '#ffcf80' },
  { key: 'calls', label: 'Draw calls', color: '#82bbff' },
  { key: 'heapUsed', label: 'JS Heap', color: '#d3a6ff' },
]
// Новый снимок приходит с частотой интерфейса. Собственного цикла у графика нет.
watchPostEffect(() => {
  const canvas = chart.value
  const snapshot = props.snapshot
  if (!snapshot || !canvas || !canvas.clientWidth) return
  const { history, time } = snapshot
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const width = canvas.clientWidth
  const height = snapshot.heap ? 240 : 180
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.font = '12px system-ui, sans-serif'
  series.forEach(({ key, label, color }, index) => {
    if (key === 'heapUsed' && !snapshot.heap) return
    const top = index * 60
    const bottom = top + 55
    let max = key === 'frameMs' ? 56 : 1
    for (const point of history) max = Math.max(max, point[key] ?? 0)
    const y = (v: number) => bottom - (v / max) * 35
    ctx.fillStyle = '#ffffff08'
    ctx.fillRect(0, top + 19, width, 36)
    ctx.fillStyle = color
    ctx.textAlign = 'left'
    ctx.fillText(label, 0, top + 13)
    ctx.textAlign = 'right'
    const current = history.at(-1)?.[key]
    ctx.fillText(
      key === 'heapUsed' ? bytes(current) : value(current, key === 'calls' ? 0 : 1),
      width,
      top + 13,
    )
    if (key === 'frameMs') {
      ctx.fillStyle = '#c9d8f770'
      for (const mark of [16.67, 33.33, 50]) ctx.fillRect(0, y(mark), width, 1)
    }
    ctx.strokeStyle = color
    ctx.lineWidth = 1.4
    ctx.beginPath()
    for (const point of history) {
      const sample = point[key]
      if (sample !== null) ctx.lineTo(width * (1 - (time - point.time) / historyMs), y(sample))
    }
    ctx.stroke()
  })
})
</script>

<template>
  <div v-if="snapshot" class="monitor">
    <div class="caption">
      <span>{{ camera }} · {{ players }} игр.</span>
      <span>{{ snapshot.environment.resolution }} · {{ snapshot.environment.scale * 100 }}%</span>
    </div>
    <div class="rates">
      <span
        >FPS <strong>{{ value(snapshot.currentFps) }}</strong></span
      >
      <span
        >Ср. FPS <strong>{{ value(snapshot.stats?.fps) }}</strong></span
      >
      <span
        >Кадр, мс <strong>{{ value(snapshot.currentMs) }}</strong></span
      >
    </div>
    <div class="caption">
      <span>Draw calls {{ numbers.format(snapshot.counters.calls) }}</span>
      <span>△ {{ numbers.format(snapshot.counters.triangles) }}</span>
    </div>
    <template v-if="!compact">
      <label class="graph-switch">
        <input v-model="showGraphs" type="checkbox" />
        Графики · {{ historyMs / 1000 }} с
      </label>
      <template v-if="showGraphs">
        <canvas
          ref="chart"
          role="img"
          aria-label="История FPS, времени кадра, вызовов отрисовки и памяти JS"
        />
        <p>Линии времени кадра снизу вверх — 16,67 / 33,33 / 50 мс</p>
      </template>
      <details v-for="section in sections" :key="section.title">
        <summary>{{ section.title }}</summary>
        <dl>
          <div v-for="(reading, key) in section.rows" :key="key">
            <dt>{{ key }}</dt>
            <dd>
              {{ typeof reading === 'number' ? numbers.format(reading) : (reading ?? 'N/A') }}
            </dd>
          </div>
        </dl>
      </details>
      <details v-if="position || diagnostics">
        <summary>Камера и модель</summary>
        <pre
          >{{ position }}
{{ diagnostics }}</pre>
      </details>
    </template>
  </div>
  <p v-else>Сбор статистики…</p>
</template>

<style scoped>
.monitor {
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
}
.caption,
.rates,
dl div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.rates {
  margin: 8px 0;
  text-align: center;
  background: #060c1f99;
  padding: 8px;
  border-radius: 6px;
}
.rates span {
  flex: 1;
  font-size: 11px;
  color: #b7c8e0;
}
strong {
  display: block;
  color: #ebf5ff;
  font-size: 18px;
  line-height: 1.2;
}
.rates span:first-child strong,
summary:hover {
  color: #54edd7;
}
.caption,
p,
pre,
dl {
  font-size: 12px;
}
.caption span:last-child,
dd {
  text-align: right;
}
.graph-switch {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 12px 0;
}
input {
  accent-color: #54edd7;
  margin: 0;
}
canvas {
  display: block;
  width: 100%;
}
details {
  border-top: 1px solid #c5e0ff22;
}
summary {
  padding: 8px 0;
  cursor: pointer;
  font-weight: 600;
}
p,
pre,
dl {
  margin: 0 0 8px;
  color: #b7c8e0;
}
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
dl div {
  padding: 3px 0;
}
dd {
  margin: 0;
  max-width: 62%;
  overflow-wrap: anywhere;
  color: #f2f7ff;
}
</style>
