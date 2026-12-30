import { Group } from 'three'

import { equipment } from '@/game/config/equipment.config'
import { pitch } from '@/game/config/pitch.config'
import { createBall } from '@/game/world/Ball'
import { createBench } from '@/game/world/Benches'
import { createCornerFlag } from '@/game/world/CornerFlag'
import { createGoal } from '@/game/world/Goal'

/** Расставляет инвентарь на поле. */
export const createEquipment = (): Group => {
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
