import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Vector2,
} from 'three'

import { grass, pitch } from '@/game/config/pitch.config'
import markings from '@/game/world/PitchMarkings.glsl?raw'
import turf from '@/game/world/Turf.glsl?raw'

/** Генерирует текстуру газона. */
const createGrassTexture = () => {
  const size = 512
  const pixels = new Uint8Array(size * size * 4)
  // Независимое зерно и короткие направленные штрихи для крупного плана.
  let seed = 127
  /** Даёт очередное псевдослучайное значение. */
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = random() * 256
    pixels[i + 1] = 128
    pixels[i + 2] = random() * 256
    pixels[i + 3] = random() * 256
  }
  for (let i = 0; i < size * size; i++) {
    const x = Math.floor(random() * size)
    const y = Math.floor(random() * size)
    const height = 2 + random() * 6
    const lean = random() - 0.45
    const shade = random() * 210
    for (let h = 0; h < height; h++) {
      const px = (x + Math.round(lean * h) + size) % size
      const py = (y + h) % size
      pixels[(py * size + px) * 4 + 1] = shade + (45 * h) / height
    }
  }
  const texture = new DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/** Собирает газон и разметку поля. */
export const createPitch = () => {
  const width = pitch.width + 2 * pitch.runoff.z
  const length = pitch.length + 2 * pitch.runoff.x
  const material = new MeshLambertMaterial({ map: createGrassTexture() })
  const { penaltyArea, goalArea } = pitch
  const layers = {
    showGrass: { value: true },
    grassDetail: { value: true },
    showMarkings: { value: true },
  }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      ...layers,
      fieldSize: { value: new Vector2(length, width) },
      halfPitch: { value: new Vector2(pitch.length, pitch.width).multiplyScalar(0.5) },
      penaltyArea: { value: new Vector2(penaltyArea.depth, penaltyArea.width / 2) },
      goalArea: { value: new Vector2(goalArea.depth, goalArea.width / 2) },
      penaltySpot: { value: pitch.penaltySpot },
      lineWidth: { value: pitch.lineWidth },
      circleRadius: { value: pitch.circleRadius },
      spotRadius: { value: pitch.spotRadius },
      cornerRadius: { value: pitch.cornerRadius },
      mowingAxis: { value: new Vector2(...grass.mowingAxis).normalize() },
      stripeWidth: { value: grass.stripeWidth },
      lightGrass: { value: new Color(grass.light) },
      darkGrass: { value: new Color(grass.dark) },
      dryGrass: { value: new Color(grass.dry) },
    })
    // Оставляем Three.js расчёт света и теней, меняем только цвет поверхности.
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform vec2 fieldSize;\n${markings}\n${turf}\nvoid main() {`)
      .replace(
        '#include <map_fragment>',
        'diffuseColor.rgb = turf((vMapUv - 0.5) * fieldSize * vec2(1.0, -1.0));',
      )
  }
  const mesh = new Mesh(new PlaneGeometry(length, width), material)
  mesh.name = 'Pitch'
  mesh.rotation.x = -Math.PI / 2
  mesh.receiveShadow = true
  return { mesh, layers }
}
