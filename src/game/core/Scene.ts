import {
  InstancedMesh,
  Light,
  Mesh,
  Scene,
  Texture,
  type Material,
  type BufferGeometry,
  type Object3D,
} from 'three'
import { addLighting } from '../lighting/Lighting'
import { createBoards } from '../stadium/AdvertisingBoards'
import { createStands } from '../stadium/Stands'
import { createRoof } from '../stadium/Roof'
import { createPitch } from '../world/Pitch'
import { createEquipment } from '../world/Equipment'

export function createScene(options?: { animateAudience: boolean; animateBoards: boolean }) {
  const scene = new Scene()
  const lights = addLighting(scene)
  const { boards, panel } = createBoards()
  boards.name = 'Advertising'
  const crowdTime = options?.animateAudience ? { value: 0 } : undefined
  const { stands, audience, floor } = createStands(crowdTime)
  const pitch = createPitch()
  const equipment = createEquipment()
  const { canopy, supports } = createRoof()
  scene.add(pitch.mesh, equipment, boards, floor, stands, audience, canopy, supports)
  function updateStadium(delta: number) {
    if (crowdTime && audience.visible) crowdTime.value += delta
    if (options?.animateBoards && boards.visible)
      panel.offset.x = (panel.offset.x + 0.12 * delta) % 1
  }
  return {
    scene,
    ...lights,
    boards,
    stands,
    audience,
    floor,
    pitch,
    equipment,
    canopy,
    supports,
    updateStadium,
  }
}

export function disposeResources(scene: Scene, players: Object3D[] = []) {
  const resources = new Set<BufferGeometry | Material | Texture>()
  function collect(object: Object3D) {
    if (object instanceof Light) object.dispose()
    if (object instanceof InstancedMesh) object.dispose()
    if (!(object instanceof Mesh)) return
    resources.add(object.geometry)
    const materials: Material[] = Array.isArray(object.material)
      ? object.material
      : [object.material]
    for (const material of materials) {
      if (resources.has(material)) continue
      resources.add(material)
      for (const value of Object.values(material)) {
        if (value instanceof Texture) resources.add(value)
      }
    }
  }
  scene.traverse(collect)
  for (const player of players) {
    if (!player.parent) player.traverse(collect)
  }
  for (const resource of resources) resource.dispose()
}
