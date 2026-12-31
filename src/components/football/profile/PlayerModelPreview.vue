<script setup lang="ts">
/** Создаёт изолированную сцену только на время показа модели в профиле. */
import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { visualProfiles } from '@/data/football/visualProfiles'
import { createPlayerVisualConfig } from '@/football/integration/playerVisuals'
import { FootballPlayer } from '@/game/player/FootballPlayer'
import { PlayerResources } from '@/game/player/PlayerResources'

import type { Profile } from '@/components/football/profile/analysis'

const props = defineProps<{ item: Profile }>()
const emit = defineEmits<{ failed: [] }>()
const { t } = useI18n()
const canvas = ref<HTMLCanvasElement>()
const scene = new Scene()
const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 12)
let renderer: WebGLRenderer | undefined
let resources: PlayerResources | undefined
let player: FootballPlayer | undefined
let observer: ResizeObserver | undefined
let frame = 0
let previous = 0

/** Освобождает только собственные пулы, контекст и обработчик размера. */
const dispose = () => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
  player?.dispose()
  player = undefined
  resources?.dispose()
  resources = undefined
  renderer?.dispose()
  renderer?.forceContextLoss()
  renderer = undefined
}

/** Подбирает размер кадра в метрах по росту и пропорциям контейнера. */
const resize = () => {
  if (!canvas.value || !renderer || !player) return
  const { clientWidth: w, clientHeight: h } = canvas.value
  if (!w || !h) return
  const half = Math.max(player.height * .55, .55 * h / w)
  camera.top = half
  camera.bottom = -half
  camera.right = half * w / h
  camera.left = -camera.right
  camera.position.set(0, player.height / 2, 4)
  camera.updateProjectionMatrix()
  renderer.setSize(w, h, false)
  renderer.render(scene, camera)
}

/** Обновляет нейтральную стойку с ограничением до 30 кадров в секунду. */
const draw = (time: number) => {
  if (!player || !renderer) return
  if (time - previous >= 1000 / 30 && !document.querySelector('dialog[open]')) {
    player.updateReference(Math.min(.05, (time - previous) / 1000))
    renderer.render(scene, camera)
    previous = time
  }
  frame = requestAnimationFrame(draw)
}

/** Вращает модель вокруг вертикальной оси, без аргумента возвращает вид спереди. */
const rotate = (delta?: number) => {
  if (player) player.group.rotation.y = delta === undefined ? 0 : player.yaw + delta
}
onMounted(() => {
  const { item } = props
  if (!canvas.value || !item.team) return emit('failed')
  try {
    renderer = new WebGLRenderer({ canvas: canvas.value, alpha: true, antialias: true })
    renderer.setPixelRatio(1)
    resources = new PlayerResources()
    const { config, seed } = createPlayerVisualConfig({
      player: item.player, snapshot: { ...item.snapshot, primaryPosition: item.primary },
      club: item.team, shirtNumber: item.registration?.shirtNumber,
    }, visualProfiles)
    player = new FootballPlayer(config, resources, seed)
    player.attach(scene)
    const light = new DirectionalLight(0xfff4e3, 2)
    light.position.set(2, 4, 3)
    scene.add(light, new HemisphereLight(0xffffff, 0x9caabb, 1.8))
    observer = new ResizeObserver(resize)
    observer.observe(canvas.value)
    resize()
    frame = requestAnimationFrame(draw)
  } catch {
    dispose()
    emit('failed')
  }
})
onBeforeUnmount(dispose)
</script>
<template>
  <div class="tw:relative tw:min-h-0">
    <canvas ref="canvas" class="tw:absolute tw:inset-0 tw:h-full tw:w-full tw:cursor-grab tw:touch-none"
      @webglcontextlost="emit('failed')" @pointerdown="canvas?.setPointerCapture($event.pointerId)"
      @pointermove="canvas?.hasPointerCapture($event.pointerId) && rotate($event.movementX * .018)" />
    <div class="tw:absolute tw:inset-x-0 tw:bottom-0 tw:flex tw:justify-between">
      <button :aria-label="t('profile.left')" @click="rotate(-.4)">↶</button>
      <button :aria-label="t('football.reset')" @click="rotate()">↺</button>
      <button :aria-label="t('profile.right')" @click="rotate(.4)">↷</button>
    </div>
  </div>
</template>
