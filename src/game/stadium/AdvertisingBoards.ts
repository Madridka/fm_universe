import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'

import { boards } from '@/game/config/arena.config'

/** Рисует панель. */
const drawPanel = () => {
  const panel = document.createElement('canvas')
  panel.width = 2048
  panel.height = 128
  const ctx = panel.getContext('2d')!
  ctx.fillStyle = boards.teal
  ctx.fillRect(0, 0, panel.width, panel.height)
  ctx.fillStyle = boards.navy
  ctx.fill(new Path2D('M 568 128 L 640 0 H 1480 L 1408 128 Z'))
  ctx.fillStyle = boards.accent
  ctx.fill(
    new Path2D('M 582 128 L 654 0 H 672 L 600 128 Z M 1376 128 L 1448 0 H 1466 L 1394 128 Z'),
  )
  for (const x of [226, 1720]) {
    for (let n = 0; n < 3; n++) {
      ctx.save()
      ctx.translate(x + n * 79, 0)
      ctx.fill(new Path2D('M -60 8 H -7 L 50 64 L -7 120 H -60 L -3 64 Z'))
      ctx.restore()
    }
  }
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  ctx.font = 'italic 900 101px Arial, sans-serif'
  ctx.fillText(boards.brand.toUpperCase(), 1020, 100, 670)
  ctx.fillStyle = '#01092428'
  for (let i = 0; i < panel.width; i += 4) ctx.fillRect(i, 0, 1, panel.height)
  for (let i = 0; i < panel.height; i += 4) ctx.fillRect(0, i, panel.width, 1)
  const map = new CanvasTexture(panel)
  map.wrapS = RepeatWrapping
  map.anisotropy = 8
  map.colorSpace = SRGBColorSpace
  return map
}

/** Размещает рекламные панели. */
export const createBoards = () => {
  const { x, z, cornerCut: c, benchEntry: gap, bottom, height, depth } = boards
  const group = new Group()
  const path = [
    [-gap, z],
    [-x + c, z],
    [-x, z - c],
    [-x, -z + c],
    [-x + c, -z],
    [x - c, -z],
    [x, -z + c],
    [x, z - c],
    [x - c, z],
    [gap, z],
  ]
  const cases = new InstancedMesh(
    new BoxGeometry(),
    new MeshLambertMaterial({ color: boards.casing }),
    path.length - 1,
  )
  const transform = new Object3D()
  const top = bottom + height
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i]
    const [bx, bz] = path[i + 1]
    const length = Math.hypot(bx - ax, bz - az)
    const angle = Math.atan2(az - bz, bx - ax)
    const n = Math.round(length / boards.moduleWidth)
    // На срезах углов показываем только шевроны без обрезанной надписи.
    const repeats = n || 0.25
    positions.push(ax, bottom, az, bx, bottom, bz, bx, top, bz, ax, top, az)
    uvs.push(0, 0, repeats, 0, repeats, 1, 0, 1)
    const k = i * 4
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
    transform.position.set((ax + bx) / 2, top / 2, (az + bz) / 2)
    transform.rotation.y = angle
    transform.translateZ(-depth / 2 - 0.035)
    transform.scale.set(length + 0.05, top + 0.035, depth)
    transform.updateMatrix()
    cases.setMatrixAt(i, transform.matrix)
  }
  const screen = new BufferGeometry()
  screen.setAttribute('position', new Float32BufferAttribute(positions, 3))
  screen.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  screen.setIndex(indices)
  cases.castShadow = true
  const panel = drawPanel()
  const led = new MeshBasicMaterial({
    map: panel,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetUnits: -3,
  })
  group.add(cases, new Mesh(screen, led))
  return { boards: group, panel }
}
