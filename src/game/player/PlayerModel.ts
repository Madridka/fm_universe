import { Mesh, MeshStandardMaterial, SkinnedMesh, type BufferGeometry } from 'three'
import { createBodyGeometry } from './geometry/BodyGeometry'
import { createHairGeometry } from './geometry/HairGeometry'
import { createHeadGeometry } from './geometry/HeadGeometry'
import { createKitTexture } from './materials/KitTexture'
import { bindHeight, createRig } from './PlayerSkeleton'
import type { PlayerConfig, PlayerKit } from './player.config'

export type ShirtPrint = Pick<PlayerKit, 'shirtName' | 'shirtNumber'>

// Один набор буферов можно использовать для игроков с разными именами и номерами.
// Скелет, текстура с печатью и состояние отладки принадлежат конкретному игроку.
export class PlayerModel {
  private body?: BufferGeometry
  private readonly head: BufferGeometry
  private readonly hair?: BufferGeometry

  constructor(readonly config: PlayerConfig) {
    const { skinColor, hairColor, hairstyle } = config.appearance
    this.head = createHeadGeometry(skinColor, hairColor)
    if (hairstyle === 'short') this.hair = createHairGeometry(hairColor)
  }

  create(print?: ShirtPrint) {
    const { kit, appearance } = this.config
    const rig = createRig(appearance)
    this.body ??= createBodyGeometry(rig, this.config)
    const material = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
    })
    const cloth = material.clone()
    cloth.flatShading = true
    cloth.map = createKitTexture({ ...kit, ...print })
    const mesh = new SkinnedMesh(this.body, cloth)
    mesh.name = 'Body'
    mesh.add(rig.root)
    mesh.bind(rig.skeleton)
    mesh.scale.setScalar(appearance.height / bindHeight)
    // Только лицо использует локально настроенные нормали из HeadGeometry.
    const head = new Mesh(this.head, material)
    head.name = 'Face'
    rig.head.add(head)
    const parts = [mesh, head]
    const hair = this.hair && new Mesh(this.hair, material.clone())
    if (hair) {
      hair.material.flatShading = true
      hair.name = 'Hair'
      rig.head.add(hair)
      parts.push(hair)
    }
    let triangles = 0
    for (const part of parts) {
      triangles += part.geometry.index!.count / 3
      part.castShadow = true
    }
    const stats = {
      triangles,
      bones: rig.skeleton.bones.length,
      materials: new Set(parts.map((p) => p.material)).size,
      meshes: parts.length,
      height: appearance.height,
    }
    return { mesh, rig, hair, stats }
  }
}
