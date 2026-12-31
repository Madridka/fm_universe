<script setup lang="ts">
/** Единая шкала чисел, интервалов и словесных оценок игровых экранов. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { attributeColor } from '@/components/football/attributes/indicator'
import { levelOf } from '@/components/football/profile/analysis'

import type { Estimate } from '@/components/football/profile/analysis'
import type { Interpretation } from '@/football'

const props = defineProps<{ value: Estimate; tone?: Interpretation; bar?: boolean; percent?: boolean }>()
const { t } = useI18n()
const level = computed(() => levelOf(props.value))
const label = computed(() => {
  const v = props.value
  if (v.kind === 'range') return Math.round(v.min) + '–' + Math.round(v.max)
  if (v.kind === 'exact') return Math.round(v.value) + (props.percent ? '%' : '')
  return t(v.kind === 'description' ? v.labelKey : 'attributeEditor.hidden')
})
</script>
<template>
  <span class="fm-score" :style="{ color: attributeColor(level, tone) }">
    <i v-if="bar && value.kind !== 'hidden'">
      <i :style="{ width: (value.kind === 'range' ? value.max : level) + '%' }">
        <i v-if="value.kind === 'range'" :style="{ width: value.min / value.max * 100 + '%' }"></i>
      </i>
    </i>
    <b>{{ label }}</b>
  </span>
</template>
<style scoped>
.fm-score { display: inline-flex; align-items: center; gap: .6em; min-width: 0; justify-content: flex-end; }
b { text-align: right; min-width: 1.6em; overflow-wrap: anywhere; }
i { display: block; height: clamp(6px, .84vh, 10px); border-radius: 3px; }
span > i { flex: 1; background: #193344; min-width: 1em; }
i i { background: currentColor; }
i:has(> i > i) > i { background: color-mix(in srgb, currentColor 35%, transparent); }
</style>
