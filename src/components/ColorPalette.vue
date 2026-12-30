<script setup lang="ts">
/** Предлагает готовые оттенки и ручной выбор цвета. */

import { useI18n } from 'vue-i18n'

const { t } = useI18n()
defineProps<{
  label: string
  colors: readonly string[]
  names?: readonly string[]
  value: string
}>()
const emit = defineEmits<{ change: [color: string] }>()
</script>

<template>
  <div class="palette" role="group" :aria-label="label">
    <label class="tw:mb-1.5 tw:justify-between">
      {{ label }}
      <span class="tw:cursor-pointer" :title="t('laboratory.customColour')">
        {{ value.toUpperCase() }}
        <input
          type="color"
          :value="value"
          :aria-label="label + t('laboratory.customColourAlt')"
          @input="emit('change', ($event.target as HTMLInputElement).value)"
        />
      </span>
    </label>
    <div class="swatches">
      <button
        v-for="(color, index) in colors"
        :key="color"
        type="button"
        :aria-pressed="color === value.toLowerCase()"
        :aria-label="names?.[index] ?? color"
        :title="names?.[index] ?? color"
        :style="{ backgroundColor: color }"
        @click="emit('change', color)"
      ></button>
    </div>
  </div>
</template>

<style scoped>
label,
span,
.swatches {
  display: flex;
  align-items: center;
  gap: 5px;
}
label {
  color: #cdd8e7;
}
span {
  font:
    11px Consolas,
    monospace;
  color: #afc2d7;
}
input {
  width: 25px;
  height: 23px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}
button {
  flex: 1;
  min-width: 0;
  height: 21px;
  border-radius: 4px;
  border: 1px solid #ffffff26;
  padding: 0;
  cursor: pointer;
}
button:hover {
  border-color: white;
}
button[aria-pressed='true'] {
  outline: 2px solid #56f2db;
  outline-offset: 1px;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid white;
  outline-offset: 1px;
}
</style>
