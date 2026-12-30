import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
} from 'three'

import { stadium } from '@/game/config/stadium.config'

import type { Sector } from '@/game/stadium/BowlGeometry'

const columns = 8
const tileWidth = 256
const tileHeight = 96

// Все номера секторов собраны в один атлас и одну геометрию.
export class EntranceSigns {
  private readonly labels: string[] = []
  private readonly vertices: number[] = []

  /** Добавляет элемент в текущую коллекцию. */
  add(span: Sector, r: number, y: number, label: string) {
    const side = 1.05 / span.width(r)
    const a = span.point(side, r, y - 0.39)
    const b = span.point(-side, r, y - 0.39)
    const c = span.point(-side, r, y + 0.39)
    const d = span.point(side, r, y + 0.39)
    for (const p of [a, b, d, b, c, d]) this.vertices.push(p.x, p.y, p.z)
    this.labels.push(label)
  }

  /** Собирает объект сетки для сцены. */
  mesh() {
    const rows = Math.ceil(this.labels.length / columns)
    const canvas = document.createElement('canvas')
    canvas.width = columns * tileWidth
    canvas.height = rows * tileHeight
    const ctx = canvas.getContext('2d')!
    const uv: number[] = []
    for (const [i, label] of this.labels.entries()) {
      const col = i % columns
      const row = Math.floor(i / columns)
      const l = col / columns
      const r = (col + 1) / columns
      const t = 1 - row / rows
      const b = 1 - (row + 1) / rows
      uv.push(l, b, r, b, l, t, r, b, r, t, l, t)
      ctx.setTransform(1, 0, 0, 1, col * tileWidth, row * tileHeight)
      ctx.fillStyle = stadium.colors.number
      ctx.font = '900 74px Arial, sans-serif'
      ctx.fillText(label, 8, 75, 141)
      ctx.fillStyle = stadium.colors.exit
      ctx.fillRect(162, 21, 86, 54)
      ctx.fillStyle = '#fff'
      ctx.fill(new Path2D('M 174 42 H 212 L 202 32 H 218 L 234 48 L 218 64 H 202 L 212 54 H 174 Z'))
    }
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.vertices, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    return new Mesh(
      geometry,
      new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    )
  }
}
