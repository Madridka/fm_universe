<script setup lang="ts">
/** Показывает фирменное название игры в меню и экране загрузки. */

import type { MainMenuTheme } from '@/config/menuThemes'

defineProps<{ theme?: MainMenuTheme }>()
</script>

<template>
  <svg
    class="wordmark tw:block tw:overflow-visible"
    viewBox="0 0 202 38"
    role="img"
    aria-label="FM UNIVERSE"
    fill="currentColor"
  >
    <g transform="translate(9 2) skewX(-24)">
      <path d="M0 0h19v4H6v3h11v4H6v6H0ZM21 0h8l4 9 5-9h8v17h-6V7l-6 10h-3L26 7v10h-5Z" />
      <g
        transform="translate(2 0)"
        fill="none"
        stroke="currentColor"
        stroke-width="2.85"
        stroke-linejoin="round"
      >
        <path
          d="M56 0v10q0 6 7.3 6t7.3-6V0 M76 17V1.4h.3L90 15.6h.3V0 M96 0v17 M100 0l7.5 15.6h.6L116 0 M134 1.5h-13v14h13m-13-7h12 M139 17V1.5h9q5 0 5 4t-5 4h-9m8.5 0 6.5 7 M173 4q-1-3-7.5-3-7 0-7 3.8 0 3 7 3.6t7 3.7q0 4-7.5 4-6.2 0-8-3.4 M192 1.5h-13v14h13m-13-7h12"
        />
      </g>
    </g>
    <path v-if="theme === 'retro'" d="M39 37Q83 24 164 30Q87 28 39 37" />
    <path v-else-if="theme === 'tactics'" fill="#c8f135" d="M2 27H90L0 32Z" />
  </svg>
</template>

<style scoped>
.wordmark {
  width: var(--logo-width, 180px);
  height: auto;
}
</style>
