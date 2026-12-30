import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
} from 'three'

import { equipment } from '@/game/config/equipment.config'

const net = equipment.goal

// В каждой вершине — узел сетки. Координаты ячеек остаются неизменными
// при перемещении узлов, поэтому нити повторят будущую деформацию полотна.
/** Натягивает панели сетки по размерам ворот. */
export const createGoalNet = (halfWidth: number, height: number) => {
  const positions: number[] = []
  const cells: number[] = []
  const indices: number[] = []

  /** Строит отдельную панель поверхности. */
  const panel = (
    cols: number,
    rows: number,
    point: (u: number, v: number, sag: number) => [number, number, number],
  ) => {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = i / cols
        const v = j / rows
        const offset = net.sag * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
        const k = positions.length / 3
        positions.push(...point(u, v, offset))
        cells.push(i, j)
        if (j < rows && i < cols) {
          indices.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1)
        }
      }
    }
  }

  const columns = Math.round((2 * halfWidth) / net.cellSize)
  const rows = Math.round(height / net.cellSize)
  const depthCells = Math.round((net.roofDepth + net.baseDepth) / (2 * net.cellSize))
  /** Вычисляет глубину профиля. */
  const depth = (v: number) => net.baseDepth + v * (net.roofDepth - net.baseDepth)
  panel(columns, rows, (u, v, sag) => [(2 * u - 1) * halfWidth, v * height, depth(v) + sag])
  panel(columns, depthCells, (u, v, sag) => [
    (2 * u - 1) * halfWidth,
    height - sag,
    v * net.roofDepth,
  ])
  for (const side of [-1, 1]) {
    panel(depthCells, rows, (u, v, sag) => [side * (halfWidth + sag), v * height, u * depth(v)])
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(cells, 2))
  geometry.setIndex(indices)

  const material = new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new Color(net.netColor) },
      thread: { value: net.cordWidth / net.cellSize },
    },
    vertexShader: `
      varying vec2 cell;
      void main() {
        cell = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform vec3 color;
      uniform float thread;
      varying vec2 cell;

      // Интеграл периодической полосы позволяет усреднить даже несколько
      // нитей в одном пикселе при взгляде на полотно под острым углом.
      vec2 integral(vec2 x, vec2 width) {
        return floor(x) * width + min(fract(x), width);
      }

      void main() {
        vec2 pixel = max(fwidth(cell), vec2(0.0001));
        vec2 width = clamp(pixel * 0.8, vec2(thread), vec2(0.16));
        vec2 a = cell + 0.5 * (width - pixel);
        vec2 cover = (integral(a + pixel, width) - integral(a, width)) / pixel;
        float alpha = 1.0 - (1.0 - cover.x) * (1.0 - cover.y);
        gl_FragColor = vec4(color, alpha * 0.93);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  material.forceSinglePass = true
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Goal net'
  return mesh
}
