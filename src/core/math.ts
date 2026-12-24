export type V3 = { x: number; y: number; z: number }
export type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

export const DEG = Math.PI / 180
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Difference between two angles, always the short way round. */
export const turn = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/** Small repeatable random numbers: the same seed always gives the same course. */
export function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Yaw 0 looks along +z, and grows towards +x. */
export const direction = (yaw: number, pitch: number): V3 => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) })

export function anglesTo(from: V3, to: V3) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }
}

export function angleBetween(a: V3, b: V3) {
  return Math.acos(clamp((a.x * b.x + a.y * b.y + a.z * b.z) / (Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z)), -1, 1))
}

/** Distance along the ray to the box, or Infinity. */
export function rayBox(o: V3, d: V3, b: Box) {
  // Dividing by zero gives an infinity, which is what we want for a ray that runs along a side.
  const ax = (b.x0 - o.x) / d.x, bx = (b.x1 - o.x) / d.x, az = (b.z0 - o.z) / d.z, bz = (b.z1 - o.z) / d.z
  let near = Math.max(0, Math.min(ax, bx), Math.min(az, bz)), far = Math.min(Math.max(ax, bx), Math.max(az, bz))
  if (near > far) return Infinity
  const ay = (b.y0 - o.y) / d.y, by = (b.y1 - o.y) / d.y
  near = Math.max(near, Math.min(ay, by)); far = Math.min(far, Math.max(ay, by))
  return near <= far ? near : Infinity
}

/** Can a point be seen from another, with these boxes in the way? */
export function sees(from: V3, to: V3, boxes: Box[]) {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
  for (const b of boxes) if (rayBox(from, d, b) < 1) return false
  return true
}

/** How close a ray passes to a point, and how far along. */
export function rayMiss(o: V3, d: V3, p: V3) {
  const x = p.x - o.x, y = p.y - o.y, z = p.z - o.z
  const along = x * d.x + y * d.y + z * d.z
  return { along, miss: along <= 0 ? Infinity : Math.hypot(x - d.x * along, y - d.y * along, z - d.z * along) }
}
