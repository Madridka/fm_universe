import { onMounted, onBeforeUnmount, ref } from 'vue'

export function useFullscreen() {
  const active = ref(!!document.fullscreenElement)
  const supported = !!document.fullscreenEnabled
  const error = ref('')
  function update() {
    active.value = !!document.fullscreenElement
  }
  async function toggle() {
    error.value = ''
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      error.value = 'Браузер запретил переключение полноэкранного режима.'
    }
  }
  onMounted(() => document.addEventListener('fullscreenchange', update))
  onBeforeUnmount(() => document.removeEventListener('fullscreenchange', update))
  return { active, supported, toggle, error }
}
