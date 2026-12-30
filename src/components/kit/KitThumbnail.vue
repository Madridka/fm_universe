<script setup lang="ts">
/** Перерисовывает образец футболки на Canvas при смене комплекта. */

import { ref, watchEffect } from 'vue'

import { drawKitThumbnail } from '@/game/player/kit/patterns'

import type { FootballKitConfig } from '@/game/player/kit/config'

const props = defineProps<{ kit: FootballKitConfig; label: string; selected: boolean }>()
const canvas = ref<HTMLCanvasElement>()
watchEffect(() => {
  if (canvas.value) drawKitThumbnail(canvas.value, props.kit)
})
</script>

<template>
  <button class="thumbnail" :aria-pressed="selected">
    <canvas ref="canvas" aria-hidden="true" width="160" height="140"></canvas>
    <span>{{ label }}</span>
  </button>
</template>

<style scoped>
button.thumbnail {
  display: grid;
  justify-items: center;
  gap: 4px;
  padding: 5px 1px;
  font-size: 11px;
  line-height: 1.15;
  background: #19263f;
}
button.thumbnail[aria-pressed='true'] {
  color: var(--teal);
  border-color: var(--teal);
  background: #24efda1c;
}
.thumbnail canvas {
  display: block;
  width: min(100%, 68px);
  height: auto;
}
.thumbnail span {
  min-height: 2lh;
  display: grid;
  place-items: center;
  text-wrap: balance;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}
@media (width < 345px) {
  button.thumbnail {
    font-size: 10px;
  }
}
</style>
