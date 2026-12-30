<script setup lang="ts">
/** Подключает сохранённое оформление к главному меню. */

import MainMenu from '@/components/menu/MainMenu.vue'

import { useSettingsStore } from '@/stores/settings'

const settings = useSettingsStore()
defineEmits<{ help: [] }>()
</script>

<template>
  <div class="menu-view tw:h-full">
    <Transition name="page" mode="out-in">
      <MainMenu
        :key="settings.interface.mainMenuTheme"
        :theme="settings.interface.mainMenuTheme"
        @help="$emit('help')"
      />
    </Transition>
  </div>
</template>

<style scoped></style>
