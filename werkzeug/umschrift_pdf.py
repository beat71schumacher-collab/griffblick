"""Claude-Umschrift als PDF zum Ausdrucken: das Notenblatt der App (Finger, Örgeli-Noten, Balgstrich,
Knopf-Buchstaben, Bass) für das ganze Stück, «Stimmen» wie im Blatt.
Aufruf: python3 umschrift_pdf.py stueck.json ausgabe.pdf "Quelle (z. B. Griffschrift von Alois Bättig, hochgeladen von Beat)"
Braucht: setup.sh (Playwright, Schriften unter /tmp/gbtools)."""
import asyncio, base64, datetime, html, json, os, subprocess, sys, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FS = '/tmp/gbtools/node_modules/@fontsource'


def font_css():
    """Schriften der App lokal einbinden (Inter, Space Grotesk, Noto Music)."""
    out = []
    for fam, pkg in (('Noto Music', 'noto-music'), ('Inter', 'inter'), ('Space Grotesk', 'space-grotesk')):
        d = os.path.join(FS, pkg)
        if not os.path.isdir(d):
            continue
        for w in ('400', '500', '600', '700', '800'):
            for sub in ('music', 'latin', 'latin-ext'):
                f = os.path.join(d, 'files', f'{pkg}-{sub}-{w}-normal.woff2')
                if os.path.exists(f):
                    rng = {'music': 'U+25CC,U+2669-266F,U+1D000-1D0F5,U+1D100-1D245', 'latin': 'U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212',
                           'latin-ext': 'U+0100-02BA,U+1E00-1E9F,U+2C60-2C7F,U+A720-A7FF'}[sub]
                    out.append(f"@font-face{{font-family:'{fam}';font-weight:{w};src:url(https://fonts.local/{pkg}/{os.path.basename(f)}) format('woff2');unicode-range:{rng}}}")
    return '\n'.join(out)


async def main(piece_file, out_pdf, quelle, port='8793'):
    piece = json.load(open(piece_file))
    p0 = (piece.get('pieces') or [piece])[0]
    srv = subprocess.Popen(['python3', '-m', 'http.server', port, '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    css = font_css()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            pg = await b.new_page(viewport={'width': 1194, 'height': 834}, device_scale_factor=3)
            await pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body=css, content_type='text/css'))
            async def ff(r):
                parts = r.request.url.split('/')
                await r.fulfill(path=os.path.join(FS, parts[-2], 'files', parts[-1]), content_type='font/woff2')
            await pg.route('https://fonts.local/**', ff)
            await pg.route('**/version.json*', lambda r: r.fulfill(body='{}', content_type='application/json'))
            await pg.route('**/stuecke.json*', lambda r: r.fulfill(body='{"pieces":[]}', content_type='application/json'))
            await pg.goto(f'http://localhost:{port}/index.html'); await pg.wait_for_timeout(800)
            await pg.click('[data-act=new]'); await pg.wait_for_timeout(200)
            await pg.set_input_files('#fNoten', piece_file); await pg.wait_for_timeout(1200)
            await pg.evaluate("(id) => { const g = window.__gb; g.S.view = 'noten'; g.S.written = true; g.S.bassRow = true; g.S.preview = false; g.S.color = '#14161A'; g.S.boldIs = 'stoss'; g.PL.sheetW = 1000; g.openPiece(id); }", p0['id'])
            await pg.wait_for_timeout(600)
            await pg.evaluate("document.fonts.ready")
            info = await pg.evaluate("() => { const g = window.__gb; return { sys: g.P.lay.systems.length, bars: g.P.arr.nBars, key: g.P.arr.key && g.P.arr.key.name } }")
            shots = []
            n = info['sys']
            tops = list(range(0, n, 2))
            for top in tops:
                await pg.evaluate("(t) => { const g = window.__gb; g.PL.idx = -1; g.PL.sheetTop = t; g.renderSheet(); const sh = document.getElementById('sheet'), inner = sh.firstChild; sh.style.width = g.PL.sheetW + 'px'; sh.style.height = inner.style.height; sh.parentNode.style.width = (g.PL.sheetW + 48) + 'px'; }", top)
                await pg.wait_for_timeout(120)
                shots.append(base64.b64encode(await pg.locator('#sheet').screenshot(type='png')).decode())
            heute = datetime.date.today().strftime('%d.%m.%Y')
            e = html.escape
            imgs = [f'<div class="sys"><img src="data:image/png;base64,{x}" style="width:100%;display:block"></div>' for x in shots]
            doc = f'''<!DOCTYPE html><html><head><meta charset="utf-8"><style>
            @page {{ size: A4; margin: 14mm 14mm 16mm 14mm; }}
            body {{ font-family: Inter, Arial, sans-serif; color: #14161A; margin: 0; }}
            h1 {{ font-family: Georgia, serif; font-size: 22pt; margin: 0 0 2mm; }}
            .meta {{ font-size: 10pt; color: #3D434D; margin-bottom: 3mm; }}
            .box {{ border: 1px solid #C9CDD3; border-radius: 3mm; padding: 3mm 4mm; font-size: 9pt; line-height: 1.45; margin-bottom: 5mm; }}
            .sys {{ break-inside: avoid; margin-bottom: 4mm; }}
            </style></head><body>
            <h1>{e(p0.get('title', 'Stück'))}</h1>
            <div class="meta">{' · '.join(x for x in [e(p0.get('composer', '')), '' if (info['key'] or 'Griffschrift') == 'Griffschrift' else 'B-Örgeli: ' + e(info['key']), str(info['bars']) + ' Takte', 'Normaltempo ' + e(str(p0['src'].get('bpm', ''))) + ' Viertel pro Minute'] if x)}</div>
            <div class="box"><b>Umschrift von Claude</b> für die Übungs-App Griffblick (B-Örgeli B/Es), Stand {heute}.<br>
            Vorlage: {e(quelle)}.<br>
            So liest du es: oben die Finger, in der Mitte die Örgeli-Noten (wie fürs C-Örgeli geschrieben), darunter der Balgstrich
            (fett = stossen, dünn = ziehen), dann die Buchstaben der Knöpfe und unten der Bass (grosse Zahl Grundbass, kleine Zahl Akkord).
            Stimmen wie im Blatt.</div>
            {''.join(imgs)}
            </body></html>'''
            pp = await b.new_page()
            await pp.set_content(doc); await pp.wait_for_timeout(300)
            await pp.pdf(path=out_pdf, format='A4', print_background=True, display_header_footer=True,
                         header_template='<div></div>',
                         footer_template=f'<div style="font-size:8px;width:100%;text-align:center;color:#777">{e(p0.get("title", ""))} · Umschrift Claude · Seite <span class="pageNumber"></span> von <span class="totalPages"></span></div>',
                         margin={'top': '14mm', 'bottom': '16mm', 'left': '14mm', 'right': '14mm'})
            print(out_pdf, 'Systeme', info['sys'], 'Takte', info['bars'])
            await b.close()
    finally:
        srv.terminate()

if __name__ == '__main__':
    asyncio.run(main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'Original'))
