import { isAttributeValue } from '@/football/domain/attributes/profile'

import type { ReferenceRating } from '@/football/domain/attributes'

export type CalibrationStatus = 'OK' | 'WARNING' | 'REVIEW_REQUIRED' | 'NOT_CALIBRATED'

export interface CalibrationResult {
  calculatedRating: number
  referenceRating?: ReferenceRating
  difference: number | null
  status: CalibrationStatus
}

/** Сравнивает готовый OVR с ближайшей границей ориентира, сохраняя знак отклонения. */
export const calibrateRating = (
  calculatedRating: number,
  referenceRating?: ReferenceRating,
): CalibrationResult => {
  if (!isAttributeValue(calculatedRating)) throw new RangeError('calculatedRating')
  if (referenceRating === undefined) {
    return { calculatedRating, referenceRating, difference: null, status: 'NOT_CALIBRATED' }
  }
  const [min, max] =
    typeof referenceRating === 'number' ? [referenceRating, referenceRating] : referenceRating
  if (!isAttributeValue(min) || !isAttributeValue(max) || min > max) {
    throw new RangeError('referenceRating')
  }
  const difference = calculatedRating - Math.max(min, Math.min(max, calculatedRating))
  // Снимаем только погрешность вычитания двоичных дробей на порогах 2 и 5.
  const distance = Math.abs(difference) - Number.EPSILON * 100
  const status = distance <= 2 ? 'OK' : distance <= 5 ? 'WARNING' : 'REVIEW_REQUIRED'
  return { calculatedRating, referenceRating, difference, status }
}
