<script setup lang="ts">
/** Перечисляет команды всех контекстов в настройках. */

import { translateLabel } from '@/i18n'

import { allControlHints } from '@/config/controls'

const categories = [
  'Общие',
  'Главное меню',
  'Камера',
  'Редактор',
  'Экипировка',
  'Анимации',
  'Перемещение',
  'Лаборатория',
  'Диагностика',
]
const aliases: Record<string, string> = { Персонаж: 'Редактор', Движение: 'Перемещение' }
const hints = allControlHints()
const groups = categories.map(name => ({
  name,
  commands: hints.filter(hint => (aliases[hint.category] ?? hint.category) === name),
}))
</script>

<template>
  <details class="tw:mb-3.5" v-for="group in groups" :key="group.name" open>
    <summary class="tw:cursor-pointer tw:px-3.5 tw:py-2.5 tw:font-semibold">
      {{ translateLabel(group.name) }}
    </summary>
    <div
      v-for="(command, index) in group.commands"
      :key="index"
      class="command tw:grid tw:items-center tw:gap-3 tw:text-control"
    >
      <span class="keys tw:flex tw:gap-1">
        <kbd
          class="tw:inline-block tw:min-w-6 tw:rounded-sm tw:px-1.5 tw:py-0.5 tw:text-center"
          v-for="key in command.keys"
          :key="key"
          >{{ translateLabel(key) }}</kbd
        >
      </span>
      <span>{{ translateLabel(command.label) }}</span>
      <span class="description tw:text-muted">{{ translateLabel(command.description) }}</span>
    </div>
  </details>
</template>

<style scoped>
summary {
  background: var(--surface);
}
summary::marker {
  color: var(--accent);
}
.command {
  overflow-wrap: anywhere;
  grid-template-columns: 105px 31% 1fr;
  border-bottom: 1px solid var(--line);
  padding: 7px 14px;
}

.keys {
  flex-wrap: wrap;
}
kbd {
  border: 1px solid #ffffff3b;
  border-bottom-width: 2px;
  font:
    600 12px/1.4 system-ui,
    sans-serif;
}
@media (width < 700px) {
  .command {
    grid-template-columns: 80px 1fr;
    gap: 4px 10px;
    padding: 10px 4px;
  }
  .keys {
    grid-row: span 2;
  }
  .description {
    font-size: 13px;
  }
}
</style>
