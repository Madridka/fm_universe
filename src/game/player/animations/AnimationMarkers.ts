import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  GridHelper,
  LineBasicMaterial,
  LineSegments,
  Points,
  PointsMaterial,
  SkeletonHelper,
} from 'three'

import type { Marker } from '@/game/player/animations/AnimationView'
import type { Footstep } from '@/game/player/animations/Footstep'
import type { Group, SkinnedMesh } from 'three'

/** Формирует набор точек. */
const dots = (geometry: BufferGeometry, color: number, size: number) => {
  const mesh = new Points(
    geometry,
    new PointsMaterial({
      color,
      size,
      sizeAttenuation: false,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    }),
  )
  mesh.renderOrder = 11
  mesh.frustumCulled = false
  return mesh
}

/** Собирает координаты вершин. */
const positions = (values: number[]) => {
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(values, 3))
}

export class AnimationMarkers {
  readonly flags: Record<Marker, boolean> = {
    skeleton: false,
    joints: false,
    contacts: false,
    direction: false,
    surface: false,
  }
  private helper?: SkeletonHelper
  private joints?: Points<BufferGeometry, PointsMaterial>
  private contacts?: Points<BufferGeometry, PointsMaterial>
  private grid?: GridHelper
  private arrow?: LineSegments<BufferGeometry, LineBasicMaterial>

  constructor(
    private group: Group,
    private mesh: SkinnedMesh,
  ) {}

  /** Перестраивает ресурсы изменившейся модели. */
  rebuild() {
    this.helper?.removeFromParent()
    this.helper?.dispose()
    this.joints?.material.dispose()
    this.helper = this.joints = undefined
    if (!this.flags.skeleton && !this.flags.joints) return
    const helper = new SkeletonHelper(this.mesh)
    helper.setColors(new Color(0xe60944), new Color(0x0044ff))
    helper.renderOrder = 10
    helper.frustumCulled = false
    this.joints = dots(helper.geometry, 0x00ebd2, 5)
    helper.add(this.joints)
    if (!Array.isArray(helper.material)) helper.material.visible = this.flags.skeleton
    this.joints.visible = this.flags.joints
    this.helper = helper
    this.attach()
  }

  /** Подключает объект к родительскому узлу. */
  attach() {
    if (this.helper) this.group.parent?.add(this.helper)
  }

  /** Отсоединяет объект от родителя. */
  detach() {
    this.helper?.removeFromParent()
  }

  /** Переключает активность режима. */
  toggle(marker?: Marker) {
    const flags = this.flags
    if (!marker) flags.skeleton = flags.joints = !(flags.skeleton && flags.joints)
    else flags[marker] = !flags[marker]
    if (marker === 'contacts') {
      this.contacts ??= dots(positions([0, 0, 0, 0, 0, 0]), 0xffd24a, 10)
      if (flags.contacts) this.group.add(this.contacts)
      else this.contacts.removeFromParent()
    } else if (marker === 'surface') {
      this.grid ??= new GridHelper(2, 10, 0xffd24a, 0x68ffeb)
      this.grid.position.y = 0.008
      if (flags.surface) this.group.add(this.grid)
      else this.grid.removeFromParent()
    } else if (marker === 'direction') {
      this.arrow ??= new LineSegments(
        positions([0, 0, 0, 0, 0, 1.1, -0.12, 0, 0.92, 0, 0, 1.1, 0.12, 0, 0.92, 0, 0, 1.1]),
        new LineBasicMaterial({ color: 0xffe536, toneMapped: false }),
      )
      this.arrow.position.y = 0.013
      if (flags.direction) this.group.add(this.arrow)
      else this.arrow.removeFromParent()
    } else this.rebuild()
  }

  /** Обновляет состояние текущего кадра. */
  update(feet: Footstep[], active: boolean) {
    if (!this.contacts || !this.flags.contacts) return
    const geometry = this.contacts.geometry
    const positions = geometry.attributes.position
    let count = 0
    if (active) {
      for (let i = 0; i < feet.length; i++) {
        const { contact, supported } = feet[i]
        if (supported) positions.setXYZ(count++, contact.x, 0.012, contact.z)
      }
    }
    positions.needsUpdate = true
    geometry.setDrawRange(0, count)
  }

  /** Освобождает графический контекст. */
  releaseContext() {
    this.joints?.material.dispose()
    this.helper?.dispose()
    this.grid?.dispose()
    for (const item of [this.arrow, this.contacts]) {
      item?.geometry.dispose()
      item?.material.dispose()
    }
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.detach()
    this.arrow?.removeFromParent()
    this.contacts?.removeFromParent()
    this.grid?.removeFromParent()
    this.releaseContext()
  }
}
