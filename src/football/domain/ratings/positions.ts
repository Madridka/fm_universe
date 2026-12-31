import type { Position } from '@/football/domain/history'

export type PositionGroup = 'GK' | 'DF' | 'MF' | 'FW'
export type PlayingPosition = Exclude<Position, 'DF' | 'MF' | 'FW' | 'CF'>
export type RatedPosition = PlayingPosition
export type PositionAvailability = 'PRIMARY' | 'SECONDARY' | 'RELATED' | 'UNFAMILIAR'

export const POSITION_THRESHOLDS = {
  established: 85,
  adaptable: 50,
  relativeAbility: 0.8,
} as const

const POSITION_GROUPS = {
  GK: 'GK',
  CB: 'DF',
  LB: 'DF',
  RB: 'DF',
  LWB: 'DF',
  RWB: 'DF',
  DM: 'MF',
  CM: 'MF',
  AM: 'MF',
  LM: 'MF',
  RM: 'MF',
  LW: 'FW',
  RW: 'FW',
  SS: 'FW',
  ST: 'FW',
} as const satisfies Record<PlayingPosition, PositionGroup>

export const RATED_POSITIONS = Object.keys(POSITION_GROUPS) as readonly PlayingPosition[]

/** Различает конкретную позицию на поле и укрупнённую строку протокола. */
export const isPlayingPosition = (value: unknown): value is PlayingPosition =>
  typeof value === 'string' && Object.hasOwn(POSITION_GROUPS, value)

/** Возвращает линию игрока без обратного предположения о позиции внутри линии. */
export const getPositionGroup = (position: PlayingPosition): PositionGroup =>
  POSITION_GROUPS[position]

/** Принимает прежний код центрфорварда. Из одной линии конкретная позиция неизвестна. */
export const normalizePosition = (position?: Position): PlayingPosition | undefined => {
  if (position === 'CF') return 'ST'
  return isPlayingPosition(position) ? position : undefined
}

export const RELATED_POSITIONS: Readonly<Record<PlayingPosition, readonly PlayingPosition[]>> = {
  GK: [],
  CB: ['DM', 'LB', 'RB'],
  LB: ['LWB', 'CB', 'LM'],
  RB: ['RWB', 'CB', 'RM'],
  LWB: ['LB', 'LM', 'LW'],
  RWB: ['RB', 'RM', 'RW'],
  DM: ['CM', 'CB'],
  CM: ['DM', 'AM', 'LM', 'RM'],
  AM: ['CM', 'SS', 'LW', 'RW'],
  LM: ['LW', 'LWB', 'CM', 'AM'],
  RM: ['RW', 'RWB', 'CM', 'AM'],
  LW: ['LM', 'RW', 'SS', 'ST', 'AM'],
  RW: ['RM', 'LW', 'SS', 'ST', 'AM'],
  SS: ['ST', 'AM', 'LW', 'RW'],
  ST: ['SS', 'LW', 'RW'],
}
