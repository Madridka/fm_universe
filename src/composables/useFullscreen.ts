import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

/** Синхронизирует полноэкранный режим с событиями браузера. */
export const useFullscreen = () => {
  const { t } = useI18n()
  const active = ref(!!document.fullscreenElement)
  const supported = !!document.fullscreenEnabled
  const error = ref('')
  /** Согласует состояние с текущими параметрами. */
  const update = () => {
    active.value = !!document.fullscreenElement
  }
  /** Переключает активное состояние. */
  const toggle = async () => {
    error.value = ''
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      error.value = t('player.theBrowserBlockedFullscreenMode')
    }
  }
  onMounted(() => document.addEventListener('fullscreenchange', update))
  onBeforeUnmount(() => document.removeEventListener('fullscreenchange', update))
  return { active, supported, toggle, error }
}
