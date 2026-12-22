import { Color, MathUtils, Uint16BufferAttribute, Float32BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { armAngle, type PlayerRig, type Limb } from '../PlayerSkeleton'
import type { PlayerConfig } from '../player.config'
import { createBootsGeometry } from './BootsGeometry'
import { addCollar, addShirt, addShorts } from './KitGeometry'
import { Surface, type Point } from './Surface'

function addArm(surface: Surface, rig: PlayerRig, limb: Limb, color: Color) {
  const { sign, upperArm, foreArm, hand } = limb
  const shoulder = upperArm.matrixWorld.elements
  const sin = Math.sin(armAngle),
    cos = Math.cos(armAngle)
  // Локальные оси от плеча к запястью, наружу и вперёд.
  function point(d: number, r: number, z: number, shade = 1): Point {
    const skin: Point['skin'] =
      d < 0.48
        ? [upperArm, foreArm, MathUtils.smoothstep(d, 0.263, 0.377)]
        : [foreArm, hand, MathUtils.smoothstep(d, 0.551, 0.623)]
    return {
      x: shoulder[12] + sign * (d * sin + r * cos),
      y: shoulder[13] - d * cos + r * sin,
      z: shoulder[14] + z,
      skin,
      color,
      shade,
    }
  }
  // Расстояние от плеча, смещение и радиус сечения, смещение по Z и глубина.
  surface.rings(
    [
      [0.678, 0, 0.02, 0.001, 0.039, 0.86],
      [0.655, 0.005, 0.026, 0.002, 0.046, 1],
      [0.623, 0.004, 0.026, 0.003, 0.043, 1],
      [0.592, 0.003, 0.026, 0.001, 0.034, 0.92],
      [0.565, 0.002, 0.028, 0.002, 0.035, 1],
      [0.514, 0.002, 0.034, 0.004, 0.039, 1],
      [0.447, 0.004, 0.045, 0.005, 0.049, 1],
      [0.396, 0.004, 0.05, 0.002, 0.052, 1],
      [0.356, 0.001, 0.046, 0.001, 0.046, 1],
      [0.324, -0.001, 0.045, -0.005, 0.047, 0.95],
      [0.298, -0.003, 0.042, -0.002, 0.048, 1],
      [0.26, -0.003, 0.052, 0.002, 0.059, 1],
      [0.227, -0.002, 0.06, 0.003, 0.066, 0.83],
      [0.172, 0, 0.065, 0.001, 0.071, 0.58],
    ],
    10,
    ([d, offset, r, z, depth, shade], a) => {
      const build = MathUtils.lerp(rig.width, 1, MathUtils.smoothstep(d, 0.32, 0.6))
      const twist = d < 0.565 ? 0.22 * Math.sin(d * 17) : 0
      return point(
        d,
        offset + r * Math.sin(a + twist) * build,
        z + depth * Math.cos(a + twist) * build,
        shade,
      )
    },
    sign < 0,
    true,
  )

  // Полусогнутые пальцы с разной длиной фаланг. Кончики повернуты к бедру.
  for (let i = 0; i < 4; i++) {
    const z = 0.031 - i * 0.02
    const length = [0.073, 0.081, 0.075, 0.059][i]
    surface.rings(
      [
        [1, -0.035, 0.004],
        [0.94, -0.031, 0.009],
        [0.68, -0.01, 0.011],
        [0.36, 0.004, 0.012],
        [0, 0.005, 0.012],
      ],
      6,
      ([f, r, radius], angle) =>
        point(
          0.659 + length * f,
          r + Math.sin(angle) * radius,
          z * (1 - 0.09 * f) + Math.cos(angle) * radius,
          0.88 + 0.12 * Math.sin(angle),
        ),
      sign < 0,
      true,
    )
  }
  surface.rings(
    [
      [0.69, -0.036, 0.039, 0.004],
      [0.683, -0.035, 0.04, 0.011],
      [0.656, -0.026, 0.041, 0.016],
      [0.641, -0.015, 0.034, 0.018],
      [0.62, -0.003, 0.023, 0.011],
    ],
    7,
    ([d, r, z, radius], a) => point(d, r + Math.sin(a) * radius, z + Math.cos(a) * radius),
    sign < 0,
    true,
  )
}

function addLeg(surface: Surface, rig: PlayerRig, limb: Limb, color: Color, config: PlayerConfig) {
  const { sign, upperLeg, lowerLeg, foot } = limb
  const { kit } = config
  const sock = new Color(kit.socksColor)
  const band = new Color(kit.accentColor)
  // Задняя часть икры объёмнее передней. На колене профиль выступает вперёд.
  function section([y, rx, front, back, shade = 1]: number[], a: number, tint: Color): Point {
    const build = MathUtils.lerp(1, rig.width, MathUtils.smoothstep(y, 0.14, 0.67))
    const twist = y > 0.45 ? 0.16 * sign * Math.sin(32 * (y - 0.525)) : 0
    const cos = Math.cos(a + twist)
    const sin = Math.sin(a + twist)
    const x = sign * (0.155 - ((y - 0.095) * 0.052) / 0.88) + sin * rx * build
    const skin: Point['skin'] =
      y < 0.3
        ? [foot, lowerLeg, MathUtils.smoothstep(y, 0.086, 0.16)]
        : [lowerLeg, upperLeg, MathUtils.smoothstep(y, 0.452, 0.617)]
    const outer = sin * sign
    const slope = y > 0.46 && y < 0.7 ? 0.012 * outer : y > 0.2 && y < 0.39 ? 0.022 * outer : 0
    return {
      x,
      y: y + slope,
      z: -0.055 + cos * (cos > 0 ? front : back) * build,
      skin,
      color: tint,
      shade: shade * (0.96 + 0.04 * outer),
    }
  }
  const sockProfile = [
    [0.059, 0.039, 0.043, 0.045, 0.58],
    [0.104, 0.041, 0.046, 0.046, 0.84],
    [0.125, 0.044, 0.049, 0.048],
    [0.146, 0.041, 0.045, 0.045, 0.92],
    [0.18, 0.04, 0.046, 0.05],
    [0.238, 0.048, 0.048, 0.067],
    [0.315, 0.061, 0.053, 0.088],
    [0.359, 0.066, 0.056, 0.091],
    [0.39, 0.064, 0.057, 0.086],
    [0.408, 0.065, 0.059, 0.084],
  ]
  surface.rings(sockProfile, 12, (r, a) => section(r, a, sock))
  const edge = [0.423, 0.064, 0.058, 0.081]
  surface.rings([sockProfile.at(-1)!, edge], 12, (r, a) => section(r, a, band))
  surface.rings(
    [edge, [0.441, 0.062, 0.058, 0.078], [0.446, 0.057, 0.054, 0.072, 0.77]],
    12,
    (r, a) => section(r, a, sock),
  )
  surface.rings(
    [
      [0.428, 0.056, 0.052, 0.069, 0.78],
      [0.465, 0.056, 0.057, 0.066],
      [0.498, 0.057, 0.062, 0.062],
      [0.525, 0.061, 0.071, 0.061],
      [0.551, 0.061, 0.069, 0.064],
      [0.584, 0.064, 0.067, 0.069],
      [0.616, 0.071, 0.075, 0.078],
      [0.672, 0.082, 0.091, 0.092],
      [0.712, 0.088, 0.097, 0.097, 0.85],
      [0.747, 0.084, 0.092, 0.092, 0.5],
    ],
    12,
    (r, a) => section(r, a, color),
  )
}

function boots(rig: PlayerRig, config: PlayerConfig) {
  const geometry = createBootsGeometry(config.kit.bootsColor)
  const { position, uv } = geometry.attributes
  const joints: number[] = [],
    weights: number[] = []
  for (let i = 0; i < position.count; i++) {
    const { foot, toe } = rig.sides[position.getX(i) > 0 ? 0 : 1]
    const t = MathUtils.smoothstep(position.getZ(i), 0.04, 0.11)
    joints.push(foot.index, toe.index, 0, 0)
    weights.push(1 - t, t, 0, 0)
    uv.setXY(i, (850 + uv.getX(i) * 140) / 1024, (25 + uv.getY(i) * 130) / 1024)
  }
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
  return geometry
}

export function createBodyGeometry(rig: PlayerRig, config: PlayerConfig) {
  const surface = new Surface()
  const color = new Color(config.appearance.skinColor)
  surface.rings(
    [
      [1.485, 0.089, 0.084, 0.73],
      [1.526, 0.078, 0.073, 0.88],
      [1.572, 0.065, 0.066, 1],
      [1.619, 0.059, 0.064, 0.91],
      [1.683, 0.061, 0.065, 0.78],
    ],
    12,
    ([y, rx, rz, shade], a) => ({
      x: rx * Math.sin(a),
      y,
      z: -0.034 + rz * Math.cos(a),
      shade,
      color,
      skin:
        y < 1.574
          ? [rig.chest, rig.neck, MathUtils.smoothstep(y, 1.505, 1.574)]
          : [rig.neck, rig.head, MathUtils.smoothstep(y, 1.574, 1.665)],
    }),
  )
  addCollar(surface, rig, config.kit)
  for (const limb of rig.sides) {
    addShirt(surface, rig, limb)
    addShorts(surface, rig, limb)
    addArm(surface, rig, limb, color)
    addLeg(surface, rig, limb, color, config)
  }
  return mergeGeometries([surface.geometry(), boots(rig, config)])!
}
