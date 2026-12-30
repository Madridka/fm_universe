import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three'

type Footprint = [x: number, z: number, rx: number, rz: number, opacity: number]

// Под небольшими предметами разрешения общей карты теней не хватает.
// Интерполируем прозрачность от центра эллипса к его краям без текстуры.
/** Создаёт контактную тень. */
export const contactShadow = (...footprints: Footprint[]) => {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const segments = 20
  for (const [x, z, rx, rz, opacity] of footprints) {
    const center = positions.length / 3
    positions.push(x, 0.006, z)
    colors.push(0, 0, 0, opacity)
    for (let i = 0; i < segments; i++) {
      const angle = (2 * Math.PI * i) / segments
      positions.push(x + rx * Math.sin(angle), 0.006, z + rz * Math.cos(angle))
      colors.push(0, 0, 0, 0)
      indices.push(center, center + 1 + i, center + 1 + ((i + 1) % segments))
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  const mesh = new Mesh(
    geometry,
    new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  )
  mesh.renderOrder = -1
  mesh.name = 'Contact shadow'
  return mesh
}
