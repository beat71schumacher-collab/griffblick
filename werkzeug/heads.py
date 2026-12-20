"""Notenköpfe, Kreuze und Balgstriche einer Griffschrift-Seite finden.
Aufruf: python3 heads.py bild.png  ->  pro System: Köpfe (x, stufe, kreuz), Balgstriche (x0-x1)."""
import sys, json
import cv2
import numpy as np

LET = 'fgahcdefgahcdefgahcde'  # stufe -4 .. 16


def staves(gray, thr=110):
    dark = gray < thr
    frac = dark[:, int(dark.shape[1] * 0.06):int(dark.shape[1] * 0.94)].mean(axis=1)
    ys = [y for y in range(len(frac)) if frac[y] > 0.45]
    groups = []
    for y in ys:
        if groups and y - groups[-1][-1] <= 2:
            groups[-1].append(y)
        else:
            groups.append([y])
    lines = [sum(g) / len(g) for g in groups]
    out, i = [], 0
    while i + 4 < len(lines):
        five = lines[i:i + 5]
        d = np.diff(five)
        if d.max() - d.min() < 4 and 10 < d.mean() < 40:
            out.append(five); i += 5
        else:
            i += 1
    return out


def main(path, thr=110, ang=0.0):
    img = cv2.imread(path)
    if ang:
        M = cv2.getRotationMatrix2D((img.shape[1] / 2, img.shape[0] / 2), ang, 1)
        img = cv2.warpAffine(img, M, (img.shape[1], img.shape[0]), borderValue=(255, 255, 255))
        cv2.imwrite(path.replace('.png', '_rot.png'), img)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    # nur schwarz (orange Buchstaben ausschliessen): dunkel und wenig farbig
    b, g, r = cv2.split(img.astype(np.int16))
    black = ((gray < thr) & (np.abs(r - b) < 60)).astype(np.uint8) * 255
    res = []
    for five in staves(gray, thr):
        sp = (five[4] - five[0]) / 4.0
        bottom = five[4]
        y0, y1 = int(five[0] - sp * 4.5), int(five[4] + sp * 4.5)
        band = black[y0:y1].copy()
        # Notenlinien entfernen
        horiz = cv2.morphologyEx(band, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (int(sp * 3), 1)))
        band2 = cv2.subtract(band, horiz)
        k = int(sp * 0.62) | 1
        # hohle Köpfe (Halbe) füllen: kleine, rundum geschlossene weisse Flächen schwarz machen
        filled = band.copy()
        hollow_mask = np.zeros_like(band)
        for src in (band2, band):
            inv = cv2.bitwise_not(src)
            nW, labW, stW, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
            for i in range(1, nW):
                x, y, w, h, a = stW[i]
                if x > 0 and y > 0 and x + w < band.shape[1] and y + h < band.shape[0] and sp * sp * 0.04 < a < sp * sp * 0.9 and sp * 0.25 < w < sp * 1.6 and h < sp * 1.3:
                    hollow_mask[labW == i] = 255
        hollow_mask = cv2.dilate(hollow_mask, np.ones((3, 3), np.uint8))
        filled = cv2.bitwise_or(band, hollow_mask)
        opened = cv2.morphologyEx(filled, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
        n, lab, st, cen = cv2.connectedComponentsWithStats(opened)
        heads = []
        for i in range(1, n):
            x, y, w, h, a = st[i]
            if a < sp * sp * 0.45 or w > sp * 2.6 or h > sp * 2.4:
                continue
            cx, cy = cen[i][0], cen[i][1] + y0
            if h < sp * 1.3 and w < h * 0.95:
                continue
            # mehrere Köpfe übereinander (Akkord): nach Höhe aufteilen
            nh = max(1, round(h / (sp * 1.05)))
            for j in range(nh):
                yy = y + y0 + h * (j + 0.5) / nh
                stf = round(2 + (bottom - yy) / (sp / 2))
                hol = int(hollow_mask[int(min(hollow_mask.shape[0]-1, max(0, yy - y0 - 2))):int(min(hollow_mask.shape[0], yy - y0 + 3)), int(cx - 3):int(cx + 4)].mean() > 40)
                heads.append([round(cx), stf, hol])
        # Kreuze: eigene kleine Zeichen (x) links neben dem Kopf
        nX, labX, stX, cenX = cv2.connectedComponentsWithStats(band2)
        crosses = []
        for i in range(1, nX):
            x, y, w, h, a = stX[i]
            if sp * 0.5 < w < sp * 1.5 and sp * 0.5 < h < sp * 1.5 and a < w * h * 0.5:
                crosses.append((cenX[i][0], cenX[i][1] + y0))
        xs = []
        for hx, s, _h in heads:
            yy = bottom - (s - 2) * sp / 2
            xs.append(int(any(hx - sp * 2.2 < cx < hx - sp * 0.5 and abs(cy - yy) < sp * 0.7 for cx, cy in crosses)))
        # Balgstriche: dicke Balken unterhalb des Systems (bis 14 Abstände tiefer)
        zy0, zy1 = int(five[4] + sp * 8), int(five[4] + sp * 16)
        zone = black[zy0:zy1]
        thick = cv2.morphologyEx(zone, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (int(sp * 2), max(3, int(sp * 0.45)))))
        cols = thick.max(axis=0) > 0
        spans, run = [], None
        for x, v in enumerate(cols):
            if v and run is None:
                run = x
            if not v and run is not None:
                if x - run > sp * 2:
                    spans.append([run, x])
                run = None
        if run is not None:
            spans.append([run, len(cols)])
        heads = sorted([[hx, s, xx, ho] for (hx, s, ho), xx in zip(heads, xs)])
        res.append({'top': round(five[0]), 'bottom': round(bottom), 'sp': round(sp, 1),
                    'heads': [[hx, s, LET[s + 4] if -4 <= s <= 16 else '?', xx, ho] for hx, s, xx, ho in heads],
                    'balg': spans})
    return res


if __name__ == '__main__':
    r = main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 110, float(sys.argv[3]) if len(sys.argv) > 3 else 0.0)
    for i, s in enumerate(r):
        print('SYSTEM', i + 1, 'top', s['top'], 'sp', s['sp'], 'balg', s['balg'])
        print('  ', ' '.join(f"{h[0]}:{h[2]}{h[1]}{'x' if h[3] else ''}{'o' if h[4] else ''}" for h in s['heads']))
