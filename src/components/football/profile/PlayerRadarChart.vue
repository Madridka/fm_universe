<script setup lang="ts">
/** Выводит интервалы на общей шкале, разделяя оси вратарей и полевых игроков. */
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { radar } from '@/components/football/profile/analysis'

import type { Profile } from '@/components/football/profile/analysis'

const props = defineProps<{ players: Profile[]; hidden?: string[] }>()
const { t } = useI18n()
const { mode } = storeToRefs(usePlayerAttributesStore())
const charts = computed(() => {
  const entries = props.players.map((item, index) => ({
    item, index, axes: radar(item, mode.value),
  }))
  return [false, true].map(gk => entries.filter(e => (e.item.primary === 'GK') === gk))
    .filter(group => group.length)
})
/** Переводит шкалу в координаты SVG по часовой стрелке от верхней вершины. */
const point = (index: number, radius: number) => {
  const angle = index * 2 * Math.PI / 7
  return { x: 186 + Math.sin(angle) * radius, y: 139 - Math.cos(angle) * radius }
}
/** Замыкает контур сетки или доступной границы. */
const polygon = (values: number[]) => values.map((value, i) => {
  const { x, y } = point(i, value * .88)
  return x + ',' + y
}).join(' ')
</script>
<template>
  <svg v-for="chart in charts" :key="chart[0].axes[0].id" viewBox="0 0 372 270" class="fm-radar"
    role="img" :aria-label="t('profile.radar')">
    <g stroke="#7094a8" stroke-opacity=".55" fill="none">
      <polygon v-for="n in 5" :key="n" :points="polygon(Array(7).fill(n * 20))" />
      <line v-for="(_, i) in chart[0].axes" :key="i" x1="186" y1="139"
        :x2="point(i, 88).x" :y2="point(i, 88).y" />
    </g>
    <g v-for="entry in chart" :key="entry.item.id" v-show="!hidden?.includes(entry.item.id)"
      :style="{ color: 'var(--series-' + entry.index + ')' }" fill="currentColor">
      <polygon v-if="mode === 'RANGES'" :points="polygon(entry.axes.map(a => a.high))"
        fill-opacity=".12" stroke="currentColor" stroke-dasharray="3 2" />
      <polygon :points="polygon(entry.axes.map(a => a.low))" stroke="currentColor"
        stroke-width="2" :fill-opacity="players.length === 1 ? .45 : .12" />
      <circle v-for="(axis, i) in entry.axes" :key="axis.id" :cx="point(i, axis.low * .88).x"
        :cy="point(i, axis.low * .88).y" r="3.5">
        <title>{{ entry.item.player.displayName }} · {{ t('profile.' + axis.id) }}
          {{ mode === 'DESCRIPTIVE' ? '' : Math.round(axis.low) }}
          {{ mode === 'RANGES' ? '–' + Math.round(axis.high) : '' }}</title>
      </circle>
    </g>
    <text v-for="(axis, i) in chart[0].axes" :key="axis.id" text-anchor="middle"
      :x="point(i, 120).x" :y="point(i, 113).y" fill="currentColor" font-size="14">
      {{ t('profile.' + axis.id) }}
      <tspan v-if="players.length === 1 && mode !== 'DESCRIPTIVE'" :x="point(i, 120).x"
        dy="16" fill="var(--accent)" font-weight="700">{{ Math.round(axis.low) }}{{ mode === 'RANGES' ? '–' + Math.round(axis.high) : '' }}</tspan>
    </text>
  </svg>
</template>
<style scoped>
.fm-radar { width: 100%; max-height: 34vh; min-height: 205px; }
</style>
