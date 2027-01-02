<script setup lang="ts">
/** Отображает факты всех рассчитанных циклов с переходом к готовому кадру события. */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Report } from '@/football/simulation/engine'
import type { SimulationEvent } from '@/football/simulation/model'

const props = defineProps<{ reports: Report[]; names: Record<number, string>; selected: number }>()
const emit = defineEmits<{ seek: [cycle: number, seconds: number] }>()
const { t, te, locale } = useI18n()
type EventType = SimulationEvent['type']
const filters = ['all', 'main', 'player', 'technical'] as const
const filter = ref<(typeof filters)[number]>('main')
const focus = ref<number>()
/** Переводит курсор воспроизведения на фактическую секунду события. */
const seek = (event: SimulationEvent) => {
  focus.value = event.id
  emit('seek', event.cycle, event.time)
}
const technical = new Set<EventType>([
  'PERCEPTION_STARTED',
  'PERCEPTION_UPDATED',
  'ACTIONS_GENERATED',
  'PRESSURE_CHANGED',
  'ACTION_PREPARATION_STARTED',
  'BALL_CONTROL_GAINED',
  'BALL_CONTROL_RELEASED',
  'DECISION_STARTED',
  'BALL_IN_FLIGHT',
])
const colors: Partial<Record<EventType, string>> = {
  PASS_COMPLETED: 'var(--fm-success)',
  GOAL: 'var(--accent)',
  GOALKEEPER_SAVE: 'var(--fm-cyan)',
  INSTRUCTION_TRIGGERED: 'var(--fm-warning)',
  TEAM_POSSESSION_LOST: 'var(--fm-danger)',
  ACTION_CANCELLED: 'var(--fm-orange)',
  ACTION_INTERRUPTED: 'var(--fm-danger)',
  BALL_OUT: 'var(--fm-danger)',
  PASS_INTERCEPTED: 'var(--fm-warning)',
  SHOT_BLOCKED: 'var(--fm-warning)',
}
const formatter = computed(
  () => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
)
const events = computed(() =>
  (props.reports.at(-1)?.state.events ?? []).filter(event => {
    if (filter.value === 'player')
      return event.actor === props.selected || event.other === props.selected
    if (filter.value === 'technical') return technical.has(event.type)
    return filter.value === 'all' || !technical.has(event.type)
  }),
)
/** Назначает цвет по факту события и исходу с точки зрения исполнителя. */
const tone = (event: SimulationEvent) => {
  if (colors[event.type]) return colors[event.type]
  // В записи отбора действует защитник, а результат хранится для владельца мяча.
  if (event.type === 'TACKLE_RESOLVED') {
    if (event.result === 'tackled') return 'var(--fm-success)'
    if (event.result === 'complete') return 'var(--fm-danger)'
    return 'var(--fm-warning)'
  }
  if (event.result === 'complete' || event.result === 'goal') return 'var(--fm-success)'
  if (event.result && event.result !== 'retained' && event.result !== 'partial')
    return 'var(--fm-danger)'
}
/** Выводит только известные локализованные результаты, без внутренних идентификаторов кандидатов. */
const outcome = (event: SimulationEvent) => {
  if (event.type === 'TACKLE_RESOLVED' && te('decision.tackle.' + event.result))
    return t('decision.tackle.' + event.result)
  if (
    (event.type === 'FIRST_TOUCH' || event.type === 'ACTION_CANCELLED') &&
    typeof event.detail === 'string' &&
    te('decision.label.' + event.detail)
  )
    return t('decision.label.' + event.detail)
  if (event.result) return t('decision.label.' + event.result)
  if (event.type === 'INSTRUCTION_TRIGGERED') return event.detail
  if (event.type === 'ACTIONS_GENERATED') return event.detail
  return '—'
}
</script>
<template>
  <div class="event-list">
    <div class="bar">
      <strong>{{ t('decision.journal') }}</strong>
      <select v-model="filter" class="tw:ml-auto" :aria-label="t('decision.journal')">
        <option v-for="id in filters" :key="id" :value="id">
          {{ t('decision.eventFilters.' + id) }}
        </option>
      </select>
    </div>
    <div class="log">
      <table class="tw:w-full">
        <thead>
          <tr>
            <th v-for="key in ['time', 'actor', 'action', 'other', 'result']" :key="key">
              {{ t('decision.eventColumns.' + key) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="ev in events"
            :key="ev.id"
            :style="{ color: tone(ev) }"
            :aria-current="ev.id === focus ? 'step' : undefined"
            tabindex="0"
            @click="seek(ev)"
            @keydown.enter.stop.prevent="seek(ev)"
            @keydown.space.stop.prevent="seek(ev)"
          >
            <td>{{ formatter.format(ev.time) }}</td>
            <td>{{ names[ev.actor] }}</td>
            <td>
              {{ t('decision.label.' + ev.type) }}
              <template
                v-if="
                  ev.action &&
                  [
                    'DECISION_MADE',
                    'ACTION_STARTED',
                    'ACTION_CANCELLED',
                    'ACTION_REEVALUATED',
                  ].includes(ev.type)
                "
              >
                · {{ t('decision.label.' + ev.action) }}
              </template>
            </td>
            <td>{{ ev.other ? names[ev.other] : '—' }}</td>
            <td>{{ outcome(ev) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="!events.length">{{ t('decision.eventFilters.empty') }}</p>
    </div>
  </div>
</template>
