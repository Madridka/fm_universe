<script setup lang="ts">
/** Объединяет служебные разделы базы и показывает назначение каждого инструмента. */
import { useI18n } from 'vue-i18n'

import GameIcon from '@/components/ui/GameIcon.vue'

defineProps<{ active: 'validation' | 'attributes' | 'lab' }>()
const { t } = useI18n()
const links = [
  {
    key: 'validation',
    icon: 'career',
    route: { name: 'football-database', query: { section: 'validation' } },
  },
  { key: 'attributes', icon: 'editor', route: { name: 'player-attributes' } },
  { key: 'lab', icon: 'what-if', route: { name: 'decision-lab' } },
] as const
</script>
<template>
  <nav
    :aria-label="t('profile.audit')"
    class="diagnostic-nav tw:flex tw:flex-wrap tw:items-stretch tw:gap-2"
  >
    <RouterLink
      v-for="item in links"
      :key="item.key"
      :to="item.route"
      :aria-current="active === item.key ? 'page' : undefined"
      class="tw:flex tw:flex-1 tw:items-center tw:gap-3 tw:rounded-md tw:px-3 tw:py-2"
    >
      <GameIcon :name="item.icon" class="tw:text-xl" />
      <span>
        <strong class="tw:block">{{ t('decision.nav.' + item.key) }}</strong>
        <small class="tw:block">{{ t('decision.nav.' + item.key + 'Hint') }}</small>
      </span>
    </RouterLink>
    <slot />
  </nav>
</template>
<style scoped>
.diagnostic-nav a {
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--fm-text, #f1f5f9);
  text-decoration: none;
  white-space: nowrap;
}
.diagnostic-nav small {
  color: var(--muted);
}
.diagnostic-nav a:hover,
.diagnostic-nav a[aria-current] {
  color: var(--accent);
  border-color: currentColor;
  background: var(--fm-hover, #103043);
}
.diagnostic-nav a[aria-current] {
  box-shadow: inset 3px 0 currentColor;
}
.diagnostic-nav a:focus-visible {
  outline: 2px solid var(--fm-cyan, #22e8e2);
  outline-offset: -2px;
}
</style>
