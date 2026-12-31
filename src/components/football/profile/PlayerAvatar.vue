<script setup lang="ts">
/** Загружает локальный портрет среза, затем общий снимок и нейтральный силуэт. */
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'

import { usePortraitStore } from '@/stores/football/portraits'

import { portraitTransaction } from '@/football/infrastructure/portraits'
import { resolvePlayerPhoto } from '@/football/integration/assets'

import type { Profile } from '@/components/football/profile/analysis'

const props = defineProps<{ item: Profile }>()
const failed = ref<string[]>([])
const { revisions } = storeToRefs(usePortraitStore())
const local = ref<string>()
const base = import.meta.env.BASE_URL
const photo = computed(() => resolvePlayerPhoto(props.item.player, props.item.snapshot))
const path = computed(() => {
  const shared = resolvePlayerPhoto(props.item.player).path
  return [local.value, photo.value.path && base + photo.value.path, shared && base + shared]
    .find(src => src && !failed.value.includes(src))
})
watch([() => props.item.id, () => revisions.value[props.item.id]], async ([id], _, cleanup) => {
  failed.value = []
  local.value = undefined
  let active = true
  let url: string | undefined
  cleanup(() => {
    active = false
    if (url) URL.revokeObjectURL(url)
  })
  try {
    const blob = await portraitTransaction(id)
    if (blob && active) {
      url = URL.createObjectURL(blob)
      local.value = url
    }
  } catch {
    // При запрете IndexedDB продолжаем показывать доступные файлы каталога.
  }
}, { immediate: true, flush: 'sync' })
/** Событие старого img не должно скрывать новый портрет. */
const reject = (event: Event) => {
  if (event.target instanceof HTMLImageElement && event.target.dataset.path)
    failed.value.push(event.target.dataset.path)
}
</script>
<template>
  <span class="fm-avatar" aria-hidden="true">
    <img v-if="path" :key="path" :data-path="path" :src="path" loading="lazy" alt="" @error="reject" />
    <svg v-else viewBox="0 0 100 100">
      <path fill="#688197" d="M5 100Q5 79 15 75L39 64V57Q28 49 29 30A21 23 0 0 1 71 30Q72 49 61 57V64L85 75Q95 79 95 100Z" />
      <text x="50" y="89" text-anchor="middle" fill="white" font-size="20">{{ photo.fallback }}</text>
    </svg>
  </span>
</template>
<style scoped>
.fm-avatar { display: grid; grid-template-rows: minmax(0, 1fr); grid-template-columns: minmax(0, 1fr); width: clamp(40px, 5.3vh, 58px); aspect-ratio: 1; border-radius: 50%; overflow: hidden; background: radial-gradient(ellipse, #385063, #091824); }
img, svg { width: 100%; height: 100%; min-height: 0; object-fit: cover; object-position: center top; }
</style>
