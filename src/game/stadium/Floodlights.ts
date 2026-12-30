import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three'

import { roof } from '@/game/config/arena.config'

import type { Vector3 } from 'three'

const { lamp } = roof
export interface LightBank {
  position: Vector3
  yaw: number
}

/** Создаёт текстуру лампы. */
const lampTexture = () => {
  const panel = document.createElement('canvas')
  const size = 96
  panel.width = size * lamp.columns
  panel.height = size * lamp.rows
  const ctx = panel.getContext('2d')!
  ctx.fillStyle = '#39446a'
  ctx.fillRect(0, 0, panel.width, panel.height)
  for (let x = size / 2; x < panel.width; x += size) {
    for (let y = size / 2; y < panel.height; y += size) {
      const beam = ctx.createRadialGradient(x, y, 0, x, y, size / 2)
      beam.addColorStop(0.55, '#ffffff')
      beam.addColorStop(0.82, '#f4f9ff')
      beam.addColorStop(1, '#889ee6')
      ctx.fillStyle = beam
      ctx.beginPath()
      ctx.roundRect(x - 40, y - 40, 80, 80, 20)
      ctx.fill()
    }
  }
  const map = new CanvasTexture(panel)
  map.colorSpace = SRGBColorSpace
  return map
}

// Отдельно от ровного освещения поля моделируем рассеянный свет в воздухе.
// Прозрачный ореол ориентирован на камеру, за пределами луча его яркость падает.
/** Создаёт свечение прожектора. */
const createGlare = (count: number) => {
  const material = new ShaderMaterial({
    uniforms: { columns: { value: lamp.columns } },
    vertexShader: `
      varying vec2 coord;
      varying float strength;
      void main() {
        vec4 center = modelViewMatrix * instanceMatrix[3];
        vec3 axis = normalize(mat3(modelViewMatrix) * instanceMatrix[2].xyz);
        strength = smoothstep(0.0, 0.9, dot(axis, -normalize(center.xyz)));
        vec2 lateral = normalize((mat3(modelViewMatrix) * instanceMatrix[0].xyz).xy);
        vec2 up = vec2(-lateral.y, lateral.x);
        center.xy += lateral * position.x + up * position.y;
        coord = uv - 0.5;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      uniform float columns;
      varying vec2 coord;
      varying float strength;
      void main() {
        vec2 p = coord * vec2(3.0, 2.0);
        vec2 core = vec2(max(0.0, abs(p.x) - 0.4), p.y);
        float halo = exp(-8.2 * length(core)) * 0.58 + exp(-3.5 * length(p)) * 0.31;
        float star = pow(0.5 + 0.5 * cos(6.283 * p.x * columns), 6.0);
        halo += star * exp(-10.0 * abs(p.y)) * (1.0 - smoothstep(0.32, 0.54, abs(p.x))) * 0.41;
        halo *= 1.0 - smoothstep(0.42, 0.5, max(abs(coord.x), abs(coord.y)));
        gl_FragColor = vec4(vec3(0.64, 0.75, 1.0), halo * strength);
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  return new InstancedMesh(new PlaneGeometry(lamp.width * 3, lamp.width * 2), material, count)
}

/** Размещает прожекторы. */
export const createFloodlights = (banks: LightBank[]) => {
  const group = new Group()
  const cases = new InstancedMesh(
    new BoxGeometry(lamp.width + 0.16, lamp.height + 0.16, 0.5),
    new MeshLambertMaterial({ color: lamp.case }),
    banks.length,
  )
  const lights = new InstancedMesh(
    new PlaneGeometry(lamp.width, lamp.height),
    new MeshBasicMaterial({ map: lampTexture(), toneMapped: false, fog: false }),
    banks.length,
  )
  const flare = createGlare(banks.length)
  const frame = new Object3D()
  banks.forEach(({ position, yaw }, index) => {
    frame.position.copy(position)
    frame.rotation.set(lamp.tilt, yaw, 0, 'YXZ')
    frame.updateMatrix()
    cases.setMatrixAt(index, frame.matrix)
    frame.translateZ(0.26)
    frame.updateMatrix()
    lights.setMatrixAt(index, frame.matrix)
    frame.translateZ(0.85)
    frame.updateMatrix()
    flare.setMatrixAt(index, frame.matrix)
  })
  group.add(cases, lights, flare)
  return group
}
