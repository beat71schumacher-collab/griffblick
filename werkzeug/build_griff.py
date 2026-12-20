"""Griffschrift-Text (siehe wisi.txt) -> App-Format {kind:'griff', num, den, bpm, grips, bassNums}."""
import json, re, sys

ZUG = {1: [53, 57, 60, 63, 67, 69, 72, 75, 79, 81], 2: [64, 58, 62, 65, 68, 72, 74, 77, 80, 84, 86], 3: [61, 71, 68, 66, 73, 70, 78, 82, 85, 76]}
STOSS = {1: [50, 53, 58, 62, 65, 70, 74, 77, 82, 86], 2: [64, 55, 58, 63, 67, 70, 75, 79, 82, 87, 91], 3: [71, 71, 61, 72, 68, 73, 80, 84, 85, 83]}
NAMES = ['C', 'Des', 'D', 'Es', 'E', 'F', 'Ges', 'G', 'As', 'A', 'B', 'H']
BASS = {1: 'G', 2: 'C', 3: 'F', 4: 'B', 5: 'Es', 6: 'As', 7: 'Des', 8: 'Ges', 9: 'H'}


def button(tok):
    x = tok.endswith('x')
    s = int(tok.rstrip('x'))
    if s % 2 == 0:
        if x: raise ValueError('x auf Linie: ' + tok)
        r, k = 2, (s + 4) // 2 + 1
        if not 1 <= k <= 11: raise ValueError('Knopf ausserhalb: ' + tok)
    else:
        r, k = (3 if x else 1), (s + 3) // 2 + 1
        if not 1 <= k <= 10: raise ValueError('Knopf ausserhalb: ' + tok)
    return {'r': r, 'k': k}


def parse(path, bpm):
    bars, form, num, den = {}, None, 4, 4
    for line in open(path, encoding='utf-8'):
        line = line.split('#')[0].strip()
        if not line: continue
        if line.startswith('meter'):
            num, den = map(int, line.split()[1].split('/')); continue
        if line.startswith('form'):
            form = line.split()[1:]; continue
        m = re.match(r'\[(\w+)\]\s*(.*?)\|(.*)$', line)
        if not m: raise ValueError('Zeile? ' + line)
        bars[m.group(1)] = (m.group(2).split(), m.group(3).split())
    barLen = num * 4 / den
    pat = {4: 'GAGA', 3: 'GAA', 2: 'GA', 6: 'GAAGAA'}[num]
    grips, bass, t, report = [], [], 0.0, []
    for bi, name in enumerate(form):
        evs, bs = bars[name]
        dur = 0.0
        for e in evs:
            m = re.match(r'^(.+?)/([\d.]+)([SZ]?)(~?)$', e)
            if not m: raise ValueError(f'{name}: Ereignis? {e}')
            d = float(m.group(2)); dur += d
        if bi == 0 and dur < barLen - 1e-6:
            t = barLen - dur  # Auftakt ans Ende von Takt 1
        elif abs(dur - barLen) > 1e-6:
            raise ValueError(f'{name}: Taktlänge {dur} statt {barLen}')
        t0 = t
        for e in evs:
            m = re.match(r'^(.+?)/([\d.]+)([SZ]?)(~?)$', e)
            what, d, dr, tie = m.group(1), float(m.group(2)), m.group(3), m.group(4)
            if what != 'r':
                if dr not in 'SZ' or not dr: raise ValueError(f'{name}: Balg fehlt bei {e}')
                btns = [button(x) for x in what.split('+')]
                g = {'t': round(t, 4), 'd': d, 'dir': dr, 'btns': btns}
                if grips and grips[-1].get('tie'):
                    p = grips[-1]
                    if p['btns'] != btns or p['dir'] != dr: raise ValueError(f'{name}: Bindebogen passt nicht ({e})')
                    if abs(p['t'] + p['d'] - t) > 1e-6: raise ValueError(f'{name}: Bindebogen mit Lücke')
                    p['d'] += d; p.pop('tie')
                    if tie: p['tie'] = True
                    t += d; continue
                if tie: g['tie'] = True
                grips.append(g)
                tab = STOSS if dr == 'S' else ZUG
                report.append((name, round(t - t0, 2), '+'.join(NAMES[tab[b['r']][b['k'] - 1] % 12] for b in btns), dr))
            t += d
        bstart = t0 if not (bi == 0 and dur < barLen) else t - barLen
        for i, b in enumerate(bs):
            if b == '-': continue
            for part in b.split('+'):
                mm = re.match(r'^(\d)([GA]?)$', part)
                if not mm: raise ValueError(f'{name}: Bass? {b}')
                kind = mm.group(2) or pat[i]
                bass.append({'t': round(bstart + i, 4), 'num': int(mm.group(1)), 'kind': kind, 'd': 1})
    for g in grips:
        if g.pop('tie', None): raise ValueError('offener Bindebogen bei t=' + str(g['t']))
    src = {'kind': 'griff', 'num': num, 'den': den, 'bpm': bpm, 'grips': grips, 'bassNums': bass}
    return src, report, len(form)


if __name__ == '__main__':
    src, rep, nb = parse(sys.argv[1], int(sys.argv[2]))
    json.dump(src, open(sys.argv[3], 'w'))
    print('Takte', nb, 'Griffe', len(src['grips']), 'Bässe', len(src['bassNums']))
    if len(sys.argv) > 4:
        cur = None
        for name, tt, nm, dr in rep:
            if name != cur:
                print(); print(f'{name:6}', end=' '); cur = name
            print(f'{nm}{dr.lower()}', end=' ')
        print()
