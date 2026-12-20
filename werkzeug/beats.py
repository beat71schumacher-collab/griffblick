import json, sys, numpy as np, librosa
from build_griff import parse, ZUG, STOSS
wav, spec, bpm, num, out, bpjson = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6]
y, sr = librosa.load(wav, sr=22050)
oenv = librosa.onset.onset_strength(y=y, sr=sr)
tempo, bf = librosa.beat.beat_track(onset_envelope=oenv, sr=sr, start_bpm=bpm, tightness=400)
bt = librosa.frames_to_time(bf, sr=sr)
ibi = np.diff(bt)
print('Schläge', len(bt), 'Tempo', np.round(tempo, 1), 'IBI median', round(float(np.median(ibi)), 3), 'min/max', round(float(ibi.min()), 3), round(float(ibi.max()), 3))
# Bass-Einsätze (tief) je Schlag
S = np.abs(librosa.stft(y, n_fft=2048, hop_length=512))
freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
low = S[freqs < 180].sum(axis=0)
lowd = np.maximum(0, np.diff(low, prepend=low[0]))
lf = librosa.time_to_frames(bt, sr=sr, hop_length=512)
lb = np.array([lowd[max(0, f - 2):f + 3].max() for f in lf])
ph = [float(lb[i::num].mean()) for i in range(num)]
print('Bass je Schlagposition', [round(x / max(ph), 2) for x in ph])
# Bezug: erster Takt des Ablaufs per DTW
src, rep, nb = parse(spec, int(bpm))
notes = json.load(open(bpjson))['notes']
FPS = 10; q = 60 / bpm; barLen = src['num'] * 4 / src['den']
dur = len(y) / sr
R = np.zeros((12, int(dur * FPS) + 2))
for n in notes:
    if n['p'] < 55: continue
    R[n['p'] % 12, int(n['s'] * FPS):int((n['s'] + n['d']) * FPS) + 1] += n.get('a', 1)
T = max(g['t'] + g['d'] for g in src['grips'])
M = np.zeros((12, int(T * q * FPS) + 2))
for g in src['grips']:
    tab = STOSS if g['dir'] == 'S' else ZUG
    for b in g['btns']:
        M[tab[b['r']][b['k'] - 1] % 12, int(g['t'] * q * FPS):int((g['t'] + g['d']) * q * FPS) + 1] += 1
nz = lambda X: (X + 1e-3) / np.linalg.norm(X + 1e-3, axis=0, keepdims=True)
Rn, Mn = nz(R), nz(M)
a, b = int(1 * barLen * q * FPS), int(5 * barLen * q * FPS)  # Takte 2–5 des Ablaufs (nach dem Auftakt)
D, wp = librosa.sequence.dtw(X=Mn[:, a:b], Y=Rn, metric='cosine', subseq=True)
wp = wp[::-1]
T0 = wp[0][1] / FPS
bi = np.interp(T0, bt, np.arange(len(bt)))
print('Bezug: Takt 1 bei', round(T0, 2), 's = Schlag', round(float(bi), 2))
b0 = int(round(bi))
phase_dtw = b0 % num
best_bass = int(np.argmax(ph))
print('Takt-Eins laut Vergleich: Phase', phase_dtw, ' laut Bass:', best_bass)
json.dump({'beats': bt.tolist(), 'b0': b0, 'num': num}, open(out, 'w'))
