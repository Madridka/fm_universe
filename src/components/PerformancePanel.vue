<script setup lang="ts">
import type { RenderOptions } from '../game/core/Game'

const props = defineProps<{ info: string; options: RenderOptions }>()
const emit = defineEmits<{ change: [options: RenderOptions] }>()
const layers = {
  audience: 'Зрители',
  shadows: 'Динамические тени',
  boards: 'Рекламные панели',
  stands: 'Трибуны',
  players: 'Футболисты',
} as const
const scales = [1, 0.75, 0.5] as const

function toggle(key: keyof typeof layers) {
  emit('change', { ...props.options, [key]: !props.options[key] })
}
</script>

<template>
  <aside class="debug" aria-label="Отладка сцены">
    <pre>{{ info || 'Сбор статистики…' }}</pre>
    <details>
      <summary>Производительность</summary>
      <label v-for="(label, key) in layers" :key="key">
        {{ label }}
        <input type="checkbox" :checked="options[key]" @change="toggle(key)" />
      </label>
      <div class="scale" role="group" aria-label="Масштаб рендеринга">
        <span>Рендер</span>
        <button
          v-for="scale in scales" :key="scale"
          :aria-pressed="options.scale === scale"
          @click="emit('change', { ...options, scale })"
        >{{ scale * 100 }}%</button>
      </div>
    </details>
  </aside>
</template>

<style scoped>
.debug {
  position: absolute;
  z-index: 2;
  left: 16px;
  top: 16px;
  box-sizing: border-box;
  width: min(330px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  overflow: auto;
  padding: 12px 14px;
  background: #070e26ed;
  border: 1px solid #c5e0ff22;
  border-left: 3px solid #24efda;
  border-radius: 9px;
  color-scheme: dark;
  font-size: 13px;
  overscroll-behavior: contain;
}
pre {
  margin: 0;
  white-space: pre-wrap;
  font: 12px/1.6 Consolas, monospace;
  min-height: 8lh;
}
pre::first-line,
summary {
  color: #60ffeb;
  font-weight: 650;
}
details {
  border-top: 1px solid #c5e0ff22;
  margin-top: 9px;
  padding-top: 10px;
}
summary, button, label, input {
  cursor: pointer;
}
summary {
  padding: 2px 0;
}
label, .scale {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  gap: 5px;
}
input {
  accent-color: #54edd7;
  width: 16px;
  height: 16px;
}
span {
  margin-right: auto;
}
button {
  background: #152038;
  border: 1px solid #c5e0ff29;
  border-radius: 5px;
  padding: 6px 9px;
  color: #ccdaed;
  font: inherit;
}
button[aria-pressed='true'] {
  background: #24efda1c;
  border-color: #24efda70;
  color: #54edd7;
}
</style>
