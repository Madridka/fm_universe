import { Matrix4, Mesh, MeshStandardMaterial, SkinnedMesh } from 'three'

import { allEquipment } from '@/game/player/geometry/ArmEquipment'
import { createBeardGeometry } from '@/game/player/geometry/BeardGeometry'
import {
  bodyGeometryKey,
  createBodyGeometry,
  updateBodyCollar,
} from '@/game/player/geometry/BodyGeometry'
import { createHairGeometry } from '@/game/player/geometry/HairGeometry'
import { createHeadGeometry, recolorHead, setHeadBlink } from '@/game/player/geometry/HeadGeometry'
import {
  createKitTexture,
  inkKey,
  KitMaterial,
  kitTextureKey,
  updateKitColors,
  updatePrint,
} from '@/game/player/materials/KitTexture'
import {
  createTeamTexture,
  teamTextureKey,
  updateTeamTexture,
} from '@/game/player/materials/TeamTexture'
import { createRig } from '@/game/player/PlayerSkeleton'

import type { EquipmentLayers } from '@/game/player/geometry/ArmEquipment'
import type { PlayerAppearance, PlayerConfig } from '@/game/player/player.config'
import type { PlayerResources } from '@/game/player/PlayerResources'
import type { BufferGeometry } from 'three'

type Detail = Mesh<BufferGeometry, MeshStandardMaterial>

/** Определяет доступные места детализации. */
const detailSlots = (resources: PlayerResources) => {
  return { geometry: resources.geometry.slot(), material: resources.materials.slot() }
}

/** Строит ключ кеша лица. */
const faceKey = ({ face }: PlayerAppearance) => {
  return [face.shape, face.jaw, face.nose, face.eyebrows].join('/')
}

/** Подбирает цвета лица. */
const faceColors = ({ skinTone, face, hair }: PlayerAppearance) => {
  return [skinTone, face.eyeColor, hair.color].join('/')
}

// Кости и изменяемые цвета лица принадлежат игроку. Буферы тела, волос,
// бороды, атлас формы и совместимые материалы делятся между экземплярами.
export class PlayerModel {
  private equipment = allEquipment
  private faceDetails = true
  private blink = 0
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
  private readonly print
  private wireframe = false

  constructor(
    private config: PlayerConfig,
    resources: PlayerResources,
  ) {
    this.bodySlots = detailSlots(resources)
    this.hairSlots = detailSlots(resources)
    this.beardSlots = detailSlots(resources)
    this.headMaterial = resources.materials.slot()
    this.atlas = resources.textures.slot()
    this.print = resources.textures.slot()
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

  /** Привязывает сетку к скелету с уже вычисленными обратными матрицами. */
  private bind() {
    this.mesh.add(this.rig.root)
    // createRig уже вычислил обратные матрицы в локальной позе привязки.
    // Мировая позиция и поворот стоящего на поле игрока сюда не входят.
    this.mesh.bind(this.rig.skeleton, new Matrix4())
    this.rig.head.add(this.head)
    if (this.hair) this.rig.head.add(this.hair)
    if (this.beard) this.rig.head.add(this.beard)
  }

  /** Подбирает геометрию тела для текущей конфигурации. */
  private body(config: PlayerConfig, collarOnly = false) {
    return this.bodySlots.geometry.use(
      'body/' + bodyGeometryKey(config, this.equipment),
      () => createBodyGeometry(this.rig, config, this.equipment),
      collarOnly ? body => updateBodyCollar(body, this.rig, config) : undefined,
    )
  }

  /** Задаёт степень закрытия век. */
  setBlink(amount: number) {
    this.blink = amount
    setHeadBlink(this.head.geometry, this.faceDetails ? amount : 0)
  }

  // Временные слои не попадают в конфигурацию редактора и в сохранённую форму.
  /** Согласует видимость элементов модели со слоями сцены. */
  setLayers({ accessories, extras, gloves, face }: EquipmentLayers & { face: boolean }) {
    const previous = this.equipment
    if (
      previous.accessories !== accessories ||
      previous.extras !== extras ||
      previous.gloves !== gloves
    ) {
      this.equipment = { accessories, extras, gloves }
      this.mesh.geometry = this.body(this.config)
      this.mesh.boundingBox = null
      this.mesh.boundingSphere = null
    }
    if (face !== this.faceDetails) {
      this.faceDetails = face
      recolorHead(this.head.geometry, this.config.appearance, face)
      this.setBlink(this.blink)
    }
  }

  /** Подбирает оформление одежды. */
  private cloth({ kit, appearance }: PlayerConfig) {
    const { design } = kit
    const map = this.atlas.use(
      teamTextureKey(design),
      () => createTeamTexture(design),
      texture => updateTeamTexture(texture, design),
    )
    const previous = this.config.kit
    const samePrint =
      previous.shirtName === kit.shirtName &&
      previous.shirtNumber === kit.shirtNumber &&
      previous.design.printing === kit.design.printing &&
      previous.design.branding === kit.design.branding
    const print = this.print.use(
      kitTextureKey(kit, appearance),
      () => createKitTexture(kit, appearance),
      texture => {
        if (samePrint) updateKitColors(texture, appearance, kit)
        else updatePrint(texture, kit, appearance)
      },
    )
    const current = this.mesh?.material
    const reuse =
      current instanceof KitMaterial &&
      current.map === map &&
      current.print === print &&
      current.wireframe === this.wireframe
    return this.bodySlots.material.use(
      ['cloth', map.uuid, print.uuid, this.wireframe, inkKey(design)].join('/'),
      () => {
        const material = new KitMaterial(map, print, this.wireframe)
        material.setInk(design)
        return material
      },
      reuse ? () => current.setInk(design) : undefined,
    )
  }

  /** Подбирает материал лица. */
  private faceMaterial() {
    return this.headMaterial.use(
      'face/' + this.wireframe,
      () =>
        new MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.88,
          wireframe: this.wireframe,
        }),
    )
  }

  /** Обновляет отдельную деталь внешности через слоты общих ресурсов. */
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
    const material = slots.material.use(
      `detail/${color}/${opacity}/${this.wireframe}`,
      () =>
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

  /** Обновляет дополнительные элементы модели. */
  private updateDetails(appearance: PlayerAppearance) {
    const { face, hair, beard } = appearance
    this.hair = this.updateDetail(
      this.hair,
      this.hairSlots,
      'Hair',
      hair.style === 'bald' ? null : [face.shape, hair.style].join('/'),
      () => createHairGeometry(appearance),
      hair.color,
    )
    this.beard = this.updateDetail(
      this.beard,
      this.beardSlots,
      'Beard',
      beard.style === 'clean' ? null : [face.shape, face.jaw, beard.style].join('/'),
      () => createBeardGeometry(appearance),
      beard.color,
      beard.style === 'stubble' ? 0.24 : beard.style === 'heavyStubble' ? 0.5 : 1,
    )
  }

  /** Применяет выбранные параметры к модели. */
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

    const oldCollar = this.config.kit.design.jersey.collar
    const collar = config.kit.design.jersey.collar
    const changedCollar = oldCollar.type !== collar.type || oldCollar.thickness !== collar.thickness
    const sameRole = !!this.config.kit.goalkeeper === !!config.kit.goalkeeper
    const body = this.body(config, changedCollar && before === next && sameRole)
    const changedBody = body !== this.mesh.geometry || changedCollar
    if (changedBody) {
      this.mesh.geometry = body
      this.mesh.boundingSphere = null
      this.mesh.boundingBox = null
    }
    this.mesh.material = this.cloth(config)
    if (before === next) {
      this.config = config
      return changedBody
    }
    const changedFace = faceKey(before) !== faceKey(next)
    if (changedFace) {
      const geometry = createHeadGeometry(next)
      this.head.geometry.dispose()
      this.head.geometry = geometry
      if (!this.faceDetails) recolorHead(geometry, next, false)
      this.setBlink(this.blink)
    } else if (faceColors(before) !== faceColors(next)) {
      recolorHead(this.head.geometry, next, this.faceDetails)
    }
    this.updateDetails(next)
    this.config = config
    return (
      changedBody ||
      changedFace ||
      before.hair.style !== next.hair.style ||
      before.beard.style !== next.beard.style
    )
  }

  /** Переключает каркасное отображение модели. */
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
      materials: new Set(parts.map(part => part.material)).size,
      meshes: parts.length,
      height: this.height,
    }
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.rig.skeleton.dispose()
    this.head.geometry.dispose()
    this.headMaterial.clear()
    for (const slots of [this.bodySlots, this.hairSlots, this.beardSlots]) {
      slots.geometry.clear()
      slots.material.clear()
    }
    this.atlas.clear()
    this.print.clear()
  }
}
