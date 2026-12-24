import { type Box, type V3, random, sees } from './math.ts'

/** A place a bug can hide. Every spot looks the same whether or not a bug is there. */
export type Spot = { hide: V3; out: V3; edge: V3; at: number; bug: boolean; kind: 'door' | 'pillar' | 'turn' }
export type Course = { seed: number; walls: Box[]; pillars: Box[]; boxes: Box[]; spots: Spot[]; path: { x: number; z: number }[]; length: number }

export const EYE = 1.6
export const BUG_HEIGHT = 1.45
const T = 0.6 // wall thickness
const DOOR = 2.4

type Seg = { x: number; z: number; along: 'z' | 'x'; len: number; w: number }

/**
 * A staircase of corridors: ahead, right, ahead, left... It never crosses itself.
 * Each corridor has two hiding places, and each turn is one more.
 */
export function makeCourse(seed: number, corridors = 10): Course {
  const rnd = random(seed), pick = (a: number, b: number) => a + rnd() * (b - a)
  const walls: Box[] = [], pillars: Box[] = [], spots: Spot[] = []
  const segs: Seg[] = []
  let x = 0, z = 0
  for (let i = 0; i < corridors; i++) {
    const along = i % 2 ? 'x' as const : 'z' as const, len = i ? pick(17, 20) : 21
    segs.push({ x, z, along, len, w: 6 })
    if (along === 'z') z += len; else x += len
  }
  // Path: straight lines with rounded turns
  const path: { x: number; z: number }[] = [{ x: 0, z: 0 }], R = 3.2
  segs.forEach((s, i) => {
    const ex = s.along === 'x' ? s.x + s.len : s.x, ez = s.along === 'z' ? s.z + s.len : s.z
    if (i === segs.length - 1) { path.push({ x: ex, z: ez }); return }
    const [ax, az, bx, bz] = s.along === 'z' ? [ex, ez - R, ex + R, ez] : [ex - R, ez, ex, ez + R]
    for (let k = 0; k <= 10; k++) { const t = k / 10, u = 1 - t; path.push({ x: u * u * ax + 2 * u * t * ex + t * t * bx, z: u * u * az + 2 * u * t * ez + t * t * bz }) }
  })
  const lens = [0]
  for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z))
  const length = lens[lens.length - 1]
  /** Distance along the path nearest to a point. */
  const pathAt = (px: number, pz: number) => {
    let best = Infinity, at = 0
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1
      const t = Math.min(1, Math.max(0, ((px - a.x) * dx + (pz - a.z) * dz) / l2)), d = Math.hypot(px - a.x - dx * t, pz - a.z - dz * t)
      if (d < best) { best = d; at = lens[i - 1] + t * Math.sqrt(l2) }
    }
    return at
  }

  segs.forEach((s, i) => {
    const h = s.w / 2
    // Local frame: u runs along the corridor, v across it (+v is right when looking along it for 'z', left for 'x')
    const P = (u: number, v: number): V3 => s.along === 'z' ? { x: s.x + v, y: BUG_HEIGHT, z: s.z + u } : { x: s.x + u, y: BUG_HEIGHT, z: s.z + v }
    const B = (u0: number, u1: number, v0: number, v1: number, top: number): Box => {
      const [a, b] = [P(Math.min(u0, u1), Math.min(v0, v1)), P(Math.max(u0, u1), Math.max(v0, v1))]
      return { x0: a.x, x1: b.x, z0: a.z, z1: b.z, y0: 0, y1: top }
    }
    // The corridor turns towards +v at its end (z to +x, x to +z), and arrived from -v side at its start.
    const first = i === 0, last = i === segs.length - 1
    const sides = [{ v: h, from: first ? -8 : -h, to: last ? s.len + 3 : s.len - h }, { v: -h, from: first ? -8 : h, to: last ? s.len + 3 : s.len + h }]
    const places = [pick(5.2, 6.4), pick(9.6, 11)].map((u) => (first ? u + 3 : u))
    const used: { side: number; u: number }[] = []
    places.forEach((u) => {
      const side = rnd() < 0.5 ? 1 : -1, bug = first && u === places[0] ? true : rnd() < 0.74
      if (rnd() < 0.55) {
        used.push({ side, u })
        const e = P(u, side * h); e.y = BUG_HEIGHT
        spots.push({ kind: 'door', hide: P(u + 0.9, side * (h + 1.3)), out: P(u + 0.9, side * (h - 0.75)), edge: e, at: 0, bug })
      } else {
        const v = side * pick(1.9, 2.1), r = 0.62
        pillars.push(B(u - r, u + r, v - r, v + r, 2.7))
        const inner = -side
        const e = P(u - r, v + inner * r); e.y = BUG_HEIGHT
        spots.push({ kind: 'pillar', hide: P(u + r + 0.55, v), out: P(u + r + 0.55, v + inner * 1.25), edge: e, at: 0, bug })
      }
    })
    if (!last) {
      const e = P(s.len - h, h); e.y = BUG_HEIGHT
      spots.push({ kind: 'turn', hide: P(s.len - h + 0.8, h + 2.2), out: P(s.len - h + 1.1, h - 0.1), edge: e, at: 0, bug: rnd() < 0.8 })
    }
    for (const side of sides) {
      const sign = Math.sign(side.v), doors = used.filter((d) => d.side === sign).sort((a, b) => a.u - b.u)
      let u = side.from
      const height = () => pick(3.4, 6.4)
      for (const d of doors) {
        walls.push(B(u, d.u, side.v, side.v + sign * T, height()))
        // The room behind the door
        walls.push(B(d.u - T, d.u, side.v + sign * T, side.v + sign * 3, 3.4), B(d.u + DOOR, d.u + DOOR + T, side.v + sign * T, side.v + sign * 3, 3.4), B(d.u - T, d.u + DOOR + T, side.v + sign * 3, side.v + sign * (3 + T), 3.4))
        u = d.u + DOOR
      }
      walls.push(B(u, side.to + (sign < 0 && !last ? T : 0), side.v, side.v + sign * T, height()))
    }
    if (last) walls.push(B(s.len + 3, s.len + 3 + T, -h - T, h + T, 6))
    if (first) walls.push(B(-8 - T, -8, -h - T, h + T, 6))
  })
  const boxes = [...walls, ...pillars]
  // A bug steps out when the player is this far from it. Pillars and doors come at slightly different distances.
  for (const s of spots) s.at = Math.max(1, pathAt(s.out.x, s.out.z) - pick(6.2, 8.4))
  const course: Course = { seed, walls, pillars, boxes, spots: [], path, length }
  // If something else is in the way at that moment, wait until the corner can really be seen.
  for (const s of spots) {
    for (let d = s.at; d < s.at + 4; d += 0.2) {
      const p = along(course, d), eye = { x: p.x, y: EYE, z: p.z }
      if (sees(eye, s.out, boxes) && !sees(eye, s.hide, boxes)) { s.at = d; course.spots.push(s); break }
    }
  }
  course.spots.sort((a, b) => a.at - b.at)
  return course
}

/** Where the walk is after a distance, and which way it faces. */
export function along(course: Course, dist: number) {
  const p = course.path
  let left = Math.min(Math.max(0, dist), course.length - 0.01)
  for (let i = 1; i < p.length; i++) {
    const dx = p[i].x - p[i - 1].x, dz = p[i].z - p[i - 1].z, l = Math.hypot(dx, dz)
    if (left <= l) return { x: p[i - 1].x + (dx * left) / l, z: p[i - 1].z + (dz * left) / l, yaw: Math.atan2(dx, dz) }
    left -= l
  }
  const a = p[p.length - 2], b = p[p.length - 1]
  return { x: b.x, z: b.z, yaw: Math.atan2(b.x - a.x, b.z - a.z) }
}
