import { Box3, Ray, Vector3 } from 'three'

const ray = new Ray()
const hit = new Vector3()

// Здесь нужны только пересечения внутри отрезка, общие вершины швов допустимы.
/** Определяет пересечение границы. */
const crosses = (edges: Vector3[], [a, b, c]: Vector3[]) => {
  for (let i = 0; i < 3; i++) {
    ray.origin.copy(edges[i])
    const end = edges[(i + 1) % 3]
    ray.direction.subVectors(end, ray.origin).normalize()
    if (!ray.intersectTriangle(a, b, c, false, hit)) continue
    const d = ray.origin.distanceTo(hit)
    if (d > 1e-6 && d < ray.origin.distanceTo(end) - 1e-6) return true
  }
  return false
}

/** Ищет пересечения ткани с моделью. */
export const clothIntersections = (
  faces: number[][],
  point: (index: number) => Vector3,
  isCloth: (index: number) => boolean,
) => {
  const triangles = faces.map(face => {
    const p = face.map(point)
    return { p, cloth: isCloth(face[0]), box: new Box3().setFromPoints(p) }
  })
  const crossings = []
  for (let i = 0; i < triangles.length; i++) {
    const a = triangles[i]
    for (let j = i + 1; j < triangles.length; j++) {
      const b = triangles[j]
      if ((!a.cloth && !b.cloth) || !a.box.intersectsBox(b.box)) continue
      if (crosses(a.p, b.p) || crosses(b.p, a.p)) crossings.push([i, j])
    }
  }
  return crossings
}
