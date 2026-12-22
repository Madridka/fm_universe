import {
  InstancedMesh,
  Light,
  Mesh,
  Scene,
  Texture,
  type Material,
  type BufferGeometry,
} from 'three'
import { addLighting } from '../lighting/Lighting'
import { createBoards } from '../stadium/AdvertisingBoards'
import { createStands } from '../stadium/Stands'
import { createRoof } from '../stadium/Roof'
import { createPitch } from '../world/Pitch'
import { createEquipment } from '../world/Equipment'

export function createScene() {
  const scene = new Scene()
  addLighting(scene)
  scene.add(createPitch(), createEquipment(), createBoards(), createStands(), createRoof())
  return scene
}

export function disposeResources(scene: Scene) {
  const resources = new Set<BufferGeometry | Material | Texture>()
  scene.traverse((object) => {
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
  })
  for (const resource of resources) resource.dispose()
}
