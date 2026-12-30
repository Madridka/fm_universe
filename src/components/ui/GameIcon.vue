<script setup lang="ts">
/** Рисует векторный значок команды интерфейса. */

import type { ModeName } from '@/config/menuItems'

defineProps<{
  name: ModeName | 'editor' | 'settings' | 'fullscreen' | 'windowed' | 'back' | 'forward'
}>()
</script>
<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.55"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <g v-if="name === 'quick-match'" stroke-width="1.25">
      <circle cx="12" cy="12" r="10.45" />
      <path
        d="m12 7 4.8 3.5-1.85 5.65h-5.9L7.2 10.5Z M12 7V4l-3.5-2M12 4l3.5-2 M7.2 10.5l-3.5-1L3 6.8M3.7 9.5 1.6 13 M16.8 10.5l3.5-1 .7-2.7M20.3 9.5l2.1 3.5 M9 16.15 7 19l-3.4-.7 M7 19l2 3M15 16.15l2 2.85 3.4-.7M17 19l-2 3"
      />
    </g>
    <g v-else-if="name === 'career'">
      <rect x="1.5" y="5" width="21" height="16" rx="2" />
      <path d="M8 5V3.5A1.5 1.5 0 0 1 9.5 2h5A1.5 1.5 0 0 1 16 3.5V5M2 10h20" />
    </g>
    <path
      v-else-if="name === 'what-if'"
      d="M7.5 2h9m-8 0 1 2v4.5l-7 10.6A1.85 1.85 0 0 0 4 22h16a1.85 1.85 0 0 0 1.5-2.9l-7-10.6V4l1-2M6.5 13h11"
    />
    <path v-else-if="name === 'evolutions'" d="m1 18 7-7 5 5 10-11m-6 0h6v6" />
    <path
      v-else-if="name === 'editor'"
      d="M3.4 15.7 17.1 2a2 2 0 0 1 2.8 0L22 4.1a2 2 0 0 1 0 2.8L8.3 20.6 2 22Zm12-12 5 5M3.4 15.7l5 5"
    />
    <g v-else-if="name === 'settings'">
      <path
        d="M10 1h4l.7 2.7 2 .8 2.5-1.4 2.7 2.8-1.5 2.4.9 2 2 .5v3.4l-2.5.6-.9 2.1 1.4 2.2-2.7 2.5-2.3-1.5-2 .8-.5 2.1h-3.6l-.5-2.3-2-.9-2.4 1.4-2.6-2.7L4 16.3l-.9-2.1-2.4-.6v-3.4L3.2 9.5l.8-2L2.7 5l2.8-2.5L8 4l1.5-.6Z"
      />
      <circle cx="12" cy="12" r="4" />
    </g>
    <path v-else-if="name === 'fullscreen'" d="M2 8V2h6m8 0h6v6m0 8v6h-6M8 22H2v-6" />
    <path v-else-if="name === 'windowed'" d="M8 2v6H2m20 0h-6V2m0 20v-6h6M2 16h6v6" />
    <path v-else-if="name === 'back'" d="M22 12H2m7-7-7 7 7 7" />
    <path v-else d="M2 12h20m-7-7 7 7-7 7" />
  </svg>
</template>
<style scoped>
svg {
  width: 1em;
  height: 1em;
  flex: none;
  display: block;
}
</style>
