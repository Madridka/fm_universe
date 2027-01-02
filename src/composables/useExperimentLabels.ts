import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'

import { useDatabaseStore } from '@/stores/football/database'

import { playerNames } from '@/football/domain/playerNames'
import { owner, STRENGTH } from '@/football/simulation/model'

import type { PlayerSnapshot } from '@/football/domain/history'
import type { Variant } from '@/football/simulation/experiments'

/** Подписывает точную версию футболиста, сохраняя локаль отдельно от исходных данных. */
export const useExperimentLabels = () => {
  const { db, seasons } = storeToRefs(useDatabaseStore())
  const { t } = useI18n()
  /** Возвращает игровое имя с сезоном и датой. */
  const label = (s: PlayerSnapshot, brief = false) => {
    const p = db.value?.getPlayerById(s.playerId)
    const season = seasons.value.find(v => v.id === s.seasonId)?.displayName ?? s.seasonId
    return [
      p ? (brief ? playerNames(p).short : playerNames(p).display) : s.playerId,
      season,
      brief ? '' : s.effectiveFrom,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  /** Возвращает подпись варианта по фактическим настройкам опыта. */
  const title = (v: Variant) => {
    const actor = owner(v.source)
    if (v.label === 'defender') {
      const defender = v.source.players.find(p => p.team !== actor.team && p.position !== 'GK')
      const snapshot = defender?.snapshot && db.value?.getPlayerSnapshotById(defender.snapshot)
      return snapshot ? label(snapshot, true) : t('decision.test')
    }
    const id = actor.snapshot
    const s = id && db.value?.getPlayerSnapshotById(id)
    if (v.label === 'player' && s) return label(s, true)
    if (v.label === 'score')
      return t('experiments.minute', { n: v.source.minute, score: v.source.score.join(':') })
    if (Object.hasOwn(STRENGTH, v.label)) return t('decision.label.' + v.label)
    const text = t('experiments.variants.' + v.label, { n: v.level ?? 0 })
    return s && ['normal', 'low', 'high', 'nervous', 'frustrated', 'motivated'].includes(v.label)
      ? label(s, true) + ' · ' + text
      : text
  }
  return { label, title }
}
