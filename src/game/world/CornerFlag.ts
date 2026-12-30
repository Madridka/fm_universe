import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
} from 'three'

import { equipment } from '@/game/config/equipment.config'
import { contactShadow } from '@/game/world/ContactShadow'

const { height, width, drop, poleRadius, colors } = equipment.flag

/** Формирует материал ткани. */
const makeFabric = () => {
  const positions: number[] = []
  const tints: number[] = []
  const palette = colors.map(hex => new Color(hex))
  const divisions = 12
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < divisions; i++) {
      const tint = palette[(Math.floor((i * 2) / divisions) + j) % 2]
      for (const index of [0, 1, 2, 1, 3, 2]) {
        const u = (i + (index % 2)) / divisions
        const v = (j + Math.floor(index / 2)) / 2
        positions.push(
          u * width,
          height - 0.025 - drop * (v + 0.24 * u * u),
          0.12 * width * Math.sin(u * Math.PI * 2 - u * v),
        )
        tints.push(...tint.toArray())
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(tints, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** Создаёт угловой флаг. */
export const createCornerFlag = () => {
  const flag = new Group()
  flag.name = 'Corner flag'
  const pole = new Mesh(
    new CylinderGeometry(poleRadius, poleRadius, height, 10).translate(0, height / 2, 0),
    new MeshLambertMaterial({ color: 0xffffff }),
  )
  const cloth = new Mesh(
    makeFabric(),
    new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
  )
  pole.castShadow = cloth.castShadow = true
  flag.add(pole, cloth, contactShadow([0, 0, 0.13, 0.13, 0.5]))
  return flag
}
