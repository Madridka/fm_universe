<script setup lang="ts">
/** Поле 68 × 105 м с собственными воротами снизу. Выбор меняет только просмотр. */
import { useI18n } from 'vue-i18n'

import ScoreValue from '@/components/football/profile/ScoreValue.vue'

import { usePositionLabels } from '@/composables/usePositionLabels'

import { COORDINATES } from '@/components/football/profile/analysis'

import type { positionInfo } from '@/components/football/profile/analysis'
import type { PlayingPosition } from '@/football'

defineProps<{ items: ReturnType<typeof positionInfo>[]; selected: PlayingPosition }>()
const emit = defineEmits<{ select: [code: PlayingPosition] }>()
const { t } = useI18n()
const code = usePositionLabels()
/** Скрытому опыту соответствует одинаковый нейтральный маркер. */
const color = (n?: number) => {
  if (n === undefined) return 'var(--fm-muted)'
  if (n >= 95) return 'var(--accent)'
  if (n >= 85) return 'var(--fm-success)'
  if (n >= 70) return 'var(--fm-cyan)'
  if (n >= 50) return 'var(--fm-warning)'
  return 'var(--fm-orange)'
}
</script>
<template>
  <h2>{{ t('attributes.categories.positions') }}</h2>
  <svg class="fm-pitch" viewBox="-4 -4 76 113" preserveAspectRatio="xMidYMid meet"
    :aria-label="t('attributeEditor.pitch')">
    <rect x="-2" y="-2" width="72" height="109" rx="1" fill="#104918" />
    <rect v-for="i in 6" :key="i" :x="(i - 1) * 11.333" width="5.667" height="105" fill="#ffffff08" />
    <g fill="none" stroke="#f0ffeb" stroke-width=".44">
      <path d="M0 0H68V105H0ZM0 52.5H68" />
      <circle cx="34" cy="52.5" r="9.15" />
      <circle cx="34" cy="52.5" r=".42" fill="white" />
      <g v-for="turn in [0, 180]" :key="turn" :transform="'rotate(' + turn + ' 34 52.5)'">
        <path d="M13.84 0V16.5H54.16V0M24.84 0V5.5H43.16V0M30.34 0V-2.44H37.66V0
          M26.69 16.5A9.15 9.15 0 0 0 41.31 16.5M0 1.4A1.4 1.4 0 0 0 1.4 0
          M66.6 0A1.4 1.4 0 0 0 68 1.4" />
        <circle cx="34" cy="11" r=".38" fill="white" />
      </g>
    </g>
    <g v-for="p in items" :key="p.position" role="button" tabindex="0"
      :aria-label="t('attributes.positions.' + p.position)" :aria-pressed="selected === p.position"
      :transform="'translate(' + COORDINATES[p.position][0] * .68 + ' ' + COORDINATES[p.position][1] * 1.05 + ')'"
      @click="emit('select', p.position)" @keydown.enter.prevent="emit('select', p.position)"
      @keydown.space.prevent="emit('select', p.position)">
      <title>{{ t('attributes.positions.' + p.position) }}</title>
      <circle v-if="p.availability === 'PRIMARY'" r="3.5" fill="none" stroke="white" stroke-width=".45" />
      <circle r="2.65" :fill="color(p.familiarity)" stroke="#07100b" stroke-width=".7" />
      <text y="7.5" font-size="3.65" text-anchor="middle" fill="white" stroke="#04121c"
        stroke-width="1.2" paint-order="stroke" font-weight="800">{{ code(p.position) }}</text>
    </g>
  </svg>
  <button v-for="p in items" :key="p.position" class="fm-position" :aria-pressed="selected === p.position"
    :title="t('attributes.positions.' + p.position)" @click="emit('select', p.position)">
    <i :style="{ background: color(p.familiarity) }"></i>
    {{ code(p.position) }}
    <ScoreValue class="tw:ml-auto" :value="p.estimate" />
  </button>
</template>
<style scoped>
.fm-pitch { display: block; width: 100%; height: clamp(310px, 47vh, 650px); }
g[role] { cursor: pointer; }
g:is(:hover, :focus-visible, [aria-pressed=true]) circle:last-of-type { stroke: white; }
.fm-position i { width: .75em; height: .75em; border-radius: 50%; }
</style>
