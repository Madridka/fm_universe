import { i18n } from '@/i18n'

import footballRu from '@/locales/ru/football.json'

import type { FootballDatabase, VerificationStatus } from '@/football'

/** Форматирует игровую дату в UTC без сдвига дня. */
export const displayDate = (date?: string) => {
  return date
    ? new Intl.DateTimeFormat(i18n.global.locale.value, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(date + 'T00:00:00Z'))
    : '—'
}

export const statusNames: Record<VerificationStatus, string> = {
  VERIFIED: footballRu.verified,
  PARTIAL: footballRu.partial,
  UNVERIFIED: footballRu.unverified,
  TEST_FIXTURE: footballRu.test,
}

/** Собирает клубы и составы на дату. */
export const clubsAtDate = (db: FootballDatabase, date: string) => {
  return db.data.clubs.flatMap(club => {
    const snapshot = db.getClubSnapshot(club.id, date)
    if (!snapshot) return []
    const name = snapshot.displayName ?? club.name
    const squad = db.getClubSquadAtDate(club.id, date)
    return [{ club, name, snapshot, squad }]
  })
}

export type ClubRow = ReturnType<typeof clubsAtDate>[number]
