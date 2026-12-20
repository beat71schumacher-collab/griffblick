// Normale Noten (Violinschlüssel) eingetippt -> App-Format
// Aufruf: node txt2src.js noten.txt src.json klingend|oergeli 3/4 bpm
// noten.txt: Töne wie  c'4 d' e'8 f'8 | g'2. | r4 a'4+f'4 ...  (Dauer 1 2 4 8 16, Punkt = punktiert, r = Pause, + = zusammen)
// klingend = klingende Noten (Klavier, Gesang); oergeli = Örgeli-Noten (wie C-Örgeli notiert)
const C = require(require('path').join(__dirname, 'core.js'));
const fs = require('fs');
const [tf, out, kind, meter, bpm] = process.argv.slice(2);
const [num, den] = meter.split('/').map(Number);
const r = C.textToSrc(fs.readFileSync(tf, 'utf8').replace(/#.*$/mg, ''), kind, num, den, +bpm);
if (r.errors && r.errors.length) { console.log('Fehler:', r.errors.join(', ')); process.exit(1); }
fs.writeFileSync(out, JSON.stringify(r.src));
const a = C.arrange(r.src, { key: 'auto', voice2: true, bass: true, grid: 0.25, octave: 0 }, {});
console.log('Melodietöne', r.src.melody.length, 'Takte', a.nBars, 'Griffe', a.events.length, 'Tonart', a.key && a.key.name, (a.warn || []).join(' '));
