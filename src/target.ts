import type { Dot } from './link.ts'
/** Every bug sits in the middle; each dot is where the player was aiming when it showed. */
export function target(c: HTMLCanvasElement, dots: Dot[], shown = 1) {
  const g = c.getContext('2d')!, w = c.width, m = w / 2, k = w / 720, R = (deg: number) => 335 * k * Math.sqrt(Math.min(deg, 45) / 45)
  g.clearRect(0, 0, w, w); g.lineWidth = 3 * k; g.font = `650 ${21 * k}px 'Anybody Variable'`; g.textAlign = 'center'
  for (const [d, fill] of [[45, '#d3ecfa'], [20, '#b2def6'], [10, '#7fc9f2'], [4, '#2ba6e8']] as const) { g.beginPath(); g.arc(m, m, R(d), 0, 7); g.fillStyle = fill; g.fill(); g.fillStyle = '#0b2b45'; g.fillText(`${d}°`, m, m - R(d) + 26 * k) }
  dots.slice(0, Math.ceil(dots.length * shown)).forEach((p) => {
    const d = Math.hypot(p.x, p.y) || 0.01, r = R(d)
    g.beginPath(); g.arc(m + (p.x / d) * r, m - (p.y / d) * r, 13 * k, 0, 7); g.fillStyle = p.hit ? '#0b2b45' : '#ff4b1f'; g.fill(); g.strokeStyle = '#fff'; g.stroke()
  })
}
export const n = (v: number) => v.toLocaleString('en')
export function list(ol: HTMLElement, top: { name: string; score: number }[], most: number) {
  ol.replaceChildren(...top.slice(0, most).map((e) => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = e.name; b.textContent = n(e.score); li.append(a, b); return li }))
}
