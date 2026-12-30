<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ asset: { path?: string; fallback: string }; crest?: boolean }>()
const base = import.meta.env.BASE_URL
const failed = ref<string>()
</script>

<template>
  <span class="portrait" :class="{ crest }" aria-hidden="true">
    <img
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
  display: inline-grid;
  place-items: center;
  vertical-align: middle;
  color: #d1e1ed;
  font-size: 11px;
  font-weight: 650;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  overflow: hidden;
  background: #2a3b4a;
}
.crest {
  border-radius: 5px 5px 50% 50%;
  font-size: 10px;
}
img {
  width: 100%;
  height: 100%;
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
