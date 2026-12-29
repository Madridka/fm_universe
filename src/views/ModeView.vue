<script setup lang="ts">
import { ui, type MenuItem } from '../config/menuItems'
import PageLayout from '../components/layout/PageLayout.vue'
import GameIcon from '../components/ui/GameIcon.vue'

defineProps<{ mode: MenuItem }>()
</script>
<template>
  <PageLayout :title="mode.title" class="mode">
    <template #icon><GameIcon :name="mode.name" /></template>
    <p>{{ mode.description }}</p>
    <section>
      <h2>{{ ui.features }}</h2>
      <ul>
        <li v-for="feature in mode.features" :key="feature">{{ feature }}</li>
      </ul>
    </section>
    <span v-if="mode.status === 'preview'" class="status">{{ ui.preview }}</span>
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
  padding: 24px 0;
  margin: 30px 0 22px;
  border-block: 1px solid var(--line);
}
h2 {
  font-size: 16px;
  margin: 0 0 14px;
  font-weight: 600;
}
ul {
  padding: 0;
  margin: 0;
  display: grid;
  gap: 10px;
  list-style: none;
  color: var(--muted);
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
  font-size: 14px;
  color: var(--accent);
  gap: 8px;
}
.status::before {
  content: '';
  width: 7px;
  height: 7px;
  background: currentColor;
  border-radius: 50%;
}
</style>
