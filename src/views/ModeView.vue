<script setup lang="ts">
/** Показывает описание и запланированные возможности игрового режима. */

import PageLayout from '@/components/layout/PageLayout.vue'
import GameIcon from '@/components/ui/GameIcon.vue'

import { translateLabel } from '@/i18n'

import { ui } from '@/config/menuItems'

import type { MenuItem } from '@/config/menuItems'

defineProps<{ mode: MenuItem }>()
</script>
<template>
  <PageLayout :title="translateLabel(mode.title)" class="mode">
    <template #icon><GameIcon :name="mode.name" /></template>
    <p>{{ translateLabel(mode.description) }}</p>
    <section class="tw:px-0 tw:py-6">
      <h2 class="tw:font-semibold">{{ translateLabel(ui.features) }}</h2>
      <ul class="tw:m-0 tw:grid tw:gap-2.5 tw:p-0 tw:text-muted">
        <li v-for="feature in mode.features" :key="feature">{{ translateLabel(feature) }}</li>
      </ul>
    </section>
    <span v-if="mode.status === 'preview'" class="status tw:gap-2 tw:text-control">{{
      translateLabel(ui.preview)
    }}</span>
  </PageLayout>
</template>
<style scoped>
.mode :deep(.content) {
  max-width: 740px;
  margin-top: clamp(20px, 12vh, 150px);
}
.mode :deep(h1 svg) {
  color: var(--accent);
}
p {
  font-size: clamp(16px, 1.3vw, 19px);
  line-height: 1.55;
  color: #c7d0dd;
  max-width: 60ch;
}
section {
  margin: 30px 0 22px;
  border-block: 1px solid var(--line);
}
h2 {
  font-size: 16px;
  margin: 0 0 14px;
}
ul {
  list-style: none;
}
li,
.status {
  display: flex;
  align-items: center;
  gap: 12px;
}
li::before {
  content: '';
  flex: none;
  width: 10px;
  height: 1px;
  background: var(--muted);
}
.status {
  color: var(--accent);
}
.status::before {
  content: '';
  width: 7px;
  height: 7px;
  background: currentColor;
  border-radius: 50%;
}
</style>
