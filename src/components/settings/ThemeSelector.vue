<script setup lang="ts">
/** Выбирает тему меню и показывает её перед применением. */

import { ref } from 'vue'

import MainMenu from '@/components/menu/MainMenu.vue'

import { settingsText as text } from '@/components/settings/text'
import { translateLabel } from '@/i18n'

import { menuThemes } from '@/config/menuThemes'

import type { MainMenuTheme } from '@/config/menuThemes'

const theme = defineModel<MainMenuTheme>({ required: true })
const preview = ref<MainMenuTheme>()
const dialog = ref<HTMLDialogElement>()

/** Показывает тему без изменения настроек. */
const showPreview = (id: MainMenuTheme) => {
  preview.value = id
  dialog.value?.showModal()
}
</script>

<template>
  <div class="themes tw:grid tw:gap-4" role="radiogroup" :aria-label="text.themes">
    <div
      v-for="item in menuThemes"
      :key="item.id"
      class="theme tw:relative tw:rounded-md"
      :class="{ active: theme === item.id }"
    >
      <label class="tw:block tw:h-full tw:cursor-pointer">
        <img class="tw:block tw:w-full" :src="item.preview" alt="" />
        <strong class="tw:flex tw:items-center tw:font-semibold">
          <input
            v-model="theme"
            :value="item.id"
            type="radio"
            name="menu-theme"
            :aria-label="translateLabel(item.title)"
            :aria-describedby="'description-' + item.id"
          />
          {{ translateLabel(item.title) }}
        </strong>
        <span class="tw:block tw:pb-3 tw:text-muted" :id="'description-' + item.id">{{
          translateLabel(item.description)
        }}</span>
      </label>
      <button
        class="preview tw:absolute tw:right-1.5 tw:rounded-sm tw:p-1.5"
        :aria-label="text.preview + ' — ' + translateLabel(item.title)"
        :title="text.preview"
        aria-haspopup="dialog"
        @click="showPreview(item.id)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
    </div>
  </div>
  <Teleport to="body">
    <dialog ref="dialog" :aria-label="text.preview" @keydown.stop @close="preview = undefined">
      <MainMenu v-if="preview" preview :theme="preview" />
      <button
        class="close tw:absolute tw:top-4 tw:whitespace-nowrap tw:text-white"
        @click="dialog?.close()"
      >
        {{ text.closePreview }}
      </button>
    </dialog>
  </Teleport>
</template>

<style scoped>
.themes {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.theme {
  container-type: inline-size;
  border: 1px solid var(--line);
  background: var(--surface);
}
.theme:hover {
  border-color: var(--muted);
}
.theme.active {
  border-color: var(--accent);
}
.theme:has(input:focus-visible) {
  outline: 2px solid white;
  outline-offset: 3px;
}

img {
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: 5px 5px 0 0;
  background: #10171d;
}
strong {
  gap: 9px;
  margin: 11px 48px 5px 13px;
}
input {
  appearance: none;
  margin: 0;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 1px solid var(--muted);
  cursor: pointer;
}
input:checked {
  border-color: var(--accent);
  background: var(--accent);
  box-shadow: inset 0 0 0 3px var(--surface);
}
span {
  margin: 0 13px;
  font-size: 13px;
  line-height: 1.4;
  text-wrap: pretty;
}
button {
  cursor: pointer;
  color: inherit;
}
.preview {
  top: calc(56.25cqw + 6px);
  border: none;
  background: none;
}
.preview:hover,
.preview:focus-visible {
  color: var(--accent);
  background: #ffffff0f;
}
svg {
  display: block;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
}
dialog {
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  padding: 0;
  border: 0;
  background: #0e151d;
}
.close {
  z-index: 1;
  left: 50%;
  transform: translateX(-50%);
  background: #0e151de6;
  border: 1px solid #ffffff52;
  border-radius: 5px;
  font:
    500 14px system-ui,
    sans-serif;
  padding: 8px 13px;
}
.close:hover {
  background: #19222c;
}
@media (width < 700px) {
  .themes {
    grid-template-columns: 1fr;
    gap: 10px;
  }
  label {
    display: grid;
    grid-template-columns: 40% 1fr;
    grid-template-rows: auto 1fr;
  }
  img {
    grid-row: span 2;
    align-self: center;
    border-radius: 4px;
  }
  strong {
    gap: 5px;
    margin: 8px 36px 5px 8px;
    font-size: 14px;
  }
  span {
    margin: 0 8px;
    padding-bottom: 8px;
    font-size: 12px;
  }
  .preview {
    top: 2px;
    right: 2px;
  }
  .close {
    top: 50%;
  }
}
</style>
