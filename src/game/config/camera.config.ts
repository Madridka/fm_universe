import { pitch } from '@/game/config/pitch.config'
import { stadium } from '@/game/config/stadium.config'

import controlsRu from '@/locales/ru/controls.json'
import editorRu from '@/locales/ru/editor.json'
import sceneRu from '@/locales/ru/scene.json'

import type { Vector3Tuple } from 'three'

type CameraPreset = {
  name: string
  position: Vector3Tuple
  target: Vector3Tuple
  fov: number
}

const end = pitch.length / 2
const side = pitch.width / 2

export const cameras: CameraPreset[] = [
  { name: 'Broadcast', position: [0, 19.5, 56.5], target: [24.8, -1.15, 0], fov: 32 },
  { name: 'Tactical', position: [0, 96, 38], target: [0, 0, 4.8], fov: 44 },
  { name: 'Behind Goal', position: [-end - 3.9, 3.35, 2.65], target: [-25, 0.6, -2.5], fov: 60 },
  { name: 'Corner', position: [end + 1.8, 1.38, side + 3.45], target: [29, 3.4, 0], fov: 50 },
  { name: 'Free', position: [-0.78, 0.255, 0.44], target: [0, 0.24, 0.265], fov: 62 },
  // В локальных осях игрока, расстояния заданы в долях его роста.
  { name: 'Player Preview', position: [0, 0.73, 1.82], target: [0, 0.5, 0], fov: 35 },
  { name: 'Team Preview', position: [0, 0, 1], target: [0, 0, 0], fov: 32 },
]

export const testCameras = {
  Broadcast: { ...cameras[0], target: [0, 0, 0], fov: 36 },
  Tactical: cameras[1],
  'Full stadium': { name: 'Full stadium', position: [0, 218, 70], target: [0, 15, 0], fov: 65 },
  'Pitch level': {
    name: 'Pitch level',
    position: [0, 1.45, pitch.length * 0.05],
    target: [0, 1, 0],
    fov: 70,
  },
  Free: cameras[4],
  Character: { ...cameras[5], name: 'Character' },
  'All 22': { name: 'All 22', position: [0, 34, 43], target: [0, 0, 0], fov: 50 },
} satisfies Record<string, CameraPreset>
export type TestCamera = keyof typeof testCameras
export const testCameraNames = Object.keys(testCameras) as TestCamera[]

export const movementViews = {
  broadcast: sceneRu.broadcast,
  tactical: sceneRu.overhead,
  back: sceneRu.rear,
  field: controlsRu.pitchLevel,
  free: sceneRu.free,
  front: sceneRu.front,
  all: sceneRu.all22,
  side: sceneRu.side,
  close: editorRu.closeUp,
}
export type MovementView = keyof typeof movementViews

// Половины габаритов для расчёта угла обзора с учётом пропорций окна.
export const testBounds = {
  'Full stadium': [
    stadium.centerX + stadium.outerRadius + 1,
    stadium.wallHeight + 8,
    stadium.centerZ + stadium.outerRadius + 1,
  ],
  'All 22': [end, 2.25, side * 0.83],
}

export const optics = {
  near: 0.09,
  far: 550,
  maxDistance: 210,
  minDistance: 0.32,
  zoomSpeed: 3.6,
  preview: { minDistance: 0.44, maxDistance: 8, zoomSpeed: 2, minAspect: 0.4 },
  damping: 0.16,
  tacticalMargin: 1.205,
  portraitFovLimit: 83,
}
