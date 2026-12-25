import { Board, GUEST, cleanName, dayOf } from './core/board.ts'
import { Bot, type Habit } from './core/bots.ts'
import { makeCourse } from './core/course.ts'
import { Game, TICK } from './core/game.ts'
import { DEG, clamp, direction, turn } from './core/math.ts'
import { Link, type News } from './link.ts'
import { loudness, sound, wake } from './sound.ts'
import { list, n, target } from './target.ts'
import { View } from './view.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const query = new URLSearchParams(location.search)
const store = (() => { try { localStorage.setItem('corner-try', '1'); localStorage.removeItem('corner-try'); return localStorage } catch { return null } })()
const setting = (k: string, or: number) => { const v = Number(store?.getItem(`corner-${k}`) ?? NaN); return Number.isFinite(v) ? v : or }
const keep = (k: string, v: number) => { try { store?.setItem(`corner-${k}`, String(v)) } catch { /* fine */ } }

const IDLE_END = 30000, IDLE_PLAY = 12000, IDLE_PAUSE = 20000, GUARD = 700

export function play() {
  const canvas = $<HTMLCanvasElement>('view'), view = new View(canvas)
  let board = new Board(store, dayOf(new Date()))
  if (query.has('course')) board.fresh(Number(query.get('course')) || 1)
  let course = makeCourse(board.seed)
  let game = new Game(course), bot: Bot | null = null
  let mode: 'demo' | 'play' | 'pause' | 'end' = 'demo', carry = 0, last = 0, touched = 0, told = 0, steps = 0, endedAt = 0
  let sense = setting('sense', 1), name = '', saved = true
  let offs: number[] = [] // this player's rounds since they sat down
  view.build(course); loudness(setting('volume', 0.6))
  // Some phones also report a mouse or a pen, so start with the likely answer and then believe the hand that is really used.
  let touch = false; const mouseWords = $('how').textContent
  const hands = (finger: boolean) => { touch = finger; $('how').textContent = finger ? 'Drag to aim. Tap to shoot.' : mouseWords; document.body.classList.toggle('touch', finger) }
  hands(matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent))
  addEventListener('pointerdown', (e) => { if (touch !== (e.pointerType !== 'mouse')) hands(!touch) }, true)

  const link = new Link((m) => { if (m.t === 'hello') tell() })
  const tell = () => { const r = board.ranking(); link.send({ t: 'board', seed: board.seed, top: r.slice(0, 10), players: r.length }) }
  const states = () => game.bugs.map((b) => b.state[0]).join('')
  const live = (): News => ({ t: 'live', mode: mode === 'end' ? 'play' : mode, seed: course.seed, dist: game.dist, x: game.eye.x, z: game.eye.z, heading: game.heading, yaw: game.world.yaw, score: game.score, bugs: states() })
  const show = (...ids: string[]) => { for (const id of ['title', 'end', 'paused', 'hud', 'bar', 'cross', 'ghost']) $(id).hidden = !ids.includes(id) }
  const now = () => performance.now()

  function note(text: string) { const e = $('note'); e.textContent = text; e.hidden = false; clearTimeout(Number(e.dataset.t)); e.dataset.t = String(setTimeout(() => { e.hidden = true }, 1600)) }

  /** The next person starts with a clean game: no name, normal mouse speed, today's course. */
  function demo() {
    commit(); name = $<HTMLInputElement>('name').value = ''; offs = []; sense = setting('sense', 1)
    const today = dayOf(new Date()); if (board.day !== today) { board = new Board(store, today); tell() }
    if (course.seed !== board.seed) { course = makeCourse(board.seed); view.build(course) }
    document.exitPointerLock?.(); game = new Game(course); view.clear(); $('labels').replaceChildren()
    bot = new Bot({ places: true, reaction: 0.24, flick: 0.07, wobble: 1.4 }, 5); mode = 'demo'; carry = 0; steps = 0
    const top = board.ranking(); list($('top'), top, 5); $('today').hidden = !top.length
    show('title'); $('play').focus({ preventScroll: true })
  }

  /** `auto` lets a simulated player take the round: true for the usual one, or the habits of another. */
  function start(auto: boolean | Habit = false, seed = Date.now()) {
    commit(); wake(); $<HTMLDialogElement>('host').close()
    game = new Game(course); view.clear(); $('labels').replaceChildren(); carry = 0; steps = 0; touched = now()
    bot = auto ? new Bot(auto === true ? { places: true, reaction: 0.26, flick: 0.08, wobble: 2 } : auto, seed) : null
    mode = 'play'; show('hud', 'bar', 'cross', ...(board.best ? ['ghost'] : [])); hud()
    ;(document.activeElement as HTMLElement | null)?.blur()
    if (!auto && !touch) lock()
  }

  function pause() { if (mode !== 'play' || bot) return; mode = 'pause'; touched = now(); show('hud', 'bar', 'paused'); $('resume').focus() }
  function resume() {
    if (mode !== 'pause') return
    const go = () => { if (mode !== 'pause') return; mode = 'play'; touched = now(); drag = null; show('hud', 'bar', 'cross', ...(board.best ? ['ghost'] : [])) }
    if (touch) return go()
    lock(go); setTimeout(go, 1500) // a browser may refuse to take the mouse back for a moment after Esc
  }

  function hud() { $('score').textContent = n(game.score); $('count').textContent = `${game.bugs.filter((b) => b.state === 'hit').length} of ${game.total} bugs` }

  function tag(at: { x: number; y: number; z: number }, text: string, small: string, kind: 'good' | 'ok' | 'bad') {
    const p = view.project(at), e = document.createElement('div'), s = document.createElement('small')
    e.classList.add('tag', kind); e.textContent = text; s.textContent = small; e.append(s)
    e.style.left = `${clamp(p.x + 26, 10, innerWidth - 150)}px`; e.style.top = `${clamp(p.y - 46, 10, innerHeight - 80)}px`
    $('labels').append(e); e.addEventListener('animationend', () => e.remove())
  }

  function rank(score: number) {
    const place = board.place(score), all = board.ranking().length
    if (!score) return 'No bugs this time.'
    if (place === 1) return all ? 'Best of the day. Everyone now chases your aim.' : 'First on the board. Everyone now chases your aim.'
    return `Number ${place} today. The best is ${n(board.ranking()[0].score)}.`
  }

  function finish() {
    mode = 'end'; touched = endedAt = now(); document.exitPointerLock?.()
    const r = game.result(); saved = false
    $('rank').textContent = rank(r.score); $('final').textContent = n(r.score)
    const lean = Math.abs(r.tilt) > 2.5 ? ` You aimed too ${r.tilt > 0 ? 'high' : 'low'}. Keep your aim on the blue line.` : r.off > 12 ? ' Aim at the next corner before you reach it.' : r.off > 6 ? ' Good. Hold closer to the corner’s edge.' : ' That is excellent.'
    const t = $('tip'), b1 = document.createElement('strong'), b2 = document.createElement('strong')
    b1.textContent = `${r.hit} of ${r.total}`; b2.textContent = `${r.off.toFixed(0)}° away`
    t.replaceChildren('You got ', b1, ' bugs. When they showed, your aim was ', b2, `.${lean}`)
    const first = offs[0]; offs.push(r.off)
    $('grew').hidden = !(first - r.off >= 1); $('grew').textContent = `Your aim is ${(first - r.off).toFixed(0)}° closer than in your first round.`
    link.send({ t: 'end', score: r.score, place: board.place(r.score), hit: r.hit, total: r.total, off: r.off, dots: r.dots })
    show('end'); sound.end()
    let from = 0; const grow = (t: number) => { from ||= t; const k = Math.min(1, (t - from) / 900); if (mode === 'end') { target($<HTMLCanvasElement>('target'), r.dots, k); if (k < 1) requestAnimationFrame(grow) } }; requestAnimationFrame(grow)
    // Someone who already signed plays on under the same name
    const known = !!name || !r.score; $('sign').hidden = known; $<HTMLInputElement>('name').value = ''
    if (known) commit(); else if (!touch) $('name').focus({ preventScroll: true })
  }

  /** Put the finished round on the board, once. */
  function commit() {
    if (saved || mode !== 'end') return
    saved = true
    const r = game.result(); if (!r.score || bot) return
    board.add({ name: name || GUEST, score: r.score, off: r.off, hit: r.hit, total: r.total, at: Date.now() }, game.track); tell()
  }

  $('sign').addEventListener('submit', (e) => {
    e.preventDefault(); name = cleanName($<HTMLInputElement>('name').value); if (name === GUEST) name = ''
    const place = board.place(game.result().score); commit(); $('sign').hidden = true; touched = now()
    $('rank').textContent = name ? `${name}, you are number ${place} today.` : `Saved as ${GUEST}. Number ${place} today.`; $('again').focus()
  })

  function events() {
    for (const e of game.drain()) {
      const on = mode === 'play'
      if (e.type === 'step') { view.show(e.bug); if (on) sound.step(clamp(turn(Math.atan2(e.bug.spot.out.x - game.eye.x, e.bug.spot.out.z - game.eye.z), game.world.yaw) * -1.4, -0.9, 0.9)) }
      if (e.type === 'miss') { view.burst(e.point, 5, '#7fb6d6', 2); if (on) view.kick(0.6) }
      if (e.type === 'hit') {
        const off = e.bug.off!.total / DEG
        view.burst(e.bug.pos, 26, '#ff4b1f'); view.kick(1)
        if (on) { sound.hit(1 - Math.min(1, off / 20)); tag(e.bug.pos, `+${e.bug.points}`, `${off.toFixed(0)}° away`, off < 6 ? 'good' : off < 15 ? 'ok' : 'bad') }
      }
      if (e.type === 'gone' && on) { sound.gone(); tag(e.bug.pos, 'Got away', `${((e.bug.off?.total ?? 0) / DEG).toFixed(0)}° away`, 'bad') }
      if (e.type === 'end') { if (on) finish(); else demo(); return }
      if (on) hud()
    }
  }

  function ghost() {
    const best = board.best; if (mode !== 'play' || !best) return
    const i = Math.min(best.track.length / 2 - 1, Math.floor(game.time * 60)) * 2; if (i < 0) return
    const d = direction(best.track[i], best.track[i + 1]), p = view.project({ x: game.eye.x + d.x * 20, y: game.eye.y + d.y * 20, z: game.eye.z + d.z * 20 })
    const g = $('ghost'); g.hidden = !p.front; g.style.transform = `translate(${p.x}px, ${p.y}px)`
    const label = `${best.name === GUEST ? 'Best' : best.name} ${n(best.score)}`, b = g.querySelector('b')!; if (b.textContent !== label) b.textContent = label
  }

  const frames: number[] = [], fast = Number(query.get('speed')) || 1
  function frame(t: number) {
    requestAnimationFrame(frame)
    const dt = Math.min(0.1, (t - last) / 1000 || 0); last = t
    frames.push(dt); if (frames.length > 600) frames.shift()
    const idle = t - touched
    if (mode === 'end' && idle > IDLE_END) demo()
    if (mode === 'pause' && idle > IDLE_PAUSE) demo()
    if (mode === 'play' && !bot && idle > IDLE_PLAY) demo() // walked away
    if (mode === 'play' || mode === 'demo') {
      carry += dt * fast
      while (carry >= TICK && !game.over) { carry -= TICK; bot?.play(game); const shots = game.shots; game.step(); if (bot && game.shots > shots && mode === 'play') sound.shot() }
      const s = Math.floor(game.dist / 1.85); if (s > steps) { steps = s; if (mode === 'play') sound.walk() }
      view.draw(game, dt); events(); ghost()
      if (mode === 'play') ($('bar').firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, game.dist / (course.length - 6))})`
    }
    if (t - told > 50 && mode !== 'end') { told = t; link.send(live()) }
  }

  // Hands
  let locked = false, drag: { id: number; x: number; y: number; far: number; at: number } | null = null
  function lock(then?: () => void) {
    if (then) document.addEventListener('pointerlockchange', () => then(), { once: true })
    const ask = (o?: object) => { try { return (canvas as unknown as { requestPointerLock(o?: object): Promise<void> | undefined }).requestPointerLock(o) } catch { return undefined } }
    ask({ unadjustedMovement: true })?.catch(() => { ask()?.catch(() => { /* the mouse still works without it */ }) })
  }
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (was && !locked) pause() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  addEventListener('blur', () => { if (!locked) pause() })
  addEventListener('pointermove', (e) => {
    if (mode === 'end' || mode === 'pause') { touched = now(); return }
    if (mode !== 'play' || bot) return
    if (e.pointerType !== 'mouse') { if (drag?.id === e.pointerId) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.hypot(dx, dy); game.move(-dx * 0.0055 * sense, -dy * 0.0055 * sense); drag.x = e.clientX; drag.y = e.clientY } }
    else if (locked) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) game.move(-e.movementX * 0.0019 * sense, -e.movementY * 0.0019 * sense) }
    else { const yaw = -((e.clientX / innerWidth) * 2 - 1) * 60 * DEG, pitch = -((e.clientY / innerHeight) * 2 - 1) * 24 * DEG; game.move(yaw - game.aim.yaw, pitch - game.aim.pitch) }
    touched = now()
  })
  const shoot = () => { if (game.shoot()) { sound.shot(); const c = $('cross'); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit') } }
  addEventListener('pointerdown', (e) => {
    touched = now()
    if (mode !== 'play' || bot || (e.target as HTMLElement).closest('button, dialog')) return
    if (e.pointerType !== 'mouse') { if (drag) shoot(); else drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, at: now() }; return }
    if (e.button !== 0) return
    if (!locked) lock()
    shoot()
  })
  for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, (e) => {
    if (drag?.id !== e.pointerId) return
    if (type === 'pointerup' && mode === 'play' && drag.far < 14 && now() - drag.at < 260) shoot()
    drag = null
  })
  // Someone still clicking at bugs must not skip their own result
  const calm = (f: () => void) => () => { if (mode !== 'end' || now() - endedAt > GUARD) f() }
  $('play').onclick = () => start(); $('again').onclick = calm(() => start()); $('done').onclick = calm(demo)
  $('resume').onclick = resume; $('quit').onclick = demo
  addEventListener('keydown', (e) => {
    touched = now(); const el = e.target as HTMLElement
    if (e.key === 'F2') { e.preventDefault(); host() }
    if (el.closest?.('input, dialog, button')) return
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); if (mode === 'demo') start(); else if (mode === 'pause') resume(); else if (mode === 'end') calm(() => start())() }
    if (e.key === '[' || e.key === ']') { sense = clamp(sense * (e.key === ']' ? 1.15 : 1 / 1.15), 0.25, 4); note(`Mouse speed ${Math.round(sense * 100)}%`) }
  })

  // The host
  function host() {
    if (mode === 'play') return
    if (mode === 'end') demo()
    const d = $<HTMLDialogElement>('host'), speed = $<HTMLInputElement>('h-speed'), vol = $<HTMLInputElement>('h-volume')
    const say = () => { $('h-sense').textContent = `${Math.round(Number(speed.value) * 100)}%`; $('h-vol').textContent = `${Math.round(Number(vol.value) * 100)}%` }
    speed.value = String(setting('sense', 1)); vol.value = String(setting('volume', 0.6)); say()
    speed.oninput = () => { sense = Number(speed.value); keep('sense', sense); say() }
    vol.oninput = () => { wake(); keep('volume', Number(vol.value)); loudness(Number(vol.value)); sound.hit(0.8); say() }
    const names = () => {
      $('h-names').replaceChildren(...board.ranking().slice(0, 40).map((e) => { const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button'); s.textContent = `${e.name}, ${n(e.score)}`; b.textContent = 'Remove'; b.setAttribute('aria-label', `Remove ${e.name}`); sure(b, 'Remove?', () => { board.remove(e); names(); tell() }); li.append(s, b); return li }))
      if (!board.entries.length) $('h-names').textContent = 'No names yet.'
    }
    names(); sure($('h-course'), 'Clear today’s scores?', () => { board.fresh(1 + Math.floor(Math.random() * 99990)); course = makeCourse(board.seed); view.build(course); game = new Game(course); names(); tell() })
    $('h-csv').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([board.csv()], { type: 'text/csv' })); a.download = `corner-case-${board.day}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
    d.onclose = () => demo(); d.showModal()
  }
  /** Two clicks for anything that cannot be undone. */
  function sure(b: HTMLElement, ask: string, then: () => void) {
    const text = b.dataset.text ??= b.textContent!; b.textContent = text; let on = false
    b.onclick = () => { if (on) { on = false; b.textContent = text; then() } else { on = true; b.textContent = ask; setTimeout(() => { on = false; b.textContent = text }, 3000) } }
  }
  $('host-open').onclick = host
  $('second').onclick = () => { if (!link.open(`${location.pathname}#crowd`)) note('Allow pop-ups to open the second screen') }
  $('full').onclick = () => { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}) }

  addEventListener('resize', () => view.size())
  document.addEventListener('contextmenu', (e) => e.preventDefault())
  // If the graphics driver resets in the middle of the day, start again by itself. The board is already saved.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 1200) })

  demo(); requestAnimationFrame(frame)
  if (query.has('bot')) start(true)
  Object.assign(window, { corner: { get game() { return game }, get mode() { return mode }, get board() { return board }, view, start, demo, tell, fps: () => { const s = [...frames].sort((a, b) => a - b); return { mean: Math.round(1 / (s.reduce((a, b) => a + b, 0) / s.length)), slowest: Math.round(1000 * s[Math.floor(s.length * 0.99)]) } } } })
}
