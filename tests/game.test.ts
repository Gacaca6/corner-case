import { test } from 'node:test'
import assert from 'node:assert/strict'
import { along, makeCourse } from '../src/core/course.ts'
import { Game } from '../src/core/game.ts'
import { playAs } from '../src/core/bots.ts'
import { DEG, sees } from '../src/core/math.ts'
import { EYE } from '../src/core/course.ts'

const seeds = Array.from({ length: 60 }, (_, i) => i + 1)
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

test('no bug can be seen before it steps out, and every bug can be seen after', () => {
  for (const seed of seeds) {
    const c = makeCourse(seed)
    for (const s of c.spots) {
      const p = along(c, s.at), eye = { x: p.x, y: EYE, z: p.z }
      assert.ok(!sees(eye, s.hide, c.boxes), `seed ${seed} ${s.kind} shows too early`)
      assert.ok(sees(eye, s.out, c.boxes), `seed ${seed} ${s.kind} stays hidden`)
    }
  }
})

test('nobody walks through a wall', () => {
  for (const seed of seeds) {
    const c = makeCourse(seed)
    for (let d = 0; d < c.length; d += 0.25) {
      const p = along(c, d)
      for (const b of c.boxes) assert.ok(!(p.x > b.x0 - 0.4 && p.x < b.x1 + 0.4 && p.z > b.z0 - 0.4 && p.z < b.z1 + 0.4), `seed ${seed} at ${d}`)
    }
  }
})

test('the same course and the same hands give the same score', () => {
  const h = { places: true, reaction: 0.3, flick: 0.09, wobble: 2 }
  assert.deepEqual(playAs(new Game(makeCourse(7)), h, 3), playAs(new Game(makeCourse(7)), h, 3))
})

test('a run is short enough for a queue', () => {
  const t = seeds.slice(0, 15).map((s) => playAs(new Game(makeCourse(s)), { places: true, reaction: 0.3, flick: 0.09, wobble: 2 }).seconds)
  assert.ok(Math.max(...t) < 62 && Math.min(...t) > 40, `${Math.min(...t)} to ${Math.max(...t)}`)
})

test('slow hands with good placement beat fast hands without it', () => {
  const slow = seeds.map((s) => playAs(new Game(makeCourse(s)), { places: true, reaction: 0.36, flick: 0.12, wobble: 2.5 }, s))
  const fast = seeds.map((s) => playAs(new Game(makeCourse(s)), { places: false, reaction: 0.2, flick: 0.08, wobble: 1 }, s))
  const wins = slow.filter((r, i) => r.score > fast[i].score).length
  console.log('slow but well placed', { score: mean(slow.map((r) => r.score)), off: mean(slow.map((r) => r.off)), hit: mean(slow.map((r) => r.hit / r.total)), react: mean(slow.map((r) => r.reaction)) })
  console.log('fast, looks ahead   ', { score: mean(fast.map((r) => r.score)), off: mean(fast.map((r) => r.off)), hit: mean(fast.map((r) => r.hit / r.total)), react: mean(fast.map((r) => r.reaction)) })
  console.log('wins', wins, 'of', seeds.length, 'bugs', mean(slow.map((r) => r.total)), 'secs', mean(slow.map((r) => r.seconds)))
  assert.ok(wins >= 54)
})

test('clicking all the time does not pay', () => {
  const g = new Game(makeCourse(5))
  while (!g.over) { g.shoot(); g.step(); g.drain() }
  const honest = playAs(new Game(makeCourse(5)), { places: false, reaction: 0.35, flick: 0.12, wobble: 3 })
  assert.ok(g.result().score < honest.score / 2, `${g.result().score} against ${honest.score}`)
  void DEG
})
