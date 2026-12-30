<script setup lang="ts">
/** Лениво загружает сцену и обрабатывает ошибки её запуска. */

import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'

import MenuLogo from '@/components/menu/MenuLogo.vue'

import { ShortcutRegistry } from '@/game/core/Shortcuts'
import { translateLabel } from '@/i18n'
import { back } from '@/router'

import { pages, ui } from '@/config/menuItems'
import { navigation } from '@/config/navigation'

defineProps<{ mode: 'editor' | 'laboratory' }>()
type Canvas = (typeof import('@/components/GameCanvas.vue'))['default']
const canvas = shallowRef<Canvas>()
const ready = ref(false)
const error = ref('')
let disposed = false

const keys = new ShortcutRegistry([{ ...navigation.back, action: back }])
/** Передаёт нажатие клавиши активному контексту. */
const onKey = (event: KeyboardEvent) => keys.dispatch(event, false)

/** Загружает данные текущего раздела. */
const load = async () => {
  error.value = ''
  ready.value = false
  canvas.value = undefined
  try {
    const module = await import('@/components/GameCanvas.vue')
    if (!disposed) canvas.value = module.default
  } catch {
    error.value = translateLabel(ui.loadError)
  }
}

// Сначала Esc обрабатывают диалоги, редактор и демонстрации самой сцены.
/** Отмечает готовность представления. */
const onReady = () => {
  ready.value = true
  window.removeEventListener('keydown', onKey)
  window.addEventListener('keydown', onKey)
}

/** Обрабатывает отказ операции. */
const fail = () => {
  error.value = translateLabel(ui.sceneError)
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
  <div class="scene tw:relative tw:h-full">
    <component :is="canvas" v-if="canvas" :mode="mode" @ready="onReady" @failure="fail" />
    <div
      v-if="!ready || error"
      class="loading tw:absolute tw:inset-0 tw:flex tw:items-center tw:justify-center tw:gap-5.5 tw:p-6 tw:text-center"
    >
      <MenuLogo theme="tactics" />
      <template v-if="error">
        <p role="alert">{{ error }}</p>
        <button @click="load">{{ translateLabel(ui.retry) }}</button>
      </template>
      <template v-else>
        <progress
          class="tw:h-1.5"
          :aria-label="canvas ? translateLabel(ui.preparing) : translateLabel(ui.loading)"
        />
        <span role="status">{{
          canvas ? translateLabel(ui.preparing) : translateLabel(ui.loading)
        }}</span>
      </template>
      <RouterLink :to="{ name: 'menu' }">{{ translateLabel(pages.menu) }}</RouterLink>
    </div>
  </div>
</template>
<style scoped>
.loading {
  z-index: 10;
  flex-direction: column;
  background: #0e151d;
  color: var(--muted);
}
.wordmark {
  color: white;
  --logo-width: 215px;
}
progress {
  accent-color: var(--accent);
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
