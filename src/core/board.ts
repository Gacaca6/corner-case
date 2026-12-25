export type Entry = { name: string; score: number; off: number; hit: number; total: number; at: number }
export type Best = { name: string; score: number; track: number[] }
type Saved = { seed: number; entries: Entry[]; best: Best | null }
export type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; key(i: number): string | null; readonly length: number }

const KEY = 'corner-case:', KEEP_DAYS = 14, MOST = 3000
export const GUEST = 'Guest'

export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Everyone in the world who opens the game on the same day walks the same course. */
export const seedOf = (day: string) => { let h = 17; for (const c of day) h = (h * 31 + c.charCodeAt(0)) % 99991; return h }

// Names appear on a big screen in public. This catches the common ones; the host can remove the rest.
const RUDE = ['fuck', 'shit', 'cunt', 'nigg', 'fagg', 'fagot', 'rape', 'nazi', 'hitler', 'bitch', 'penis', 'vagina', 'whore', 'slut', 'cock', 'dick', 'pussy', 'porn', 'kkk']
export function cleanName(text: string) {
  const name = text.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim()
  const short = [...name].slice(0, 12).join('').trim()
  const flat = short.toLowerCase().replace(/[013457$@]/g, (c) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[c] ?? c).replace(/[^\p{L}]/gu, '')
  return !short || RUDE.some((w) => flat.includes(w)) ? GUEST : short
}

export class Board {
  day: string
  seed: number
  entries: Entry[] = []
  best: Best | null = null
  private readonly store: Store | null

  constructor(store: Store | null, day: string) {
    this.store = store; this.day = day; this.seed = seedOf(day)
    try {
      const s = JSON.parse(store?.getItem(KEY + day) ?? 'null') as Saved | null
      if (s && Number.isFinite(s.seed) && Array.isArray(s.entries)) { this.seed = s.seed; this.entries = s.entries.filter((e) => typeof e?.name === 'string' && Number.isFinite(e.score)); this.best = Array.isArray(s.best?.track) ? s.best : null }
    } catch { /* a damaged save must never stop the game */ }
    this.tidy()
  }

  private tidy() {
    if (!this.store) return
    const old: string[] = [], from = dayOf(new Date(Date.parse(this.day) - KEEP_DAYS * 864e5))
    for (let i = 0; i < this.store.length; i++) { const k = this.store.key(i); if (k?.startsWith(KEY) && /^\d{4}-/.test(k.slice(KEY.length)) && k.slice(KEY.length) < from) old.push(k) }
    old.forEach((k) => this.store!.removeItem(k))
  }

  private save() {
    try { this.store?.setItem(KEY + this.day, JSON.stringify({ seed: this.seed, entries: this.entries, best: this.best })) } catch { /* storage full or blocked: carry on in memory */ }
  }

  add(e: Entry, track: number[]) {
    this.entries.push(e)
    if (this.entries.length > MOST) { this.entries.sort((a, b) => b.score - a.score); this.entries.length = MOST }
    if (e.score > (this.best?.score ?? 0)) this.best = { name: e.name, score: e.score, track: track.map((v) => Math.round(v * 1e4) / 1e4) }
    this.save()
  }

  /** One line per person, their best round. Guests each keep their own line. */
  ranking() {
    const top = new Map<string, Entry>()
    for (const e of [...this.entries].sort((a, b) => b.score - a.score || a.at - b.at)) { const k = e.name === GUEST ? `${GUEST}${e.at}` : e.name.toLowerCase(); if (!top.has(k)) top.set(k, e) }
    return [...top.values()]
  }

  place(score: number) { return this.ranking().filter((e) => e.score > score).length + 1 }

  remove(e: Entry) {
    this.entries = this.entries.filter((x) => e.name === GUEST ? x.at !== e.at : x.name.toLowerCase() !== e.name.toLowerCase())
    // The ghost belongs to a person: when they go, it goes too
    if (this.best && !this.entries.some((x) => x.name === this.best!.name && x.score === this.best!.score)) this.best = null
    this.save()
  }

  /** A new course starts a new contest. */
  fresh(seed: number) { this.seed = seed; this.entries = []; this.best = null; this.save() }

  csv() {
    const cell = (s: string) => `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replaceAll('"', '""')}"`
    return ['name,score,bugs hit,bugs,average aim error in degrees,time', ...this.ranking().map((e) => [cell(e.name), e.score, e.hit, e.total, e.off.toFixed(1), new Date(e.at).toISOString()].join(','))].join('\r\n')
  }
}
