"""Stück-Datei für die App bauen (Format wie «Griffblick-Stuecke.json»).
Aufruf: python3 mkpiece.py src.json "Titel" "Art · Komponist" griff|audio|text "Bemerkung" stueck.json [bpm]
- griff: src aus build_griff.py (Griffschrift vom Blatt)
- audio: src aus mkaudio.js (aus einer Aufnahme)
- text : src mit kind 'klingend' oder 'oergeli' (aus normalen Noten)"""
import json, re, sys, time, unicodedata

src_file, title, composer, typ, note, out = sys.argv[1:7]
src = json.load(open(src_file))
if len(sys.argv) > 7: src['bpm'] = int(sys.argv[7])
slug = unicodedata.normalize('NFKD', title).encode('ascii', 'ignore').decode().lower()
slug = re.sub(r'[^a-z0-9]+', '-', slug).strip('-')[:40] or 'stueck'
now = int(time.time() * 1000)
label = {'griff': 'Griffschrift', 'audio': 'Aus einer Aufnahme', 'text': 'Aus Noten umgeschrieben'}[typ]
piece = {'id': 'drive-' + slug, 'title': title, 'composer': composer, 'type': typ, 'label': label, 'note': note,
         'src': src, 'opts': {'key': 'auto' if typ == 'text' else 'orig', 'voice2': True, 'bass': True,
                              'grid': 0.5 if typ == 'audio' else 0.25, 'octave': 0},
         'overrides': {}, 'created': now, 'updated': now}
json.dump({'pieces': [piece]}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('Stück', piece['id'], 'in', out)
