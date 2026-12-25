import type { Game } from './game.ts'
import { BUG_HEIGHT, along } from './course.ts'
import { DEG, anglesTo, random, turn } from './math.ts'

/** A simulated player. `places` holds the aim on the next corner; otherwise it looks straight ahead. */
export type Habit = { places: boolean; reaction: number; flick: number; wobble: number }

type Aim = { yaw: number; pitch: number }

export class Bot {
  private readonly rnd: () => number
  private wob: Aim = { yaw: 0, pitch: 0 }
  private aimFor = -1
  private error: Aim = { yaw: 0, pitch: 0 }
  private from: Aim = { yaw: 0, pitch: 0 }
  private start = 0
  private took = 1
  private shotAt = Infinity
  private habit: Habit

  constructor(habit: Habit, seed = 1) { this.habit = habit; this.rnd = random(seed) }

  private gauss() { return Math.sqrt(-2 * Math.log(1 - this.rnd())) * Math.cos(2 * Math.PI * this.rnd()) }

  /** Decide where to aim, and whether to click, before the next step of the game. */
  play(game: Game) {
    const set = (yaw: number, pitch: number) => game.move(turn(yaw - game.heading, game.aim.yaw), pitch - game.aim.pitch)
    const live = game.bugs.findIndex((b) => b.state === 'out' && b.seen >= 0)
    if (live >= 0) {
      const b = game.bugs[live]
      if (game.time - b.seen < this.habit.reaction) return
      const to = anglesTo(game.eye, b.pos)
      if (this.aimFor !== live) {
        this.aimFor = live; this.from = game.world; this.start = game.time
        const d = Math.hypot(turn(to.yaw, this.from.yaw), to.pitch - this.from.pitch) / DEG
        this.took = d < 1.6 ? 0.05 : 0.08 + this.habit.flick * Math.log2(1 + d / 1.6) // Fitts' law: further takes longer
        const w = Math.min(2.4, 0.1 * d + 0.5) * DEG
        this.error = { yaw: this.gauss() * w, pitch: this.gauss() * w }; this.shotAt = this.start + this.took
      }
      const k = Math.min(1, (game.time - this.start) / this.took), e = k * k * (3 - 2 * k), f = this.from
      set(f.yaw + turn(to.yaw + this.error.yaw, f.yaw) * e, f.pitch + (to.pitch + this.error.pitch - f.pitch) * e)
      if (game.time >= this.shotAt) {
        game.shoot()
        if (b.state === 'out') { this.error = { yaw: this.error.yaw * 0.3, pitch: this.error.pitch * 0.3 }; this.from = game.world; this.start = game.time; this.took = 0.16; this.shotAt = this.start + 0.24 }
      }
      return
    }
    const wobble = () => this.gauss() * this.habit.wobble * 0.17 * DEG
    this.wob = { yaw: this.wob.yaw * 0.985 + wobble(), pitch: this.wob.pitch * 0.985 + wobble() }
    let to: Aim = { yaw: along(game.course, game.dist + 1.6).yaw, pitch: -0.02 }
    if (this.habit.places) {
      const s = game.course.spots.find((c) => c.at > game.dist)
      if (s) to = anglesTo(game.eye, { x: s.edge.x * 0.35 + s.out.x * 0.65, y: BUG_HEIGHT, z: s.edge.z * 0.35 + s.out.z * 0.65 })
    }
    const w = game.world, rate = 6 / 120
    set(w.yaw + turn(to.yaw + this.wob.yaw, w.yaw) * rate, w.pitch + (to.pitch + this.wob.pitch - w.pitch) * rate)
  }
}

export function playAs(game: Game, habit: Habit, seed = 1) {
  const bot = new Bot(habit, seed)
  while (!game.over) { bot.play(game); game.step(); game.drain() }
  return game.result()
}
