// Plays the game in a real browser: two bot rounds with pictures, then a round with real mouse events.
import { mkdirSync, writeFileSync } from 'node:fs'
import { open } from './browser.mjs'
const out = process.argv[2] ?? 'shots', url = process.argv[3] ?? 'http://localhost:8130/'
const p = await open(url, { width: 1280, height: 720, port: 9441 }), wait = (ms) => new Promise((r) => setTimeout(r, ms))
mkdirSync(out, { recursive: true }); const errors = []; p.on['Runtime.exceptionThrown'] = (e) => errors.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text)
const shot = async (n) => writeFileSync(`${out}/${n}.png`, Buffer.from((await p.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
await p.until("window.corner && document.fonts.status==='loaded'"); await wait(2500); await shot('title')
await p.run('corner.start(true)'); await wait(9000)
console.log('frames', JSON.stringify(await p.run('({...corner.fps(), triangles: corner.view.renderer.info.render.triangles, pixels: corner.view.renderer.domElement.width})')), await p.run("(()=>{const g=corner.view.renderer.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()"))
// Catch a bug while it is out
await p.until("corner.game.bugs.some(b=>b.state==='out'&&b.seen>=0&&corner.game.time-b.seen>0.1)", 15000); await shot('bug')
await p.until("corner.mode==='end'", 70000); await wait(600); await shot('end-1'); console.log('bot', JSON.stringify(await p.run('corner.game.result().score')), await p.run("document.getElementById('tip').innerText"))
// A real mouse
const mouse = (type, x, y, b = 'none') => p.send('Input.dispatchMouseEvent', { type, x, y, button: b, buttons: b === 'left' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 })
const box = JSON.parse(await p.run("JSON.stringify((r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(document.getElementById('again').getBoundingClientRect()))"))
await mouse('mousePressed', box.x, box.y, 'left'); await mouse('mouseReleased', box.x, box.y, 'left'); await wait(700)
console.log('mode', await p.run('corner.mode'), 'locked', await p.run('!!document.pointerLockElement'))
const yaw = () => p.run('corner.game.aim.yaw'), a = await yaw(); await mouse('mouseMoved', box.x + 90, box.y); await wait(120); const b = await yaw()
await mouse('mousePressed', 700, 360, 'left'); await mouse('mouseReleased', 700, 360, 'left'); await wait(200)
console.log('mouse right turns', (b - a).toFixed(3), 'shots', await p.run('corner.game.shots')); await wait(2500); await shot('ghost')
await p.until("corner.mode==='end'", 70000); await wait(500); await shot('end-2'); console.log('no clicking', await p.run("document.getElementById('rank').innerText"))
console.log('errors', errors.length, errors.slice(0, 3)); await p.close()
