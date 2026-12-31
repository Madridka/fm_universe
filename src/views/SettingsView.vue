<script setup lang="ts">
/** Управляет вкладками настроек, выбором языка и подтверждением сброса. */

import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import PageLayout from '@/components/layout/PageLayout.vue'
import ControlsSettings from '@/components/settings/ControlsSettings.vue'
import SettingSwitch from '@/components/settings/SettingSwitch.vue'
import ThemeSelector from '@/components/settings/ThemeSelector.vue'

import {
  interfaceScales,
  pixelRatioLimits,
  renderScales,
  shadowResolutions,
  useSettingsStore,
} from '@/stores/settings'

import { useFullscreen } from '@/composables/useFullscreen'

import { settingsText as text } from '@/components/settings/text'
import { translateLabel } from '@/i18n'

import { pages } from '@/config/menuItems'

type Tab = keyof typeof text.tabs

/** Восстанавливает исходное состояние. */
const reset = () => {
  settings.reset(resetScope.value)
  confirmReset.value?.close()
}

const tabs = Object.keys(text.tabs) as Tab[]
const tab = ref<Tab>('interface')
const { t } = useI18n()
const settings = useSettingsStore()
const { interface: ui, graphics, developer } = storeToRefs(settings)
const { active, supported, toggle, error } = useFullscreen()
const version = __APP_VERSION__
const development = import.meta.env.DEV
const confirmReset = ref<HTMLDialogElement>()
const resetScope = computed(() =>
  tab.value === 'interface' || tab.value === 'graphics' ? tab.value : undefined,
)
const resetLabel = computed(() => text.reset[resetScope.value ?? 'all'])

/** Циклически переключает вкладку и переносит фокус. */
const moveTab = (step: number) => {
  tab.value = tabs[(tabs.indexOf(tab.value) + step + tabs.length) % tabs.length]
  document.getElementById('tab-' + tab.value)?.focus()
}
</script>

<template>
  <PageLayout :title="text.title">
    <div
      class="tabs tw:flex tw:overflow-auto"
      role="tablist"
      :aria-label="text.title"
      @keydown.left.exact.prevent="moveTab(-1)"
      @keydown.right.exact.prevent="moveTab(1)"
    >
      <button
        v-for="name in tabs"
        :id="'tab-' + name"
        :key="name"
        role="tab"
        :aria-selected="tab === name"
        :tabindex="tab === name ? 0 : -1"
        aria-controls="settings-panel"
        @click="tab = name"
      >
        {{ text.tabs[name] }}
      </button>
    </div>
    <p v-if="settings.persistenceFailed" role="alert">{{ text.storageError }}</p>
    <section
      class="tw:mx-0 tw:my-5.5"
      id="settings-panel"
      role="tabpanel"
      :aria-labelledby="'tab-' + tab"
    >
      <template v-if="tab === 'interface'">
        <h2 class="tw:font-semibold">{{ text.themes }}</h2>
        <ThemeSelector v-model="ui.mainMenuTheme" />
        <div class="rows interface-options tw:mt-5">
          <label class="row">
            {{ $t('settings.language') }}
            <select v-model="ui.language">
              <option value="ru">{{ $t('settings.russian') }}</option>
              <option value="en">{{ $t('settings.english') }}</option>
            </select>
          </label>
          <label class="row">
            {{ text.interface.scale }}
            <select v-model="ui.scale">
              <option v-for="scale in interfaceScales" :key="scale" :value="scale">
                {{ Math.round(scale * 100) }}%
              </option>
            </select>
          </label>
          <label class="row">
            {{ t('profile.labels') }}
            <select v-model="ui.positionLabels">
              <option v-for="id in ['auto', 'ru', 'en']" :key="id" :value="id">
                {{ t('profile.' + id) }}
              </option>
            </select>
          </label>
          <SettingSwitch v-model="ui.showHints">{{ text.interface.showHints }}</SettingSwitch>
          <SettingSwitch v-model="ui.reducedMotion">{{
            text.interface.reducedMotion
          }}</SettingSwitch>
          <SettingSwitch v-if="supported" :model-value="active" @update:model-value="toggle">
            {{ text.interface.fullscreen }}
          </SettingSwitch>
          <div v-else class="row">
            {{ text.interface.fullscreen }}<span>{{ text.interface.unsupported }}</span>
          </div>
          <p v-if="error" role="alert">{{ error }}</p>
          <SettingSwitch v-model="ui.showFps">{{ text.interface.showFps }}</SettingSwitch>
        </div>
      </template>
      <template v-else-if="tab === 'graphics'">
        <h2 class="tw:font-semibold">{{ text.graphics.title }}</h2>
        <div class="rows">
          <label class="row">
            {{ text.graphics.scale }}
            <select v-model="graphics.scale">
              <option v-for="scale in renderScales" :key="scale" :value="scale">
                {{ scale * 100 }}%
              </option>
            </select>
          </label>
          <label class="row">
            {{ text.graphics.pixelRatioLimit }}
            <select v-model="graphics.pixelRatioLimit">
              <option v-for="limit in pixelRatioLimits" :key="limit" :value="limit">
                {{ limit }}
              </option>
            </select>
          </label>
          <SettingSwitch v-model="graphics.antialias">{{ text.graphics.antialias }}</SettingSwitch>
          <SettingSwitch v-model="graphics.shadows">{{ text.graphics.shadows }}</SettingSwitch>
          <label class="row">
            {{ text.graphics.shadowResolution }}
            <select v-model="graphics.shadowResolution" :disabled="!graphics.shadows">
              <option v-for="size in shadowResolutions" :key="size" :value="size">
                {{ size }} × {{ size }}
              </option>
            </select>
          </label>
        </div>
        <h2 class="tw:font-semibold">{{ text.graphics.stadium }}</h2>
        <div class="rows">
          <SettingSwitch v-model="graphics.audience">{{ text.graphics.audience }}</SettingSwitch>
          <SettingSwitch v-model="graphics.animateAudience" :disabled="!graphics.audience">{{
            text.graphics.animateAudience
          }}</SettingSwitch>
          <SettingSwitch v-model="graphics.boards">{{ text.graphics.boards }}</SettingSwitch>
          <SettingSwitch v-model="graphics.animateBoards" :disabled="!graphics.boards">{{
            text.graphics.animateBoards
          }}</SettingSwitch>
        </div>
      </template>
      <ControlsSettings v-else-if="tab === 'controls'" />
      <template v-else>
        <h2 class="tw:font-semibold">{{ text.developer.title }}</h2>
        <div class="rows">
          <SettingSwitch v-model="developer.showTools">{{
            text.developer.showTools
          }}</SettingSwitch>
          <RouterLink
            v-if="development || developer.showTools"
            class="row laboratory"
            :to="{ name: 'laboratory' }"
          >
            {{ text.developer.laboratory }}
            <span aria-hidden="true">→</span>
          </RouterLink>
          <RouterLink
            class="row laboratory"
            :to="{ name: 'football-database' }"
          >
            {{ translateLabel(pages.database) }}
            <span aria-hidden="true">→</span>
          </RouterLink>
          <div class="row">
            {{ text.developer.version }}<span>{{ version }}</span>
          </div>
        </div>
      </template>
      <button
        v-if="tab !== 'controls'"
        class="action tw:px-3.5 tw:py-2"
        aria-haspopup="dialog"
        @click="confirmReset?.showModal()"
      >
        {{ resetLabel }}
      </button>
    </section>
    <dialog ref="confirmReset" aria-labelledby="confirm-title" @keydown.stop>
      <h2 class="tw:font-semibold" id="confirm-title">{{ resetLabel }}?</h2>
      <p>{{ text.reset.message }}</p>
      <footer class="tw:mt-5.5 tw:flex tw:justify-end tw:gap-2.5">
        <button class="action tw:px-3.5 tw:py-2" autofocus @click="confirmReset?.close()">
          {{ text.reset.cancel }}
        </button>
        <button class="action confirm tw:px-3.5 tw:py-2" @click="reset">
          {{ text.reset.confirm }}
        </button>
      </footer>
    </dialog>
  </PageLayout>
</template>

<style scoped>
.tabs {
  gap: clamp(18px, 3vw, 36px);
  border-bottom: 1px solid var(--line);
  scrollbar-width: thin;
}
.tabs button {
  padding: 10px 0;
  border: none;
  border-bottom: 2px solid transparent;
  background: none;
  font: inherit;
  font-weight: 500;
  color: var(--muted);
  cursor: pointer;
  outline-offset: -2px;
}
.tabs button:hover {
  color: white;
}
.tabs button[aria-selected='true'] {
  border-color: var(--accent);
  color: var(--accent);
}
[role='alert'] {
  color: #ffc471;
}

h2 {
  font-size: 17px;
  margin: 0 0 14px;
}
.rows {
  margin: 0 0 20px;
}
.interface-options {
  border-top: 1px solid var(--line);
}
.row {
  display: flex;
  box-sizing: border-box;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 45px;
  padding: 6px 4px;
  border-bottom: 1px solid var(--line);
}
.row:is(button, a, label):hover:not(:disabled) {
  background: #ffffff05;
}
.row:disabled,
.row:has(select:disabled) {
  opacity: 0.5;
  cursor: default;
}
.laboratory {
  color: var(--accent);
  text-decoration: none;
}
select,
.action {
  font: inherit;
  font-size: 14px;
  padding: 6px 10px;
  background: var(--surface);
  color: inherit;
  border: 1px solid #ffffff36;
  border-radius: 4px;
  cursor: pointer;
}
select {
  min-width: 134px;
  color-scheme: dark;
}

.action:hover,
select:enabled:hover {
  border-color: var(--muted);
}
dialog {
  box-sizing: border-box;
  width: min(390px, calc(100% - 32px));
  background: var(--surface);
  color: inherit;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 24px;
}
dialog::backdrop {
  background: #03070cbf;
}
dialog p {
  color: var(--muted);
}
footer {
  flex-wrap: wrap;
}
.confirm {
  color: #0e151d;
  background: var(--accent);
}
@media (width >= 900px) and (height < 900px) {
  section {
    margin: 14px 0 0;
  }
  h2 {
    margin-bottom: 10px;
  }
  .rows {
    margin-bottom: 14px;
  }
  .row {
    min-height: 38px;
    padding-block: 3px;
  }
  select {
    padding-block: 3px;
  }
  .interface-options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 32px;
    margin-top: 12px;
  }
  .interface-options :is(label, p) {
    grid-column: span 2;
  }
}
@media (width < 560px) {
  .tabs {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0 12px;
  }
  .tabs button {
    font-size: 14px;
  }
  select {
    min-width: auto;
  }
}
</style>
