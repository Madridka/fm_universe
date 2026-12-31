<script setup lang="ts">
/** Рисует метрическое поле и воспроизводит готовые кадры независимо от расчёта. */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { bound, move, predict } from '@/football/simulation/geometry'
import { CONFIG } from '@/football/simulation/model'

import type { Report } from '@/football/simulation/engine'
import type { Episode, Point } from '@/football/simulation/model'
import type { Perception } from '@/football/simulation/perception'

const props = defineProps<{
  source: Episode
  report?: Report
  observer: number
  vision: Perception
  names: Record<number, string>
  highlight?: string
  layers: string[]
  eyes: boolean
  zoom: number
  speed: number
  aiming: boolean
  aim?: Point
}>()
const emit = defineEmits<{ drag: [id: number, point: Point]; select: [id: number]; aim: [point: Point]; done: [] }>()
const { t } = useI18n()
const svg = ref<SVGSVGElement>()
const dragging = ref<number>()
const index = ref(0)
const playing = ref(false)
const fps = ref(0)
let request = 0
const field = computed(() => props.source.field)
const length = computed(() => field.value.length)
const width = computed(() => field.value.width)
const frames = computed(() => props.report?.frames ?? [])
const current = computed(() => frames.value[index.value])
const ball = computed(() => current.value?.ball ?? props.source.ball)
const actor = computed(() => props.source.players.find(p => p.id === props.observer) ?? props.source.players[0])
const players = computed(() => props.source.players.flatMap(p => {
  const known = props.vision.contacts.find(q => q.id === p.id)
  if (props.eyes && p.id !== props.observer && !known) return []
  const pose = current.value?.players.find(q => q.id === p.id)
  return [{ ...p, ...pose, ...(props.eyes && known ? known : {}), ghost: props.eyes && known?.source === 'memory' }]
}))
const selected = computed(() => props.report?.decision.options.find(o => o.id === props.highlight) ?? props.report?.decision.chosen)
const trail = computed(() => frames.value.map(f => f.ball.x + ',' + f.ball.y).join(' '))
/** Сопоставляет имя слоя с локальным переключателем. */
const has = (key: string) => props.layers.includes(key)
/** Строит в SVG круговой сектор с учётом углов больше полукруга. */
const sector = (half: number, radius = 65) => {
  const p = players.value.find(q => q.id === props.observer) ?? actor.value
  const gaze = players.value.find(q => q.id === p.id)?.gaze ?? p.gaze
  const a = move(p, gaze - half, radius)
  const b = move(p, gaze + half, radius)
  return `M${p.x} ${p.y}L${a.x} ${a.y}A${radius} ${radius} 0 ${Number(half > 90)} 1 ${b.x} ${b.y}Z`
}
/** Переводит указатель в метры через обратную матрицу SVG с учётом масштаба. */
const locate = (event: PointerEvent) => {
  const matrix = svg.value?.getScreenCTM()
  if (!matrix) return
  const point = bound(new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()), field.value)
  if (props.aiming) emit('aim', point)
  else if (dragging.value !== undefined) emit('drag', dragging.value, point)
}
/** Захватывает указатель до отпускания даже за границами поля. */
const begin = (event: PointerEvent, id: number) => {
  if (props.aiming) return locate(event)
  if (id) emit('select', id)
  if (props.report || props.eyes) return
  dragging.value = id
  svg.value?.setPointerCapture(event.pointerId)
}
/** Останавливает только просмотр, сохраняя исход действия. */
const pause = () => {
  cancelAnimationFrame(request)
  playing.value = false
}
/** Читает шкалу готовых кадров по прошедшему времени браузера. */
const play = (restart = false) => {
  pause()
  if (!frames.value.length) return
  if (restart || index.value >= frames.value.length - 1) index.value = 0
  let cursor = index.value
  let last = performance.now()
  let stamp = last
  let count = 0
  playing.value = true
  /** Обновляет только локальный курсор и счётчик кадров. */
  const tick = (now: number) => {
    cursor += (now - last) * props.speed / (1000 * CONFIG.step)
    last = now
    count++
    if (now - stamp >= 500) {
      fps.value = Math.round(count * 1000 / (now - stamp))
      stamp = now
      count = 0
    }
    index.value = Math.min(Math.floor(cursor), frames.value.length - 1)
    if (index.value >= frames.value.length - 1) {
      pause()
      emit('done')
    } else request = requestAnimationFrame(tick)
  }
  request = requestAnimationFrame(tick)
}
/** Переключает паузу просмотра. */
const toggle = () => playing.value ? pause() : play()
/** Сдвигает просмотр на один фиксированный шаг. */
const step = () => {
  pause()
  index.value = Math.min(index.value + 1, Math.max(0, frames.value.length - 1))
}
watch(() => props.report, () => {
  pause()
  index.value = 0
})
onBeforeUnmount(pause)
defineExpose({ play, pause, toggle, step })
</script>
<template>
  <div class="tw:grid tw:min-h-0 tw:grid-rows-[1fr_auto]">
    <div class="tw:min-h-0 tw:overflow-auto">
      <svg ref="svg" :viewBox="`-6 -5 ${length + 12} ${width + 10}`"
        :style="{ width: zoom + '%', height: zoom + '%', touchAction: 'none' }"
        :aria-label="t('decision.pitch')" @pointerdown="aiming && locate($event)"
        @pointermove="dragging !== undefined && locate($event)" @lostpointercapture="dragging = undefined"
        @pointerup="dragging = undefined" @pointercancel="dragging = undefined">
        <defs>
          <clipPath id="pitchBounds"><rect :width="length" :height="width" /></clipPath>
        </defs>
        <rect :width="length" :height="width" fill="#115344" />
        <rect v-for="i in 5" :key="i" :x="(i - 1) * length / 5" :width="length / 10" :height="width" fill="#ffffff08" />
        <g fill="none" stroke="#d4f8e1" stroke-width=".21">
          <rect :width="length" :height="width" />
          <path :d="`M${length / 2} 0v${width}`" />
          <circle :cx="length / 2" :cy="width / 2" r="9.15" />
          <circle :cx="length / 2" :cy="width / 2" r=".24" fill="white" />
          <g v-for="side in [0,1]" :key="side" :transform="side ? `translate(${length} 0) scale(-1 1)` : ''">
            <rect :y="width / 2 - 20.16" width="16.5" height="40.32" />
            <rect :y="width / 2 - 9.16" width="5.5" height="18.32" />
            <rect x="-2.5" :y="width / 2 - 3.66" width="2.5" height="7.32" />
            <circle cx="11" :cy="width / 2" r=".25" fill="white" />
            <path :d="`M16.5 ${width/2-7.31}a9.15 9.15 0 0 1 0 14.62 M0 1Q1 1 1 0 M0 ${width-1}q1 0 1 1`" />
          </g>
        </g>
        <text :x="length/2" y="-1.5" fill="#c4ff20" text-anchor="middle" font-size="3.5">{{ source.direction[actor.team] > 0 ? '⟶' : '⟵' }}</text>
        <g clip-path="url(#pitchBounds)">
          <path v-if="has('peripheral')" :d="sector(vision.peripheral)" fill="#54dcff19" />
          <path v-if="has('central')" :d="sector(vision.central)" fill="#baff3236" />
          <g v-if="has('memory')">
            <circle v-for="q in vision.contacts" :key="q.id" :cx="q.x" :cy="q.y" r="2" fill="none" stroke="white" stroke-dasharray=".6" stroke-width=".2" />
          </g>
          <g v-if="has('room')">
            <circle v-for="(q,i) in vision.stress.exits" :key="i" :cx="q.x" :cy="q.y" r=".65" fill="#a2ff75" />
          </g>
          <g v-if="report && (!eyes || observer === report.start.id)">
            <g v-for="o in report.decision.options.filter(c => c.target)" :key="o.id">
              <line v-if="has(o.risk > .65 ? 'closed' : o.risk > .3 ? 'risky' : 'safe')"
                :x1="report.start.x" :y1="report.start.y" :x2="o.point.x" :y2="o.point.y"
                :stroke="o.risk > .65 ? '#ff6464' : o.risk > .3 ? '#ffdc51' : '#89ff92'" stroke-width=".32" />
              <circle v-if="has('intercept') && o.risk > .3" :cx="o.intercept.x" :cy="o.intercept.y" r=".8" fill="#ff8964" />
            </g>
            <line v-if="has('selected') && selected" :x1="report.start.x" :y1="report.start.y" :x2="selected.point.x" :y2="selected.point.y" stroke="#28ffff" stroke-width=".65" />
            <line v-if="has('expected')" :x1="report.start.x" :y1="report.start.y" :x2="report.decision.chosen.point.x" :y2="report.decision.chosen.point.y" stroke="white" stroke-dasharray="1" stroke-width=".35" />
            <polyline v-if="has('actual') && !eyes" :points="trail" fill="none" stroke="#ffce55" stroke-width=".35" />
          </g>
          <g v-for="p in players" :key="p.id">
            <circle v-if="has('pressure') && p.team !== actor.team" :cx="p.x" :cy="p.y" :r="CONFIG.pressRadius * source.pressing" fill="#ff47311a" stroke="#ff655144" stroke-width=".25" />
            <line v-if="has(p.team === actor.team ? 'allies' : 'rivals')" :x1="p.x" :y1="p.y" :x2="predict(p,2,field).x" :y2="predict(p,2,field).y" stroke="white" stroke-dasharray=".7" stroke-width=".25" />
          </g>
        </g>
        <g v-for="p in players" :key="p.id" :transform="`translate(${p.x} ${p.y})`"
          :opacity="p.ghost ? .45 : 1" class="tw:cursor-grab" @pointerdown.stop="begin($event,p.id)">
          <path v-if="has('body')" d="M1 -1L3 0L1 1Z" :transform="`rotate(${p.body})`" fill="white" />
          <path v-if="has('gaze')" d="M0 0H6" :transform="`rotate(${p.gaze})`" stroke="#c4ff20" stroke-width=".25" />
          <line v-if="has('movement')" :x2="p.speed" :transform="`rotate(${p.heading})`" stroke="#ffc946" stroke-width=".4" />
          <circle v-if="p.id === ball.owner" r="2.35" fill="none" stroke="white" stroke-width=".16" />
          <circle r="1.85" :fill="p.team ? '#bd3548' : '#1266bb'" :stroke="p.id === observer ? '#c4ff20' : '#dfefff'" :stroke-width="p.id === observer ? .5 : .16" />
          <g fill="white" text-anchor="middle" font-size="1.85" font-weight="700">
            <text y=".62">{{ p.id }}</text>
            <text :x="Math.min(0,length-p.x-4)+Math.max(0,4-p.x)" :y="p.y > width-4 ? -2.7 : 4" stroke="#061820" stroke-width=".55" paint-order="stroke">{{ names[p.id] }}</text>
          </g>
        </g>
        <circle :cx="ball.x + (ball.owner ? 1.65 : 0)" :cy="ball.y - ball.height" r=".87" fill="white" stroke="#071923" stroke-width=".3" class="tw:cursor-grab" @pointerdown.stop="begin($event,0)" />
        <circle v-if="aim" :cx="aim.x" :cy="aim.y" r="1.2" fill="none" stroke="#ffce55" stroke-width=".35" />
      </svg>
    </div>
    <div class="tw:flex tw:items-center tw:gap-2">
      <input v-model.number="index" class="tw:flex-1" type="range" min="0" :max="Math.max(0,frames.length-1)" :aria-label="t('decision.timeline')" @input="pause" />
      <span>{{ (current?.time ?? 0).toFixed(2) }} {{ t('decision.sec') }} · {{ fps }} {{ t('decision.fps') }}</span>
    </div>
  </div>
</template>
