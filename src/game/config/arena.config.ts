import { pitch } from '@/game/config/pitch.config'
import { stadium } from '@/game/config/stadium.config'

export const boards = {
  x: pitch.length / 2 + 4.5,
  z: pitch.width / 2 + 4.5,
  cornerCut: 4.5,
  benchEntry: 22,
  bottom: 0.06,
  height: 1.02,
  depth: 0.2,
  moduleWidth: 18,
  casing: 0x121a31,
  navy: '#071842',
  teal: '#00768c',
  accent: '#16f6df',
  brand: 'fm_universe',
}

export const roof = {
  inner: stadium.baseRadius + 6,
  outer: stadium.outerRadius + 1,
  ridge: stadium.wallHeight + 6.4,
  eave: stadium.wallHeight + 2.4,
  trussDepth: 2.45,
  panel: 0x273350,
  seam: 0x465577,
  steel: 0x909db5,
  trim: 0xd4e1f3,
  edges: 0x12244a,
  lamp: { width: 7.8, height: 1.72, columns: 10, rows: 2, case: 0x354262, tilt: 0.47 },
}
