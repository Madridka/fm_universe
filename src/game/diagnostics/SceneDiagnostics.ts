import { Mesh } from 'three'

import { lighting } from '@/game/config/lighting.config'

import equipmentRu from '@/locales/ru/equipment.json'
import footballRu from '@/locales/ru/football.json'
import laboratoryRu from '@/locales/ru/laboratory.json'
import sceneRu from '@/locales/ru/scene.json'
import settingsRu from '@/locales/ru/settings.json'

import type { createScene } from '@/game/core/Scene'
import type { WebGLRenderer } from 'three'

export { inventory, type CategoryStats, type Inventory } from '@/game/diagnostics/Inventory'

export const layers = {
  stadium: sceneRu.entireStadium,
  stands: sceneRu.standsAndSeats,
  structures: sceneRu.baseAndTrusses,
  roof: sceneRu.roofAndFloodlights,
  audience: settingsRu.crowd,
  boards: laboratoryRu.advertisingBoards,
  grass: sceneRu.turf,
  grassDetail: sceneRu.grassTextureAndBlades,
  markings: sceneRu.pitchMarkings,
  goals: sceneRu.goalsAndNets,
  equipment: sceneRu.ballAndCornerFlags,
  shadows: sceneRu.shadowMapAndContactShadows,
  lights: sceneRu.fillAndHemisphereLights,
  players: footballRu.players,
  hair: sceneRu.hairVisibility,
  beard: sceneRu.beardVisibility,
  face: sceneRu.faceDetailsColourOnly,
  accessories: sceneRu.armbandsWristbandsAndTape,
  gloves: equipmentRu.goalkeeperGloves,
  extras: sceneRu.baseLayerAndOutfieldGloves,
} as const

type Switches = Record<keyof typeof layers, boolean>
export type RenderOptions = Switches & {
  scale: 1 | 0.75 | 0.5 | 0.25
  pixelRatioLimit: number
}

export const defaultOptions: RenderOptions = {
  ...(Object.fromEntries(Object.keys(layers).map(key => [key, true])) as Switches),
  scale: 1,
  pixelRatioLimit: lighting.pixelRatioLimit,
}

// Применяется при изменениях состава и настроек, никогда в покадровом обходе.
// Остановкой обновлений всей команды управляет владелец её моделей в Game.
/** Передаёт изменения качества объектам сцены. */
export const applySceneOptions = (
  world: Omit<ReturnType<typeof createScene>, 'updateStadium'>,
  renderer: Pick<WebGLRenderer, 'shadowMap'>,
  options: RenderOptions,
) => {
  const { stadium, shadows, grass, markings } = options
  world.dome.visible = stadium
  world.floor.visible = world.supports.visible = stadium && options.structures
  world.canopy.visible = stadium && options.roof
  world.stands.visible = stadium && options.stands
  world.audience.visible = stadium && options.audience
  world.boards.visible = stadium && options.boards
  world.rim.visible = world.hemisphere.visible = options.lights
  world.keyLight.castShadow = renderer.shadowMap.enabled = shadows

  const pitch = world.pitch
  pitch.mesh.visible = grass || markings
  pitch.layers.showGrass.value = grass
  pitch.layers.grassDetail.value = options.grassDetail
  pitch.layers.showMarkings.value = markings
  for (const item of world.equipment.children) {
    if (item.name === 'Goal') item.visible = options.goals
    else if (item.name === 'Team bench') item.visible = stadium
    else item.visible = options.equipment
  }

  world.equipment.traverse(object => {
    if (object instanceof Mesh && object.name === 'Contact shadow')
      object.material.visible = shadows && (grass || stadium)
  })
}
