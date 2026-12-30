import type { FootballDatabase, VerificationStatus } from '../../football'

export function displayDate(date?: string) {
  return date ? date.split('-').reverse().join('.') : '—'
}

export const statusNames: Record<VerificationStatus, string> = {
  VERIFIED: 'Проверено',
  PARTIAL: 'Частично',
  UNVERIFIED: 'Не проверено',
  TEST_FIXTURE: 'Тест',
}

export function clubsAtDate(db: FootballDatabase, date: string) {
  return db.data.clubs.flatMap((club) => {
    const snapshot = db.getClubSnapshot(club.id, date)
    if (!snapshot) return []
    const name = snapshot.displayName ?? club.name
    const squad = db.getClubSquadAtDate(club.id, date)
    return [{ club, name, snapshot, squad }]
  })
}

export type ClubRow = ReturnType<typeof clubsAtDate>[number]
