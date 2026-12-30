import { CylinderGeometry, Group, Mesh, MeshLambertMaterial, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { equipment } from '@/game/config/equipment.config'
import { pitch } from '@/game/config/pitch.config'
import { contactShadow } from '@/game/world/ContactShadow'
import { createGoalNet } from '@/game/world/GoalNet'

type Point = [number, number, number]

/** Строит трубку между точками. */
const tube = (from: Point, to: Point, radius: number) => {
  const start = new Vector3(...from)
  const axis = new Vector3(...to).sub(start)
  const center = start.addScaledVector(axis, 0.5)
  const geometry = new CylinderGeometry(radius, radius, axis.length(), 16)
  geometry.rotateX(Math.acos(axis.y / axis.length()))
  geometry.rotateY(Math.atan2(axis.x, axis.z))
  return geometry.translate(center.x, center.y, center.z)
}

/** Собирает каркас ворот и сетку. */
export const createGoal = () => {
  const goal = new Group()
  goal.name = 'Goal'
  const { baseDepth, roofDepth, frameRadius, frameColor } = equipment.goal
  const radius = pitch.lineWidth / 2
  // Размеры ворот заданы между внутренними поверхностями труб.
  const x = pitch.goalWidth / 2 + radius
  const y = pitch.goalHeight + radius
  const r = frameRadius
  const bars = [
    tube([-x - radius, y, 0], [x + radius, y, 0], radius),
    tube([-x, r, baseDepth], [x, r, baseDepth], r),
    tube([-x, y, roofDepth], [x, y, roofDepth], r * 0.5),
  ]
  for (const side of [-x, x]) {
    bars.push(
      tube([side, 0, 0], [side, y, 0], radius),
      tube([side, r, 0], [side, r, baseDepth], r),
      tube([side, y, 0], [side, y, roofDepth], r),
      tube([side, r, baseDepth], [side, y, roofDepth], r),
    )
  }

  const frame = new Mesh(
    mergeGeometries(bars),
    new MeshLambertMaterial({ color: frameColor, emissive: frameColor, emissiveIntensity: 0.23 }),
  )
  frame.castShadow = true
  const shadow = contactShadow(
    [x, 0, 0.21, 0.21, 0.53],
    [-x, 0, 0.21, 0.21, 0.53],
    [x, baseDepth / 2, 0.13, baseDepth * 0.63, 0.45],
    [-x, baseDepth / 2, 0.13, baseDepth * 0.63, 0.45],
    [0, baseDepth, x * 1.2, 0.13, 0.45],
  )
  goal.add(frame, createGoalNet(x, y), shadow)
  return goal
}
