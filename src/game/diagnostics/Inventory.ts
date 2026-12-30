import {
  DepthFormat,
  DepthStencilFormat,
  DirectionalLight,
  InstancedMesh,
  Light,
  Line,
  Mesh,
  Points,
  ShaderMaterial,
  SkinnedMesh,
  Texture,
  TextureUtils,
  UnsignedShortType,
} from 'three'

import type { Surface } from '@/game/player/geometry/Surface'
import type { BufferGeometry, Material, Object3D, Skeleton } from 'three'

interface Counts {
  vertices: number
  triangles: number
}

export interface CategoryStats extends Counts {
  name: string
  objects: number
  meshes: number
  geometries: number
  materials: number
  textures: number
  geometryBytes: number
  textureBytes: number
}

export interface Inventory extends CategoryStats {
  visible: number
  skinnedMeshes: number
  instancedMeshes: number
  instances: number
  lights: number
  skeletons: number
  castShadow: number
  receiveShadow: number
  categories: CategoryStats[]
  player: CategoryStats[]
}

// Оценка по формату и размерам уровней. Служебные буферы драйвера, выравнивание
// и стоимость MSAA недоступны через эти объекты.
/** Оценивает объём памяти текстуры. */
const textureBytes = (texture: Texture) => {
  const { format, type } = texture
  const image = texture.image as { width?: number; height?: number } | null
  let width = image?.width ?? 0
  let height = image?.height ?? 0
  if (!width || !height) return 0
  if (format === DepthFormat || format === DepthStencilFormat)
    return width * height * (type === UnsignedShortType ? 2 : 4)
  const levels = texture.generateMipmaps ? 1 + Math.floor(Math.log2(Math.max(width, height))) : 1
  let size = 0
  for (let i = 0; i < levels; i++) {
    size += TextureUtils.getByteLength(width, height, format, type)
    width = Math.max(1, Math.floor(width / 2))
    height = Math.max(1, Math.floor(height / 2))
  }
  return size
}

/** Определяет возможность отрисовки. */
const drawable = (object: Object3D): object is Mesh | Line | Points => {
  return object instanceof Mesh || object instanceof Line || object instanceof Points
}

class Counter {
  private readonly geometries = new Set<BufferGeometry>()
  private readonly buffers = new Set<ArrayBufferLike>()
  private readonly materials = new Set<Material>()
  private readonly textures = new Set<Texture>()
  private readonly counts: CategoryStats

  constructor(name: string) {
    this.counts = {
      name,
      objects: 0,
      meshes: 0,
      geometries: 0,
      materials: 0,
      textures: 0,
      vertices: 0,
      triangles: 0,
      geometryBytes: 0,
      textureBytes: 0,
    }
  }

  /** Подбирает материал поверхности. */
  private material(material: Material) {
    if (this.materials.has(material)) return
    this.materials.add(material)
    // Включает и персональный слой печати KitMaterial.print.
    for (const value of Object.values(material)) {
      if (value instanceof Texture) this.textures.add(value)
    }
    if (material instanceof ShaderMaterial) {
      for (const { value } of Object.values(material.uniforms)) {
        if (value instanceof Texture) this.textures.add(value)
      }
    }
  }

  /** Учитывает объект и связанные с ним буферы в статистике категории. */
  add(object: Object3D, part?: Counts) {
    this.counts.objects++
    if (object instanceof DirectionalLight && object.shadow.map) {
      const { texture, depthTexture } = object.shadow.map
      this.textures.add(texture)
      if (depthTexture) this.textures.add(depthTexture)
    }
    if (!drawable(object)) return
    const { geometry, material } = object
    if (object instanceof Mesh) this.counts.meshes++
    if (Array.isArray(material)) material.forEach(value => this.material(value))
    else this.material(material)
    if (object instanceof SkinnedMesh && object.skeleton?.boneTexture)
      this.textures.add(object.skeleton.boneTexture)
    const copies = object instanceof InstancedMesh ? object.count : 1
    const vertices = geometry.attributes.position?.count ?? 0
    this.counts.vertices += (part?.vertices ?? vertices) * copies
    if (object instanceof Mesh)
      this.counts.triangles += (part?.triangles ?? (geometry.index?.count ?? vertices) / 3) * copies

    // Число активных экземпляров может быть меньше выделенной ёмкости.
    if (object instanceof InstancedMesh) {
      this.buffers.add(object.instanceMatrix.array.buffer)
      if (object.instanceColor) this.buffers.add(object.instanceColor.array.buffer)
    }
    if (this.geometries.has(geometry)) return
    this.geometries.add(geometry)
    if (geometry.index) this.buffers.add(geometry.index.array.buffer)
    for (const attribute of Object.values(geometry.attributes))
      this.buffers.add(attribute.array.buffer)
    for (const group of Object.values(geometry.morphAttributes))
      for (const attribute of group) this.buffers.add(attribute.array.buffer)
  }

  /** Снимает состояние для интерфейса. */
  snapshot(sizes: Map<Texture, number>): CategoryStats {
    let geometryBytes = 0
    let estimated = 0
    for (const buffer of this.buffers) geometryBytes += buffer.byteLength
    for (const texture of this.textures) {
      const size = sizes.get(texture) ?? textureBytes(texture)
      sizes.set(texture, size)
      estimated += size
    }
    return {
      ...this.counts,
      geometries: this.geometries.size,
      materials: this.materials.size,
      textures: this.textures.size,
      geometryBytes,
      textureBytes: estimated,
    }
  }
}

const categories = [
  'Stadium',
  'Stands',
  'Crowd',
  'Pitch',
  'Advertising',
  'Goals',
  'Players',
  'Other',
]
const parts = ['Player body', 'Player head', 'Hair', 'Beard', 'Clothing', 'Accessories']

/** Определяет категорию объекта. */
const category = (object: Object3D, parent: string) => {
  switch (object.name) {
    case 'Sky':
    case 'Stadium base':
    case 'Team bench':
    case 'Roof':
    case 'Roof supports':
      return 'Stadium'
    case 'Stands':
    case 'Crowd':
    case 'Pitch':
    case 'Advertising':
      return object.name
    case 'Pitch equipment':
      return 'Pitch'
    case 'Goal':
      return 'Goals'
    case 'FootballPlayer':
      return 'Players'
    default:
      return parent
  }
}

/** Собирает счётчики рендеринга. */
const counters = (names: string[]) => {
  return Object.fromEntries(names.map(name => [name, new Counter(name)]))
}

// Одежда и аксессуары используют общую сетку, материал и текстуры тела.
// Треугольники разделены точно, ресурсы в строках пересекаются. Итог независим.
/** Собирает статистику частей модели. */
const addParts = (rows: Record<string, Counter>, mesh: Mesh) => {
  if (mesh.name === 'Face') rows['Player head'].add(mesh)
  else if (mesh.name === 'Hair' || mesh.name === 'Beard') rows[mesh.name].add(mesh)
  else if (mesh.name === 'Body') {
    const cuts: Surface['parts'] | undefined = mesh.geometry.userData.parts
    rows['Player body'].add(mesh, cuts?.body)
    if (cuts?.clothing.triangles) rows.Clothing.add(mesh, cuts.clothing)
    if (cuts?.accessories.triangles) rows.Accessories.add(mesh, cuts.accessories)
  }
}

// Один обход по запросу, без updateMatrixWorld, чтения пикселей и оценки draw calls.
/** Собирает сведения об объектах сцены. */
export const inventory = (scene: Object3D, player?: Object3D): Inventory => {
  const total = new Counter('Scene')
  const rows = counters([...categories, ...parts])
  const single = counters(['Total', ...parts])
  const skeletons = new Set<Skeleton>()
  const sizes = new Map<Texture, number>()
  let visible = 0,
    skinnedMeshes = 0,
    instancedMeshes = 0,
    instances = 0
  let lights = 0,
    castShadow = 0,
    receiveShadow = 0,
    found = false

  /** Обходит вложенные элементы. */
  const visit = (object: Object3D, parent: string, shown: boolean, selected: boolean) => {
    const key = category(object, parent)
    const enabled = shown && object.visible
    selected ||= object === player
    total.add(object)
    rows[key].add(object)
    if (
      key === 'Players' &&
      object instanceof Mesh &&
      ['Body', 'Face', 'Hair', 'Beard'].includes(object.name)
    ) {
      addParts(rows, object)
      if (selected) {
        found = true
        single.Total.add(object)
        addParts(single, object)
      }
    }
    const logicallyVisible =
      enabled &&
      (!drawable(object) ||
        (Array.isArray(object.material)
          ? object.material.some(m => m.visible)
          : object.material.visible))
    if (logicallyVisible) visible++
    if (object.castShadow) castShadow++
    if (object.receiveShadow) receiveShadow++
    if (object instanceof Light) lights++
    if (object instanceof SkinnedMesh) {
      skinnedMeshes++
      if (logicallyVisible && object.skeleton) skeletons.add(object.skeleton)
    }
    if (object instanceof InstancedMesh) {
      instancedMeshes++
      instances += object.count
    }
    for (const child of object.children) visit(child, key, enabled, selected)
  }
  visit(scene, 'Other', true, false)
  return {
    ...total.snapshot(sizes),
    visible,
    skinnedMeshes,
    instancedMeshes,
    instances,
    lights,
    skeletons: skeletons.size,
    castShadow,
    receiveShadow,
    categories: Object.values(rows).map(row => row.snapshot(sizes)),
    player: found ? Object.values(single).map(row => row.snapshot(sizes)) : [],
  }
}
