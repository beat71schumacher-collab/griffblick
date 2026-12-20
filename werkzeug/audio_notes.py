"""MP3/WAV -> erkannte Töne, genau wie die App (Basic Pitch im Browser, ohne Internet).
Aufruf: python3 audio_notes.py aufnahme.mp3 notes.json
Ausgabe: {"notes": [{s, d, p, a}], "tempo": {...}}  (s, d in Sekunden, p = MIDI)"""
import asyncio, json, os, subprocess, sys, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)  # Repository: index.html, bp.js, bp-model.js
TF = '/tmp/gbtools/node_modules/@tensorflow/tfjs/dist/tf.min.js'


async def main(f, out, port='8791'):
    srv = subprocess.Popen(['python3', '-m', 'http.server', port, '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            pg = await b.new_page(viewport={'width': 1194, 'height': 834})
            await pg.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(path=TF, content_type='application/javascript'))
            await pg.route('https://fonts.googleapis.com/**', lambda r: r.abort())
            await pg.route('**/version.json*', lambda r: r.fulfill(body='{}', content_type='application/json'))
            await pg.goto(f'http://localhost:{port}/index.html'); await pg.wait_for_timeout(800)
            await pg.click('[data-act=new]'); await pg.wait_for_timeout(200)
            await pg.set_input_files('#fAudio', f); await pg.wait_for_timeout(3000)
            await pg.evaluate("() => { const I = window.__gb.IMP(); I.to = I.buffer.duration; }")
            await pg.click('[data-act=detect]')
            for _ in range(1200):
                await pg.wait_for_timeout(1000)
                if await pg.evaluate("() => { const I = window.__gb.IMP(); return !I.busy && (!!I.notes || !!I.err); }"):
                    break
            r = await pg.evaluate("() => { const I = window.__gb.IMP(); return { err: I.err, notes: I.notes, tempo: I.tempo }; }")
            json.dump(r, open(out, 'w'))
            print('Töne', len(r['notes'] or []), 'Tempo', r['tempo'], 'Fehler', r['err'])
            await b.close()
    finally:
        srv.terminate()

if __name__ == '__main__':
    asyncio.run(main(sys.argv[1], sys.argv[2]))
