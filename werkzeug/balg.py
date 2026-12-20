import cv2, numpy as np, sys
col3 = cv2.imread(sys.argv[1]).astype(int)
img = np.where((np.abs(col3[:,:,2]-col3[:,:,0]) < 45), cv2.cvtColor(col3.astype(np.uint8), cv2.COLOR_BGR2GRAY), 255).astype(np.uint8)
tops = [int(x) for x in sys.argv[2].split(',')]
sp = float(sys.argv[3])
for i, t in enumerate(tops):
    zone = (img[int(t + sp * 8):int(t + sp * 12)] < 150).astype(np.uint8)
    prof = zone.mean(axis=1)
    # Linien des Kastens unten: Zeilen mit sehr langer Dunkelheit
    rows = [y for y in range(len(prof)) if prof[y] > 0.5]
    if not rows:
        print('S', i + 1, 'keine Kastenlinie'); continue
    yb = rows[-1]  # unterste lange Linie
    # Dicke pro Spalte: zusammenhängende dunkle Pixel um yb
    col = []
    for x in range(zone.shape[1]):
        y = yb; n = 0
        while y >= 0 and zone[y, x]: n += 1; y -= 1
        col.append(n)
    col = np.array(col)
    thick = col >= 6
    # kurze Lücken schliessen
    th = thick.copy()
    for x in range(len(th)):
        if not th[x] and thick[max(0,x-25):x].any() and thick[x+1:x+26].any(): th[x] = True
    thick = th
    spans, run = [], None
    for x, v in enumerate(thick):
        if v and run is None: run = x
        if not v and run is not None:
            if x - run > 25: spans.append((run, x))
            run = None
    if run is not None: spans.append((run, len(thick)))
    print("S", i + 1, "Kastenlinie y", int(t + sp * 8 + yb), 'dick:', spans)
