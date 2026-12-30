<script setup lang="ts">
/** Позволяет вводить HEX или выбирать цвет из образцов. */

import { useI18n } from 'vue-i18n'

const { t } = useI18n()
defineProps<{ label: string; value: string; custom?: boolean }>()
const emit = defineEmits<{ change: [value: string] }>()

const palette = [
  '#f5f5f5',
  '#161616',
  '#112454',
  '#184fc2',
  '#55b8ed',
  '#138554',
  '#f7d129',
  '#c6a15b',
  '#fc791b',
  '#d51c35',
  '#a21240',
  '#6e3bc8',
]

/** Принимает шестизначный цвет HEX. */
const enterHex = (event: Event) => {
  const hex = (event.target as HTMLInputElement).value.replace(/^#/, '')
  if (/^[0-9a-f]{6}$/i.test(hex)) emit('change', '#' + hex.toLowerCase())
}
</script>

<template>
  <div role="group" :aria-label="label">
    <div class="row">
      {{ custom ? t('equipment.customHexColour') : label }}
      <input
        class="hex"
        type="text"
        :aria-label="label + ' HEX'"
        :value="value.toUpperCase()"
        maxlength="7"
        pattern="#?[a-fA-F0-9]{6}"
        required
        spellcheck="false"
        :title="t('equipment.sixDigitsOrLettersATo')"
        @input="enterHex"
        @blur="($event.target as HTMLInputElement).value = value.toUpperCase()"
      />
      <input
        class="chip"
        type="color"
        :aria-label="label + t('equipment.chooseColour')"
        :value="value"
        @input="emit('change', ($event.target as HTMLInputElement).value)"
      />
    </div>
    <div class="swatches tw:flex tw:gap-1">
      <button
        v-for="color in palette"
        :key="color"
        :aria-label="label + ' ' + color"
        :aria-pressed="color === value.toLowerCase()"
        :style="{ backgroundColor: color }"
        :title="color"
        @click="emit('change', color)"
      ></button>
    </div>
  </div>
</template>

<style scoped>
input.hex {
  width: 79px;
  margin-left: auto;
  font:
    12px Consolas,
    monospace;
  text-align: center;
}
input.hex:invalid {
  border-color: #ff9d86;
}
input.chip {
  width: 40px;
  padding: 0 2px;
  cursor: pointer;
}
.swatches {
  margin-top: 5px;
}
.swatches button {
  min-height: 20px;
  padding: 0;
  border-radius: 4px;
  border-color: #ffffff30;
}
.swatches button[aria-pressed='true'] {
  outline: 2px solid var(--teal);
  outline-offset: 1px;
}
</style>
