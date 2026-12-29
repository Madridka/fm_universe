<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { CommandHint } from '../game/core/Shortcuts'

const props = defineProps<{ hints: CommandHint[]; scene?: boolean }>()
defineEmits<{ close: []; monitor: [] }>()
const dialog = ref<HTMLDialogElement>()
const columns = computed(() => {
  const groups = new Map<string, CommandHint[]>()
  for (const command of props.hints) {
    const group = groups.get(command.category) ?? []
    group.push(command)
    groups.set(command.category, group)
  }
  const entries = Array.from(groups)
  const split = props.scene ? (groups.has('Анимации') ? 3 : 2) : 1
  return [entries.slice(0, split), entries.slice(split)]
})

onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog
    ref="dialog"
    :class="{ compact: !scene }"
    aria-labelledby="controls-title"
    @cancel.prevent="$emit('close')"
    @click.self="$emit('close')"
  >
    <article>
      <header>
        <h2 id="controls-title">Управление</h2>
        <button v-if="scene" class="monitor" @click="$emit('monitor')">Performance Monitor</button>
        <button aria-label="Закрыть справку" @click="$emit('close')">×</button>
      </header>
      <div class="columns">
        <div v-for="(groups, index) in columns" :key="index">
          <section v-for="[category, commands] in groups" :key="category">
            <h3>{{ category }}</h3>
            <div v-for="command in commands" :key="command.label" class="command">
              <span class="keys">
                <kbd v-for="key in command.keys" :key="key">{{ key }}</kbd>
              </span>
              <strong>{{ command.label }}</strong>
              <span class="description">{{ command.description }}</span>
            </div>
          </section>
        </div>
      </div>
    </article>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(990px, calc(100% - 32px));
  max-width: none;
  max-height: calc(100% - 32px);
  color: #fff;
  background: #070e26e8;
  border: 1px solid #c5e0ff36;
  border-radius: 14px;
  padding: 0;
  box-shadow: 0 16px 70px #03081673;
  scrollbar-color: #50627d transparent;
  overscroll-behavior: contain;
}
dialog::backdrop {
  background: #03092166;
  backdrop-filter: blur(5px);
}
dialog.compact {
  width: min(530px, calc(100% - 32px));
  background: #101923;
  border-radius: 7px;
}
.compact .columns {
  grid-template-columns: 1fr;
}
.compact h3 {
  color: var(--accent);
}
header {
  position: sticky;
  top: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 22px;
  background: #0c152e;
  border-bottom: 1px solid #c5e0ff22;
}
h2 {
  margin: 0;
  font-size: 19px;
  letter-spacing: -0.02em;
}
button {
  background: #c5e0ff0a;
  border: 1px solid #c5e0ff33;
  border-radius: 7px;
  cursor: pointer;
  width: 32px;
  height: 32px;
  font-size: 22px;
  color: #c6d6ee;
}
button:hover,
button:focus-visible {
  border-color: #54edd7;
  outline: none;
}
.monitor {
  width: auto;
  margin: 0 8px 0 auto;
  padding: 0 10px;
  font: inherit;
  font-size: 13px;
  color: #54edd7;
}
.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding: 0 22px 22px;
  column-gap: 32px;
}
h3 {
  color: #54edd7;
  font-size: 12px;
  margin: 16px 0 6px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
}
.command {
  display: grid;
  align-items: center;
  grid-template-columns: 76px 135px 1fr;
  gap: 8px;
  padding: 5px 0;
  font-size: 12px;
  line-height: 1.4;
}
.command + .command {
  border-top: 1px solid #c5e0ff10;
}
strong {
  font-weight: 580;
}
.description {
  color: #b6c7df;
}
.keys {
  display: flex;
  gap: 4px;
}
kbd {
  border: 1px solid #bbd5f747;
  border-bottom-width: 2px;
  background: #1d2b45;
  border-radius: 5px;
  font:
    600 11px/18px system-ui,
    sans-serif;
  color: #f0faff;
  text-align: center;
  min-width: 13px;
  padding: 0 5px;
}
@media (width < 940px) {
  .command {
    grid-template-columns: 76px 1fr;
    row-gap: 0;
  }
  .keys {
    grid-row: span 2;
  }
}
@media (width < 680px) {
  header {
    padding: 10px;
  }
  h2 {
    font-size: 16px;
  }
  .monitor {
    font-size: 11px;
    padding: 0 5px;
  }
  .columns {
    grid-template-columns: 1fr;
    padding: 0 16px 18px;
  }
}
</style>
