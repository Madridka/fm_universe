import { expect, test } from 'bun:test'
import { SkinnedMesh, Vector3 } from 'three'

import { setStance } from '@/game/player/animations/Poses'
import { createBodyGeometry } from '@/game/player/geometry/BodyGeometry'
import { atlasSize } from '@/game/player/kit/layout'
import { bodyTypes, playerConfig } from '@/game/player/player.config'
import { createRig } from '@/game/player/PlayerSkeleton'
import { clothIntersections } from './meshIntersections'

test('Все воротники сохраняют швы и не пересекают шею, плечи и грудь', () => {
  for (const bodyType of bodyTypes) {
    for (const type of ['round', 'v', 'polo'] as const) {
      for (const thickness of [0.7, 1.4]) {
        for (const [height, weight, slope] of [
          [1.6, 140, -8],
          [1.6, 45, 8],
          [1.85, 80, 0],
          [2.05, 140, 8],
          [2.05, 45, -8],
        ]) {
          const config = structuredClone(playerConfig)
          Object.assign(config.appearance, { bodyType, height, weight })
          config.appearance.shoulders.slope = slope
          Object.assign(config.kit.design.jersey.collar, { type, thickness })
          const rig = createRig(config.appearance)
          const geometry = createBodyGeometry(rig, config)
          const mesh = new SkinnedMesh(geometry)
          mesh.add(rig.root)
          mesh.bind(rig.skeleton)
          const { position, uv1 } = geometry.attributes
          /** Формирует профиль воротника. */
          const collar = (i: number) =>
            uv1.getX(i) * atlasSize.width === 928 && (1 - uv1.getY(i)) * atlasSize.height > 1300
          const faces: number[][] = []
          const index = geometry.index!.array
          for (let i = 0; i < index.length; i += 3) {
            const face = [index[i], index[i + 1], index[i + 2]]
            if (face.some(j => position.getY(j) > rig.size.level(1.425))) faces.push(face)
          }
          const vertices = new Set(faces.flat())
          const seam = [...vertices].filter(collar).flatMap(i => {
            const p = new Vector3().fromBufferAttribute(position, i)
            const j = [...vertices].find(
              k =>
                !collar(k) && p.distanceTo(new Vector3().fromBufferAttribute(position, k)) < 1e-7,
            )
            return j === undefined ? [] : [[i, j]]
          })
          // 16 точек горловины и 12 точек шеи.
          expect(seam).toHaveLength(28)
          for (const pose of ['bind', 'idle', 'test']) {
            if (pose !== 'bind') setStance(rig, 0.9, pose === 'test')
            mesh.updateMatrixWorld(true)
            // Сводим sin(π) и sin(-π) на общем ребре заднего шва к нулю.
            /** Строит точку поверхности. */
            const point = (i: number) =>
              mesh
                .getVertexPosition(i, new Vector3())
                .multiplyScalar(1e8)
                .round()
                .multiplyScalar(1e-8)
            for (const [i, j] of seam) expect(point(i).distanceTo(point(j))).toBeLessThan(1e-6)
            expect(
              clothIntersections(faces, point, collar),
              [bodyType, type, thickness, height, weight, pose].join('/'),
            ).toEqual([])
          }
          geometry.dispose()
          rig.skeleton.dispose()
        }
      }
    }
  }
})
