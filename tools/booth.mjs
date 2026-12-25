// A day at the booth in one minute: two people play, sign, pause and leave, while the crowd watches a second window.
import { mkdirSync, writeFileSync } from 'node:fs'
import { open } from './browser.mjs'
// Tests the built file, the one a booth would really run. Give an address to test something else.
const url = process.argv[2] ?? new URL('../dist/index.html', import.meta.url).href, tagName = process.argv[3] ?? 'built', out = 'shots', wait = (ms) => new Promise((r) => setTimeout(r, ms))
const p = await open(url, { width: 1280, height: 720, port: tagName === 'dev' ? 9451 : 9452 })
mkdirSync(out, { recursive: true }); const errors = []; let bad = 0; p.on['Runtime.exceptionThrown'] = (e) => errors.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text)
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'PASS' : 'FAIL', what, more) }
const shot = async (t, n) => writeFileSync(`${out}/${tagName}-${n}.png`, Buffer.from((await t.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
const click = async (id) => { const b = JSON.parse(await p.run(`JSON.stringify((r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(document.getElementById('${id}').getBoundingClientRect()))`)); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }) }
const key = async (k, code = k, text) => { await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, text, windowsVirtualKeyCode: k === 'Enter' ? 13 : k === 'F2' ? 113 : k === 'Escape' ? 27 : 0 }); await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }) }
await p.until("window.corner && document.fonts.status==='loaded'"); await wait(1500); await shot(p, 'title')
// The crowd window, opened by the real button
await click('second'); await wait(1500)
const port = tagName === 'dev' ? 9451 : 9452, pages = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()), other = pages.find((x) => x.type === 'page' && x.url.endsWith('#crowd'))
ok('second screen opens', !!other)
const ws = new WebSocket(other.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r }); let id = 0; const w = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d.result) }
const q = { send: (method, params = {}) => new Promise((r) => { w.set(++id, r); ws.send(JSON.stringify({ id, method, params })) }), run: async (e) => (await q.send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result.value }
await q.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false })
// Player one: a helper aims through the real input path
await click('play'); await wait(600); ok('round starts', await p.run("corner.mode==='play'"))
await p.run(`window.hand = setInterval(() => { const g = corner.game; if (corner.mode !== 'play') return; const b = g.bugs.find((x) => x.state === 'out' && x.seen >= 0 && g.time - x.seen > .25); const s = g.course.spots.find((x) => x.at > g.dist); const to = b ? b.pos : s?.edge; if (!to) return; const y = Math.atan2(to.x - g.eye.x, to.z - g.eye.z) - g.heading, t = Math.atan2(Math.sin(y), Math.cos(y)), d = Math.hypot(to.x - g.eye.x, to.z - g.eye.z), pitch = Math.atan2((b ? b.pos.y : 1.45) - g.eye.y, d); const k = b ? .75 : .2; g.move((t - g.aim.yaw) * k, (pitch - g.aim.pitch) * k); document.getElementById('view').dispatchEvent(new PointerEvent('pointerdown', { button: b && Math.abs(t - g.aim.yaw) < .06 ? 0 : 2, pointerType: 'mouse', bubbles: true })) }, 30)`)
await wait(7000); const a = JSON.parse(await q.run("JSON.stringify({now:document.getElementById('c-now').textContent,live:!document.getElementById('c-live').hidden})"))
ok('crowd sees the live score', a.live && a.now !== '0', a.now); await shot(q, 'crowd'); await shot(p, 'play'); console.log('frames with both windows', JSON.stringify(await p.run('corner.fps()')))
await p.run("dispatchEvent(new Event('blur'))"); await wait(200); ok('leaving the window pauses', await p.run("corner.mode==='pause'")); await shot(p, 'paused'); const held = await p.run('corner.game.time'); await wait(500); ok('time stands still', held === await p.run('corner.game.time'))
await click('resume'); await wait(1700); ok('carries on', await p.run("corner.mode==='play'"))
await p.until("corner.mode==='end'", 70000); const score = await p.run('corner.game.score'); ok('round ends with a score', score > 0, score); await wait(1100); await shot(p, 'end'); await shot(q, 'crowd-end')
ok('typing box waits for a name', await p.run("document.activeElement.id==='name'"))
{ await p.send('Input.insertText', { text: 'Ada' }); await key('Enter', 'Enter', '\r'); await wait(300) }
ok('score is on the board', await p.run(`corner.board.ranking().some((e) => e.name === 'Ada' && e.score === ${score})`), await p.run('JSON.stringify(corner.board.ranking().map((e)=>e.name))'))
ok('crowd sees the name list', (await q.run("document.getElementById('c-list').children.length")) === 1)
await p.run('corner.demo()'); await wait(300); ok('clean for the next player', await p.run("corner.mode==='demo' && document.getElementById('name').value===''"))
await key('F2'); await wait(300); ok('F2 opens host settings', await p.run("document.getElementById('host').open")); await shot(p, 'host')
await p.send('Page.reload'); await wait(1500); await p.until('!!window.corner'); ok('scores survive a reload', await p.run('corner.board.entries.length===1'))
console.log(bad || errors.length ? 'NOT GOOD' : 'ALL GOOD', errors.slice(0, 3)); await p.close(); process.exit(0)
