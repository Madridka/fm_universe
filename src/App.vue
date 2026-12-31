<script setup lang="ts">
/** Оболочка приложения связывает маршрут, язык, масштаб и глобальную справку. */

import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import ControlsHelp from '@/components/ControlsHelp.vue'

import { useInterfaceStore } from '@/stores/interface'
import { useSettingsStore } from '@/stores/settings'

import { ShortcutRegistry } from '@/game/core/Shortcuts'
import { translateLabel } from '@/i18n'
import { back } from '@/router'

import { menuThemes } from '@/config/menuThemes'
import { databaseHints, navigation, shellHints } from '@/config/navigation'

const settings = useSettingsStore()
const route = useRoute()
const { help } = storeToRefs(useInterfaceStore())
const { locale } = useI18n()

/** До отрисовки страницы согласует язык документа, заголовок и словари. */
watchEffect(
  () => {
    locale.value = settings.interface.language
    document.documentElement.lang = locale.value
    document.title =
      route.name && route.name !== 'menu' && typeof route.meta.title === 'string'
        ? translateLabel(route.meta.title) + ' — FM Universe'
        : 'FM Universe'
  },
  { flush: 'sync' },
)

watchEffect(() => {
  const root = document.documentElement
  root.style.setProperty('--ui-scale', String(settings.interface.scale))
  root.classList.toggle('reduce-motion', settings.interface.reducedMotion)
})

/** Собирает доступные команды с учётом страницы и направления навигации темы. */
const hints = computed(() => {
  if (route.name === 'football-players' || route.name === 'football-database') return [...shellHints(), ...databaseHints]
  const theme = menuThemes.find(item => item.id === settings.interface.mainMenuTheme)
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

/** Передаёт нажатие клавиши активному контексту. */
const onKey = (event: KeyboardEvent) => {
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
