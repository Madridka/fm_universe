import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'

import { experiment } from '@/football/simulation/experiments'

import type { ExperimentInput, ExperimentResult } from '@/football/simulation/experiments'

/** Управляет только ходом опыта и последним полным отчётом. Снимки не становятся реактивными. */
export const useExperimentsStore = defineStore('footballExperiments', () => {
  const report = shallowRef<ExperimentResult>()
  const running = ref(false)
  const progress = ref(0)
  const error = ref(false)
  let active: AbortController | undefined
  /** Отменяет неопубликованную серию и освобождает обработчики. */
  const cancel = () => {
    active?.abort()
    active = undefined
    progress.value = 0
    running.value = false
  }
  /** Удаляет отчёт при закрытии лаборатории или смене эксперимента. */
  const clear = () => {
    cancel()
    report.value = undefined
    error.value = false
  }
  /** Публикует только последний завершившийся запуск. */
  const run = async (input: ExperimentInput) => {
    cancel()
    const controller = new AbortController()
    active = controller
    running.value = true
    error.value = false
    try {
      const result = await experiment(input, controller.signal, (done, total) => {
        progress.value = done / total
      })
      if (!controller.signal.aborted) report.value = result
    } catch {
      if (!controller.signal.aborted) error.value = true
    } finally {
      if (active === controller) cancel()
    }
  }
  return { report, running, progress, error, cancel, clear, run }
})
