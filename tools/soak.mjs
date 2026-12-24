// Round after round, much faster than life, to see whether anything grows. Usage: node tools/soak.mjs [seconds]
import { open } from './browser.mjs'
const p = await open('file:///' + process.cwd().replaceAll('\\', '/').replaceAll(' ', '%20') + '/dist/index.html?speed=45', { width: 640, height: 360, port: 9471 }), wait = (ms) => new Promise((r) => setTimeout(r, ms))
const errors = []; p.on['Runtime.exceptionThrown'] = (e) => errors.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text)
await p.until('!!window.corner'); await p.send('HeapProfiler.enable')
await p.run("window.rounds=0; setInterval(()=>{ if(corner.mode==='end'){ rounds++; corner.demo() } if(corner.mode==='demo') corner.start(true) },60); 1")
const see = async () => { await p.send('HeapProfiler.collectGarbage'); return JSON.parse(await p.run("JSON.stringify({rounds,heapMB:+(performance.memory.usedJSHeapSize/1e6).toFixed(1),shapes:corner.view.renderer.info.memory.geometries,parts:corner.view.scene.children.length,page:document.querySelectorAll('*').length,mode:corner.mode})")) }
const until = Date.now() + Number(process.argv[2] ?? 60) * 1000; await wait(4000); console.log(JSON.stringify(await see()))
while (Date.now() < until) { await wait(Math.min(15000, until - Date.now() + 10)); console.log(JSON.stringify(await see())) }
console.log('errors', errors.length, errors.slice(0, 2)); await p.close(); process.exit(0)
