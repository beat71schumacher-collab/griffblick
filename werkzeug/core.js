/* Griffblick Kern: Tonbelegung B/Es, Griffwahl, Örgeli-Arrangement, Notenschrift, Importe.
   Tonhöhen: MIDI, klingend auf dem B-Örgeli. Zeiten: in Viertelschlägen. */

/* ---------- Tonbelegung (griffschrift-notation.de, Schwyzer-Orgel_B) ---------- */
const ROWS = [
  { r: 1, zug: [53, 57, 60, 63, 67, 69, 72, 75, 79, 81], stoss: [50, 53, 58, 62, 65, 70, 74, 77, 82, 86] },
  { r: 2, zug: [64, 58, 62, 65, 68, 72, 74, 77, 80, 84, 86], stoss: [64, 55, 58, 63, 67, 70, 75, 79, 82, 87, 91] },
  { r: 3, zug: [61, 71, 68, 66, 73, 70, 78, 82, 85, 76], stoss: [71, 71, 61, 72, 68, 73, 80, 84, 85, 83] }
];
const BUTTONS = [];
ROWS.forEach(row => row.zug.forEach((z, i) => {
  const s = row.stoss[i];
  BUTTONS.push({ r: row.r, b: i + 1, zug: z, stoss: s, gleich: z === s, y: i + (row.r === 2 ? 0 : 0.5), x: row.r - 1 });
}));
const BTN = {};
BUTTONS.forEach(k => { BTN[k.r + '.' + k.b] = k; });
const AVAIL = new Set();
BUTTONS.forEach(k => { AVAIL.add(k.zug); AVAIL.add(k.stoss); });

/* Griffschrift-Platz: Stufe ab c′ = 0 und Buchstabe */
const GS_LET = { '-4': 'f', '-3': 'g', '-2': 'a', '-1': 'h', 0: 'c', 1: 'd', 2: 'e', 3: 'f', 4: 'g', 5: 'a', 6: 'h', 7: 'c', 8: 'd', 9: 'e', 10: 'f', 11: 'g', 12: 'a', 13: 'h', 14: 'c', 15: 'd', 16: 'e' };
const gsStufe = (r, k) => r === 2 ? -4 + 2 * (k - 1) : -3 + 2 * (k - 1);
const gsLetter = (r, k) => GS_LET[gsStufe(r, k)];
function buttonFromStufe(stufe, kreuz) {
  if (((stufe % 2) + 2) % 2 === 0) { const k = (stufe + 4) / 2 + 1; return k >= 1 && k <= 11 ? { r: 2, k } : null; }
  const k = (stufe + 3) / 2 + 1; return k >= 1 && k <= 10 ? { r: kreuz ? 3 : 1, k } : null;
}

/* ---------- Bässe: Kopf → Knie H Ges Des As Es B F C G, Griffschrift-Zahl vom Knie her ---------- */
const BASS_ROOTS = [11, 6, 1, 8, 3, 10, 5, 0, 7];
const NAMES_DUR = ['C', 'Des', 'D', 'Es', 'E', 'F', 'Ges', 'G', 'As', 'A', 'B', 'H'];
const bassNum = pc => 9 - BASS_ROOTS.indexOf(pc);
const hasBass = pc => BASS_ROOTS.includes(((pc % 12) + 12) % 12);
function bassPitches(b) {
  if (b.kind === 'G') { let p = 36 + b.root; if (p > 46) p -= 12; return [p]; }
  let r = 48 + b.chord; if (r > 54) r -= 12;
  return [r, r + 4, r + 7];
}

/* ---------- Griffwahl (Viterbi) ---------- */
function candidates(pitches) {
  const opts = pitches.map(p => {
    const list = [];
    BUTTONS.forEach(k => {
      if (k.zug === p && k.stoss === p) list.push({ k, dirs: ['z', 's'] });
      else if (k.zug === p) list.push({ k, dirs: ['z'] });
      else if (k.stoss === p) list.push({ k, dirs: ['s'] });
    });
    return list;
  });
  if (opts.some(o => !o.length)) return [];
  let combos = [{ btns: [], dirs: ['z', 's'] }];
  for (const list of opts) {
    const next = [];
    for (const c of combos) for (const o of list) {
      if (c.btns.includes(o.k)) continue;
      const dirs = c.dirs.filter(d => o.dirs.includes(d));
      if (!dirs.length) continue;
      next.push({ btns: c.btns.concat([o.k]), dirs });
      if (next.length > 300) break;
    }
    combos = next;
  }
  const states = [];
  combos.forEach(c => c.dirs.forEach(d => {
    const key = c.btns.map(k => k.r + '.' + k.b).join('+') + ':' + d;
    if (states.some(s => s.key === key)) return;
    const ys = c.btns.map(k => k.y), xs = c.btns.map(k => k.x);
    states.push({
      btns: c.btns, d, key,
      cy: ys.reduce((a, b) => a + b, 0) / ys.length,
      cx: xs.reduce((a, b) => a + b, 0) / xs.length,
      own: c.btns.reduce((a, k) => a + (k.r === 3 ? 1.5 : 0) + (k.gleich ? 0.1 : 0), 0) +
        (c.btns.length > 1 ? 0.3 * (Math.max(...ys) - Math.min(...ys)) + 0.5 * (new Set(xs).size - 1) : 0)
    });
  }));
  return states;
}
function transCost(a, b, gap) {
  let c = 0;
  if (a.d !== b.d) c += gap ? 0.3 : 1.8;
  if (a.key.split(':')[0] === b.key.split(':')[0] && a.d === b.d) return c;
  return c + 0.4 * Math.abs(a.cy - b.cy) + 0.7 * Math.abs(a.cx - b.cx);
}
function solve(notes, overrides) {
  overrides = overrides || {};
  const events = notes.map((n, i) => {
    let states = candidates(n.pitches);
    const ov = overrides[i];
    if (ov) { const f = states.filter(s => s.key === ov); if (f.length) states = f; }
    return { i, t: n.t, dur: n.dur, pitches: n.pitches, states };
  });
  const play = events.filter(e => e.states.length);
  const fit = { 1: 0, 2: 0, 3: 0 };
  notes.forEach(n => n.pitches.forEach(p => [1, 2, 3].forEach(r => {
    if (BUTTONS.some(k => k.r === r && (k.zug === p || k.stoss === p))) fit[r]++;
  })));
  const tot = Math.max(1, notes.reduce((a, n) => a + n.pitches.length, 0));
  play.forEach(ev => ev.states.forEach(s => { s.own2 = s.own + s.btns.reduce((a, k) => a + 0.6 * (1 - fit[k.r] / tot), 0); }));
  let prevCost = null, prevEv = null;
  const back = [];
  play.forEach(ev => {
    const costs = [], bp = [];
    const gap = prevEv ? ev.t > prevEv.t + prevEv.dur + 0.01 : false;
    ev.states.forEach((s, si) => {
      if (!prevCost) { costs[si] = s.own2; bp[si] = -1; return; }
      let best = Infinity, arg = 0;
      prevEv.states.forEach((p, pi) => { const v = prevCost[pi] + transCost(p, s, gap); if (v < best) { best = v; arg = pi; } });
      costs[si] = best + s.own2; bp[si] = arg;
    });
    back.push(bp); prevCost = costs; prevEv = ev;
  });
  if (play.length) {
    let si = prevCost.indexOf(Math.min(...prevCost));
    for (let j = play.length - 1; j >= 0; j--) { play[j].grip = play[j].states[si]; si = back[j][si]; }
  }
  events.forEach(e => { e.alts = e.states; delete e.states; });
  return events;
}

/* ---------- Tonart ---------- */
const KK_MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function corr(a, b) {
  const ma = a.reduce((x, y) => x + y, 0) / 12, mb = b.reduce((x, y) => x + y, 0) / 12;
  let n = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? n / Math.sqrt(da * db) : 0;
}
function detectKey(hist) {
  let maj = { tonic: 0, mode: 'dur', r: -2 }, min = { tonic: 9, mode: 'moll', r: -2 };
  for (let t = 0; t < 12; t++) {
    const h = Array.from({ length: 12 }, (_, i) => hist[(i + t) % 12]);
    const rM = corr(h, KK_MAJ), rm = corr(h, KK_MIN);
    if (rM > maj.r) maj = { tonic: t, mode: 'dur', r: rM };
    if (rm > min.r) min = { tonic: t, mode: 'moll', r: rm };
  }
  /* Volksmusik steht meist in Dur: Moll nur, wenn es deutlich besser passt */
  return min.r > maj.r + 0.04 ? min : maj;
}
const NAMES_MOLL = ['c', 'cis', 'd', 'es', 'e', 'f', 'fis', 'g', 'gis', 'a', 'b', 'h'];
const keyName = (tonic, mode) => mode === 'dur' ? NAMES_DUR[tonic] + '-Dur' : NAMES_MOLL[tonic] + '-Moll';
const sgn = x => ((x % 12) + 18) % 12 - 6;

/* ---------- Örgeli-Arrangement ----------
   src: { kind:'klingend'|'oergeli', num, den, bpm, melody:[{t,d,p}], hist?:[[12]] je Takt, chords?:[{t,root,minor}] }
   opts: { key:'auto'|'B'|'Es'|'F'|'orig', voice2:bool, bass:bool, grid:0.5|0.25, octave:int } */
function barLenOf(src) { return src.num * 4 / src.den; }
function arrange(src, opts, overrides) {
  opts = Object.assign({ key: 'auto', voice2: true, bass: true, grid: 0.25, octave: 0 }, opts || {});
  const warn = [];
  const barLen = barLenOf(src);
  const g = opts.grid;
  const q = x => Math.round(x / g) * g;
  /* Raster, einstimmig, keine Überlappung */
  let mel = (src.melody || []).map(n => ({ t: q(n.t), e: q(n.t + n.d), p: n.p + (src.kind === 'oergeli' ? -2 : 0) }))
    .filter(n => n.p > 20).sort((a, b) => a.t - b.t || b.p - a.p);
  const m2 = [];
  mel.forEach(n => {
    if (n.e <= n.t) n.e = n.t + g;
    const last = m2[m2.length - 1];
    if (last && last.t === n.t) return;
    if (last && last.e > n.t) last.e = n.t;
    m2.push(n);
  });
  mel = m2.filter(n => n.e > n.t);
  if (!mel.length) return { events: [], bass: [], barLen, total: barLen, warn: ['Keine Melodie gefunden.'], key: null };
  /* Tonart erkennen und auf das B-Örgeli legen */
  const hist = new Array(12).fill(0);
  mel.forEach(n => { hist[((n.p % 12) + 12) % 12] += n.e - n.t; });
  (src.hist || []).forEach(h => h && h.forEach((v, i) => { hist[(i + (src.kind === 'oergeli' ? 10 : 0)) % 12] += 0.3 * v; }));
  /* Akkordsymbole und Schlusston zählen beim Erkennen der Tonart mit */
  const ko = src.kind === 'oergeli' ? 10 : 0;
  (src.chords || []).forEach(c => { const r = (c.root + ko) % 12; hist[r] += 1.5; hist[(r + (c.minor ? 3 : 4)) % 12] += 0.8; hist[(r + 7) % 12] += 0.8; });
  hist[((mel[mel.length - 1].p % 12) + 12) % 12] += 2;
  const k0 = src.keyHint && src.keyHint.tonic != null ? { tonic: src.keyHint.tonic, mode: src.keyHint.mode === 'moll' ? 'moll' : 'dur' } : detectKey(hist);
  const TGT = { dur: { B: 10, Es: 3, F: 5 }, moll: { B: 7, Es: 0, F: 2 } };
  let shift = 0;
  if (opts.key === 'auto') {
    let best = null;
    ['B', 'Es', 'F'].forEach((nm, i) => { const s = sgn(TGT[k0.mode][nm] - k0.tonic); const sc = Math.abs(s) + i * 0.1; if (!best || sc < best.sc) best = { s, sc }; });
    shift = best.s;
  } else if (opts.key !== 'orig') shift = sgn(TGT[k0.mode][opts.key] - k0.tonic);
  const tonic = (k0.tonic + shift + 12) % 12, mode = k0.mode;
  const K = mode === 'dur' ? tonic : (tonic + 3) % 12; /* Dur-Grundton für Bass und Begleitstimme */
  /* Oktave: Melodie in die gut spielbare Lage */
  const ps = mel.map(n => n.p + shift).sort((a, b) => a - b);
  const med = ps[Math.floor(ps.length / 2)];
  const outOf = o => ps.filter(p => p + 12 * o < 55 || p + 12 * o > 91).length;
  let best = null;
  for (let o = -3; o <= 3; o++) { const sc = outOf(o) * 10 + Math.abs(med + 12 * o - 71); if (!best || sc < best.sc) best = { o, sc }; }
  const scale = [0, 2, 4, 5, 7, 9, 11].map(x => (x + K) % 12);
  mel.forEach(n => { n.pc = (((n.p + shift) % 12) + 12) % 12; });
  const total = Math.max(1, Math.ceil(mel[mel.length - 1].e / barLen - 1e-6)) * barLen;
  const nBars = Math.round(total / barLen);

  /* Begleitung: Akkord je Takt (im 4/4 auch je halber Takt) aus I, IV, V (II) */
  const ch = [K, (K + 5) % 12, (K + 7) % 12, (K + 2) % 12];
  const beatW = t => { const pos = ((t % barLen) + barLen) % barLen; return pos < 1e-6 ? 1.5 : (Math.abs(pos - Math.round(pos)) < 1e-6 ? 1.15 : 0.8); };
  const tone = (pc, root, i) => { const r = (pc - root + 12) % 12; if (r === 0) return 1.25; if (r === 4 || r === 7) return 1; if (r === 10 && i === 2) return 0.4; return -0.7; };
  const explicit = (src.chords || []).map(c => ({ t: c.t, root: (c.root + shift + (src.kind === 'oergeli' ? -2 : 0) + 24) % 12, minor: !!c.minor })).sort((a, b) => a.t - b.t);
  function segScore(a, b, ci) {
    const root = ch[ci];
    let s = 0;
    mel.forEach(n => { const ov = Math.min(b, n.e) - Math.max(a, n.t); if (ov > 0) s += ov * beatW(Math.max(a, n.t)) * tone(n.pc, root, ci); });
    const bi = Math.floor(a / barLen + 1e-9);
    const h = src.hist && src.hist[bi];
    if (h) { const tot = h.reduce((x, y) => x + y, 0) || 1; [0, 4, 7].forEach(iv => { s += 1.6 * h[((root + iv - shift - (src.kind === 'oergeli' ? -2 : 0)) % 12 + 24) % 12] / tot; }); }
    return s - (ci === 3 ? 1.2 : 0) + (ci === 0 ? 0.15 : 0);
  }
  const segs = [];
  for (let b = 0; b < nBars; b++) {
    const a = b * barLen, e = a + barLen;
    if (barLen === 4) {
      const one = Math.max(...ch.map((_, i) => segScore(a, e, i)));
      const two = Math.max(...ch.map((_, i) => segScore(a, a + 2, i))) + Math.max(...ch.map((_, i) => segScore(a + 2, e, i)));
      if (two > one + 0.9) { segs.push({ a, e: a + 2 }); segs.push({ a: a + 2, e }); continue; }
    }
    segs.push({ a, e });
  }
  const S = segs.map(sg => ch.map((_, i) => segScore(sg.a, sg.e, i)));
  if (S.length) { S[0][0] += 0.5; S[S.length - 1][0] += 1.6; if (S.length > 1) S[S.length - 2][2] += 0.4; }
  let cost = S[0].slice(), bk = [];
  for (let j = 1; j < S.length; j++) {
    const nc = [], nb = [];
    for (let i = 0; i < ch.length; i++) {
      let bestv = -Infinity, arg = 0;
      for (let p = 0; p < ch.length; p++) { const v = cost[p] - (p === i ? 0 : 0.25); if (v > bestv) { bestv = v; arg = p; } }
      nc[i] = bestv + S[j][i]; nb[i] = arg;
    }
    cost = nc; bk.push(nb);
  }
  let ci = cost.indexOf(Math.max(...cost));
  for (let j = S.length - 1; j >= 0; j--) { segs[j].root = ch[ci]; segs[j].chord = ch[ci]; if (j > 0) ci = bk[j - 1][ci]; }
  if (explicit.length) segs.forEach(sg => {
    const inSeg = explicit.filter(c => c.t < sg.e - 1e-6 && c.t >= sg.a - 1e-6);
    const before = explicit.filter(c => c.t < sg.a + 1e-6);
    const c = inSeg[0] || before[before.length - 1];
    if (!c) return;
    let root = c.root, chord = c.minor ? (c.root + 3) % 12 : c.root;
    if (!hasBass(root)) root = chord;
    if (hasBass(root) && hasBass(chord)) { sg.root = root; sg.chord = chord; }
  });
  const chordAt = t => { const sg = segs.find(s => t >= s.a - 1e-6 && t < s.e - 1e-6); return sg ? sg.chord : K; };
  const deg = pc => scale.indexOf(((pc % 12) + 12) % 12);

  /* Eine Lage durchrechnen: Töne anpassen, Begleitstimme, Griffe */
  function build(o, v2) {
    const oct = 12 * o;
    let moved = 0;
    const notes = mel.map(n => {
      let q = n.p + shift + oct;
      if (!AVAIL.has(q)) {
        const tries = [q - 12, q + 12].filter(x => x >= 55 && x <= 91 && AVAIL.has(x));
        if (tries.length) q = tries[0];
        else {
          const near = [-1, 1, -2, 2].map(d => q + d).filter(x => AVAIL.has(x)).sort((a, b) => (scale.includes(b % 12) ? 1 : 0) - (scale.includes(a % 12) ? 1 : 0));
          if (near.length) q = near[0];
        }
        moved++;
      }
      const pitches = [q];
      if (v2 && n.e - n.t >= 0.5 - 1e-6 && deg(q) >= 0) {
        const chd = chordAt(n.t), ctones = [0, 4, 7].map(x => (chd + x) % 12);
        const below = steps => { let p = q, d = deg(q); for (let s = 0; s < steps; s++) { d = (d + 6) % 7; const want = scale[d]; p -= 1; while (((p % 12) + 12) % 12 !== want) p--; } return p; };
        const third = below(2), sixth = below(5);
        const opt = [third, sixth].sort((a, b) => (ctones.includes(b % 12) ? 1 : 0) - (ctones.includes(a % 12) ? 1 : 0));
        for (const lo of opt) if (lo >= 55 && AVAIL.has(lo) && candidates([q, lo]).length) { pitches.push(lo); break; }
      }
      return { t: n.t, dur: n.e - n.t, pitches };
    });
    const evs = solve(notes, overrides);
    const events = evs.map(e => {
      const gr = e.grip;
      if (!gr) return { t: e.t, d: e.dur, pitches: e.pitches, dir: 'Z', btns: [], unplayable: true, alts: [] };
      const btns = gr.btns.map(k => ({ r: k.r, k: k.b, p: gr.d === 'z' ? k.zug : k.stoss })).sort((a, b) => gsStufe(b.r, b.k) - gsStufe(a.r, a.k));
      return { t: e.t, d: e.dur, pitches: btns.map(b => b.p), dir: gr.d === 'z' ? 'Z' : 'S', btns, key: gr.key, alts: e.alts.map(s => s.key) };
    });
    let changes = 0;
    for (let i = 1; i < events.length; i++) if (events[i].dir !== events[i - 1].dir && events[i].t <= events[i - 1].t + events[i - 1].d + 0.01) changes++;
    const unpl = events.filter(e => e.unplayable).length;
    const ms = notes.map(n => n.pitches[0]).sort((a, b) => a - b);
    const score = changes + unpl * 6 + moved * 3 + 0.12 * Math.abs(ms[Math.floor(ms.length / 2)] - 71);
    return { events, moved, unpl, score };
  }
  const tries = opts.octave ? [best.o + opts.octave] : [best.o - 1, best.o, best.o + 1].filter(o => outOf(o) <= outOf(best.o));
  /* Die Lage wird immer mit Begleitstimme gewählt, damit die Melodie ein- und zweistimmig gleich hoch liegt */
  let res = null, resO = 0;
  tries.forEach(o => { const r = build(o, true); if (!res || r.score < res.score - 1e-9) { res = r; resO = o; } });
  if (!opts.voice2) res = build(resO, false);
  const events = res.events;
  if (res.moved) warn.push(res.moved + (res.moved === 1 ? ' Ton passte' : ' Töne passten') + ' nicht aufs Örgeli und wurde' + (res.moved === 1 ? '' : 'n') + ' angepasst.');
  if (res.unpl) warn.push(res.unpl + ' Stellen ohne Griff.');
  fingering(events, barLen);
  const bass = opts.bass ? buildBass(segs, barLen, src.den) : [];
  return { events, bass, barLen, total, nBars, num: src.num, den: src.den, warn,
    key: { tonic, mode, shift, name: keyName(tonic, mode), K, src: keyName(k0.tonic, k0.mode) } };
}

/* Fingersatz-Vorschlag: Handlage je zwei Takte, Finger 2 bis 5 entlang der Griffschrift */
function fingering(events, barLen) {
  const lo = {}, hi = {};
  events.forEach(e => { if (!e.btns.length) return; const g = Math.floor(e.t / (2 * barLen) + 1e-9); const st = e.btns.map(b => gsStufe(b.r, b.k));
    lo[g] = Math.min(lo[g] ?? 99, ...st); hi[g] = Math.max(hi[g] ?? -99, ...st); });
  events.forEach(e => {
    const g = Math.floor(e.t / (2 * barLen) + 1e-9);
    const c = (lo[g] + hi[g]) / 2;
    let f = e.btns.map(b => Math.max(2, Math.min(5, Math.round(3.5 + (gsStufe(b.r, b.k) - c) / 2))));
    for (let i = 1; i < f.length; i++) if (f[i] >= f[i - 1]) { if (f[i - 1] > 2) f[i] = f[i - 1] - 1; else { f[i - 1] = Math.min(5, f[i] + 1); } }
    e.btns.forEach((b, i) => { b.f = f[i]; });
  });
}

/* Bass-Muster je Taktart: G = Grundbass (grosse Zahl), A = Akkord (kleine Zahl) */
function buildBass(segs, barLen, den) {
  const out = [];
  const fifth = r => hasBass((r + 7) % 12) ? (r + 7) % 12 : r;
  segs.forEach(sg => {
    const len = sg.e - sg.a;
    let pat;
    if (den === 8 && Math.abs(len - 3) < 1e-6) pat = [[0, 'G', 1], [1, 'A', 0.5], [1.5, 'G5', 1], [2.5, 'A', 0.5]];
    else if (den === 8) pat = [[0, 'G', 0.5], [0.5, 'A', 0.5], [1, 'A', 0.5]].filter(p => p[0] < len - 1e-6);
    else if (Math.abs(len - 4) < 1e-6) pat = [[0, 'G', 1], [1, 'A', 1], [2, 'G5', 1], [3, 'A', 1]];
    else { pat = [[0, 'G', 1]]; for (let x = 1; x < len - 1e-6; x++) pat.push([x, 'A', 1]); }
    pat.forEach(([o, kind, d]) => {
      const root = kind === 'G5' ? fifth(sg.root) : sg.root;
      if (kind === 'A') out.push({ t: sg.a + o, d, kind: 'A', root: sg.root, chord: sg.chord, num: bassNum(sg.chord) });
      else out.push({ t: sg.a + o, d, kind: 'G', root, chord: sg.chord, num: bassNum(root) });
    });
  });
  return out;
}

/* Stück direkt in Griffschrift (Knöpfe sind schon bestimmt, z. B. vom Foto einer Griffschrift) */
function arrangeGriff(src, voices) {
  const barLen = barLenOf(src);
  const events = src.grips.map(gr => {
    const btns = gr.btns.map(b => ({ r: b.r, k: b.k, p: BTN[b.r + '.' + b.k] ? (gr.dir === 'S' ? BTN[b.r + '.' + b.k].stoss : BTN[b.r + '.' + b.k].zug) : 60 }))
      .sort((a, b) => gsStufe(b.r, b.k) - gsStufe(a.r, a.k));
    return { t: gr.t, d: gr.d, pitches: btns.map(b => b.p), dir: gr.dir, btns, alts: [] };
  }).filter(e => e.btns.length);
  if (voices === 'mel' || voices === 'zwei') griffVoices(events, voices, src.bassNums || []);
  fingering(events, barLen);
  const last = events.length ? events[events.length - 1] : { t: 0, d: barLen };
  const total = Math.max(1, Math.ceil((last.t + last.d) / barLen - 1e-6)) * barLen;
  const bass = (src.bassNums || []).map(b => {
    const pc = BASS_ROOTS[9 - b.num];
    return pc == null ? null : { t: b.t, d: b.d || 1, kind: b.kind === 'A' ? 'A' : 'G', root: pc, chord: pc, num: b.num };
  }).filter(Boolean);
  return { events, bass, barLen, total, nBars: Math.round(total / barLen), num: src.num, den: src.den, warn: [], key: { name: 'Griffschrift', tonic: 10, mode: 'dur', K: 10 } };
}

/* Stimmen in Griffschrift-Stücken: 'mel' nur die Melodie (oberster Ton), 'zwei' Terz oder Sexte darunter dazu.
   Die Melodie bleibt auf ihrem Knopf und im gleichen Balg; die zweite Stimme kommt nur dazu, wenn sie im gleichen Balg greifbar ist. */
function griffVoices(events, mode, bassNums) {
  const sortB = e => { e.btns.sort((a, b) => gsStufe(b.r, b.k) - gsStufe(a.r, a.k)); e.pitches = e.btns.map(b => b.p); };
  if (mode === 'mel') {
    events.forEach(e => {
      if (e.btns.length < 2) return;
      const top = e.btns.slice().sort((a, b) => b.p - a.p || gsStufe(b.r, b.k) - gsStufe(a.r, a.k))[0];
      e.btns = [top]; sortB(e);
    });
    return;
  }
  const hist = new Array(12).fill(0);
  events.forEach(e => e.btns.forEach(b => { hist[((b.p % 12) + 12) % 12] += e.d; }));
  const k0 = detectKey(hist);
  const K = k0.mode === 'dur' ? k0.tonic : (k0.tonic + 3) % 12;
  const scale = [0, 2, 4, 5, 7, 9, 11].map(x => (x + K) % 12);
  const deg = pc => scale.indexOf(((pc % 12) + 12) % 12);
  const gb = bassNums.filter(b => b.kind !== 'A').slice().sort((a, b) => a.t - b.t);
  const rootAt = t => { let r = K; for (const b of gb) { if (b.t > t + 1e-6) break; const pc = BASS_ROOTS[9 - b.num]; if (pc != null) r = pc; } return r; };
  events.forEach(e => {
    if (e.btns.length !== 1 || e.d < 0.5 - 1e-6) return;
    const m = e.btns[0], q = m.p;
    if (deg(q) < 0) return;
    const below = steps => { let p = q, d = deg(q); for (let s = 0; s < steps; s++) { d = (d + 6) % 7; const want = scale[d]; p -= 1; while (((p % 12) + 12) % 12 !== want) p--; } return p; };
    const chd = rootAt(e.t), ct = [0, 4, 7].map(x => (chd + x) % 12);
    const opt = [below(2), below(5)].sort((a, b) => (ct.includes(((b % 12) + 12) % 12) ? 1 : 0) - (ct.includes(((a % 12) + 12) % 12) ? 1 : 0));
    const dir = e.dir === 'S' ? 's' : 'z';
    for (const lo of opt) {
      if (lo < 50 || !AVAIL.has(lo)) continue;
      const st = candidates([q, lo]).filter(c => c.d === dir && c.btns.some(k => k.r === m.r && k.b === m.k)).sort((a, b) => a.own - b.own)[0];
      if (!st) continue;
      const o = st.btns.find(k => !(k.r === m.r && k.b === m.k));
      e.btns.push({ r: o.r, k: o.b, p: dir === 's' ? o.stoss : o.zug }); sortB(e);
      break;
    }
  });
}

/* ---------- Notenschrift (Örgeli-Noten: wie C-Örgeli = klingend + 2) ---------- */
const NAT = [0, 2, 4, 5, 7, 9, 11];
const SIG_OF = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 1: -5, 8: -4, 3: -3, 10: -2, 5: -1 };
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; /* F C G D A E H als Buchstaben-Index */
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];
function keySig(majorPc) { let s = SIG_OF[((majorPc % 12) + 12) % 12]; if (s === 6) s = -6; return s; }
function keyAlt(sig) { const a = [0, 0, 0, 0, 0, 0, 0]; if (sig > 0) SHARP_ORDER.slice(0, sig).forEach(i => { a[i] = 1; }); if (sig < 0) FLAT_ORDER.slice(0, -sig).forEach(i => { a[i] = -1; }); return a; }
/* Buchstabe und Vorzeichen für eine Tonhöhe; barAcc merkt Vorzeichen im Takt */
function spell(midi, sig, barAcc) {
  const pc = ((midi % 12) + 12) % 12, ka = keyAlt(sig);
  let opts = [];
  for (let L = 0; L < 7; L++) for (const a of [-1, 0, 1]) if ((NAT[L] + a + 12) % 12 === pc) opts.push({ L, a });
  opts.sort((x, y) => {
    const fx = x.a === ka[x.L] ? 0 : 1, fy = y.a === ka[y.L] ? 0 : 1;
    if (fx !== fy) return fx - fy;
    const px = x.a === 0 ? 0 : (sig >= 0 ? (x.a > 0 ? 1 : 2) : (x.a < 0 ? 1 : 2)), py = y.a === 0 ? 0 : (sig >= 0 ? (y.a > 0 ? 1 : 2) : (y.a < 0 ? 1 : 2));
    return px - py;
  });
  const { L, a } = opts[0];
  const oct = Math.round((midi - a - NAT[L]) / 12) - 1;
  const step = (oct - 4) * 7 + L;
  const cur = barAcc && barAcc[step] !== undefined ? barAcc[step] : ka[L];
  let acc = null;
  if (a !== cur) { acc = a; if (barAcc) barAcc[step] = a; }
  return { step, acc };
}
const REP = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25];
function splitDur(pos, d, barLen) {
  const out = [];
  let rem = d, p = pos;
  while (rem > 0.124) {
    const room = barLen - (((p % barLen) + barLen) % barLen);
    const lim = Math.min(rem, room);
    const v = REP.find(x => x <= lim + 1e-6) || 0.25;
    out.push({ t: p, d: v });
    p += v; rem -= v;
  }
  return out;
}
/* Takte mit Notenteilen, Pausen und Haltebögen */
function scoreBars(arr, written) {
  const { events, barLen, nBars } = arr;
  const transp = written ? 2 : 0;
  const sigPc = (arr.key && arr.key.K != null ? arr.key.K : 10) + transp;
  const sig = keySig(sigPc);
  const bars = Array.from({ length: nBars }, (_, b) => ({ b, t: b * barLen, segs: [], acc: {} }));
  let cur = 0;
  const addRest = (a, e) => { splitDur(a, e - a, barLen).forEach(s => { const b = bars[Math.floor(s.t / barLen + 1e-9)]; if (b) b.segs.push({ ev: -1, t: s.t, d: s.d }); }); };
  events.forEach((ev, i) => {
    if (ev.t > cur + 0.124) addRest(cur, ev.t);
    const parts = splitDur(ev.t, ev.d, barLen);
    parts.forEach((s, j) => {
      const b = bars[Math.floor(s.t / barLen + 1e-9)];
      if (!b) return;
      const notes = ev.pitches.map(p => spell(p + transp, sig, b.acc));
      b.segs.push({ ev: i, t: s.t, d: s.d, notes, tie: j < parts.length - 1, first: j === 0 });
    });
    cur = Math.max(cur, ev.t + ev.d);
  });
  if (cur < nBars * barLen - 0.124) addRest(cur, nBars * barLen);
  bars.forEach(b => b.segs.sort((x, y) => x.t - y.t));
  return { bars, sig };
}

/* ---------- Importe (ohne DOM) ---------- */
/* MIDI-Datei lesen */
function parseMidi(buf) {
  const dv = new DataView(buf);
  let p = 0;
  const str = n => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(dv.getUint8(p + i)); p += n; return s; };
  const u32 = () => { const v = dv.getUint32(p); p += 4; return v; };
  const u16 = () => { const v = dv.getUint16(p); p += 2; return v; };
  if (str(4) !== 'MThd') throw new Error('midi');
  const hl = u32(); u16(); const ntr = u16(); const div = u16(); p += hl - 6;
  if (div & 0x8000) throw new Error('smpte');
  const tracks = [], tempos = [], sigs = [];
  for (let ti = 0; ti < ntr && p < buf.byteLength - 8; ti++) {
    if (str(4) !== 'MTrk') break;
    const len = u32(), end = p + len;
    let t = 0, run = 0, name = '';
    const on = {}, notes = [];
    const vlq = () => { let v = 0, b; do { b = dv.getUint8(p++); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
    while (p < end) {
      t += vlq();
      let st = dv.getUint8(p);
      if (st < 0x80) st = run; else { p++; if (st < 0xf0) run = st; }
      if (st === 0xff) {
        const type = dv.getUint8(p++), l = vlq(), at = p;
        if (type === 0x51 && l === 3) tempos.push({ t, us: (dv.getUint8(at) << 16) | (dv.getUint8(at + 1) << 8) | dv.getUint8(at + 2) });
        if (type === 0x58 && l >= 2) sigs.push({ t, num: dv.getUint8(at), den: 1 << dv.getUint8(at + 1) });
        if (type === 0x03) { const s0 = p; p = at; name = str(l); p = s0; }
        p = at + l;
      } else if (st === 0xf0 || st === 0xf7) { const l = vlq(); p += l; }
      else {
        const hi = st & 0xf0, chn = st & 0x0f;
        if (hi === 0xc0 || hi === 0xd0) { p += 1; continue; }
        const a = dv.getUint8(p++), b = dv.getUint8(p++);
        const k = chn * 128 + a;
        if (hi === 0x90 && b > 0) { (on[k] = on[k] || []).push({ t, v: b }); }
        else if (hi === 0x80 || (hi === 0x90 && b === 0)) {
          const s = on[k] && on[k].shift();
          if (s && t > s.t) notes.push({ t: s.t / div, d: (t - s.t) / div, p: a, v: s.v, ch: chn });
        }
      }
    }
    p = end;
    if (notes.length) tracks.push({ name: name.trim() || ('Spur ' + (tracks.length + 1)), notes: notes.sort((x, y) => x.t - y.t), drums: notes.every(n => n.ch === 9) });
  }
  const tempo = tempos.length ? Math.round(60e6 / tempos[0].us) : 100;
  const sig = sigs.length ? sigs[0] : { num: 4, den: 4 };
  return { tracks, bpm: tempo, num: sig.num, den: sig.den };
}
/* Melodie: oberste Stimme; Akkord-Info aus allen Spuren je Takt */
function skyline(notes) {
  const s = notes.slice().sort((a, b) => a.t - b.t || b.p - a.p);
  const out = [];
  s.forEach(n => {
    const last = out[out.length - 1];
    if (last && Math.abs(last.t - n.t) < 0.06) return;
    if (last && last.t + last.d > n.t) last.d = Math.max(0.1, n.t - last.t);
    out.push({ t: n.t, d: n.d, p: n.p });
  });
  return out;
}
function histPerBar(notes, barLen, nBars) {
  const H = Array.from({ length: nBars }, () => new Array(12).fill(0));
  notes.forEach(n => { const b = Math.floor(n.t / barLen + 1e-9); if (H[b]) H[b][((n.p % 12) + 12) % 12] += Math.min(n.d, barLen) * (n.v ? n.v / 100 : 1); });
  return H;
}
function midiToSrc(mid, trackIdx) {
  const tr = mid.tracks.filter(t => !t.drums);
  const pick = trackIdx != null ? mid.tracks[trackIdx] : bestMelodyTrack(mid);
  const melody = skyline(pick.notes);
  const barLen = mid.num * 4 / mid.den;
  const all = [].concat(...tr.map(t => t.notes));
  const end = Math.max(...all.map(n => n.t + n.d));
  return { kind: 'klingend', num: mid.num, den: mid.den, bpm: mid.bpm, melody, hist: histPerBar(all.filter(n => !pick.notes.includes(n)), barLen, Math.ceil(end / barLen)) };
}
function bestMelodyTrack(mid) {
  let best = null;
  mid.tracks.forEach((t, i) => {
    if (t.drums) return;
    const avg = t.notes.reduce((a, n) => a + n.p, 0) / t.notes.length;
    const sc = Math.log(1 + t.notes.length) * (avg > 55 ? 1 : 0.4) + avg / 30 + (/melod|lead|voice|gesang|sopran|vocal|örgeli|oergeli|akkordeon|accordion/i.test(t.name) ? 3 : 0);
    if (!best || sc > best.sc) best = { t, sc, i };
  });
  return best ? best.t : mid.tracks[0];
}

/* Melodie aus einer Audio-Erkennung: Noten in Sekunden → Viertelschläge */
function audioMelody(notes) {
  /* Obertöne einer lauteren gleichzeitigen Note entfernen */
  const ns = notes.filter(n => n.d >= 0.08 && n.p >= 40 && n.p <= 100);
  const keep = ns.filter(n => !ns.some(m => m !== n && m.a >= n.a * 1.1 && [12, 19, 24, 28, 31, 36].includes(n.p - m.p) &&
    Math.min(m.s + m.d, n.s + n.d) - Math.max(m.s, n.s) > 0.5 * n.d));
  /* Melodielinie per Viterbi über 20-ms-Raster */
  const end = Math.max(0, ...keep.map(n => n.s + n.d));
  const F = Math.ceil(end / 0.02) + 1;
  const act = Array.from({ length: F }, () => []);
  keep.forEach((n, i) => { for (let f = Math.floor(n.s / 0.02); f < Math.min(F, Math.ceil((n.s + n.d) / 0.02)); f++) act[f].push(i); });
  const emit = n => Math.log(0.05 + n.a) + 0.012 * (n.p - 60) - (n.p < 55 ? 1.2 : 0) - (n.p > 88 ? 0.6 : 0) + (n.p >= 55 && n.p <= 81 ? 0.15 : 0);
  let prev = [{ id: -1, sc: 0, from: -1 }];
  const hist = [];
  for (let f = 0; f < F; f++) {
    const cand = [{ id: -1 }].concat(act[f].map(id => ({ id })));
    const row = cand.map(c => {
      const e = c.id < 0 ? Math.log(0.12) : emit(keep[c.id]);
      let bs = -Infinity, arg = 0;
      prev.forEach((p, pi) => {
        let tr = 0;
        if (p.id !== c.id) {
          if (p.id < 0 || c.id < 0) tr = -0.6;
          else tr = -0.4 - 0.04 * Math.abs(keep[p.id].p - keep[c.id].p);
        }
        const v = p.sc + tr;
        if (v > bs) { bs = v; arg = pi; }
      });
      return { id: c.id, sc: bs + e, from: arg };
    });
    hist.push(row); prev = row;
  }
  let k = prev.reduce((bi, r, i, a) => r.sc > a[bi].sc ? i : bi, 0);
  const path = new Array(F);
  for (let f = F - 1; f >= 0; f--) { path[f] = hist[f][k].id; k = hist[f][k].from; }
  const out = [];
  let f = 0;
  while (f < F) {
    const id = path[f];
    let g = f; while (g < F && path[g] === id) g++;
    if (id >= 0) {
      const n = keep[id];
      const s = Math.max(n.s, f * 0.02), e = Math.min(n.s + n.d, g * 0.02);
      if (e - s >= 0.07) out.push({ s, d: e - s, p: n.p, a: n.a, id });
    }
    f = g;
  }
  /* Aufräumen: gleiche Töne mit kleiner Lücke zusammenlegen, Oktavfehler und kurze Ausreisser korrigieren */
  const res = [];
  out.forEach(n => {
    const last = res[res.length - 1];
    /* derselbe Ton ohne neuen Anschlag (z. B. Vibrato beim Singen) bleibt ein Ton */
    const g = keep[n.id] ? keep[n.id].g : null;
    const cont = last && last.p === n.p && n.s - (last.s + last.d) < 0.04 && g != null && g > 0.5;
    if (last && (last.id === n.id || cont)) { last.d = n.s + n.d - last.s; return; }
    res.push(Object.assign({}, n));
  });
  for (let i = 1; i < res.length - 1; i++) {
    const a = res[i - 1], b = res[i], c = res[i + 1];
    if (Math.abs(a.p - c.p) <= 4) {
      const dd = b.p - a.p;
      if (Math.abs(Math.abs(dd) - 12) <= 1) b.p -= Math.sign(dd) * 12;
      else if (b.d < 0.1 && a.p === c.p) b.drop = true;
    }
  }
  return { melody: res.filter(n => !n.drop), all: keep };
}
/* Tempo, Schlag-Phase und Taktart schätzen */
function audioTempo(all) {
  const R = 0.01, end = Math.max(1, ...all.map(n => n.s + n.d));
  const env = new Float32Array(Math.ceil(end / R) + 2), low = new Float32Array(env.length);
  all.forEach(n => { const i = Math.round(n.s / R); env[i] += n.a; if (n.p < 55) low[i] += n.a; });
  const sm = a => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) for (let j = -2; j <= 2; j++) if (a[i + j]) o[i] += a[i + j] * (1 - Math.abs(j) / 3); return o; };
  const E = sm(env), L = sm(low);
  let best = null;
  for (let bpm = 56; bpm <= 180; bpm += 1) {
    const lag = 60 / bpm / R;
    let s = 0;
    for (let i = 0; i < E.length; i++) { const j = Math.round(i + lag); if (j < E.length) s += E[i] * E[j]; }
    const pref = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 105) / 0.5, 2));
    const sc = s * (0.6 + 0.4 * pref);
    if (!best || sc > best.sc) best = { bpm, sc };
  }
  const bpm = best.bpm, per = 60 / bpm;
  let ph = 0, phs = -1;
  for (let o = 0; o < per; o += R) {
    let s = 0; for (let t = o; t < end; t += per) { const i = Math.round(t / R); s += (E[i] || 0) + (E[i + 1] || 0); }
    if (s > phs) { phs = s; ph = o; }
  }
  /* Taktart: wo liegen die Bass-Akzente */
  const beatsN = Math.floor((end - ph) / per);
  const acc = i => { const x = Math.round((ph + i * per) / R); return (L[x] || 0) * 2 + (E[x] || 0); };
  let meter = { num: 4, off: 0, sc: -1 };
  [3, 4].forEach(m => {
    for (let off = 0; off < m; off++) {
      let on = 0, offv = 0, c1 = 0, c2 = 0;
      for (let i = off; i < beatsN; i++) { if ((i - off) % m === 0) { on += acc(i); c1++; } else { offv += acc(i); c2++; } }
      const sc = (on / Math.max(1, c1)) / (0.01 + offv / Math.max(1, c2)) * (m === 4 ? 1.08 : 1);
      if (sc > meter.sc) meter = { num: m, off, sc };
    }
  });
  return { bpm, phase: ph + meter.off * per, num: meter.num };
}
function audioToSrc(melody, all, opt) {
  const per = 60 / opt.bpm;
  const toB = s => (s - opt.phase) / per;
  let mel = melody.map(n => ({ t: toB(n.s), d: n.d / per, p: n.p }));
  const first = Math.min(...mel.map(n => n.t));
  const barLen = opt.num * 4 / opt.den;
  const shiftB = first < -0.3 ? Math.ceil(-first / barLen) * barLen : 0;
  mel = mel.map(n => ({ t: Math.max(0, n.t + shiftB), d: n.d, p: n.p })).filter(n => n.t + n.d > 0.05);
  const al = all.map(n => ({ t: toB(n.s) + shiftB, d: n.d / per, p: n.p, v: 100 * n.a })).filter(n => n.t >= 0);
  const end = Math.max(...mel.map(n => n.t + n.d));
  return { kind: 'klingend', num: opt.num, den: opt.den, bpm: opt.bpm, melody: mel, hist: histPerBar(al, barLen, Math.ceil(end / barLen) + 1) };
}

/* Text in deutschen Notennamen: "d'4 d' es' f' | f'+d' …" */
const BASEPC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, h: 11, b: 10 };
function parsePitch(str) {
  const m = /^([a-hA-H])((?:is|es|s)*)([',]*)$/.exec(str);
  if (!m) return null;
  const letter = m[1].toLowerCase(), upper = m[1] !== letter;
  let acc = m[2] || '';
  if (letter === 'b' && acc) return null;
  let pc = BASEPC[letter];
  if ((letter === 'a' || letter === 'e') && /^s/.test(acc)) { pc -= 1; acc = acc.slice(1); }
  while (acc.length) {
    if (acc.startsWith('is')) { pc += 1; acc = acc.slice(2); }
    else if (acc.startsWith('es')) { pc -= 1; acc = acc.slice(2); }
    else return null;
  }
  let oct = upper ? 2 : 3;
  for (const ch of m[3]) oct += ch === "'" ? 1 : -1;
  return 12 * (oct + 1) + pc;
}
function textToSrc(text, kind, num, den, bpm) {
  const melody = [], errors = [];
  let t = 0, dur = 1;
  const map = { 1: 4, 2: 2, 4: 1, 8: 0.5, 16: 0.25 };
  (text || '').replace(/\|/g, ' ').split(/\s+/).filter(Boolean).forEach(tok => {
    const rest = /^[rp](\d+)?(\.)?$/.exec(tok);
    if (rest) { if (rest[1]) dur = (map[rest[1]] || 1) * (rest[2] ? 1.5 : 1); t += dur; return; }
    const parts = tok.split('+'); const ps = []; let bad = false;
    parts.forEach(p => {
      const dm = /^(.*?)(\d+)(\.)?$/.exec(p); let body = p;
      if (dm) { if (!map[dm[2]]) { bad = true; return; } dur = map[dm[2]] * (dm[3] ? 1.5 : 1); body = dm[1]; }
      const m = parsePitch(body); if (m == null) bad = true; else ps.push(m);
    });
    if (bad || !ps.length) { errors.push(tok); return; }
    melody.push({ t, d: dur, p: Math.max(...ps) });
    t += dur;
  });
  return { src: { kind, num, den, bpm, melody }, errors };
}

if (typeof module !== 'undefined') module.exports = { ROWS, BUTTONS, BTN, AVAIL, gsStufe, gsLetter, buttonFromStufe, BASS_ROOTS, NAMES_DUR, bassNum, bassPitches,
  candidates, solve, detectKey, keyName, arrange, arrangeGriff, fingering, buildBass, spell, keySig, keyAlt, splitDur, scoreBars,
  parseMidi, skyline, histPerBar, midiToSrc, bestMelodyTrack, audioMelody, audioTempo, audioToSrc, parsePitch, textToSrc };
