import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three'

import { equipment } from '@/game/config/equipment.config'
import { contactShadow } from '@/game/world/ContactShadow'

const { leather, patches, seam, radius } = equipment.ball

// Срезаем вершины икосаэдра на трети каждого ребра. Грани дают 20 белых
// шестиугольников, вокруг исходных вершин остаются 12 чёрных пятиугольников.
/** Размечает панели мяча. */
const ballPanels = () => {
  const source = new IcosahedronGeometry()
  const vertices = source.getAttribute('position')
  const pentagons = new Map<string, Vector3[]>()
  const panels: Vector3[][] = []
  for (let i = 0; i < vertices.count; i += 3) {
    const triangle = [0, 1, 2].map(j => new Vector3().fromBufferAttribute(vertices, i + j))
    const hexagon: Vector3[] = []
    for (let j = 0; j < 3; j++) {
      const a = triangle[j]
      const b = triangle[(j + 1) % 3]
      const point = a
        .clone()
        .lerp(b, 1 / 3)
        .normalize()
      hexagon.push(
        point,
        b
          .clone()
          .lerp(a, 1 / 3)
          .normalize(),
      )
      const key = a.toArray().join(',')
      const corners = pentagons.get(key) ?? []
      corners.push(point)
      pentagons.set(key, corners)
    }
    panels.push(hexagon)
  }
  for (const corners of pentagons.values()) {
    const n = corners.reduce((sum, p) => sum.add(p), new Vector3()).normalize()
    const u = corners[0].clone().projectOnPlane(n).normalize()
    const v = n.clone().cross(u)
    /** Вычисляет угол поворота. */
    const angle = (p: Vector3) => Math.atan2(p.dot(v), p.dot(u))
    panels.push(corners.sort((a, b) => angle(a) - angle(b)))
  }
  return panels
}

/** Строит сетку мяча. */
const ballGeometry = () => {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const seamColor = new Color(seam)
  for (const panel of ballPanels()) {
    const color = new Color(panel.length === 5 ? patches : leather)
    const center = panel.reduce((sum, p) => sum.add(p), new Vector3()).normalize()
    const start = positions.length / 3
    positions.push(...center.toArray())
    colors.push(...color.toArray())
    // Задаём сферическую выпуклость кожаных панелей и углубляем швы.
    const samples = 3
    const count = samples * panel.length
    for (let i = 0; i < count; i++) {
      const k = Math.floor(i / samples)
      const edge = panel[k]
        .clone()
        .lerp(panel[(k + 1) % panel.length], (i % samples) / samples)
        .normalize()
      positions.push(
        ...center.clone().lerp(edge, 0.5).normalize().toArray(),
        ...center.clone().lerp(edge, 0.95).normalize().toArray(),
        ...edge.multiplyScalar(0.988).toArray(),
      )
      colors.push(...color.toArray(), ...color.toArray(), ...seamColor.toArray())
      const a = start + 1 + 3 * i
      const b = start + 1 + 3 * ((i + 1) % count)
      indices.push(
        start,
        a,
        b,
        a,
        a + 1,
        b,
        b,
        a + 1,
        b + 1,
        a + 1,
        a + 2,
        b + 1,
        b + 1,
        a + 2,
        b + 2,
      )
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry.scale(radius, radius, radius)
}

/** Собирает игровой мяч. */
export const createBall = () => {
  const ball = new Group()
  ball.name = 'Ball'
  const skin = new Mesh(
    ballGeometry(),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }),
  )
  skin.position.y = radius
  skin.rotation.set(-0.2, 0.36, 0.14)
  skin.castShadow = true
  ball.add(skin, contactShadow([0, 0, radius, radius, 0.85], [0, 0, radius * 2, radius * 2, 0.44]))
  return ball
}
