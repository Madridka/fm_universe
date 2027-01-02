<script setup lang="ts">
/** Воспроизводит один или два проверенных повтора с общим управлением и независимыми шкалами. */
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import DecisionAnalysis from '@/views/football/DecisionAnalysis.vue'
import DecisionEvents from '@/views/football/DecisionEvents.vue'
import DecisionPitch from '@/views/football/DecisionPitch.vue'

import { useDatabaseStore } from '@/stores/football/database'

import { useExperimentLabels } from '@/composables/useExperimentLabels'
import { usePositionLabels } from '@/composables/usePositionLabels'

import { playerNames } from '@/football/domain/playerNames'
import { openTrial } from '@/football/simulation/experiments'

import type { ExperimentResult } from '@/football/simulation/experiments'

const props = defineProps<{
  report: ExperimentResult
  active: boolean
  indices: number[]
  row: number
}>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const { title } = useExperimentLabels()
const { db } = storeToRefs(useDatabaseStore())
const code = usePositionLabels()
const speed = ref(1)
const pitches = ref<InstanceType<typeof DecisionPitch>[]>([])
const highlighted = ref<Record<number, string>>({})
/** Восстанавливает выбранные записи один раз при открытии, до запуска проигрывателей. */
const loadClips = () => {
  try {
    return props.indices.map(index => {
      const v = props.report.results[index]
      const record = v.summary.records[props.row]
      return { variant: v, clip: openTrial(v, record), record }
    })
  } catch {
    return []
  }
}
const loaded = loadClips()
const clips = computed(() =>
  loaded.map(item => ({
    ...item,
    names: Object.fromEntries(
      item.variant.source.players.map(p => {
        const s = p.snapshot && db.value?.getPlayerSnapshotById(p.snapshot)
        const player = s && db.value?.getPlayerById(s.playerId)
        return [p.id, player ? playerNames(player).short : code(p.position)]
      }),
    ),
  })),
)
/** Посылает одну команду только уже построенным проигрывателям. */
const play = (command: 'toggle' | 'step' | 'pause' | 'play') => {
  for (const pitch of pitches.value)
    if (pitch) {
      if (command === 'play') pitch.play(true)
      else pitch[command]()
    }
}
/** Выключает команды при смене режима и сохраняет штатное управление полями. */
const keyboard = (event: KeyboardEvent) => {
  if (
    !props.active ||
    (event.target instanceof Element && event.target.closest('button,input,select,summary,a'))
  )
    return
  if (event.code === 'Escape') emit('close')
  else if (event.code === 'Space') play('toggle')
  else if (event.code === 'ArrowRight') play('step')
  else return
  event.preventDefault()
}
watch(
  () => props.active,
  () => play('pause'),
)
onMounted(() => document.addEventListener('keydown', keyboard))
onBeforeUnmount(() => document.removeEventListener('keydown', keyboard))
</script>
<template>
  <div class="decision-tools tw:flex tw:h-full tw:flex-col tw:gap-2">
    <div class="tw:flex tw:items-center tw:gap-2 tw:bg-[var(--surface)] tw:p-2">
      <button class="active" @click="emit('close')">← {{ t('experiments.back') }}</button>
      <b class="tw:mr-auto">{{ t('decision.seed') }} {{ clips[0]?.record.seed }}</b>
      <button @click="play('toggle')">{{ t('decision.pause') }}</button>
      <button @click="play('step')">{{ t('decision.step') }}</button>
      <button @click="play('play')">{{ t('decision.replay') }}</button>
      <select v-model="speed" :aria-label="t('decision.playSpeed')">
        <option v-for="n in [0.25, 0.5, 1, 2, 4]" :key="n" :value="n">{{ n }}×</option>
      </select>
    </div>
    <div v-if="!clips.length" role="alert">{{ t('experiments.mismatch') }}</div>
    <div class="tw:grid tw:min-h-0 tw:grow tw:auto-cols-fr tw:grid-flow-col tw:gap-2">
      <section
        v-for="({ variant, clip, names, record }, i) in clips"
        :key="i"
        class="tw:min-w-0 tw:overflow-auto tw:bg-[var(--surface)] tw:p-3"
      >
        <h3 class="tw:mb-2 tw:text-[var(--fm-cyan)]">
          {{ title(variant) }} ·
          {{
            t('decision.label.' + (record.status === 'unavailable' ? record.reason : record.result))
          }}
        </h3>
        <div
          v-if="clip"
          class="tw:grid tw:gap-3"
          :class="clips.length === 1 ? 'tw:grid-cols-[55%_minmax(0,1fr)]' : ''"
        >
          <div class="tw:min-w-0">
            <div class="tw:h-[44vh]">
              <DecisionPitch
                :ref="
                  el => {
                    if (el) pitches[i] = el as InstanceType<typeof DecisionPitch>
                  }
                "
                :source="clip.source"
                :report="clip.report"
                :observer="clip.report.start.id"
                :vision="clip.report.view"
                :names="names"
                :highlight="highlighted[i]"
                :layers="['labels', 'body', 'selected', 'actual']"
                :eyes="false"
                :zoom="100"
                :speed="speed"
                :aiming="false"
              />
            </div>
            <DecisionEvents
              :reports="[clip.report]"
              :names="names"
              :selected="clip.report.start.id"
              @seek="(_, time) => pitches[i]?.seek(time)"
            />
          </div>
          <div class="tw:min-w-0 tw:overflow-auto">
            <DecisionAnalysis
              :report="clip.report"
              :names="names"
              :identity="names[clip.report.start.id]"
              :selected="highlighted[i]"
              @select="highlighted[i] = $event"
            />
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
