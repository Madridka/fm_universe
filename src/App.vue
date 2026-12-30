<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { back } from './router'
import { useSettingsStore } from './stores/settings'
import { menuThemes } from './config/menuThemes'
import { databaseHints, navigation, shellHints } from './config/navigation'
import { ShortcutRegistry } from './game/core/Shortcuts'
import ControlsHelp from './components/ControlsHelp.vue'

const settings = useSettingsStore()
const route = useRoute()
const help = ref(false)

watchEffect(() => {
  const root = document.documentElement
  root.style.setProperty('--ui-scale', String(settings.interface.scale))
  root.classList.toggle('reduce-motion', settings.interface.reducedMotion)
})

const hints = computed(() => {
  if (route.name === 'football-database') return [...shellHints(), ...databaseHints]
  const theme = menuThemes.find((item) => item.id === settings.interface.mainMenuTheme)
  return shellHints(
    route.name === 'menu' ? theme?.orientation === 'horizontal' : undefined,
    route.name === 'settings',
  )
})

watch(
  () => route.name,
  () => {
    help.value = false
  },
)

const keys = new ShortcutRegistry([
  {
    ...navigation.help,
    action: () => {
      help.value = !help.value
    },
  },
  {
    ...navigation.back,
    enabled: () => help.value || route.name !== 'menu',
    action: () => {
      if (help.value) help.value = false
      else back()
    },
  },
])

function onKey(event: KeyboardEvent) {
  if (!route.meta.scene) keys.dispatch(event, help.value)
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <RouterView v-slot="{ Component, route: page }">
    <Transition name="page" mode="out-in">
      <component :is="Component" :key="page.name" @help="help = true" />
    </Transition>
  </RouterView>
  <ControlsHelp v-if="help" :hints="hints" @close="help = false" />
</template>

<style>
:root {
  --surface: #19222c;
  --line: #ffffff21;
  --accent: #c8f135;
  --muted: #a9b5c3;
  --ui-scale: 1;
  color-scheme: dark;
}
html,
body,
#app {
  margin: 0;
  height: 100%;
  overflow: hidden;
  color: #f3f5f8;
  background: #0e151d;
  font:
    15px/1.45 system-ui,
    sans-serif;
}
:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 4px;
}
.page-enter-active,
.page-leave-active {
  transition: opacity 0.16s ease;
}
.page-enter-from,
.page-leave-to {
  opacity: 0;
}
.page-leave-active {
  pointer-events: none;
}
.reduce-motion *,
.reduce-motion *::before,
.reduce-motion *::after {
  transition-duration: 0s !important;
  animation-duration: 0s !important;
  animation-iteration-count: 1 !important;
  scroll-behavior: auto !important;
}
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition-duration: 0s !important;
    animation-duration: 0s !important;
    animation-iteration-count: 1 !important;
    scroll-behavior: auto !important;
  }
}
</style>
