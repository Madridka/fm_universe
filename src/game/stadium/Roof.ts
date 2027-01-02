import {
  BoxGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
} from 'three'

import { roof } from '@/game/config/arena.config'
import { stadium } from '@/game/config/stadium.config'
import { Sector, sectorCount, SurfaceBatch } from '@/game/stadium/BowlGeometry'
import { createFloodlights } from '@/game/stadium/Floodlights'

import type { LightBank } from '@/game/stadium/Floodlights'
import type { Matrix4, Vector3 } from 'three'

class Trusses {
  private readonly transforms: Matrix4[] = []
  private readonly beam = new Object3D()

  /** Связывает соседние элементы модели. */
  link(a: Vector3, b: Vector3, size: number) {
    this.beam.position.lerpVectors(a, b, 0.5)
    this.beam.lookAt(b)
    this.beam.scale.set(size, size, a.distanceTo(b) + 0.025)
    this.beam.updateMatrix()
    this.transforms.push(this.beam.matrix.clone())
  }

  /** Собирает объект сетки для сцены. */
  mesh() {
    const mesh = new InstancedMesh(
      new BoxGeometry(),
      new MeshLambertMaterial({ color: roof.steel }),
      this.transforms.length,
    )
    this.transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    return mesh
  }
}

/** Добавляет навес. */
const addCanopy = (sector: Sector, panels: SurfaceBatch, trusses: Trusses) => {
  const { inner, outer, ridge, eave, trussDepth } = roof
  const span = outer - inner
  const rise = ridge - eave
  const lower = eave - trussDepth
  const strips = 8
  /** Строит точку поверхности. */
  const point = (t: number, drop = 0) =>
    sector.point(-0.5, inner + span * t, eave + rise * t - drop)

  for (let i = 0; i < strips; i++) {
    const a = i / strips
    const b = (i + 1) / strips
    const seam = b - 0.004
    const start: [number, number] = [inner + span * a, eave + rise * a]
    const end: [number, number] = [inner + span * b, eave + rise * b]
    const lip: [number, number] = [inner + span * seam, eave + rise * seam]
    sector.strip(panels, start, lip, i % 2 ? roof.panel : roof.edges, -0.5, 0.5, roof.panel)
    sector.strip(panels, lip, end, roof.seam)
    const knee = point((a + b) / 2, trussDepth)
    trusses.link(point(a), knee, 0.17)
    trusses.link(knee, point(b), 0.17)
    trusses.link(point(a, trussDepth), point(b, trussDepth), 0.27)
    trusses.link(point(a), point(b), 0.3)
    if (i % 2 === 0) {
      trusses.link(point(a, trussDepth), sector.point(0.5, start[0], start[1] - trussDepth), 0.16)
    }
  }
  // Две опоры в форме V на внешней стене и решётка вдоль кромки крыши.
  for (const foot of [-0.5, 0]) {
    trusses.link(sector.point(foot, stadium.outerRadius, stadium.wallHeight), point(1), 0.45)
  }
  sector.strip(panels, [inner, eave - 0.6], [inner, eave], roof.edges, -0.5, 0.5, roof.seam)
  sector.strip(panels, [inner, eave], [inner, eave + 0.12], roof.trim)
  sector.strip(panels, [outer, ridge - 0.55], [outer, ridge], roof.steel)
  const sections = 6
  for (let i = 0; i < sections; i++) {
    const a = i / sections - 0.5
    const b = (i + 1) / sections - 0.5
    const vertex = sector.point((a + b) / 2, inner, eave - 0.6)
    trusses.link(sector.point(a, inner, lower), vertex, 0.11)
    trusses.link(vertex, sector.point(b, inner, lower), 0.11)
    trusses.link(sector.point(a, inner, lower), sector.point(b, inner, lower), 0.23)
  }
}

/** Формирует кровлю над секторами. */
export const createRoof = () => {
  const group = new Group()
  const panels = new SurfaceBatch()
  const trusses = new Trusses()
  const banks: LightBank[] = []
  for (let side = 0; side < 8; side++) {
    const count = sectorCount(side, 3)
    for (let i = 0; i < count; i++) {
      const sector = new Sector(side, i, count)
      addCanopy(sector, panels, trusses)
      const height = roof.eave - roof.trussDepth
      for (const u of [-0.2, 0.2]) {
        trusses.link(
          sector.point(u, roof.inner, height),
          sector.point(u, roof.inner - 0.3, height - 1.4),
          0.17,
        )
      }
      banks.push({ position: sector.point(0, roof.inner - 0.35, height - 1.5), yaw: sector.yaw(0) })
    }
  }
  const material = new MeshLambertMaterial({ side: DoubleSide, vertexColors: true })
  const supports = trusses.mesh()
  supports.name = 'Roof supports'
  group.name = 'Roof'
  group.add(new Mesh(panels.geometry(), material), createFloodlights(banks))
  return { canopy: group, supports }
}
