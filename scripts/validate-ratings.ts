import { loadFootballData } from '@/data/football'
import { createFootballDatabase } from '@/football/database/repository'
import { validateDatabase } from '@/football/database/validation'
import { resolvePlayerProfile } from '@/football/domain/generation'
import { calibrateRating, getPositionAssessment } from '@/football/domain/ratings'

const data = await loadFootballData()
const errors = validateDatabase(data).filter(issue => issue.severity === 'ERROR')
if (errors.length) {
  console.error('DATA_INTEGRITY_ERROR')
  console.table(errors)
  process.exitCode = 1
} else {
  const db = createFootballDatabase(data)
  const rows = data.playerSnapshots.map(snapshot => {
    const { playerId, seasonId, effectiveFrom } = snapshot
    const age = db.getPlayerAgeAtDate(playerId, effectiveFrom)
    const profile = resolvePlayerProfile(snapshot, age)
    const { primaryPosition, referenceRating } = profile
    if (!primaryPosition) throw new RangeError(snapshot.id)
    const { abilityRating, positionalRating, performanceRange } = getPositionAssessment(
      profile,
      primaryPosition,
    )
    const { difference, status } = calibrateRating(positionalRating, referenceRating)
    return {
      player: db.getPlayerById(playerId)?.displayName ?? playerId,
      season: db.getSeason(seasonId)?.displayName ?? seasonId,
      date: effectiveFrom,
      position: primaryPosition,
      source: profile.source,
      reference: Array.isArray(referenceRating)
        ? referenceRating.join('–')
        : (referenceRating ?? '—'),
      abilityRating: abilityRating.toFixed(2),
      positionalRating: positionalRating.toFixed(2),
      performance: `${performanceRange.lowerBound}–${performanceRange.upperBound}`,
      difference: difference?.toFixed(2) ?? '—',
      status,
    }
  })
  console.table(rows)
  console.log({ calibrationIssues: rows.filter(row => row.status !== 'OK').length })
}
