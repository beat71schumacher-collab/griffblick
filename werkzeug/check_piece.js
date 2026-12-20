// Stück-Datei prüfen wie die App: Takte, Griffe, Balgwechsel, Warnungen, Stimmen
// Aufruf: node check_piece.js stueck.json
const C = require(require('path').join(__dirname, 'core.js'));
const fs = require('fs');
const d = JSON.parse(fs.readFileSync(process.argv[2]));
for (const p of (d.pieces || [d])) {
  const griff = p.type === 'griff' || (p.src && p.src.kind === 'griff');
  const modes = griff ? ['blatt', 'mel', 'zwei'] : ['mel', 'zwei'];
  for (const m of modes) {
    const a = griff ? C.arrangeGriff(p.src, m) : C.arrange(p.src, Object.assign({}, p.opts, { voice2: m === 'zwei' }), p.overrides || {});
    let bw = 0; for (let i = 1; i < a.events.length; i++) if (a.events[i].dir !== a.events[i - 1].dir) bw++;
    const unpl = a.events.filter(e => e.unplayable || !e.btns.length).length;
    console.log(p.title, '|', m, '| Takte', a.nBars, '| Griffe', a.events.length, '| zweistimmig', a.events.filter(e => e.btns.length > 1).length,
      '| Balgwechsel', bw, '| ohne Griff', unpl, '|', a.key && a.key.name, (a.warn || []).join(' '));
  }
}
