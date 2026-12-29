<script setup lang="ts">
import { allControlHints } from '../../config/controls'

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
const groups = categories.map((name) => ({
  name,
  commands: hints.filter((hint) => (aliases[hint.category] ?? hint.category) === name),
}))
</script>

<template>
  <details v-for="group in groups" :key="group.name" open>
    <summary>{{ group.name }}</summary>
    <div v-for="(command, index) in group.commands" :key="index" class="command">
      <span class="keys">
        <kbd v-for="key in command.keys" :key="key">{{ key }}</kbd>
      </span>
      <span>{{ command.label }}</span>
      <span class="description">{{ command.description }}</span>
    </div>
  </details>
</template>

<style scoped>
details {
  margin-bottom: 14px;
}
summary {
  padding: 10px 14px;
  background: var(--surface);
  font-weight: 600;
  cursor: pointer;
}
summary::marker {
  color: var(--accent);
}
.command {
  overflow-wrap: anywhere;
  display: grid;
  grid-template-columns: 105px 31% 1fr;
  gap: 12px;
  align-items: center;
  border-bottom: 1px solid var(--line);
  padding: 7px 14px;
  font-size: 14px;
}
.description {
  color: var(--muted);
}
.keys {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
kbd {
  display: inline-block;
  text-align: center;
  min-width: 24px;
  padding: 2px 6px;
  border: 1px solid #ffffff3b;
  border-bottom-width: 2px;
  border-radius: 4px;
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
