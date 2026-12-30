import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { loadFootballDatabase, validateDatabase } from '@/football'

import type { DatabaseSnapshot, FootballDatabase, SeasonId, ValidationIssue } from '@/football'

/** Загружает неизменяемый репозиторий, связывает сезон со срезом и хранит последнюю диагностику. */
export const useDatabaseStore = defineStore('footballDatabase', () => {
  const db = shallowRef<FootballDatabase>()
  const point = shallowRef<DatabaseSnapshot>()
  const issues = shallowRef<ValidationIssue[]>([])
  const validationRuns = ref(0)
  const isLoading = ref(false)
  const failed = ref(false)
  const errors = computed(() => issues.value.filter(issue => issue.severity === 'ERROR').length)
  const warnings = computed(() => issues.value.filter(issue => issue.severity === 'WARNING').length)
  const seasons = computed(() => {
    const repository = db.value
    if (!repository) return []
    return repository
      .getAvailableSeasons()
      .map(season => ({
        ...season,
        points: repository.getAvailableStartPoints(season.id),
      }))
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
  })
  const season = computed(() => seasons.value.find(s => s.id === point.value?.seasonId))
  const seasonId = computed({
    get: () => season.value?.id,
    set: (id: SeasonId | undefined) => {
      point.value = seasons.value.find(s => s.id === id)?.points[0]
    },
  })

  /** Повторяет проверку загруженной версии без повторного чтения пакетов. */
  const validate = () => {
    if (!db.value) return
    issues.value = validateDatabase(db.value.data)
    validationRuns.value++
  }
  /** Выбирает первый доступный срез только при отсутствии блокирующих ошибок. */
  const load = async () => {
    if (isLoading.value || db.value) return
    isLoading.value = true
    failed.value = false
    try {
      db.value = await loadFootballDatabase()
      validate()
      if (!errors.value) point.value = seasons.value.find(s => s.points.length)?.points[0]
    } catch {
      db.value = undefined
      failed.value = true
    } finally {
      isLoading.value = false
    }
  }
  return {
    db,
    point,
    issues,
    validationRuns,
    isLoading,
    failed,
    errors,
    warnings,
    seasons,
    season,
    seasonId,
    validate,
    load,
  }
})
