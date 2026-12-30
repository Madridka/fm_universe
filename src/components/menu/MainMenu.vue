<script setup lang="ts">
/** Выводит режимы и команды в выбранной теме с поддержкой предпросмотра. */

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import MenuLogo from '@/components/menu/MenuLogo.vue'
import GameIcon from '@/components/ui/GameIcon.vue'

import { useSettingsStore } from '@/stores/settings'

import { useFullscreen } from '@/composables/useFullscreen'
import { useMenuNavigation } from '@/composables/useMenuNavigation'

import { translateLabel } from '@/i18n'

import { pages, ui } from '@/config/menuItems'
import { menuThemes } from '@/config/menuThemes'

import type { MainMenuTheme } from '@/config/menuThemes'

import '@/components/menu/themes.css'

const { t } = useI18n()

const props = defineProps<{ theme: MainMenuTheme; preview?: boolean }>()
defineEmits<{ help: [] }>()
const settings = useSettingsStore()
const { items, current, point, select } = useMenuNavigation(props.preview)
const { supported, active, toggle, error } = useFullscreen()
const config = computed(() => menuThemes.find(item => item.id === props.theme)!)
const board = computed(() => props.theme === 'tactics')
const utilities = computed(() => {
  const links = ['editor', 'settings'] as const
  return import.meta.env.DEV || settings.developer.showTools
    ? (['laboratory', ...links] as const)
    : links
})
</script>
<template>
  <main class="main-menu" :class="theme" :inert="preview" :aria-label="translateLabel(pages.menu)">
    <div class="art" :style="{ '--art': `url('${config.background}')` }" aria-hidden="true"></div>
    <div class="menu-content">
      <MenuLogo :theme="theme" />
      <nav
        ref="list"
        :aria-label="t('settings.gameModes')"
        class="modes"
        :class="config.orientation"
      >
        <RouterLink
          v-for="item in items"
          :key="item.id"
          v-slot="{ href, navigate }"
          custom
          :to="{ name: item.name }"
        >
          <a
            :href="item.status === 'disabled' ? undefined : href"
            :data-mode="item.id"
            :class="{ selected: current === item.id }"
            :aria-current="current === item.id ? 'true' : undefined"
            :aria-disabled="item.status === 'disabled' || undefined"
            @focus="select(item.id)"
            @pointermove="point(item.id, $event)"
            @click="item.status !== 'disabled' && (select(item.id), navigate($event))"
          >
            <GameIcon v-if="board" :name="item.name" />
            <span>
              <GameIcon v-if="theme === 'retro'" name="forward" />
              {{ translateLabel(item.title) }}
            </span>
          </a>
        </RouterLink>
      </nav>
      <button
        v-if="settings.interface.showHints"
        class="help"
        aria-haspopup="dialog"
        @click="$emit('help')"
      >
        <kbd>H</kbd>{{ translateLabel(ui.help) }}
      </button>
    </div>
    <nav class="utilities" :aria-label="t('settings.tools')">
      <RouterLink
        v-for="name in utilities"
        :key="name"
        :to="{ name }"
        :class="name"
        :aria-label="translateLabel(pages[name])"
        :title="translateLabel(pages[name])"
      >
        <GameIcon
          v-if="board || name === 'laboratory'"
          :name="name === 'laboratory' ? 'what-if' : name"
        />
        <span v-if="name !== 'laboratory'">{{ translateLabel(pages[name]) }}</span>
      </RouterLink>
    </nav>
    <button
      v-if="supported"
      class="screen"
      :title="active ? translateLabel(ui.windowed) : translateLabel(ui.fullscreen)"
      :aria-label="active ? translateLabel(ui.windowed) : translateLabel(ui.fullscreen)"
      @click="toggle"
    >
      <GameIcon :name="active ? 'windowed' : 'fullscreen'" />
    </button>
    <p v-if="error" role="alert">{{ error }}</p>
  </main>
</template>
