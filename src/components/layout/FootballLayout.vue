<script setup lang="ts">
/** Общая горизонтальная навигация и независимые области внутренних экранов. */
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GameIcon from '@/components/ui/GameIcon.vue'

import { useDatabaseStore } from '@/stores/football/database'
import { useSettingsStore } from '@/stores/settings'

import { displayDate } from '@/components/football/display'

import '@/views/football/interface.css'

defineProps<{ active: string; workspace?: boolean }>()
defineEmits<{ help: []; search: [] }>()
const { t } = useI18n()
const { seasonId, seasons, point, season } = storeToRefs(useDatabaseStore())
const { developer, interface: ui } = storeToRefs(useSettingsStore())
const sections = computed(() => [
  ['overview', 'football.overview'], ['players', 'football.players'], ['clubs', 'football.clubs'],
  ['competitions', 'settings.competitions'], ['seasons', 'football.seasons'], ['worlds', 'football.gameWorlds'],
  ...(developer.value.showTools ? [['validation', 'profile.audit']] : []),
])

/** Перемещает фокус между ссылками без изменения выбранной даты. */
const move = (event: KeyboardEvent, step: number) => {
  if (!(event.currentTarget instanceof HTMLElement) || !(event.target instanceof HTMLAnchorElement)) return
  const links = Array.from(event.currentTarget.querySelectorAll('a'))
  event.preventDefault()
  links[(links.indexOf(event.target) + step + links.length) % links.length]?.focus()
}
</script>
<template>
  <main class="fm-shell">
    <nav class="fm-top" @keydown.left.exact="move($event, -1)" @keydown.right.exact="move($event, 1)">
      <RouterLink class="fm-logo" :to="{ name: 'menu' }">{{ t('profile.logo') }}</RouterLink>
      <RouterLink v-for="[id, label] in sections" :key="id" :aria-current="id === active ? 'page' : undefined"
        :to="id === 'players' ? { name: 'football-players' } : { name: 'football-database', query: { section: id } }">
        <GameIcon v-if="id === 'players'" name="quick-match" />
        {{ t(label) }}
      </RouterLink>
      <button :title="t('controls.playerSearch')" :aria-label="t('controls.playerSearch')" @click="$emit('search')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7" /><path d="M15 15L22 22" />
        </svg>
      </button>
      <select v-if="point" v-model="seasonId" class="tw:ml-auto" :aria-label="t('football.season')">
        <option v-for="s in seasons" :key="s.id" :value="s.id" :disabled="!s.points.length">
          {{ t('football.season') }} {{ s.displayName }}
        </option>
      </select>
      <select v-if="season" v-model="point" :aria-label="t('football.squadSnapshot')">
        <option v-for="p in season.points" :key="p.id" :value="p">{{ displayDate(p.date) }}</option>
      </select>
      <RouterLink :to="{ name: 'settings' }" :aria-label="t('menu.settings')"><GameIcon name="settings" /></RouterLink>
      <button v-if="ui.showHints" :aria-label="t('profile.help')" @click="$emit('help')">{{ t('profile.key') }}</button>
    </nav>
    <div :class="workspace ? 'fm-workspace' : 'fm-page'">
      <slot name="left" />
      <slot />
      <slot name="right" />
    </div>
    <slot name="dialogs" />
  </main>
</template>
