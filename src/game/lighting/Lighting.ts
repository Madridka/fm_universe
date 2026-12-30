import {
  BackSide,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
} from 'three'

import { lighting } from '@/game/config/lighting.config'

import type { Scene } from 'three'

/** Устанавливает освещение сцены. */
export const addLighting = (scene: Scene) => {
  const { ambient, key, fill, shadow, fog, sky } = lighting
  scene.fog = new FogExp2(fog.color, fog.density)
  scene.background = new Color(sky.zenith)
  const dome = new Mesh(
    new SphereGeometry(300, 48, 24),
    new ShaderMaterial({
      uniforms: {
        horizon: { value: new Color(sky.horizon) },
        zenith: { value: new Color(sky.zenith) },
      },
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position;
          vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position = clip.xyww;
        }`,
      fragmentShader: `
        uniform vec3 horizon, zenith;
        varying vec3 direction;
        void main() {
          float h = max(0.0, normalize(direction).y);
          gl_FragColor = vec4(mix(zenith, horizon, exp(-5.4 * h)), 1.0);
          #include <colorspace_fragment>
        }`,
      side: BackSide,
      depthWrite: false,
    }),
  )
  dome.frustumCulled = false
  dome.name = 'Sky'
  const main = new DirectionalLight(key.color, key.intensity)
  main.position.set(key.x, key.y, key.z)
  main.castShadow = true
  main.shadow.mapSize.setScalar(shadow.resolution)
  const size = shadow.halfSize
  Object.assign(main.shadow.camera, {
    left: -size,
    right: size,
    top: size,
    bottom: -size,
    far: shadow.depth,
  })
  main.shadow.camera.updateProjectionMatrix()
  main.shadow.radius = shadow.softness
  main.shadow.bias = -0.00006
  main.shadow.normalBias = 0.012

  const rim = new DirectionalLight(fill.color, fill.intensity)
  rim.position.set(fill.x, fill.y, fill.z)
  const hemisphere = new HemisphereLight(ambient.sky, ambient.ground, ambient.intensity)
  scene.add(dome, hemisphere, main, rim)
  return { keyLight: main, dome, hemisphere, rim }
}
