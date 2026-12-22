import { Group } from 'three'
import { equipment } from '../config/equipment.config'
import { pitch } from '../config/pitch.config'
import { createBall } from './Ball'
import { createBench } from './Benches'
import { createCornerFlag } from './CornerFlag'
import { createGoal } from './Goal'

export function createEquipment(): Group {
  const objects = new Group()
  objects.name = 'Pitch equipment'
  const goal = createGoal()
  const flag = createCornerFlag()
  const bench = createBench()
  objects.add(createBall())

  for (const side of [-1, 1]) {
    const end = (side * pitch.length) / 2
    const posts = side === -1 ? goal : goal.clone()
    posts.position.x = end
    posts.rotation.y = (side * Math.PI) / 2
    const dugout = side === -1 ? bench : bench.clone()
    dugout.position.set(
      side * equipment.bench.centerX,
      0,
      pitch.width / 2 + equipment.bench.distanceFromLine,
    )
    objects.add(posts, dugout)

    for (const touchline of [-1, 1]) {
      const marker = flag.clone()
      marker.position.set(end, 0, (touchline * pitch.width) / 2)
      marker.rotation.y = -0.4
      objects.add(marker)
    }
  }
  return objects
}
