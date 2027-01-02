<script setup lang="ts">
/** Переключает режимы лаборатории, сохраняя черновик диагностики и результаты экспериментов. */
import { storeToRefs } from 'pinia'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import DiagnosticNav from '@/components/football/DiagnosticNav.vue'
import FootballLayout from '@/components/layout/FootballLayout.vue'
import DecisionDiagnostics from '@/views/football/DecisionDiagnostics.vue'
import ExperimentLab from '@/views/football/ExperimentLab.vue'

import { useDatabaseStore } from '@/stores/football/database'
import { useSettingsStore } from '@/stores/settings'

import '@/views/football/decision.css'

const emit = defineEmits<{ help: [] }>()
const { t } = useI18n()
const database = useDatabaseStore()
const { db, failed } = storeToRefs(database)
const { developer } = storeToRefs(useSettingsStore())
const diagnostics = ref<InstanceType<typeof DecisionDiagnostics>>()
const modes = ['experiments', 'diagnostics'] as const

/** Передаёт справку активному режиму, если он использует собственный набор команд. */
const showHelp = () => {
  if (developer.value.decisionMode === 'diagnostics' && diagnostics.value)
    diagnostics.value.toggleHelp()
  else emit('help')
}

onMounted(() => {
  if (developer.value.showTools) void database.load()
})
</script>
<template>
  <FootballLayout
    active="validation"
    @help="showHelp"
    @search="$router.push({ name: 'football-players' })"
  >
    <p v-if="!developer.showTools">{{ t('decision.disabled') }}</p>
    <div v-else-if="failed" role="alert">
      {{ t('football.couldNotLoadTheFootballDatabase') }}
      <button @click="database.load()">{{ t('menu.retry') }}</button>
    </div>
    <p v-else-if="!db" role="status">{{ t('football.loadingFootballDatabase') }}</p>
    <div
      v-else
      class="decision-lab tw:grid tw:h-full tw:min-h-0 tw:grid-rows-[auto_minmax(0,1fr)] tw:gap-2"
    >
      <DiagnosticNav active="lab">
        <div role="group" :aria-label="t('decision.title')" class="tw:flex tw:gap-1">
          <button
            v-for="key in modes"
            :key="key"
            :aria-pressed="developer.decisionMode === key"
            @click="developer.decisionMode = key"
          >
            {{ t('decision.nav.' + key) }}
          </button>
        </div>
      </DiagnosticNav>
      <div v-show="developer.decisionMode === 'experiments'" class="tw:min-h-0 tw:overflow-auto">
        <ExperimentLab :active="developer.decisionMode === 'experiments'" />
      </div>
      <KeepAlive>
        <DecisionDiagnostics v-if="developer.decisionMode === 'diagnostics'" ref="diagnostics" />
      </KeepAlive>
    </div>
  </FootballLayout>
</template>
