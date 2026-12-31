<script setup lang="ts">
/** Использует локальный флаг или компактную векторную миниатюру по коду ассоциации. */
import { computed } from 'vue'

import { resolveFootballAsset } from '@/football/integration/assets'

import type { Country } from '@/football'

const props = defineProps<{ country: Country }>()
const src = computed(() => resolveFootballAsset('countries', props.country.flagAssetId))
const base = import.meta.env.BASE_URL
const bands: Record<string, string[]> = {
  FRA: ['#002395', 'white', '#ed2939'], ITA: ['#009246', 'white', '#ce2b37'],
  GER: ['black', '#d00', '#ffce00'], BEL: ['black', '#fdda24', '#ef3340'],
  UKR: ['#0057b7', '#ffdd00'], ESP: ['#aa151b', '#f1bf00', '#f1bf00', '#aa151b'],
  CRO: ['#ed1c24', 'white', '#171796'], POR: ['#006600', '#006600', 'red', 'red', 'red'],
}
const id = computed(() => props.country.fifaCode ?? '')
</script>
<template>
  <img v-if="src" width="32" :src="base + src" alt="" />
  <svg v-else width="32" viewBox="0 0 30 20" aria-hidden="true">
    <g v-if="bands[id]" :transform="['FRA','ITA','BEL','POR'].includes(id) ? 'matrix(0 .6667 1.5 0 0 0)' : ''">
      <rect v-for="(fill, i) in bands[id]" :key="i" :fill="fill" width="30"
        :y="i * 20 / bands[id].length" :height="20 / bands[id].length + .2" />
      <circle v-if="id === 'POR'" cx="15" cy="8" r="3" fill="gold" />
      <path v-if="id === 'CRO'" d="M12 7H18V12L15 14L12 12Z" fill="#ed1c24" stroke="white" />
    </g>
    <g v-else-if="id === 'BRA'">
      <rect width="30" height="20" fill="#009739" />
      <path d="M2 10L15 2L28 10L15 18Z" fill="#ffdf00" />
      <circle cx="15" cy="10" r="4" fill="#002776" />
    </g>
    <g v-else-if="id === 'ENG' || id === 'NOR'">
      <rect width="30" height="20" :fill="id === 'ENG' ? 'white' : '#ba0c2f'" />
      <path v-if="id === 'NOR'" d="M10 0V20M0 10H30" stroke="white" stroke-width="5" />
      <path :d="id === 'ENG' ? 'M15 0V20M0 10H30' : 'M10 0V20M0 10H30'"
        :stroke="id === 'ENG' ? '#ce1124' : '#00205b'" stroke-width="3" />
    </g>
  </svg>
</template>
