"""Serves a test copy of the app that walks through itself and reports back. Works for any phone, real or virtual, that can open http://localhost:8095.
Usage: python phones/phones.py <result file> [slowness]"""
import http.server, pathlib, re, shutil, sys, tempfile
out, slow = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2] if len(sys.argv) > 2 else '1'
root = pathlib.Path(__file__).resolve().parent.parent; copy = pathlib.Path(tempfile.mkdtemp()) / 'app'; shutil.copytree(root / 'dist', copy); (copy / 'blank.html').write_text('<p>ready'); shutil.copy(root / 'phones/walkthrough.js', copy)
(copy / 'autorun.js').write_text('''const send = t => fetch('/result', { method: 'POST', body: t }), nap = t => new Promise(r => setTimeout(r, t));
addEventListener('error', e => send('PAGE ERROR ' + e.message)); addEventListener('unhandledrejection', e => send('PAGE ERROR ' + e.reason));
// Phones sometimes start a page twice. Only one copy may run.
if (location.search.includes('run')) navigator.locks.request('walk', { ifAvailable: true }, async only => {
  if (!only) return send('second copy, left alone');
  await send('started on ' + navigator.userAgent + ' ' + innerWidth + 'x' + innerHeight); await nap(500);
  await send('RESULT ' + await (await import('./walkthrough.js')).default(SLOW, n => send(`STEP ${n}`).catch(() => {})));
}).catch(e => send('RESULT FAILED ' + e.stack));
else if (location.search) (async () => { // shows one screen for its picture, and says when it is showing
  const part = location.search.slice(1); while (!window.corner) await nap(200);
  if (part === 'playing' || part === 'result') corner.start(true);
  if (part === 'playing') while (corner.game.score < 1) await nap(100);
  if (part === 'result') while (corner.mode !== 'end') { for (let i = 0; i < 60; i++) if (!corner.game.over) corner.game.step(); await nap(60); }
  // Read the drawn picture back, so a blank canvas cannot pass and a blank screen can be told apart from a blank canvas.
  const colours = c => new Promise(r => requestAnimationFrame(() => { const s = document.createElement('canvas'); s.width = s.height = 24; const g = s.getContext('2d'); g.drawImage(c, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data, set = new Set(); for (let i = 0; i < d.length; i += 4) set.add([d[i] >> 4, d[i + 1] >> 4, d[i + 2] >> 4, d[i + 3] >> 4].join()); r(set.size); }));
  const gl = corner.view.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  await send(`DRAWN ${part} city ${await colours(document.getElementById('view'))} colours, target ${await colours(document.getElementById('target'))} colours, lost ${gl.isContextLost()}, ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''}`);
  for (;;) try { await send(`SHOWN ${location.search} ${corner.mode} ${corner.game.score}`); break; } catch { await nap(1000); }
})();'''.replace('SLOW', slow), encoding='utf8')
page = copy / 'index.html'; h = page.read_text(encoding='utf8'); i = h.rindex('</body>'); page.write_text(h[:i] + '<script type="module" src="autorun.js"></script>' + h[i:], encoding='utf8')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a): super().__init__(*a, directory=str(copy))
    def do_POST(s):
        t = s.rfile.read(int(s.headers['content-length'])).decode('utf8', 'replace'); open(out, 'a', encoding='utf8').write(t + '\n'); s.send_response(204); s.end_headers()
    def log_message(s, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8095), H).serve_forever()
