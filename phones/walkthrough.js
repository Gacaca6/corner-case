// Plays one whole visit with a finger, the way a person on a phone would, and checks what is on screen after each step.
export default async function walk(slow = 1, step = () => {}) {
  const $ = (s) => document.getElementById(s), view = $('view'), log = [], need = (ok, why) => { if (!ok) throw new Error(why) }, nap = (t) => new Promise((r) => setTimeout(r, t))
  const until = async (f, what, secs = 12) => { for (let i = 0; i < secs * 20 * slow; i++) { const r = f(); if (r) return r; await nap(50) } throw new Error('never saw: ' + what) }
  const tap = async (id) => { const el = $(id), r = el.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); need(r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, `${id} is off the screen`); need(at === el, `${id} is covered by ${at?.id || at?.tagName}`); need(r.height >= 44, `${id} is only ${r.height} tall`); el.click() }
  const finger = (type, x, y, id = 7) => view.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y, bubbles: true }))
  const run = async (name, f) => { await step(name); await f(); log.push(name) }
  await run('title fits and speaks of fingers', async () => { await until(() => window.corner, 'the game'); need($('how').textContent.startsWith('Drag'), 'mouse words on a phone'); const r = document.createRange(); r.selectNodeContents(document.querySelector('h1')); need(r.getBoundingClientRect().right <= innerWidth - 8, 'the title runs off the edge: ' + r.getBoundingClientRect().right) })
  await run('starts', async () => { await tap('play'); await until(() => corner.mode === 'play', 'a round') })
  await run('dragging turns the aim and does not shoot', async () => { const a = corner.game.aim.yaw; finger('pointerdown', 200, 400); for (let i = 1; i <= 10; i++) finger('pointermove', 200 + i * 6, 400); finger('pointerup', 260, 400); need(corner.game.aim.yaw < a - 0.2, 'the aim did not turn right'); need(corner.game.shots === 0, 'dragging fired') })
  await run('a tap shoots', () => { finger('pointerdown', 200, 400); finger('pointerup', 201, 400); need(corner.game.shots === 1, 'no shot') })
  await run('a second finger shoots while aiming', async () => { await until(() => corner.game.time > 0.5 + corner.game.shotTimes.at(-1), 'a moment'); finger('pointerdown', 100, 400); finger('pointerdown', 300, 500, 8); need(corner.game.shots === 2, 'no shot'); finger('pointerup', 300, 500, 8); finger('pointerup', 100, 400) })
  await run('pauses and carries on', async () => { dispatchEvent(new Event('blur')); need(corner.mode === 'pause', 'not paused'); await nap(300); await tap('resume'); await until(() => corner.mode === 'play', 'play again') })
  const t0 = performance.now(), g0 = corner.game.time
  await run('plays to the end by finger', async () => {
    for (let i = 0; i < 12000 && corner.mode === 'play'; i++) {
      const g = corner.game, b = g.bugs.find((x) => x.state === 'out' && x.seen >= 0), s = g.course.spots.find((x) => x.at > g.dist), to = b ? b.pos : s?.edge
      if (to) {
        const y = Math.atan2(to.x - g.eye.x, to.z - g.eye.z) - g.heading, dy = Math.atan2(Math.sin(y), Math.cos(y)) - g.aim.yaw, dp = Math.atan2((b ? b.pos.y : 1.45) - g.eye.y, Math.hypot(to.x - g.eye.x, to.z - g.eye.z)) - g.aim.pitch
        if (Math.hypot(dy, dp) > 0.02) { finger('pointerdown', 200, 400); finger('pointermove', 200 - dy / 0.0055, 400 - dp / 0.0055); finger('pointercancel', 200, 400) }
        else if (b) { finger('pointerdown', 200, 400); finger('pointerup', 200, 400) }
      }
      await nap(30)
    }
    await until(() => corner.mode === 'end', 'the result'); need(corner.game.score > 2000, 'score only ' + corner.game.score)
  })
  const pace = ((corner.game.time - g0) / (performance.now() - t0) * 1000).toFixed(2)
  await run('result fits', () => { for (const id of ['final', 'again', 'done', 'name', 'target']) { const r = $(id).getBoundingClientRect(); need(r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight, `${id} is cut off at ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`) } })
  await run('signs the board', async () => { $('name').value = 'Phone'; $('sign').requestSubmit(); need($('rank').textContent.startsWith('Phone, you are number 1'), $('rank').textContent) })
  await run('hands over to the next player', async () => { await nap(800); await tap('done'); await until(() => corner.mode === 'demo', 'the title'); need(!$('today').hidden && $('top').textContent.includes('Phone'), 'no name on the title'); need($('name').value === '', 'old name still there') })
  return `ALL PASS ${log.length}: ${log.join(' | ')} | game speed ${pace}, ${JSON.stringify(corner.fps())}`
}
