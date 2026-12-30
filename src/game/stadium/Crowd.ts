import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Vector3,
} from 'three'

import { crowdConfig as config } from '@/game/config/crowd.config'
import { stadium } from '@/game/config/stadium.config'
import { atlas, createCrowdAtlas } from '@/game/stadium/CrowdAtlas'

export interface Seat {
  x: number
  y: number
  z: number
  yaw: number
  tier: number
  row: number
  sector: number
}

// Сечение вдоль ряда. Сгибы на уровне колен и талии сохраняют глубину
// при обзоре сверху, затенение снизу имитирует свет от соседних кресел.
/** Вычисляет профиль поверхности. */
const profile = (rows: [height: number, depth: number, width: number, light: number][]) => {
  const vertices: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (const [y, z, width, light] of rows) {
    const vertex = vertices.length / 3
    for (const u of [0, 1]) {
      vertices.push((u - 0.5) * width, y, z)
      colors.push(light, light, light)
      uvs.push(u, 1 - (atlas.sole - y * 100) / atlas.height)
    }
    if (vertex > 0) indices.push(vertex - 2, vertex - 1, vertex, vertex, vertex - 1, vertex + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  return geometry
}

/** Собирает зрительское кресло. */
const createChair = () => {
  const { width, height, depth, back } = config.chair
  return profile([
    [0, 0, width * 0.6, 0.08],
    [height, depth / 2, width, 0.72],
    [height, -depth / 2, width, 0.2],
    [back - 0.05, -depth * 0.62, width, 0.63],
    [back, -depth * 0.63, width * 0.85, 1],
  ])
}

/** Собирает экземпляры зрителей. */
const createFans = (count: number, material: MeshBasicMaterial) => {
  const width = atlas.width / 100
  const geometry = profile([
    [0, 0.32, width, 0.32],
    [0.46, 0.28, width, 0.74],
    [0.55, -0.05, width, 0.7],
    [atlas.sole / 100, 0.07, width, 1.1],
  ])
  geometry.setAttribute('tile', new InstancedBufferAttribute(new Float32Array(count * 2), 2))
  return new InstancedMesh(geometry, material, count)
}

/** Создаёт материал зрителей. */
const createFanMaterial = (random: () => number, time?: { value: number }) => {
  const material = new MeshBasicMaterial({
    map: createCrowdAtlas(random),
    alphaTest: 0.18,
    alphaToCoverage: true,
    vertexColors: true,
  })
  if (time) material.defines = { ANIMATE_CROWD: 1 }

  // Профиль остаётся привязан к креслу. Поперечную ось частично разворачиваем
  // к наблюдателю, чтобы при взгляде вдоль рядов фигуры не исчезали.
  material.onBeforeCompile = shader => {
    // У каждого зрителя свой ритм. Ноги и сиденье неподвижны, обновлять
    // десятки тысяч матриц на CPU не требуется.
    if (time) shader.uniforms.crowdTime = time
    shader.vertexShader =
      'attribute vec2 tile;\nuniform float crowdTime;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `mat4 seat = modelMatrix * instanceMatrix;
      vec2 eye = cameraPosition.xz - seat[3].xz;
      vec2 forward = seat[2].xz;
      float back = step(dot(forward, eye), 0.0);
      vec2 across = normalize(vec2(eye.y, -eye.x) + 0.00001);
      vec2 right = seat[0].xz * (1.0 - 2.0 * back);
      vec2 side = mix(across * length(right), right, 0.28);
      vec3 world = seat[3].xyz + seat[1].xyz * position.y + seat[2].xyz * position.z;
      world.xz += side * position.x;
      #ifdef ANIMATE_CROWD
      float torso = smoothstep(0.55, 1.8, position.y);
      float phase = crowdTime * (2.4 + tile.y * 0.24) + dot(seat[3].xz, vec2(0.81, 1.14)) + tile.x;
      world.xz += side * (0.075 * torso * sin(phase));
      world.y += 0.065 * torso * sin(phase * 2.0);
      #endif
      vMapUv = (vMapUv + tile + vec2(back, 0.0)) / vec2(${atlas.columns * 2}.0, ${atlas.rows}.0);
      vec4 mvPosition = viewMatrix * vec4(world, 1.0);
      gl_Position = projectionMatrix * mvPosition;`,
      )
  }
  return material
}

/** Распределяет зрителей по трибунам. */
export const createCrowd = (seats: Seat[], time?: { value: number }) => {
  let seed = config.seed
  /** Даёт очередное псевдослучайное значение. */
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Отсечение по пирамиде видимости работает для каждой части чаши независимо.
  const parts: Seat[][] = Array.from({ length: 8 }, () => [])
  for (const seat of seats) {
    const angle = Math.atan2(seat.z, seat.x)
    const index = Math.floor((angle / (2 * Math.PI) + 1) * parts.length) % parts.length
    parts[index].push(seat)
  }

  const audience = new Group()
  audience.name = 'Crowd'
  const seating = new Group()
  seating.name = 'Seating'
  const chairGeometry = createChair()
  const chairMaterial = new MeshBasicMaterial({
    color: config.chair.color,
    side: DoubleSide,
    vertexColors: true,
  })
  const fanMaterial = createFanMaterial(random, time)
  const matrix = new Matrix4()
  const scale = new Vector3()
  const color = new Color()
  for (const part of parts) {
    if (!part.length) continue
    const chairs = new InstancedMesh(chairGeometry, chairMaterial, part.length)
    const fans = createFans(part.length, fanMaterial)
    const tile = fans.geometry.getAttribute('tile')
    let occupied = 0
    for (const [index, seat] of part.entries()) {
      const { x, y, z, yaw, tier, row, sector } = seat
      matrix.makeRotationY(yaw).setPosition(x, y, z)
      chairs.setMatrixAt(index, matrix)
      if (random() >= config.occupancy) continue
      matrix.makeRotationY(yaw + (random() - 0.5) * 0.24)
      matrix.scale(scale.set(0.88 + random() * 0.16, 0.91 + random() * 0.17, 1))
      matrix.setPosition(x + (random() - 0.5) * 0.06, y, z + (random() - 0.5) * 0.06)
      fans.setMatrixAt(occupied, matrix)
      // Тень под козырьком следующего яруса и мягкие пятна света между секторами.
      const recess = Math.pow(row / (stadium.tiers[tier].rows - 1), 2)
      const deck = 1 - recess * 0.55 + 0.085 * Math.sin(sector * 0.85 + x / 7 + z / 9)
      const light = config.tierLight[tier] * deck * (0.74 + random() * 0.5)
      fans.setColorAt(occupied, color.setRGB(light * 0.92, light * 0.94, light * 1.1))
      tile.setXY(
        occupied,
        2 * Math.floor(random() * atlas.columns),
        Math.floor(random() * atlas.rows),
      )
      occupied++
    }
    fans.count = occupied
    seating.add(chairs)
    audience.add(fans)
  }
  return { seating, audience }
}
