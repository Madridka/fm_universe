import {
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SkinnedMesh,
  type BufferGeometry,
} from 'three'
import { createBeardGeometry } from './geometry/BeardGeometry'
import { bodyGeometryKey, createBodyGeometry } from './geometry/BodyGeometry'
import { createHairGeometry } from './geometry/HairGeometry'
import { createHeadGeometry, recolorHead } from './geometry/HeadGeometry'
import { createKitTexture, kitTextureKey, updateKitColors } from './materials/KitTexture'
import { createRig } from './PlayerSkeleton'
import type { PlayerResources } from './PlayerResources'
import type { PlayerAppearance, PlayerConfig } from './player.config'

type Detail = Mesh<BufferGeometry, MeshStandardMaterial>

function detailSlots(resources: PlayerResources) {
  return { geometry: resources.geometry.slot(), material: resources.materials.slot() }
}

function faceKey({ face }: PlayerAppearance) {
  return [face.shape, face.jaw, face.nose, face.eyebrows].join('/')
}

function faceColors({ skinTone, face, hair }: PlayerAppearance) {
  return [skinTone, face.eyeColor, hair.color].join('/')
}

// Кости и изменяемые цвета лица принадлежат игроку. Буферы тела, волос,
// бороды, атлас формы и совместимые материалы делятся между экземплярами.
export class PlayerModel {
  readonly mesh: SkinnedMesh<BufferGeometry, MeshStandardMaterial>
  readonly head: Detail
  hair?: Detail
  beard?: Detail
  rig
  private readonly bodySlots
  private readonly hairSlots
  private readonly beardSlots
  private readonly headMaterial
  private readonly atlas
  private wireframe = false

  constructor(private config: PlayerConfig, resources: PlayerResources) {
    this.bodySlots = detailSlots(resources)
    this.hairSlots = detailSlots(resources)
    this.beardSlots = detailSlots(resources)
    this.headMaterial = resources.materials.slot()
    this.atlas = resources.textures.slot()
    this.rig = createRig(config.appearance)
    this.mesh = new SkinnedMesh(this.body(config), this.cloth(config))
    this.mesh.name = 'Body'
    this.mesh.castShadow = true
    this.head = new Mesh(createHeadGeometry(config.appearance), this.faceMaterial())
    this.head.name = 'Face'
    this.head.castShadow = true
    this.bind()
    this.updateDetails(config.appearance)
  }

  private bind() {
    this.mesh.add(this.rig.root)
    // createRig уже вычислил обратные матрицы в локальной позе привязки.
    // Мировая позиция и поворот стоящего на поле игрока сюда не входят.
    this.mesh.bind(this.rig.skeleton, new Matrix4())
    this.rig.head.add(this.head)
    if (this.hair) this.rig.head.add(this.hair)
    if (this.beard) this.rig.head.add(this.beard)
  }

  private body(config: PlayerConfig) {
    return this.bodySlots.geometry.use('body/' + bodyGeometryKey(config), () =>
      createBodyGeometry(this.rig, config),
    )
  }

  private cloth({ kit, appearance }: PlayerConfig) {
    const samePrint = JSON.stringify(this.config.kit) === JSON.stringify(kit)
    const map = this.atlas.use(
      kitTextureKey(kit, appearance),
      () => createKitTexture(kit, appearance),
      samePrint ? (texture) => updateKitColors(texture, appearance) : undefined,
    )
    return this.bodySlots.material.use(`cloth/${map.uuid}/${this.wireframe}`, () =>
      new MeshStandardMaterial({
        map, vertexColors: true, roughness: 0.88, flatShading: true, wireframe: this.wireframe,
      }),
    )
  }

  private faceMaterial() {
    return this.headMaterial.use('face/' + this.wireframe, () =>
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.88, wireframe: this.wireframe }),
    )
  }

  private updateDetail(
    part: Detail | undefined,
    slots: ReturnType<typeof detailSlots>,
    name: string,
    key: string | null,
    create: () => BufferGeometry,
    color: string,
    opacity = 1,
  ) {
    if (!key) {
      part?.removeFromParent()
      slots.geometry.clear()
      slots.material.clear()
      return undefined
    }
    const geometry = slots.geometry.use(name + '/' + key, create)
    const material = slots.material.use(`detail/${color}/${opacity}/${this.wireframe}`, () =>
      new MeshStandardMaterial({
        color,
        vertexColors: true,
        roughness: 0.88,
        flatShading: true,
        wireframe: this.wireframe,
        opacity,
        transparent: opacity < 1,
        depthWrite: opacity === 1,
      }),
    )
    if (!part) {
      part = new Mesh(geometry, material)
      part.name = name
      this.rig.head.add(part)
    } else {
      part.geometry = geometry
      part.material = material
    }
    part.castShadow = opacity === 1
    return part
  }

  private updateDetails(appearance: PlayerAppearance) {
    const { face, hair, beard } = appearance
    this.hair = this.updateDetail(
      this.hair, this.hairSlots, 'Hair',
      hair.style === 'bald' ? null : [face.shape, hair.style].join('/'),
      () => createHairGeometry(appearance), hair.color,
    )
    this.beard = this.updateDetail(
      this.beard, this.beardSlots, 'Beard',
      beard.style === 'clean' ? null : [face.shape, face.jaw, beard.style].join('/'),
      () => createBeardGeometry(appearance), beard.color,
      beard.style === 'stubble' ? 0.24 : beard.style === 'heavyStubble' ? 0.5 : 1,
    )
  }

  apply(config: PlayerConfig) {
    const before = this.config.appearance
    const next = config.appearance
    const resized =
      before.height !== next.height ||
      before.bodyType !== next.bodyType ||
      before.weight !== next.weight ||
      before.shoulders.width !== next.shoulders.width ||
      before.shoulders.slope !== next.shoulders.slope
    if (resized) {
      this.rig.root.removeFromParent()
      this.rig.skeleton.dispose()
      this.rig = createRig(next)
      this.bind()
    }

    const body = this.body(config)
    const changedBody = body !== this.mesh.geometry
    if (changedBody) {
      this.mesh.geometry = body
      this.mesh.boundingSphere = null
      this.mesh.boundingBox = null
    }
    this.mesh.material = this.cloth(config)
    const changedFace = faceKey(before) !== faceKey(next)
    if (changedFace) {
      const geometry = createHeadGeometry(next)
      this.head.geometry.dispose()
      this.head.geometry = geometry
    } else if (faceColors(before) !== faceColors(next)) {
      recolorHead(this.head.geometry, next)
    }
    this.updateDetails(next)
    this.config = config
    return changedBody || changedFace ||
      before.hair.style !== next.hair.style || before.beard.style !== next.beard.style
  }

  toggleWireframe() {
    this.wireframe = !this.wireframe
    this.mesh.material = this.cloth(this.config)
    this.head.material = this.faceMaterial()
    this.updateDetails(this.config.appearance)
  }

  get height() {
    return this.config.appearance.height
  }

  get stats() {
    const parts: Detail[] = [this.mesh, this.head]
    if (this.hair) parts.push(this.hair)
    if (this.beard) parts.push(this.beard)
    return {
      triangles: parts.reduce((sum, part) => sum + part.geometry.index!.count / 3, 0),
      bones: this.rig.skeleton.bones.length,
      materials: new Set(parts.map((part) => part.material)).size,
      meshes: parts.length,
      height: this.height,
    }
  }

  dispose() {
    this.rig.skeleton.dispose()
    this.head.geometry.dispose()
    this.headMaterial.clear()
    for (const slots of [this.bodySlots, this.hairSlots, this.beardSlots]) {
      slots.geometry.clear()
      slots.material.clear()
    }
    this.atlas.clear()
  }
}
