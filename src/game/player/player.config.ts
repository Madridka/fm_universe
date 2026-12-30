import { pitch } from '@/game/config/pitch.config'
import { defaultKit } from '@/game/player/kit/config'

import sceneRu from '@/locales/ru/scene.json'

import type { FootballKitConfig } from '@/game/player/kit/config'

export const bodyTypes = ['slim', 'normal', 'athletic', 'strong', 'stocky'] as const
export const faceShapes = ['oval', 'round', 'square', 'long', 'wide', 'narrow'] as const
export const jawShapes = ['standard', 'wide', 'narrow', 'square'] as const
export const noseShapes = ['standard', 'narrow', 'wide', 'long'] as const
export const eyebrowStyles = ['standard', 'thin', 'thick', 'straight', 'arched'] as const
export const hairStyles = [
  'bald',
  'buzzCut',
  'short',
  'shortFade',
  'sidePart',
  'slickBack',
  'spiky',
  'medium',
  'messy',
  'curlyShort',
  'curlyMedium',
  'afro',
  'mohawk',
  'long',
  'ponytail',
  'manBun',
  'receding',
] as const
export const beardStyles = [
  'clean',
  'stubble',
  'heavyStubble',
  'shortBeard',
  'fullBeard',
  'goatee',
  'mustache',
  'mustacheGoatee',
] as const
export const sleeveTypes = ['short', 'long'] as const
export const wristbandTypes = ['none', 'white', 'black', 'colored'] as const
export const gloveDesigns = ['classic', 'modern', 'minimal'] as const
export const sockHeights = ['low', 'standard', 'high'] as const
export const armSides = ['left', 'right'] as const

export type BodyType = (typeof bodyTypes)[number]
export type FaceShape = (typeof faceShapes)[number]
export type JawShape = (typeof jawShapes)[number]
export type NoseShape = (typeof noseShapes)[number]
export type EyebrowStyle = (typeof eyebrowStyles)[number]
export type HairStyle = (typeof hairStyles)[number]
export type BeardStyle = (typeof beardStyles)[number]
export type SleeveType = (typeof sleeveTypes)[number]
export type WristbandType = (typeof wristbandTypes)[number]

export const skinTones = [
  '#f6dccd',
  '#efcbb6',
  '#e9bfa5',
  '#dfae8d',
  '#d69d7c',
  '#c98b63',
  '#b97e5b',
  '#a96f51',
  '#935e43',
  '#7d503a',
  '#684130',
  '#573529',
  '#492d24',
  '#38231e',
] as const
export const hairColors = [
  '#151315',
  '#241b17',
  '#493124',
  '#785236',
  '#6d573f',
  '#9c8058',
  '#d8b576',
  '#ebdbb9',
  '#a24d29',
  '#aca9a3',
] as const
export const eyeColors = ['#372620', '#69442b', '#996738', '#5590b7', '#567e52', '#7d8e96'] as const
export const bootsColors = [
  '#191919',
  '#f7f7f5',
  '#d42735',
  '#2153c2',
  '#f5d225',
  '#f56b18',
  '#21aa64',
  '#ed5794',
  '#c6a15b',
  '#a6b0bd',
] as const

// Поправки относительно пресета телосложения. Пределы симметричны относительно нуля.
export const shoulderFields = {
  width: { title: sceneRu.shoulderWidth, limit: 10, unit: sceneRu.mmPerSide },
  slope: { title: sceneRu.shoulderSlope, limit: 8, unit: sceneRu.mm },
  deltoid: { title: sceneRu.deltoidVolume, limit: 8, unit: '%' },
  sleeveAllowance: { title: sceneRu.sleeveVolume, limit: 4, unit: sceneRu.mm },
} as const

// Индивидуальные настройки храним в прежнем поле accessories.
// Смена командного дизайна или роли не меняет ни одно из этих значений.
export interface PlayerAccessories {
  sleeveType: SleeveType
  goalkeeperSleeveType: SleeveType
  bootsColor: string
  bootsSecondary: string
  bootsSole: string
  bootsLaces: string
  bootsDetail: string
  wristbandLeft: WristbandType
  wristbandRight: WristbandType
  wristbandColor: string
  wristbandWidth: number
  tapeLeft: boolean
  tapeRight: boolean
  tapeLeftColor: string
  tapeRightColor: string
  tapeLeftWidth: number
  tapeRightWidth: number
  captain: boolean
  captainSide: (typeof armSides)[number]
  captainColor: string
  captainSecondary: string
  captainLetter: boolean
  captainInk: string
  thermal: boolean
  thermalLinked: boolean
  thermalColor: string
  fieldGloves: boolean
  fieldGloveColor: string
  gloveDesign: (typeof gloveDesigns)[number]
  glovePrimary: string
  gloveSecondary: string
  glovePalm: string
  gloveStrap: string
  gloveDetail: string
  sockHeight: (typeof sockHeights)[number]
}

export interface PlayerAppearance {
  height: number
  weight: number
  bodyType: BodyType
  shoulders: Record<keyof typeof shoulderFields, number>
  skinTone: string
  face: {
    shape: FaceShape
    jaw: JawShape
    nose: NoseShape
    eyebrows: EyebrowStyle
    eyeColor: string
  }
  hair: { style: HairStyle; color: string }
  beard: { style: BeardStyle; color: string }
  accessories: PlayerAccessories
}

export interface PlayerKit {
  design: FootballKitConfig
  shirtNumber: number
  shirtName: string
  goalkeeper?: boolean
}

/** Параметры визуальной модели футболиста для построения сцены. */
export interface PlayerConfig {
  appearance: PlayerAppearance
  kit: PlayerKit
}

/** Выбирает длину рукава по роли. */
export const sleeveTypeFor = ({ appearance: { accessories }, kit }: PlayerConfig): SleeveType => {
  return kit.goalkeeper ? accessories.goalkeeperSleeveType : accessories.sleeveType
}

export const baseAppearance: PlayerAppearance = {
  height: 1.85,
  weight: 80,
  bodyType: 'athletic',
  shoulders: { width: 0, slope: 0, deltoid: 0, sleeveAllowance: 0 },
  skinTone: '#c98b63',
  face: {
    shape: 'oval',
    jaw: 'standard',
    nose: 'standard',
    eyebrows: 'standard',
    eyeColor: '#69442b',
  },
  hair: { style: 'short', color: '#241b17' },
  beard: { style: 'clean', color: '#241b17' },
  accessories: {
    sleeveType: 'short',
    goalkeeperSleeveType: 'long',
    bootsColor: '#191919',
    bootsSecondary: '#323439',
    bootsSole: '#111117',
    bootsLaces: '#70727c',
    bootsDetail: '#4b4f58',
    wristbandLeft: 'none',
    wristbandRight: 'none',
    wristbandColor: '#21b4aa',
    wristbandWidth: 55,
    tapeLeft: false,
    tapeRight: false,
    tapeLeftColor: '#f5f5f5',
    tapeRightColor: '#f5f5f5',
    tapeLeftWidth: 23,
    tapeRightWidth: 23,
    captain: false,
    captainSide: 'left',
    captainColor: '#ffd22e',
    captainSecondary: '#191919',
    captainLetter: true,
    captainInk: '#191919',
    thermal: false,
    thermalLinked: true,
    thermalColor: '#161616',
    fieldGloves: false,
    fieldGloveColor: '#1b1b20',
    gloveDesign: 'modern',
    glovePrimary: '#f4f4f2',
    gloveSecondary: '#233249',
    glovePalm: '#e5e3d6',
    gloveStrap: '#111928',
    gloveDetail: '#d3fc31',
    sockHeight: 'standard',
  },
}

export const playerConfig: PlayerConfig = {
  appearance: baseAppearance,
  kit: {
    design: defaultKit,
    shirtNumber: 7,
    shirtName: 'PLAYER',
  },
}

export const playerStart = { x: pitch.circleRadius + 0.6, z: 0, yaw: 2.45 }
