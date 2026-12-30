import { createDefaultProfile, GOALKEEPER_IDS, setAttribute } from '@/football/domain/attributes'

import type {
  AbilityId,
  PlayerAttributeProfile,
  SpecialSkillId,
  TendencyId,
} from '@/football/domain/attributes'

// Авторские тестовые данные проекта. Столбцы соответствуют игрокам в COLUMNS.
const COLUMNS = { modric: 0, kroos: 1, casemiro: 2 } as const
const MIDFIELDERS = {
  firstTouch: [96, 95, 78],
  ballControl: [96, 94, 77],
  dribbling: [91, 80, 68],
  shortPassing: [96, 98, 84],
  longPassing: [94, 99, 83],
  crossing: [86, 91, 62],
  finishing: [76, 78, 72],
  longShots: [85, 91, 84],
  shotPower: [80, 88, 91],
  heading: [58, 65, 87],
  standingTackle: [76, 72, 96],
  slidingTackle: [72, 68, 94],
  shielding: [90, 86, 88],
  curve: [92, 96, 74],
  freeKicks: [81, 89, 67],
  penalties: [85, 83, 72],
  corners: [89, 96, 54],
  acceleration: [82, 63, 70],
  sprintSpeed: [76, 65, 72],
  agility: [95, 75, 69],
  balance: [94, 84, 83],
  strength: [66, 76, 93],
  stamina: [94, 87, 94],
  jumping: [62, 69, 88],
  repeatedSprints: [88, 73, 89],
  recovery: [90, 85, 89],
  vision: [97, 98, 81],
  scanning: [98, 98, 88],
  decisionSpeed: [97, 96, 86],
  decisions: [96, 98, 89],
  anticipation: [95, 95, 96],
  offTheBall: [91, 88, 78],
  defensivePositioning: [82, 80, 98],
  creativity: [97, 93, 68],
  concentration: [93, 96, 93],
  tacticalAwareness: [97, 98, 97],
  composure: [97, 99, 88],
  marking: [73, 69, 95],
  reactions: [94, 90, 94],
  riskTaking: [77, 56, 32],
  tempoPreference: [82, 54, 50],
  holdBall: [82, 56, 28],
  dribbleFrequency: [75, 22, 15],
  oneTouchPlay: [78, 91, 72],
  switchPlay: [71, 97, 52],
  throughBalls: [88, 79, 31],
  longShotFrequency: [42, 59, 54],
  forwardRuns: [72, 39, 33],
  coverTeammates: [72, 68, 98],
  tackleIntensity: [48, 43, 93],
  roaming: [88, 52, 24],
  dropDeep: [78, 95, 80],
  cutInside: [75, 66, 62],
  stayWide: [56, 48, 20],
  pressingFrequency: [81, 52, 89],
  crossFrequency: [47, 51, 18],
  shootingFrequency: [45, 50, 39],
} satisfies Partial<Record<AbilityId | TendencyId, [number, number, number]>>

const SKILLS = {
  modric: {
    outsideFootPass: 96,
    disguisedPass: 91,
    pressResistantTurn: 94,
    directionalFirstTouch: 95,
    bodyFeint: 90,
  },
  kroos: { drivenLongPass: 98, disguisedPass: 88, directionalFirstTouch: 93, volley: 84 },
  casemiro: { volley: 80, drivenLongPass: 81, directionalFirstTouch: 73 },
} satisfies Record<keyof typeof COLUMNS, Partial<Record<SpecialSkillId, number>>>

const KEEPER = {
  gkReflexes: 92,
  gkDiving: 89,
  gkHandling: 88,
  gkPositioning: 90,
  gkOneOnOnes: 87,
  gkAerialReach: 84,
  reactions: 88,
  concentration: 85,
  decisions: 82,
  shortPassing: 72,
  longPassing: 74,
  finishing: 18,
  offTheBall: 25,
  heading: 35,
} satisfies Partial<Record<AbilityId, number>>

/** Собирает независимый тестовый профиль для импорта в конкретный исторический пакет. */
export const createTestProfile = (id: keyof typeof COLUMNS | 'keeper'): PlayerAttributeProfile => {
  const profile = createDefaultProfile()
  profile.source = 'TEST_FIXTURE'
  if (id === 'keeper') {
    for (const key of GOALKEEPER_IDS) profile.abilities[key] = 86
    Object.assign(profile.abilities, KEEPER)
  } else {
    const column = COLUMNS[id]
    for (const key of Object.keys(MIDFIELDERS) as (keyof typeof MIDFIELDERS)[]) {
      setAttribute(profile, key, MIDFIELDERS[key][column], 'TEST_FIXTURE')
    }
    profile.specialSkills = { ...SKILLS[id] }
  }
  return profile
}
