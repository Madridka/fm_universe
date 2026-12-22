import { pitch } from '../config/pitch.config'

export interface PlayerAppearance {
  height: number
  weight: number
  bodyType: 'slim' | 'normal' | 'athletic'
  skinColor: string
  hairColor: string
  hairstyle: 'short' | 'bald'
}

export interface PlayerKit {
  shirtColor: string
  shortsColor: string
  socksColor: string
  bootsColor: string
  accentColor: string
  numberColor: string
  shirtNumber: number
  shirtName: string
}

export interface PlayerConfig {
  appearance: PlayerAppearance
  kit: PlayerKit
}

export const playerConfig: PlayerConfig = {
  appearance: {
    height: 1.85,
    weight: 80,
    bodyType: 'athletic',
    skinColor: '#c98b63',
    hairColor: '#241b17',
    hairstyle: 'short',
  },
  kit: {
    shirtColor: '#f5f5f5',
    shortsColor: '#f5f5f5',
    socksColor: '#f5f5f5',
    bootsColor: '#191919',
    accentColor: '#c6a15b',
    numberColor: '#161616',
    shirtNumber: 7,
    shirtName: 'PLAYER',
  },
}

export const playerStart = { x: pitch.circleRadius + 0.6, z: 0, yaw: 2.45 }
