import json, sys, numpy as np, librosa
sys.path.insert(0, '.')
from build_griff import parse, ZUG, STOSS
spec, bpfile, bpm = sys.argv[1], sys.argv[2], float(sys.argv[3])
src, rep, nb = parse(spec, int(bpm))
form = [l.split()[1:] for l in open(spec, encoding='utf-8') if l.startswith('form')][0]
notes = json.load(open(bpfile))['notes']
FPS = 10
dur = max(n['s'] + n['d'] for n in notes)
R = np.zeros((12, int(dur * FPS) + 2))
for n in notes:
    if n['p'] < 55: continue
    a, b = int(n['s'] * FPS), int((n['s'] + n['d']) * FPS) + 1
    R[n['p'] % 12, a:b] += n.get('a', 1)
q = 60 / bpm
T = max(g['t'] + g['d'] for g in src['grips'])
M = np.zeros((12, int(T * q * FPS) + 2))
for g in src['grips']:
    tab = STOSS if g['dir'] == 'S' else ZUG
    a, b = int(g['t'] * q * FPS), int((g['t'] + g['d']) * q * FPS) + 1
    for bt in g['btns']:
        M[tab[bt['r']][bt['k'] - 1] % 12, a:b] += 1
nz = lambda X: (X + 1e-3) / (np.linalg.norm(X + 1e-3, axis=0, keepdims=True))
Rn, Mn = nz(R), nz(M)
# Unterabschnitt-DTW: jede Passage (2 Takte) einzeln im ganzen Stück suchen
barLen = src['num'] * 4 / src['den']
res = []
for bi in range(nb):
    t0, t1 = bi * barLen, min(T, (bi + 2) * barLen)
    a, b = int(t0 * q * FPS), int(t1 * q * FPS)
    X = Mn[:, a:b]
    if X.shape[1] < 3 or not X.any(): continue
    D, wp = librosa.sequence.dtw(X=X, Y=Rn, metric='cosine', subseq=True)
    cost = D[-1].min() / X.shape[1]
    res.append((cost, bi, form[bi]))
res.sort(reverse=True)
print('schlechteste Stellen (Kosten, Takt im Ablauf, Name):')
for c, bi, nm in res[:15]: print(f'  {c:.3f}  Takt {bi+1}  {nm}')
print('Mittel', round(float(np.mean([r[0] for r in res])), 3), 'Median', round(float(np.median([r[0] for r in res])), 3))
