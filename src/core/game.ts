import { type Course, EYE, type Spot, along } from './course.ts'
import { DEG, type V3, angleBetween, anglesTo, clamp, direction, rayBox, rayMiss, sees, turn } from './math.ts'

export const TICK = 1 / 120
export const HIT_RADIUS = 0.46
export const STEP_OUT = 0.13 // seconds a bug takes to step out
const SHOT_GAP = 0.16

export type Bug = { spot: Spot; born: number; seen: number; off: { yaw: number; pitch: number; total: number } | null; aimWas: { yaw: number; pitch: number } | null; end: number; state: 'out' | 'hit' | 'gone'; points: number; limit: number; pos: V3 }
export type GameEvent =
  | { type: 'step'; bug: Bug } | { type: 'seen'; bug: Bug } | { type: 'hit'; bug: Bug } | { type: 'gone'; bug: Bug }
  | { type: 'miss'; point: V3 } | { type: 'clear'; spot: Spot } | { type: 'end' }

/** The whole game without a screen: the same course and the same hand movements always give the same score. */
export class Game {
  course: Course
  time = 0
  dist = 0
  /** Aim relative to the direction of walking. */
  aim = { yaw: 0, pitch: -0.02 }
  heading: number
  eye: V3
  bugs: Bug[] = []
  score = 0
  shots = 0
  over = false
  track: number[] = [] // aim in the world, 60 times a second: yaw, pitch
  shotTimes: number[] = []
  private next = 0
  private lastShot = -1
  private ticks = 0
  private events: GameEvent[] = []

  constructor(course: Course) {
    this.course = course
    const p = along(course, 0)
    this.heading = p.yaw; this.eye = { x: p.x, y: EYE, z: p.z }
  }

  get total() { return this.course.spots.filter((s) => s.bug).length }
  get world() { return { yaw: this.heading + this.aim.yaw, pitch: this.aim.pitch } }
  get speed() { return 3.1 + 1.3 * Math.min(1, this.dist / this.course.length) }

  move(dyaw: number, dpitch: number) {
    this.aim.yaw = clamp(this.aim.yaw + dyaw, -62 * DEG, 62 * DEG)
    this.aim.pitch = clamp(this.aim.pitch + dpitch, -24 * DEG, 24 * DEG)
  }

  shoot() {
    if (this.over || this.time - this.lastShot < SHOT_GAP) return false
    this.lastShot = this.time; this.shots++; this.shotTimes.push(this.time)
    const d = direction(this.world.yaw, this.world.pitch)
    let wall = Infinity
    for (const b of this.course.boxes) wall = Math.min(wall, rayBox(this.eye, d, b))
    let best: Bug | null = null, bestAlong = Infinity
    for (const b of this.bugs) {
      if (b.state !== 'out') continue
      const r = rayMiss(this.eye, d, b.pos)
      if (r.miss <= HIT_RADIUS && r.along < wall + 0.3 && r.along < bestAlong) { best = b; bestAlong = r.along }
    }
    if (best && best.seen >= 0) {
      best.state = 'hit'; best.end = this.time
      const quick = 1 - clamp((this.time - best.seen) / best.limit, 0, 1), close = 1 - clamp((best.off!.total / DEG) / 20, 0, 1)
      best.points = Math.round((100 + 450 * quick + 450 * close) / 10) * 10
      this.score += best.points
      this.events.push({ type: 'hit', bug: best })
    } else {
      this.score = Math.max(0, this.score - 50)
      const r = Math.min(wall, 40)
      this.events.push({ type: 'miss', point: { x: this.eye.x + d.x * r, y: this.eye.y + d.y * r, z: this.eye.z + d.z * r } })
    }
    return true
  }

  step() {
    if (this.over) return
    this.time += TICK; this.ticks++
    this.dist += this.speed * TICK * Math.min(1, this.time / 0.8)
    const p = along(this.course, this.dist), ahead = along(this.course, this.dist + 1.6)
    this.eye.x = p.x; this.eye.z = p.z
    // The body turns towards where the path goes; the aim is on top of that.
    this.heading += turn(Math.atan2(ahead.x - p.x, ahead.z - p.z), this.heading) * Math.min(1, TICK * 7)
    const spots = this.course.spots
    while (this.next < spots.length && this.dist >= spots[this.next].at) {
      const spot = spots[this.next++]
      if (!spot.bug) { this.events.push({ type: 'clear', spot }); continue }
      const bug: Bug = { spot, born: this.time, seen: -1, off: null, aimWas: null, end: -1, state: 'out', points: 0, limit: 1.35 - 0.4 * (this.dist / this.course.length), pos: { ...spot.hide } }
      this.bugs.push(bug); this.events.push({ type: 'step', bug })
    }
    for (const b of this.bugs) {
      if (b.state !== 'out') continue
      const k = clamp((this.time - b.born) / STEP_OUT, 0, 1), e = 1 - (1 - k) ** 2
      b.pos.x = b.spot.hide.x + (b.spot.out.x - b.spot.hide.x) * e; b.pos.z = b.spot.hide.z + (b.spot.out.z - b.spot.hide.z) * e
      if (b.seen < 0 && sees(this.eye, b.pos, this.course.boxes)) {
        // The moment that matters: where was the aim before the player could react?
        b.seen = this.time
        const w = this.world, to = anglesTo(this.eye, b.spot.out)
        b.aimWas = w
        b.off = { yaw: turn(w.yaw, to.yaw), pitch: w.pitch - to.pitch, total: angleBetween(direction(w.yaw, w.pitch), direction(to.yaw, to.pitch)) }
        this.events.push({ type: 'seen', bug: b })
      }
      if ((b.seen >= 0 && this.time - b.seen > b.limit) || this.time - b.born > 3) { b.state = 'gone'; b.end = this.time; this.events.push({ type: 'gone', bug: b }) }
    }
    if (this.ticks % 2 === 0) this.track.push(this.world.yaw, this.world.pitch)
    if (this.dist >= this.course.length - 6 && !this.bugs.some((b) => b.state === 'out')) { this.over = true; this.events.push({ type: 'end' }) }
  }

  drain() { const e = this.events; this.events = []; return e }

  result() {
    const seen = this.bugs.filter((b) => b.off), hit = this.bugs.filter((b) => b.state === 'hit')
    const mean = (v: number[]) => v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0
    return {
      score: this.score, hit: hit.length, total: this.total, shots: this.shots, seconds: this.time,
      off: mean(seen.map((b) => b.off!.total)) / DEG, tilt: mean(seen.map((b) => b.off!.pitch)) / DEG, reaction: mean(hit.map((b) => b.end - b.seen)),
      dots: seen.map((b) => ({ x: -b.off!.yaw / DEG, y: b.off!.pitch / DEG, hit: b.state === 'hit' })),
    }
  }
}
