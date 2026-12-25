import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BUG_HEIGHT, type Course } from './core/course.ts'
import type { Bug, Game } from './core/game.ts'
import { type Box, type V3, random } from './core/math.ts'

const WHITE = new THREE.Color('#ffffff'), SHADE = new THREE.Color('#a9cfe6'), LINE = new THREE.Color('#0a9be8'), FLOOR = new THREE.Color('#b9d5e4'), PILLAR = new THREE.Color('#e8f3fa'), SEAM = new THREE.Color('#a4c6da'), GLASS = new THREE.Color('#5fbdf0'), FOOT = new THREE.Color('#5d8fae'), SUNNY = new THREE.Color('#ffd84a')

/** A box with colour painted into it, slightly darker towards the ground. */
function block(b: Box, top: THREE.Color, foot = top) {
  const g = new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, 1, 1, 1)
  g.translate((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2)
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color()
  for (let i = 0; i < p.count; i++) { col.copy(p.getY(i) > (b.y0 + b.y1) / 2 ? top : foot); c.set([col.r, col.g, col.b], i * 3) }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv')
  return g
}

function bugModel() {
  const g = new THREE.Group(), red = new THREE.MeshPhongMaterial({ color: '#ff4b1f', shininess: 90, specular: '#ffb199' }), dark = new THREE.MeshLambertMaterial({ color: '#2a0d12' })
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o }
  add(new THREE.SphereGeometry(0.4, 24, 16), red, 0, 0, 0).scale.set(1, 0.92, 0.9)
  add(new THREE.SphereGeometry(0.2, 18, 12), dark, 0, 0, 0.24)
  add(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff3b0' }), 0, 0, 0.36)
  for (const s of [-1, 1]) {
    const a = add(new THREE.CylinderGeometry(0.018, 0.03, 0.34, 6), dark, s * 0.17, 0.46, 0.05); a.rotation.z = -s * 0.5
    add(new THREE.SphereGeometry(0.055, 10, 8), red, s * 0.25, 0.62, 0.05)
    for (const k of [0, 1, 2]) { const l = add(new THREE.CylinderGeometry(0.03, 0.018, 0.34, 6), dark, s * 0.44, -0.14 - k * 0.09, 0.14 - k * 0.14); l.rotation.z = s * (1.1 - k * 0.25) }
    const w = add(new THREE.CircleGeometry(0.34, 18), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, side: THREE.DoubleSide }), s * 0.34, 0.24, -0.26)
    w.scale.set(1, 0.5, 1); w.name = s < 0 ? 'wl' : 'wr'
  }
  return g
}

export class View {
  renderer: THREE.WebGLRenderer
  camera = new THREE.PerspectiveCamera(62, 1, 0.05, 400)
  scene = new THREE.Scene()
  private sun = new THREE.DirectionalLight('#fff3dc', 1.9)
  private world: THREE.Object3D[] = []
  private live = new Map<Bug, THREE.Group>()
  private spare: THREE.Group[] = []
  private readonly bits: THREE.InstancedMesh
  private bit: { p: THREE.Vector3; v: THREE.Vector3; r: number; life: number }[] = []
  private nextBit = 0
  private shake = 0
  private sharp = 1
  private slow = 0
  private quick = 0
  private readonly sky: THREE.Mesh

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color('#bfe6fb'); this.scene.fog = new THREE.Fog('#cfecfb', 26, 120)
    this.scene.add(new THREE.HemisphereLight('#f2faff', '#cfe6f2', 2.7), this.sun, this.sun.target)
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03
    Object.assign(this.sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 })
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshLambertMaterial(), 220); this.bits.frustumCulled = false
    for (let i = 0; i < 220; i++) { this.bit.push({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), r: 0, life: 0 }); this.bits.setColorAt(i, WHITE) }
    this.scene.add(this.bits)
    // The sky: deep blue overhead, bright at the horizon
    const dome = new THREE.SphereGeometry(300, 24, 16), p = dome.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color(), up = new THREE.Color('#4db4ef'), low = new THREE.Color('#dff3fd')
    for (let i = 0; i < p.count; i++) { col.copy(low).lerp(up, Math.min(1, Math.max(0, p.getY(i) / 170))); c.set([col.r, col.g, col.b], i * 3) }
    dome.setAttribute('color', new THREE.BufferAttribute(c, 3))
    this.sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); this.sky.renderOrder = -1; this.scene.add(this.sky)
    for (let i = 0; i < 4; i++) { const b = bugModel(); b.traverse((o) => { o.castShadow = true }); b.visible = false; this.spare.push(b); this.scene.add(b) }
    this.size()
  }

  size() {
    const w = innerWidth, h = innerHeight
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * this.sharp); this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h; this.camera.fov = w > h ? 62 : 80; this.camera.updateProjectionMatrix()
  }

  build(course: Course) {
    for (const o of this.world) { this.scene.remove(o); (o as THREE.Mesh).geometry?.dispose() }
    this.world = []
    const parts: THREE.BufferGeometry[] = [], rnd = random(course.seed * 31 + 7)
    const line = (b: Box, grow: number) => block({ x0: b.x0 - grow, x1: b.x1 + grow, z0: b.z0 - grow, z1: b.z1 + grow, y0: BUG_HEIGHT - 0.05, y1: BUG_HEIGHT + 0.05 }, LINE)
    const band = (b: Box, grow: number, y0: number, y1: number, c: THREE.Color) => block({ x0: b.x0 - grow, x1: b.x1 + grow, z0: b.z0 - grow, z1: b.z1 + grow, y0, y1 }, c)
    for (const b of course.walls) {
      parts.push(block(b, WHITE, SHADE), line(b, 0.012), band(b, 0.02, 0, 0.16, FOOT), band(b, 0.06, b.y1 - 0.18, b.y1 + 0.04, WHITE))
      // Panel joints and high windows give the eye something to judge speed by
      const alongX = b.x1 - b.x0 > b.z1 - b.z0, len = alongX ? b.x1 - b.x0 : b.z1 - b.z0, from = alongX ? b.x0 : b.z0
      const strip = (u0: number, u1: number, y0: number, y1: number, grow: number, c: THREE.Color) => block(alongX ? { x0: from + u0, x1: from + u1, z0: b.z0 - grow, z1: b.z1 + grow, y0, y1 } : { x0: b.x0 - grow, x1: b.x1 + grow, z0: from + u0, z1: from + u1, y0, y1 }, c)
      const n = Math.floor(len / 2.4), glass = rnd() < 0.6 && b.y1 > 4.2
      for (let i = 0; i <= n; i++) {
        const u = (i + 0.5) * (len / (n + 1))
        if (i && len > 3) parts.push(strip(i * (len / (n + 1)) - 0.018, i * (len / (n + 1)) + 0.018, 0.16, b.y1 - 0.2, 0.006, SEAM))
        if (glass && len > 3) parts.push(strip(u - 0.55, u + 0.55, 2.9, Math.min(3.7, b.y1 - 0.4), 0.014, GLASS))
      }
    }
    for (const b of course.pillars) parts.push(block(b, PILLAR, SHADE), line(b, 0.014), band(b, 0.03, 0, 0.16, FOOT), band(b, 0.08, b.y1 - 0.25, b.y1 + 0.04, WHITE))
    // Ground: one slab along each straight piece, wide enough for the rooms behind the doors
    const p = course.path
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i]
      if (Math.hypot(b.x - a.x, b.z - a.z) < 4) continue
      const e = 7.5, f = 6.6, up = Math.abs(b.z - a.z) > Math.abs(b.x - a.x)
      parts.push(block(up ? { x0: a.x - f, x1: a.x + f, z0: a.z - e, z1: b.z + e, y0: -0.6, y1: 0 } : { x0: a.x - e, x1: b.x + e, z0: a.z - f, z1: a.z + f, y0: -0.6, y1: 0 }, FLOOR))
      const long = up ? b.z - a.z : b.x - a.x
      for (let d = -6; d < long + 6; d += 3) parts.push(block(up ? { x0: a.x - 6.5, x1: a.x + 6.5, z0: a.z + d - 0.025, z1: a.z + d + 0.025, y0: 0, y1: 0.006 } : { x0: a.x + d - 0.025, x1: a.x + d + 0.025, z0: a.z - 6.5, z1: a.z + 6.5, y0: 0, y1: 0.006 }, SEAM))
    }
    // Towers further off, so the city goes on. They are apart from the course because they never need a shadow.
    const far: THREE.BufferGeometry[] = []
    const end = p[p.length - 1]
    for (let i = 0; i < 70; i++) {
      const t = rnd(), side = rnd() < 0.5 ? -1 : 1, off = 24 + rnd() * 70, x = end.x * t + side * off, z = end.z * t - side * off, w = 4 + rnd() * 9, h = 4 + rnd() * 26
      const tower = { x0: x - w / 2, x1: x + w / 2, z0: z - w / 2, z1: z + w / 2, y0: -30, y1: h }
      far.push(block(tower, WHITE, SHADE), band(tower, 0.25, h - 0.5, h, WHITE))
      for (let y = h - 2.2; y > 2; y -= 2.6) far.push(band(tower, 0.04, y, y + 0.9, GLASS))
      if (rnd() < 0.25) far.push(block({ x0: x - 0.12, x1: x + 0.12, z0: z - 0.12, z1: z + 0.12, y0: h, y1: h + 6 }, WHITE), block({ x0: x - 0.1, x1: x + 2.6, z0: z - 0.05, z1: z + 0.05, y0: h + 4.4, y1: h + 6 }, SUNNY))
    }
    const city = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true }))
    parts.forEach((g) => g.dispose()); city.castShadow = city.receiveShadow = true
    const skyline = new THREE.Mesh(mergeGeometries(far), city.material); far.forEach((g) => g.dispose())
    const puff = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 11, 7), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#9fcfe8', emissiveIntensity: 0.35 }), 260)
    const m = new THREE.Matrix4()
    for (let i = 0; i < 260; i++) {
      const t = rnd() * 1.3 - 0.15, a = rnd() * Math.PI * 2, r = 10 + rnd() * 90, s = 5 + rnd() * 12
      m.compose(new THREE.Vector3(end.x * t + Math.cos(a) * r, -13 - rnd() * 7, end.z * t + Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.5, s)); puff.setMatrixAt(i, m)
    }
    puff.computeBoundingSphere()
    this.scene.add(city, skyline, puff); this.world.push(city, skyline, puff)
    this.clear()
  }

  clear() {
    for (const [, g] of this.live) { g.visible = false; this.spare.push(g) }
    this.live.clear(); for (const b of this.bit) { b.life = 0; b.p.y = -99 }
  }

  show(bug: Bug) { const g = this.spare.pop(); if (g) { g.visible = true; g.scale.setScalar(1); this.live.set(bug, g) } }

  burst(at: V3, n: number, color: string, speed = 5) {
    const c = new THREE.Color(color)
    for (let i = 0; i < n; i++) {
      const b = this.bit[this.nextBit]; this.bits.setColorAt(this.nextBit, i % 4 ? c : WHITE); this.nextBit = (this.nextBit + 1) % this.bit.length
      b.p.set(at.x, at.y, at.z); b.v.set(Math.random() - 0.5, Math.random() - 0.25, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random())); b.r = Math.random() * 6; b.life = 0.7
    }
    this.bits.instanceColor!.needsUpdate = true
  }

  kick(v: number) { this.shake = v }

  project(at: V3) {
    const v = new THREE.Vector3(at.x, at.y, at.z).project(this.camera)
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, front: v.z < 1 }
  }

  /** Smooth aiming matters more than sharp edges, so a slow computer gets fewer pixels, not fewer frames. */
  private pace(dt: number) {
    if (dt > 0.09) return // a single long stop, such as another window opening
    this.slow = this.slow * 0.98 + (dt > 0.0205 ? 0.02 : 0); this.quick = dt < 0.0185 ? this.quick + 1 : Math.max(0, this.quick - 4)
    if (this.slow > 0.45 && this.sharp > 0.55) { this.sharp = Math.max(0.55, this.sharp - 0.15); this.slow = this.quick = 0; this.size() }
    else if (this.quick > 1500 && this.sharp < 1) { this.sharp = Math.min(1, this.sharp + 0.15); this.quick = 0; this.size() }
  }

  draw(game: Game, dt: number) {
    this.pace(dt)
    const w = game.world, t = game.time
    this.shake *= Math.exp(-dt * 14)
    const bob = game.over ? 0 : Math.sin(game.dist * 3.4) * 0.018
    this.camera.position.set(game.eye.x, game.eye.y + bob, game.eye.z)
    this.camera.rotation.set(w.pitch + this.shake * 0.012, w.yaw + Math.PI, 0, 'YXZ')
    this.sky.position.copy(this.camera.position)
    this.sun.target.position.set(game.eye.x + Math.sin(game.heading) * 12, 0, game.eye.z + Math.cos(game.heading) * 12)
    this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(-17, 30, -9))
    for (const [bug, g] of this.live) {
      g.position.set(bug.pos.x, bug.pos.y + Math.sin(t * 9 + bug.born) * 0.03, bug.pos.z)
      g.rotation.y = Math.atan2(game.eye.x - bug.pos.x, game.eye.z - bug.pos.z)
      const flap = Math.sin(t * 70) * 0.9
      g.getObjectByName('wl')!.rotation.y = flap; g.getObjectByName('wr')!.rotation.y = -flap
      if (bug.state === 'gone') g.scale.setScalar(Math.max(0, 1 - (t - bug.end) * 6))
      if (bug.state === 'hit' || (bug.state === 'gone' && t - bug.end > 0.17)) { g.visible = false; this.live.delete(bug); this.spare.push(g) }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3()
    this.bit.forEach((b, i) => {
      if (b.life > 0) { b.life -= dt; b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < 0.05) { b.p.y = 0.05; b.v.multiplyScalar(0.4) } }
      s.setScalar(b.life > 0 ? Math.min(1, b.life * 3) : 0); m.compose(b.p, q.setFromEuler(e.set(b.r + t * 5, b.r, t * 4)), s); this.bits.setMatrixAt(i, m)
    })
    this.bits.instanceMatrix.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
  }
}
