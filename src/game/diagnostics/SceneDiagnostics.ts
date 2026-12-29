import { Mesh, type WebGLRenderer } from 'three'
import { lighting } from '../config/lighting.config'
import type { createScene } from '../core/Scene'

export { inventory, type CategoryStats, type Inventory } from './Inventory'

export const layers = {
  stadium: 'Весь стадион',
  stands: 'Трибуны и кресла',
  structures: 'Основание и фермы',
  roof: 'Кровля и прожекторы',
  audience: 'Зрители',
  boards: 'Рекламные панели',
  grass: 'Газон',
  grassDetail: 'Текстура и ворс газона',
  markings: 'Разметка поля',
  goals: 'Ворота и сетки',
  equipment: 'Мяч и угловые флаги',
  shadows: 'Карта теней и контактные тени',
  lights: 'Заполняющий и полусферический свет',
  players: 'Футболисты',
  hair: 'Волосы · видимость',
  beard: 'Борода · видимость',
  face: 'Детали лица · только окраска',
  accessories: 'Повязки, напульсники и тейпы',
  gloves: 'Вратарские перчатки',
  extras: 'Термобельё и полевые перчатки',
} as const

type Switches = Record<keyof typeof layers, boolean>
export type RenderOptions = Switches & {
  scale: 1 | 0.75 | 0.5 | 0.25
  pixelRatioLimit: number
}

export const defaultOptions: RenderOptions = {
  ...(Object.fromEntries(Object.keys(layers).map((key) => [key, true])) as Switches),
  scale: 1,
  pixelRatioLimit: lighting.pixelRatioLimit,
}

// Применяется при изменениях состава и настроек, никогда в покадровом обходе.
// Остановкой обновлений всей команды управляет владелец её моделей в Game.
export function applySceneOptions(
  world: Omit<ReturnType<typeof createScene>, 'updateStadium'>,
  renderer: Pick<WebGLRenderer, 'shadowMap'>,
  options: RenderOptions,
) {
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

  world.equipment.traverse((object) => {
    if (object instanceof Mesh && object.name === 'Contact shadow')
      object.material.visible = shadows && (grass || stadium)
  })
}
