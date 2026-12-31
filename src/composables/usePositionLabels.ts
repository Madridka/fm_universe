import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'

import { useSettingsStore } from '@/stores/settings'

import type { PlayingPosition } from '@/football'

/** Реагирует на язык интерфейса и отдельное предпочтение сокращений. */
export const usePositionLabels = () => {
  const { t, locale } = useI18n()
  const { interface: ui } = storeToRefs(useSettingsStore())
  return (code: PlayingPosition) => t('profile.codes.' + code, {}, {
    locale: ui.value.positionLabels === 'auto' ? locale.value : ui.value.positionLabels,
  })
}
