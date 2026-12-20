// Aus der Aufnahme: Melodie (Basic Pitch) auf die gezählten Schläge legen, wie die App es bei Aufnahmen macht
const C = require(require('path').join(__dirname, 'core.js'));
const fs = require('fs');
const [bpFile, beatFile, bpm, num, out] = process.argv.slice(2);
const notes = JSON.parse(fs.readFileSync(bpFile)).notes;
const B = JSON.parse(fs.readFileSync(beatFile));
const bt = B.beats, b0 = B.b0, N = +num, barLen = N;
const ibi = (bt[bt.length - 1] - bt[0]) / (bt.length - 1);
function beatOf(s) {
  if (s <= bt[0]) return (s - bt[0]) / ibi;
  if (s >= bt[bt.length - 1]) return bt.length - 1 + (s - bt[bt.length - 1]) / ibi;
  let lo = 0, hi = bt.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (bt[m] <= s) lo = m; else hi = m; }
  return lo + (s - bt[lo]) / (bt[hi] - bt[lo]);
}
const m = C.audioMelody(notes);
let mel = m.melody.map(n => { const a = beatOf(n.s) - b0, e = beatOf(n.s + n.d) - b0; return { t: a, d: Math.max(0.1, e - a), p: n.p }; });
const first = Math.min(...mel.map(n => n.t));
const shift = first < -0.3 ? Math.ceil(-first / barLen) * barLen : 0;
mel = mel.map(n => ({ t: Math.max(0, n.t + shift), d: n.d, p: n.p })).filter(n => n.t + n.d > 0.05);
const al = m.all.map(n => { const a = beatOf(n.s) - b0 + shift; return { t: a, d: beatOf(n.s + n.d) - b0 + shift - a, p: n.p, v: 100 * n.a }; }).filter(n => n.t >= 0);
const end = Math.max(...mel.map(n => n.t + n.d));
const src = { kind: 'klingend', num: N, den: 4, bpm: +bpm, melody: mel, hist: C.histPerBar(al, barLen, Math.ceil(end / barLen) + 1) };
fs.writeFileSync(out, JSON.stringify(src));
const opts = { key: 'orig', voice2: true, bass: true, grid: 0.5, octave: 0 };
const a = C.arrange(src, opts, {});
console.log(out, 'Melodietöne', mel.length, 'Takte', a.nBars, 'Griffe', a.events.length, 'Tonart', a.key && a.key.name, 'Warnungen', (a.warn || []).length);
