import {
  BoxGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Shape,
  ShapeGeometry,
  Vector2,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { equipment } from '@/game/config/equipment.config'
import { contactShadow } from '@/game/world/ContactShadow'

const { height, depth, spacing, seats, zoneMargin, frame, trim, shell, upholstery } =
  equipment.bench
const width = seats * spacing + 0.3

/** Задаёт прямоугольный объём. */
const box = (
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilt = 0,
) => {
  const geometry = new BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z)
  const tint = new Color(color)
  const rgb = new Float32Array(geometry.getAttribute('position').count * 3)
  for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i)
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3))
  return geometry
}

/** Расставляет кресла в секторе. */
const makeSeats = (material: MeshLambertMaterial) => {
  const chair = mergeGeometries([
    box(frame, 0, 0.23, 0, 0.1, 0.4, 0.14),
    box(upholstery, 0, 0.46, 0, 0.54, 0.11, 0.53),
    box(upholstery, 0, 0.85, 0.25, 0.49, 0.78, 0.115, 0.14),
    box(shell, -0.237, 0.87, 0.2, 0.061, 0.72, 0.17, 0.14),
    box(shell, 0.237, 0.87, 0.2, 0.061, 0.72, 0.17, 0.14),
    box(shell, 0, 1.29, 0.3, 0.36, 0.21, 0.16, 0.14),
    box(trim, 0, 1.36, 0.225, 0.245, 0.024, 0.038, 0.14),
  ])
  const row = new InstancedMesh(chair, material, seats)
  const matrix = new Matrix4()
  for (let i = 0; i < seats; i++) {
    row.setMatrixAt(i, matrix.makeTranslation((i - (seats - 1) / 2) * spacing, 0, 0))
  }
  row.castShadow = true
  row.receiveShadow = true
  return row
}

/** Формирует покрытие навеса. */
const canopy = (material: MeshLambertMaterial) => {
  const back = depth / 2
  const radius = 0.75
  const profile = [new Vector2(back, 0)]
  for (let i = 0; i <= 6; i++) {
    const angle = (Math.PI * i) / 12
    profile.push(
      new Vector2(
        back - radius + radius * Math.cos(angle),
        height - radius + radius * Math.sin(angle),
      ),
    )
  }
  profile.push(new Vector2(-back, height), new Vector2(-back, 0))

  const parts = [
    box(shell, 0, 0.04, 0, width, 0.08, depth),
    box(frame, 0, height - 0.04, -back, width, 0.14, 0.08),
    box(trim, 0, height - 0.035, -back - 0.045, width, 0.065, 0.025),
  ]
  // Разворачиваем каждую панель вдоль сегмента поперечного профиля
  // навеса. Боковые стёкла используют тот же контур.
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1]
    const b = profile[i]
    const mid = a.clone().lerp(b, 0.5)
    const tilt = Math.atan2(b.x - a.x, b.y - a.y)
    const length = a.distanceTo(b)
    if (i < profile.length - 1) {
      parts.push(box(shell, 0, mid.y, mid.x, width, length + 0.02, 0.075, tilt))
    }
    for (const x of [-width / 2, width / 2]) {
      parts.push(box(frame, x, mid.y, mid.x, 0.07, length + 0.02, 0.1, tilt))
    }
  }
  const cover = new Mesh(mergeGeometries(parts), material)
  cover.castShadow = true

  const panel = new ShapeGeometry(new Shape(profile)).rotateY(-Math.PI / 2)
  const glass = new Mesh(
    mergeGeometries([panel.clone().translate(width / 2, 0, 0), panel.translate(-width / 2, 0, 0)]),
    new MeshBasicMaterial({
      color: 0x96bfd5,
      transparent: true,
      opacity: 0.28,
      side: DoubleSide,
      depthWrite: false,
    }),
  )
  glass.material.forceSinglePass = true
  return [cover, glass]
}

/** Размечает техническую зону. */
const technicalZone = () => {
  const half = width / 2 + zoneMargin
  const near = 1 - equipment.bench.distanceFromLine
  const far = depth / 2 + 0.15
  const pieces: BoxGeometry[] = []
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      pieces.push(
        new BoxGeometry(0.55, 0.004, 0.08).translate(
          ((i - 7.5) * half) / 8,
          0.004,
          sign < 0 ? near : far,
        ),
      )
    }
    for (let i = 0; i < 6; i++) {
      pieces.push(
        new BoxGeometry(0.08, 0.004, 0.55).translate(
          sign * half,
          0.004,
          near + ((i + 0.5) * (far - near)) / 6,
        ),
      )
    }
  }
  return new Mesh(mergeGeometries(pieces), new MeshBasicMaterial({ color: 0xe7eeed }))
}

/** Собирает скамейку запасных. */
export const createBench = () => {
  const bench = new Group()
  bench.name = 'Team bench'
  const material = new MeshLambertMaterial({ vertexColors: true })
  bench.add(
    ...canopy(material),
    makeSeats(material),
    technicalZone(),
    contactShadow([0, 0, width * 0.68, depth * 0.86, 0.6]),
  )
  return bench
}
