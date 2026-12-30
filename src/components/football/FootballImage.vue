<script setup lang="ts">
/** Показывает локальную фотографию или эмблему с резервным представлением. */

import { ref } from 'vue'

defineProps<{ asset: { path?: string; fallback: string }; crest?: boolean }>()
const base = import.meta.env.BASE_URL
const failed = ref<string>()
</script>

<template>
  <span
    class="portrait tw:inline-grid tw:h-7.5 tw:w-7.5 tw:overflow-hidden"
    :class="{ crest }"
    aria-hidden="true"
  >
    <img
      class="tw:h-full tw:w-full"
      v-if="asset.path && asset.path !== failed"
      :key="asset.path"
      loading="lazy"
      :src="base + asset.path"
      alt=""
      @error="failed = asset.path"
    />
    <template v-else>{{ asset.fallback }}</template>
  </span>
</template>

<style scoped>
.portrait {
  place-items: center;
  vertical-align: middle;
  color: #d1e1ed;
  font-size: 11px;
  font-weight: 650;
  border-radius: 50%;
  background: #2a3b4a;
}
.crest {
  border-radius: 5px 5px 50% 50%;
  font-size: 10px;
}
img {
  object-fit: cover;
}
.crest img {
  object-fit: contain;
}
.portrait:has(img) {
  background: transparent;
  border-radius: 0;
}
</style>
