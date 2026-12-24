import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MathUtils,
  Uint16BufferAttribute,
} from 'three'
import { armAngle, type Joint, type Limb, type PlayerRig } from '../PlayerSkeleton'
import { paintUV } from '../materials/KitTexture'

// Две соседние кости и доля влияния второй. Оставляем четыре слота под skinning Three.js.
type Binding = Joint | [Joint, Joint, number]
export interface Point {
  x: number
  y: number
  z: number
  skin: Binding
  color?: Color
  shade?: number
  uv?: [number, number]
}

const white = new Color(0xffffff)

// Рука, манжета и напульсник используют одну систему координат и одни веса
// сгиба. d измеряется от плеча в исходном профиле, r — по наружной нормали.
export function armPoint(
  rig: PlayerRig,
  limb: Limb,
  d: number,
  r: number,
  z: number,
  shade: number,
  offset = 0,
): Point {
  const { sign, shoulder, bindShoulder, upperArm, foreArm, hand } = limb
  const sin = Math.sin(armAngle),
    cos = Math.cos(armAngle)
  const skin: Binding =
    d < 0.13
      ? [shoulder, upperArm, MathUtils.smoothstep(d, 0.01, 0.13)]
      : d < 0.48
        ? [upperArm, foreArm, MathUtils.smoothstep(d, 0.263, 0.377)]
        : [foreArm, hand, MathUtils.smoothstep(d, 0.551, 0.623)]
  const distance = rig.size.armDistance(d + offset)
  return {
    x: bindShoulder.x + sign * (distance * sin + r * cos),
    y: bindShoulder.y - distance * cos + r * sin,
    z: bindShoulder.z + z,
    skin,
    shade,
  }
}

export class Surface {
  private positions: number[] = []
  private colors: number[] = []
  private uvs: number[] = []
  private joints: number[] = []
  private weights: number[] = []
  private indices: number[] = []

  vertex({ x, y, z, skin, color = white, shade = 1, uv = paintUV.white }: Point) {
    const [a, b, t] = Array.isArray(skin) ? skin : [skin, skin, 0]
    const index = this.positions.length / 3
    this.positions.push(x, y, z)
    this.colors.push(color.r * shade, color.g * shade, color.b * shade)
    this.uvs.push(uv[0] / 1024, 1 - uv[1] / 1024)
    this.joints.push(a.index, b.index, 0, 0)
    this.weights.push(1 - t, t, 0, 0)
    return index
  }

  private distanceSq(a: number, b: number) {
    const p = this.positions
    const i = a * 3,
      j = b * 3
    return (p[i] - p[j]) ** 2 + (p[i + 1] - p[j + 1]) ** 2 + (p[i + 2] - p[j + 2]) ** 2
  }

  // Кольца идут снизу вверх, от +Z к +X. У зеркальной половины меняется обход.
  join(lower: number[], upper: number[], mirror = false) {
    for (let i = 0; i < lower.length - 1; i++) {
      const a = lower[i],
        b = lower[i + 1],
        c = upper[i],
        d = upper[i + 1]
      // Короткая диагональ не даёт вытянутых граней на пройме и сгибах.
      const difference = this.distanceSq(b, c) - this.distanceSq(a, d)
      if (Math.abs(difference) < 1e-8 ? i % 2 === 0 : difference < 0) {
        if (mirror) this.indices.push(a, c, b, b, c, d)
        else this.indices.push(a, b, c, b, d, c)
      } else {
        if (mirror) this.indices.push(a, d, b, a, c, d)
        else this.indices.push(a, b, d, a, d, c)
      }
    }
  }

  rings<T>(
    profile: T[],
    segments: number,
    sample: (row: T, angle: number) => Point,
    mirror = false,
    closeBase = false,
  ) {
    let last: number[] | undefined
    for (const row of profile) {
      const ring = Array.from({ length: segments }, (_, i) =>
        this.vertex(sample(row, (i * 2 * Math.PI) / segments)),
      )
      ring.push(ring[0])
      if (last) this.join(last, ring, mirror)
      else if (closeBase) {
        for (let i = 1; i < segments - 1; i++) {
          if (mirror) this.indices.push(ring[0], ring[i], ring[i + 1])
          else this.indices.push(ring[0], ring[i + 1], ring[i])
        }
      }
      last = ring
    }
  }

  geometry() {
    const result = new BufferGeometry()
    result.setIndex(this.indices)
    result.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    result.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    result.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    result.setAttribute('skinIndex', new Uint16BufferAttribute(this.joints, 4))
    result.setAttribute('skinWeight', new Float32BufferAttribute(this.weights, 4))
    result.computeVertexNormals()
    return result
  }
}
