<script setup lang="ts">
import { onMounted, onBeforeUnmount, shallowRef, ref } from 'vue'
import { back } from '../router'
import { navigation } from '../config/navigation'
import { ShortcutRegistry } from '../game/core/Shortcuts'
import { pages, ui } from '../config/menuItems'
import MenuLogo from '../components/menu/MenuLogo.vue'

defineProps<{ mode: 'editor' | 'laboratory' }>()
type Canvas = (typeof import('../components/GameCanvas.vue'))['default']
const canvas = shallowRef<Canvas>()
const ready = ref(false)
const error = ref('')
let disposed = false

const keys = new ShortcutRegistry([{ ...navigation.back, action: back }])
const onKey = (event: KeyboardEvent) => keys.dispatch(event, false)

async function load() {
  error.value = ''
  ready.value = false
  canvas.value = undefined
  try {
    const module = await import('../components/GameCanvas.vue')
    if (!disposed) canvas.value = module.default
  } catch {
    error.value = ui.loadError
  }
}

// Сначала Esc обрабатывают диалоги, редактор и демонстрации самой сцены.
function onReady() {
  ready.value = true
  window.removeEventListener('keydown', onKey)
  window.addEventListener('keydown', onKey)
}

function fail() {
  error.value = ui.sceneError
  canvas.value = undefined
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  void load()
})
onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('keydown', onKey)
})
</script>
<template>
  <div class="scene">
    <component :is="canvas" v-if="canvas" :mode="mode" @ready="onReady" @failure="fail" />
    <div v-if="!ready || error" class="loading">
      <MenuLogo theme="tactics" />
      <template v-if="error">
        <p role="alert">{{ error }}</p>
        <button @click="load">{{ ui.retry }}</button>
      </template>
      <template v-else>
        <progress :aria-label="canvas ? ui.preparing : ui.loading" />
        <span role="status">{{ canvas ? ui.preparing : ui.loading }}</span>
      </template>
      <RouterLink :to="{ name: 'menu' }">{{ pages.menu }}</RouterLink>
    </div>
  </div>
</template>
<style scoped>
.scene {
  position: relative;
  height: 100%;
}
.loading {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 22px;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 24px;
  background: #0e151d;
  color: var(--muted);
}
.wordmark {
  color: white;
  --logo-width: 215px;
}
progress {
  accent-color: var(--accent);
  height: 6px;
  width: 210px;
}
p {
  max-width: 48ch;
}
button,
a {
  color: #fff;
  font: inherit;
  cursor: pointer;
}
a {
  text-underline-offset: 4px;
}
button {
  color: #101114;
  background: var(--accent);
  padding: 9px 20px;
  border: 0;
  border-radius: 4px;
}
</style>
