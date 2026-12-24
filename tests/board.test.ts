import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Board, GUEST, cleanName, dayOf, seedOf } from '../src/core/board.ts'
import { playAs } from '../src/core/bots.ts'
import { makeCourse } from '../src/core/course.ts'
import { Game } from '../src/core/game.ts'

const shelf = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size } } }
const e = (name: string, score: number, at = score) => ({ name, score, off: 5, hit: 10, total: 20, at })

test('names are safe to show on a big screen', () => {
  assert.equal(cleanName('  Zoë  Quinn '), 'Zoë Quinn'); assert.equal(cleanName('<b>x</b>'), 'bxb'); assert.equal(cleanName('山田太郎'), '山田太郎')
  assert.equal(cleanName(''), GUEST); assert.equal(cleanName('F.u.c.K'), GUEST); assert.equal(cleanName('sh1t'), GUEST); assert.equal([...cleanName('a'.repeat(40))].length, 12)
})
test('scores survive a restart, and one person has one line', () => {
  const s = shelf(), b = new Board(s, '2027-02-01'); b.add(e('Ada', 500), [0.123456, 1]); b.add(e('ada', 900), [2, 3]); b.add(e('Bo', 700), [4, 5]); b.add(e(GUEST, 100, 1), []); b.add(e(GUEST, 90, 2), [])
  const c = new Board(s, '2027-02-01')
  assert.deepEqual(c.ranking().map((x) => x.score), [900, 700, 100, 90]); assert.deepEqual(c.best, { name: 'ada', score: 900, track: [2, 3] }); assert.equal(c.place(800), 2)
  c.remove(c.ranking()[0]); assert.deepEqual(c.ranking().map((x) => x.name), ['Bo', GUEST, GUEST]); assert.equal(c.best, null)
})
test('a new day starts empty, and old days are cleared', () => {
  const s = shelf(); new Board(s, '2027-02-01').add(e('Ada', 5), []); s.setItem('someone-else', 'x')
  assert.equal(new Board(s, '2027-02-02').entries.length, 0); assert.equal(new Board(s, '2027-02-01').entries.length, 1)
  new Board(s, '2027-03-01'); assert.deepEqual([...s.m.keys()], ['someone-else'])
})
test('a damaged save or blocked storage never stops the game', () => {
  const s = shelf(); s.setItem('corner-case:2027-02-01', '{"seed":'); assert.equal(new Board(s, '2027-02-01').entries.length, 0)
  const full = { ...shelf(), length: 0, setItem: () => { throw new Error('full') } }; const b = new Board(full, '2027-02-01'); b.add(e('Ada', 5), []); assert.equal(b.ranking().length, 1)
})
test('a spreadsheet cannot be tricked by a name', () => { const b = new Board(null, '2027-02-01'); b.add(e('-1+2', 5), []); assert.match(b.csv(), /"'-1\+2",5,10,20,5\.0,/) })
test('every daily course in the next year is a fair one', () => {
  const low = [99, 99], high = [0, 0]
  for (let i = 0; i < 365; i++) {
    const course = makeCourse(seedOf(dayOf(new Date(2027, 0, 1 + i)))), bugs = course.spots.filter((s) => s.bug).length
    low[0] = Math.min(low[0], bugs); high[0] = Math.max(high[0], bugs)
    if (i % 12 === 0) { const r = playAs(new Game(course), { places: true, reaction: 0.3, flick: 0.1, wobble: 2 }, i); low[1] = Math.min(low[1], r.seconds); high[1] = Math.max(high[1], r.seconds) }
  }
  console.log(`bugs ${low[0]} to ${high[0]}, seconds ${low[1].toFixed(0)} to ${high[1].toFixed(0)}`)
  assert.ok(low[0] >= 15 && high[0] <= 31 && high[1] < 60)
})
