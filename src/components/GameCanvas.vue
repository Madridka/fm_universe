<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { Game } from '../game/core/Game'

const container = ref<HTMLDivElement>()
const debug = ref('')
const error = ref('')
let game: Game | undefined

onMounted(() => {
  if (!container.value) return
  try {
    game = new Game(container.value, (info) => {
      debug.value = info
    })
    game.start()
  } catch (reason) {
    console.error(reason)
    error.value =
      'Не удалось запустить 3D-сцену. Проверьте поддержку WebGL 2 и аппаратное ускорение браузера.'
  }
})

onBeforeUnmount(() => game?.dispose())
</script>

<template>
  <main ref="container" class="stadium">
    <pre v-if="debug" class="debug">{{ debug }}</pre>
    <p v-if="error" role="alert">{{ error }}</p>
  </main>
</template>

<style scoped>
.stadium {
  position: relative;
  height: 100%;
  width: 100%;
  display: grid;
  place-items: center;
  touch-action: none;
}
.stadium :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
}
.debug {
  position: absolute;
  z-index: 1;
  left: 16px;
  top: 16px;
  margin: 0;
  padding: 9px 14px;
  pointer-events: none;
  background: #070e26e6;
  border-left: 3px solid #24efda;
  font:
    600 13px/1.6 Consolas,
    monospace;
}
.debug::first-line {
  color: #60ffeb;
}
</style>
