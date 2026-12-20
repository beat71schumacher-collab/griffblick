// Nur eine Aufnahme (kein Notenblatt): Töne -> App-Format, genau wie die App («Aus einer Aufnahme»)
// Aufruf: node mp3src.js notes.json src.json [bpm] [taktart z.B. 3/4]
const C = require(require('path').join(__dirname, 'core.js'));
const fs = require('fs');
const [nf, out, bpmArg, meter] = process.argv.slice(2);
const r = JSON.parse(fs.readFileSync(nf));
const tempo = Object.assign({ bpm: 100, phase: 0, num: 4, den: 4 }, r.tempo || {});
if (bpmArg) tempo.bpm = +bpmArg;
if (meter) { const [n, d] = meter.split('/').map(Number); tempo.num = n; tempo.den = d; }
const m = C.audioMelody(r.notes);
const src = C.audioToSrc(m.melody, m.all, tempo);
fs.writeFileSync(out, JSON.stringify(src));
const a = C.arrange(src, { key: 'auto', voice2: true, bass: true, grid: 0.5, octave: 0 }, {});
console.log('Melodietöne', src.melody.length, 'Takte', a.nBars, 'Griffe', a.events.length, 'Tonart', a.key && a.key.name, (a.warn || []).join(' '));
