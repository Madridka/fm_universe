import { expect, test } from 'bun:test'
import {
  DataTexture,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SkinnedMesh,
} from 'three'
import { addLighting } from '../src/game/lighting/Lighting'
import {
  applySceneOptions,
  defaultOptions,
  inventory,
} from '../src/game/diagnostics/SceneDiagnostics'
import { playerConfig } from '../src/game/player/player.config'
import { createRig } from '../src/game/player/PlayerSkeleton'
import { createBodyGeometry, bodyGeometryKey } from '../src/game/player/geometry/BodyGeometry'
import { createHeadGeometry, recolorHead } from '../src/game/player/geometry/HeadGeometry'
import { createEquipment } from '../src/game/world/Equipment'
import { createPitch } from '../src/game/world/Pitch'

test('Общие буферы и текстуры считаются один раз, экземпляры и видимость отдельно', () => {
  const scene = new Scene()
  const group = new Group()
  group.name = 'Crowd'
  const geometry = new PlaneGeometry()
  const shared = new DataTexture(new Uint8Array(32), 4, 2)
  shared.generateMipmaps = true
  const ink = new DataTexture(new Uint8Array(16), 2, 2)
  const material = new MeshBasicMaterial({ map: shared })
  const shader = new ShaderMaterial({
    uniforms: {
      atlas: { value: shared },
      ink: { value: ink },
    },
  })
  const mesh = new InstancedMesh(geometry, material, 5)
  mesh.count = 3
  mesh.castShadow = true
  group.add(mesh)
  group.visible = false
  scene.add(group, new Mesh(geometry, [material, shader]))
  const result = inventory(scene)
  expect(result).toMatchObject({
    objects: 4,
    visible: 2,
    meshes: 2,
    instancedMeshes: 1,
    instances: 3,
    vertices: 16,
    triangles: 8,
    geometries: 1,
    materials: 2,
    castShadow: 1,
    textures: 2,
    textureBytes: (4 * 2 + 2 + 1 + 4) * 4,
    geometryBytes: 4 * (3 + 3 + 2) * 4 + 6 * 2 + 5 * 16 * 4,
  })
  expect(result.categories.find((row) => row.name === 'Crowd')).toMatchObject({
    triangles: 6,
    materials: 1,
    textures: 1,
  })
})

test('Тело, одежда, перчатки и голова точно составляют общую сетку одного игрока', () => {
  const rig = createRig(playerConfig.appearance)
  const config = { ...playerConfig, kit: { ...playerConfig.kit, goalkeeper: true } }
  const geometry = createBodyGeometry(rig, config)
  const mesh = new SkinnedMesh(geometry)
  mesh.name = 'Body'
  mesh.add(rig.root)
  mesh.bind(rig.skeleton)
  const head = new Mesh(createHeadGeometry(config.appearance))
  head.name = 'Face'
  rig.head.add(head)
  const player = new Group()
  player.name = 'FootballPlayer'
  player.add(mesh)
  const scene = new Scene()
  scene.add(player)
  const {
    player: [total, ...parts],
    skeletons,
  } = inventory(scene, player)
  expect(skeletons).toBe(1)
  expect(total.geometries).toBe(2)
  for (const key of ['vertices', 'triangles'] as const) {
    expect(parts.reduce((sum, row) => sum + row[key], 0)).toBe(total[key])
    for (const name of ['Player body', 'Player head', 'Clothing', 'Accessories']) {
      expect(parts.find((row) => row.name === name)![key]).toBeGreaterThan(0)
    }
  }
  player.visible = false
  expect(inventory(scene).skeletons).toBe(0)
  const off = { ...defaultOptions, gloves: false, extras: false }
  expect(bodyGeometryKey(config, off)).not.toBe(bodyGeometryKey(config))
  mesh.geometry = createBodyGeometry(rig, config, off)
  expect(mesh.geometry.userData.parts.accessories.triangles).toBe(0)
  const colors = head.geometry.attributes.color.array.slice()
  recolorHead(head.geometry, config.appearance, false)
  expect(head.geometry.attributes.color.array).not.toEqual(colors)
  recolorHead(head.geometry, config.appearance)
  expect(head.geometry.attributes.color.array).toEqual(colors)
})

test('Трибуны, зрители, разметка и инвентарь переключаются независимо и восстанавливаются', () => {
  const scene = new Scene()
  const world = {
    scene,
    ...addLighting(scene),
    pitch: createPitch(),
    equipment: createEquipment(),
    audience: new Group(),
    stands: new Group(),
    canopy: new Group(),
    boards: new Group(),
    floor: new Mesh(),
    supports: new InstancedMesh(new PlaneGeometry(), new MeshBasicMaterial(), 1),
  }
  const renderer = { shadowMap: { enabled: true } }
  scene.add(world.pitch.mesh, world.equipment)
  const apply = (changes: Partial<typeof defaultOptions>) =>
    applySceneOptions(world, renderer, { ...defaultOptions, ...changes })
  apply({ stands: false, markings: false, shadows: false, lights: false })
  expect(world.stands.visible).toBe(false)
  expect(world.audience.visible).toBe(true)
  expect(world.pitch.layers.showMarkings.value).toBe(false)
  expect(world.pitch.mesh.visible).toBe(true)
  expect(world.keyLight.visible).toBe(true)
  expect(world.rim.visible).toBe(false)
  expect(renderer.shadowMap.enabled).toBe(false)
  const shadow = scene.getObjectByName('Contact shadow') as Mesh
  expect(shadow.material.visible).toBe(false)
  apply({ stadium: false, grass: false, grassDetail: false, goals: false })
  expect(world.audience.visible).toBe(false)
  expect(world.pitch.mesh.visible).toBe(true)
  expect(world.pitch.layers.showMarkings.value).toBe(true)
  expect(world.pitch.layers.showGrass.value).toBe(false)
  expect(scene.getObjectByName('Team bench')?.visible).toBe(false)
  expect(scene.getObjectByName('Goal')?.visible).toBe(false)
  expect(scene.getObjectByName('Ball')?.visible).toBe(true)
  apply({ stadium: false, grass: false, markings: false, equipment: false, goals: false })
  expect(world.pitch.mesh.visible).toBe(false)
  expect(world.equipment.children.every((item) => !item.visible)).toBe(true)
  apply({})
  expect(world.equipment.children.every((item) => item.visible)).toBe(true)
  expect(shadow.material.visible).toBe(true)
  expect(world.pitch.layers.grassDetail.value).toBe(true)
  expect(world.keyLight.castShadow).toBe(true)
})
