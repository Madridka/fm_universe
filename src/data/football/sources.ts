import type { SourceMetadata } from '@/football/domain'

// Дата сверки локальной редакции. Никаких запросов к источникам при запуске.
const retrievedAt = '2026-12-29'

/** Определяет источник данных. */
export const source = (sourceName: string, sourceUrl: string, notes?: string): SourceMetadata => {
  return { sourceName, sourceUrl, retrievedAt, verificationStatus: 'VERIFIED', notes }
}

/** Формирует ссылку на профиль лиги. */
export const ligaProfile = (slug: string): SourceMetadata => {
  return source('LALIGA · профиль 2026/27', `https://www.laliga.com/en-GB/player/${slug}`)
}

export const edition: SourceMetadata = {
  sourceName: 'FM Universe · выборка клубов, лиг и УЕФА',
  retrievedAt,
  verificationStatus: 'PARTIAL',
  notes: 'Точечное покрытие. Есть сведения только о перечисленных футболистах и датах.',
}
