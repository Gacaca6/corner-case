/** Every sound is made here, so there is nothing to load and nothing to license. */
let ctx: AudioContext | null = null, out: GainNode, volume = 0.6
export function loudness(v: number) { volume = v; if (ctx) out.gain.value = v }
export function wake() {
  if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination) }
  void ctx.resume()
}
function tone(type: OscillatorType, from: number, to: number, secs: number, vol: number, pan = 0, wait = 0) {
  if (!ctx) return
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner()
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + secs)
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + secs)
  p.pan.value = pan; o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + secs + 0.02)
}
function noise(secs: number, vol: number, freq: number, pan = 0) {
  if (!ctx) return
  const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner()
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8; g.gain.value = vol; p.pan.value = pan
  s.connect(f).connect(g).connect(p).connect(out); s.start()
}
export const sound = {
  shot: () => { noise(0.09, 0.5, 2400); tone('triangle', 420, 90, 0.08, 0.35) },
  step: (pan: number) => { noise(0.07, 0.5, 3800, pan); tone('square', 900, 1500, 0.05, 0.05, pan) },
  hit: (good: number) => { const f = 520 + good * 360; tone('triangle', f, f, 0.12, 0.4); tone('triangle', f * 1.5, f * 1.5, 0.2, 0.35, 0, 0.06); noise(0.16, 0.5, 900) },
  walk: () => { noise(0.05, 0.1, 420) },
  gone: () => tone('sawtooth', 210, 90, 0.28, 0.16),
  end: () => [0, 4, 7, 12].forEach((s, i) => tone('triangle', 392 * 2 ** (s / 12), 392 * 2 ** (s / 12), 0.35, 0.3, 0, i * 0.09)),
}
