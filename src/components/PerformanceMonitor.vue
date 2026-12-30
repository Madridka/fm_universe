<script setup lang="ts">
/** Показывает показатели кадра и графики производительности сцены. */

import { computed, ref, watchPostEffect } from 'vue'
import { useI18n } from 'vue-i18n'

import { historyMs } from '@/game/diagnostics/Monitor'

import type { HistoryPoint, MonitorSnapshot } from '@/game/diagnostics/Monitor'
import type { Inventory } from '@/game/diagnostics/SceneDiagnostics'

const { t, locale } = useI18n()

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
const numbers = new Intl.NumberFormat(locale.value)
/** Форматирует показатель для отображения. */
const value = (n: number | null | undefined, digits = 1) => (n == null ? 'N/A' : n.toFixed(digits))
/** Форматирует время в миллисекундах. */
const ms = (n?: number | null) => (n == null ? 'N/A' : n.toFixed(2) + t('laboratory.ms'))
/** Представляет память в мебибайтах. */
const bytes = (n?: number | null) => (n == null ? 'N/A' : value(n / 1048576) + t('laboratory.mib'))
/** Форматирует логическое состояние. */
const flag = (b: boolean | null) =>
  b === null ? 'N/A' : b ? t('laboratory.yes') : t('laboratory.no')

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
      title: t('laboratory.framesUpTo600'),
      rows: {
        [t('laboratory.sceneUptime')]: value(uptimeMs / 1000) + t('laboratory.s'),
        [t('laboratory.measuredSinceTheLastReset')]: recorded,
        [t('laboratory.framesInWindow')]: stats?.frames,
        [t('laboratory.fpsMinMax')]: value(stats?.minFps) + ' / ' + value(stats?.maxFps),
        '1% Low FPS': value(stats?.lowFps),
        [t('laboratory.averageTime')]: ms(stats?.frameMs),
        'P95 / P99': ms(stats?.p95Ms) + ' / ' + ms(stats?.p99Ms),
        [t('laboratory.longestFrame')]: ms(stats?.maxMs),
        [t('laboratory.overTwiceTheMedian')]: stats?.longFrames,
        [t('laboratory.over1667Ms')]: stats?.over16,
        [t('laboratory.over3333Ms')]: stats?.over33,
        [t('laboratory.over50Ms')]: stats?.over50,
      },
    },
    {
      title: t('laboratory.cpuAndGpu'),
      rows: {
        [t('laboratory.cpuUpdate')]: ms(costs.updateMs),
        [t('laboratory.sceneLogic')]: ms(costs.logicMs),
        [t('football.players')]: ms(costs.playersMs),
        [t('settings.crowd')]: t('laboratory.nAStatic'),
        [t('laboratory.advertisingBoards')]: t('laboratory.nAStatic'),
        [t('laboratory.cpuCommandSubmission')]: ms(costs.renderMs),
        [t('laboratory.gpuLastSample')]: ms(gpuMs),
        [t('laboratory.singlePlayerCreation')]: ms(props.singleMs),
        [t('laboratory.groupCreation')]: ms(props.generationMs),
      },
    },
    {
      title: t('laboratory.threeJsPerFrame'),
      rows: {
        [t('laboratory.drawCalls')]: counters.calls,
        [t('laboratory.triangles')]: counters.triangles,
        [t('laboratory.lines')]: counters.lines,
        [t('laboratory.points')]: counters.points,
      },
    },
    {
      title: t('laboratory.sceneObjects'),
      rows: {
        [t('laboratory.total')]: scene?.objects,
        [t('laboratory.logicallyVisible')]: scene?.visible,
        Mesh: scene?.meshes,
        SkinnedMesh: scene?.skinnedMeshes,
        InstancedMesh: scene?.instancedMeshes,
        [t('laboratory.instancedmeshInstances')]: scene?.instances,
        [t('laboratory.lights')]: scene?.lights,
        [t('laboratory.activeSkeletons')]: scene?.skeletons,
        castShadow: scene?.castShadow,
        receiveShadow: scene?.receiveShadow,
      },
    },
    {
      title: t('laboratory.memoryAndResources'),
      rows: {
        [t('laboratory.geometriesInRendererInfo')]: counters.geometries,
        [t('laboratory.texturesInRendererInfo')]: counters.textures,
        [t('laboratory.shaderPrograms')]: counters.programs,
        [t('laboratory.sceneMaterials')]: scene?.materials,
        [t('laboratory.sceneGeometries')]: scene?.geometries,
        [t('laboratory.sceneTextures')]: scene?.textures,
        [t('laboratory.sceneBuffersEstimate')]: bytes(scene?.geometryBytes),
        [t('laboratory.sceneTexturesEstimate')]: bytes(scene?.textureBytes),
        [t('laboratory.jsHeapUsed')]: bytes(heap?.used),
        [t('laboratory.jsHeapAllocated')]: bytes(heap?.total),
        [t('laboratory.jsHeapLimit')]: bytes(heap?.limit),
      },
    },
    {
      title: t('laboratory.environmentAndQuality'),
      rows: {
        [t('laboratory.browser')]: env.browser,
        [t('laboratory.system')]: env.os,
        [t('laboratory.logicalProcessors')]: env.processors,
        WebGL: env.webgl,
        [t('laboratory.gpuVendor')]: env.gpuVendor,
        [t('laboratory.gpuRenderer')]: env.gpuRenderer,
        [t('laboratory.window')]: env.window,
        [t('laboratory.canvasInCss')]: env.canvas,
        [t('laboratory.canvasInPixels')]: env.canvasPixels,
        'DPR / pixel ratio': value(env.dpr, 2) + ' / ' + value(env.pixelRatio, 3),
        [t('laboratory.drawingBuffer')]: env.resolution,
        [t('controls.zoom')]: env.scale * 100 + '%',
        [t('settings.antialiasing')]: flag(env.antialias),
        [t('settings.shadows')]: flag(env.shadows),
        [t('laboratory.shadowMap')]: env.shadowType,
        [t('laboratory.mapSize')]: env.shadowResolution,
        [t('laboratory.toneMapping')]: env.toneMapping,
        [t('laboratory.exposure')]: env.exposure,
        [t('laboratory.colourSpace')]: env.outputColorSpace,
      },
    },
  ]
})

type Series = { key: Exclude<keyof HistoryPoint, 'time'>; label: string; color: string }
const series: Series[] = [
  { key: 'fps', label: 'FPS', color: '#54edd7' },
  { key: 'frameMs', label: t('laboratory.frameMs'), color: '#ffcf80' },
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
    /** Вычисляет высоту точки профиля. */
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
      <span>{{ camera }} · {{ players }} {{ t('laboratory.players') }}</span>
      <span>{{ snapshot.environment.resolution }} · {{ snapshot.environment.scale * 100 }}%</span>
    </div>
    <div class="rates tw:mx-0 tw:my-2 tw:rounded-md tw:p-2 tw:text-center">
      <span
        >FPS <strong class="tw:block">{{ value(snapshot.currentFps) }}</strong></span
      >
      <span
        >{{ t('laboratory.avgFps') }}
        <strong class="tw:block">{{ value(snapshot.stats?.fps) }}</strong></span
      >
      <span
        >{{ t('laboratory.frameMs') }}
        <strong class="tw:block">{{ value(snapshot.currentMs) }}</strong></span
      >
    </div>
    <div class="caption">
      <span>Draw calls {{ numbers.format(snapshot.counters.calls) }}</span>
      <span>△ {{ numbers.format(snapshot.counters.triangles) }}</span>
    </div>
    <template v-if="!compact">
      <label
        class="graph-switch tw:flex tw:cursor-pointer tw:items-center tw:gap-1.5 tw:px-0 tw:py-3"
      >
        <input v-model="showGraphs" type="checkbox" />
        {{ t('laboratory.charts') }} {{ historyMs / 1000 }} {{ t('laboratory.sAlt') }}
      </label>
      <template v-if="showGraphs">
        <canvas ref="chart" role="img" :aria-label="t('laboratory.fpsFrameTimeDrawCallsAnd')" />
        <p>{{ t('laboratory.frameTimeLinesFromBottomTo') }}</p>
      </template>
      <details v-for="section in sections" :key="section.title">
        <summary class="tw:cursor-pointer tw:px-0 tw:py-2 tw:font-semibold">
          {{ section.title }}
        </summary>
        <dl>
          <div v-for="(reading, key) in section.rows" :key="key">
            <dt>{{ key }}</dt>
            <dd class="tw:m-0">
              {{ typeof reading === 'number' ? numbers.format(reading) : (reading ?? 'N/A') }}
            </dd>
          </div>
        </dl>
      </details>
      <details v-if="position || diagnostics">
        <summary class="tw:cursor-pointer tw:px-0 tw:py-2 tw:font-semibold">
          {{ t('laboratory.cameraAndModel') }}
        </summary>
        <pre
          >{{ position }}
{{ diagnostics }}</pre>
      </details>
    </template>
  </div>
  <p v-else>{{ t('laboratory.collectingStatistics') }}</p>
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
  background: #060c1f99;
}
.rates span {
  flex: 1;
  font-size: 11px;
  color: #b7c8e0;
}
strong {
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
  max-width: 62%;
  overflow-wrap: anywhere;
  color: #f2f7ff;
}
</style>
