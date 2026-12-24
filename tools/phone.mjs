// The phone walk-through in a phone-sized window on this computer. Start phones/phones.py first.
import { writeFileSync } from 'node:fs'
import { open } from './browser.mjs'
const p = await open('about:blank', { width: 390, height: 844, port: 9481 }), wait = (ms) => new Promise((r) => setTimeout(r, ms))
await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await p.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' })
const go = async (q, ms) => { await p.send('Page.navigate', { url: 'http://localhost:8095/?' + q }); await wait(ms) }
for (const q of ['top', 'playing', 'result']) { await go(q, 1500); if (q !== 'top') await p.until(q === 'result' ? "corner.mode==='end'" : 'corner.game.score>0', 25000).catch((e) => console.log(e.message)); await wait(1200); writeFileSync(`../shots/phone-${q}.png`, Buffer.from((await p.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')) }
await go('run', 1000); await wait(Number(process.argv[2] ?? 62) * 1000); await p.close(); process.exit(0)
