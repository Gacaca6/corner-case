import { type Course, makeCourse } from './core/course.ts'
import { direction, rayBox, turn } from './core/math.ts'
import { Board, dayOf, type Entry } from './core/board.ts'
import { Link, type News } from './link.ts'
import { list, n, target } from './target.ts'

type Live = Extract<News, { t: 'live' }>
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

/** The screen the queue watches: the map from above, with the bugs the player cannot see yet. */
export function crowd() {
  document.body.classList.add('crowd'); document.title = 'Corner Case, second screen'
  $('game').remove(); $('crowd').hidden = false
  const c = $<HTMLCanvasElement>('map'), g = c.getContext('2d')!
  let live: Live | null = null, at = { x: 0, z: 0, heading: 0, yaw: 0 }, course: Course | null = null, heard = 0, result = 0, last = 0
  const popped: { x: number; z: number; t: number; hit: boolean }[] = []
  const rows = (top: Entry[], players: number) => {
    list($('c-list'), top, 5); $('c-empty').hidden = top.length > 0
    $('c-players').textContent = players ? `${players} ${players === 1 ? 'player' : 'players'} today` : 'Today'
  }
  try { const b = new Board(localStorage, dayOf(new Date())); rows(b.ranking(), b.ranking().length) } catch { rows([], 0) }
  const link = new Link((m) => {
    heard = performance.now()
    if (m.t === 'board') rows(m.top, m.players)
    if (m.t === 'live') {
      if (course?.seed !== m.seed) course = makeCourse(m.seed)
      const spots = course!.spots.filter((s) => s.bug)
      if (live && m.bugs.length >= live.bugs.length) for (let i = 0; i < m.bugs.length; i++) if (m.bugs[i] !== 'o' && (live.bugs[i] ?? 'o') === 'o') popped.push({ ...spots[i].out, t: performance.now(), hit: m.bugs[i] === 'h' })
      if (!live || Math.hypot(m.x - at.x, m.z - at.z) > 4) at = { x: m.x, z: m.z, heading: m.heading, yaw: m.yaw }
      if (m.mode === 'play') result = 0
      live = m
    }
    if (m.t === 'end') {
      result = performance.now() + 11000
      $('c-score').textContent = n(m.score); $('c-rank').textContent = m.score && m.place === 1 ? 'New best today' : `Number ${m.place} today`
      $('c-text').textContent = `${m.hit} of ${m.total} bugs. Aim was ${m.off.toFixed(0)}° away when they showed.`
      target($<HTMLCanvasElement>('c-target'), m.dots)
    }
  })
  link.send({ t: 'hello' }); setInterval(() => { if (performance.now() - heard > 3000) link.send({ t: 'hello' }) }, 3000)

  const draw = (now: number) => {
    requestAnimationFrame(draw)
    if (now - last < 30) return // the map is calm at half speed, which leaves the power to the player
    const dt = Math.min(0.1, (now - last) / 1000); last = now
    const showEnd = now < result, on = !!live && now - heard < 4000
    $('c-end').hidden = $('c-target').hidden = !showEnd; $('c-live').hidden = showEnd || !on || live!.mode === 'demo'; $('c-idle').hidden = showEnd || (on && live!.mode !== 'demo')
    if (live && !$('c-live').hidden) { $('c-now').textContent = n(live.score); $('c-hits').textContent = `${[...live.bugs].filter((b) => b === 'h').length} bugs hit` }
    const w = c.clientWidth, h = c.clientHeight, dpr = Math.min(devicePixelRatio, 1.5)
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#8fd0f3'; g.fillRect(0, 0, w, h)
    if (!live || !course) return
    const k = 1 - Math.exp(-dt * 14)
    at.x += (live.x - at.x) * k; at.z += (live.z - at.z) * k; at.heading += turn(live.heading, at.heading) * (1 - Math.exp(-dt * 5)); at.yaw += turn(live.yaw, at.yaw) * k
    // Walking direction always points up. On the map, +x is to the left, as it is for the player.
    const S = h / 25
    g.save(); g.translate(w / 2, h * 0.76); g.scale(-S, -S); g.rotate(at.heading); g.translate(-at.x, -at.z)
    g.fillStyle = '#e9f6fd'
    const p = course.path
    for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; if (Math.hypot(b.x - a.x, b.z - a.z) < 4) continue; const up = Math.abs(b.z - a.z) > Math.abs(b.x - a.x), e = 7.5, f = 6.6; if (up) g.fillRect(a.x - f, a.z - e, 2 * f, b.z - a.z + 2 * e); else g.fillRect(a.x - e, a.z - f, b.x - a.x + 2 * e, 2 * f) }
    // What the player can see
    const eye = { x: at.x, y: 1.6, z: at.z }
    g.fillStyle = '#ffd84a'; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(at.x, at.z)
    for (let i = -40; i <= 40; i++) { const d = direction(at.yaw + (i / 40) * 0.78, 0); let r = 30; for (const b of course.boxes) r = Math.min(r, rayBox(eye, d, b)); g.lineTo(at.x + d.x * r, at.z + d.z * r) }
    g.fill(); g.globalAlpha = 1
    g.fillStyle = '#0b2b45'; for (const b of course.boxes) g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0)
    const d = direction(at.yaw, 0); let r = 30; for (const b of course.boxes) r = Math.min(r, rayBox(eye, d, b))
    g.strokeStyle = '#0b2b45'; g.lineWidth = 0.09; g.setLineDash([0.4, 0.3]); g.beginPath(); g.moveTo(at.x, at.z); g.lineTo(at.x + d.x * r, at.z + d.z * r); g.stroke(); g.setLineDash([])
    const spots = course.spots.filter((s) => s.bug)
    spots.forEach((s, i) => {
      const st = live!.bugs[i]; if (st === 'h' || st === 'g') return
      const q = st === 'o' ? s.out : s.hide, near = s.at - live!.dist < 9, z = st === 'o' ? 0.85 : near ? 0.62 + 0.1 * Math.sin(now / 90) : 0.5
      g.fillStyle = '#ff4b1f'; g.strokeStyle = '#fff'; g.lineWidth = 0.1; g.beginPath(); g.arc(q.x, q.z, z, 0, 7); g.fill(); g.stroke()
      g.fillStyle = '#2a0d12'; g.beginPath(); g.arc(q.x, q.z, z * 0.42, 0, 7); g.fill()
    })
    for (let i = popped.length - 1; i >= 0; i--) { const q = popped[i], a = (now - q.t) / 600; if (a > 1) { popped.splice(i, 1); continue } g.globalAlpha = 1 - a; g.strokeStyle = q.hit ? '#0a7a49' : '#b3260a'; g.lineWidth = 0.3; g.beginPath(); g.arc(q.x, q.z, 0.7 + a * 2.2, 0, 7); g.stroke(); g.globalAlpha = 1 }
    g.fillStyle = '#0a9be8'; g.strokeStyle = '#fff'; g.lineWidth = 0.16; g.beginPath(); g.arc(at.x, at.z, 0.55, 0, 7); g.fill(); g.stroke()
    g.restore()
  }
  requestAnimationFrame(draw)
}
