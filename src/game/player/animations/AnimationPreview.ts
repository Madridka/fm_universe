import { DemoMovement } from '@/game/player/animations/DemoMovement'

import type { AnimationMarkers } from '@/game/player/animations/AnimationMarkers'
import type { AnimationCommand, AnimationView } from '@/game/player/animations/AnimationView'
import type { PlayerAnimation } from '@/game/player/animations/PlayerAnimation'
import type { Group } from 'three'

// Состояние инструментов редактора, отдельно от кинематики футболиста.
export class AnimationPreview {
  readonly demo = new DemoMovement()
  straight = false
  follow = true
  rate = 1
  diagnostics = false
  private updateMs = 0
  private sampleStart = 0
  private sampleCount = 0
  private totalMs = 0

  constructor(
    private animation: PlayerAnimation,
    private group: Group,
    private markers: AnimationMarkers,
  ) {}

  /** Формирует представление текущего режима. */
  view(): AnimationView {
    const { animation, demo } = this
    return {
      choice: animation.choice,
      state: animation.state,
      target: animation.target,
      speed: animation.speed,
      targetSpeed: animation.targetSpeed,
      paused: animation.paused,
      phase: animation.phase,
      cadence: animation.cadence,
      stepLength: animation.stepLength,
      support: animation.support,
      blend: animation.blend,
      straight: this.straight,
      rate: this.rate,
      follow: this.follow,
      distance: demo.distance,
      finished: demo.finished,
      diagnostics: this.diagnostics,
      markers: { ...this.markers.flags },
      updateMs: this.updateMs,
    }
  }

  /** Передаёт команду перемещения. */
  private move(distance: number) {
    if (!this.straight) return
    this.demo.advance(this.group.position, this.group.rotation.y, distance)
    if (this.demo.finished) this.animation.pause()
  }

  /** Обновляет состояние текущего кадра. */
  update(dt: number) {
    const start = this.diagnostics ? performance.now() : 0
    const distance = this.animation.update(dt * this.rate)
    if (this.diagnostics) {
      this.totalMs += performance.now() - start
      this.sampleCount++
      if (start - this.sampleStart >= 250) {
        this.updateMs = this.totalMs / this.sampleCount
        this.totalMs = this.sampleCount = 0
        this.sampleStart = start
      }
    }
    this.move(distance)
    return distance > 0
  }

  /** Перезапускает текущий сценарий. */
  private restart(play: boolean) {
    this.demo.reset(this.group.position)
    this.animation.reset()
    if (play) this.animation.resume()
    else this.animation.pause()
  }

  /** Передаёт команду контроллеру выбранного режима. */
  command(command: AnimationCommand) {
    const { animation } = this
    switch (command.type) {
      case 'state':
        animation.setState(command.value)
        break
      case 'speed':
        animation.setSpeed(command.value)
        break
      case 'rate':
        this.rate = command.value
        break
      case 'phase':
        animation.seek(command.value)
        break
      case 'marker':
        this.markers.toggle(command.value)
        break
      case 'diagnostics':
        this.diagnostics = !this.diagnostics
        break
      case 'follow':
        this.follow = !this.follow
        break
      case 'mode':
        this.straight = !this.straight
        break
      case 'step':
        if (!this.demo.finished) this.move(animation.step())
        break
      case 'reset':
      case 'repeat':
        this.restart(command.type === 'repeat')
        break
      case 'pause':
        animation.pause()
        break
      case 'play':
      case 'togglePause':
        if (this.demo.finished) this.restart(true)
        else if (command.type === 'togglePause' && !animation.paused) animation.pause()
        else animation.resume()
        break
    }
  }
}
