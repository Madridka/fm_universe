import type { Vector3Tuple } from 'three'
import { pitch } from './pitch.config'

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
