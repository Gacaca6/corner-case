import type { Entry } from './core/board.ts'
export type Dot = { x: number; y: number; hit: boolean }
export type News =
  | { t: 'live'; mode: 'demo' | 'play' | 'pause'; seed: number; dist: number; x: number; z: number; heading: number; yaw: number; score: number; bugs: string }
  | { t: 'end'; score: number; place: number; hit: number; total: number; off: number; dots: Dot[] }
  | { t: 'board'; seed: number; top: Entry[]; players: number }
  | { t: 'hello' }

/** Joins the player's window and the crowd's window. No server and no Wi-Fi: both are windows of one browser. */
export class Link {
  private channel: BroadcastChannel | null = null
  private other: Window | null = window.opener as Window | null
  private seen = new Set<number>()
  private n = Math.floor(Math.random() * 1e9)
  private readonly hear: (n: News) => void

  constructor(hear: (n: News) => void) {
    this.hear = hear
    const take = (d: unknown) => {
      const m = d as { corner?: number; news?: News }
      if (!m?.corner || !m.news || this.seen.has(m.corner)) return
      this.seen.add(m.corner); if (this.seen.size > 400) this.seen = new Set([...this.seen].slice(-100))
      this.hear(m.news)
    }
    try { this.channel = new BroadcastChannel('corner-case'); this.channel.onmessage = (e) => take(e.data) } catch { /* use the direct line only */ }
    addEventListener('message', (e) => { if (e.source && e.source === this.other) take(e.data) })
  }

  open(url: string) { this.other = window.open(url, 'corner-crowd', 'popup,width=1280,height=720'); return !!this.other }

  send(news: News) {
    const m = { corner: ++this.n, news }
    this.channel?.postMessage(m)
    // Two windows opened from a file on a USB stick may not share a channel, so also talk directly
    if (location.protocol === 'file:') try { this.other?.postMessage(m, '*') } catch { /* closed */ }
  }
}
