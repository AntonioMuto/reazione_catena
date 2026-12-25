'use strict';
// Crea intesa.wgt per TV Samsung (Tizen). Uso: npm run wgt [-- indirizzo della TV]
// Servono Tizen Studio con un profilo di certificati e, una volta sola, "npm install".
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const win = process.platform === 'win32';
const radice = path.join(__dirname, '..');
const build = path.join(radice, 'tizen', 'build');
const leggi = (f) => fs.readFileSync(path.join(radice, f), 'utf8');

function esegui(prog, arg) {
  try {
    // I .bat di Tizen Studio partono solo attraverso cmd.
    const testo = win && prog.endsWith('.bat') ? execFileSync('cmd.exe', ['/d', '/c', 'call', prog, ...arg], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) : execFileSync(prog, arg, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return testo.trim();
  } catch (e) { throw new Error(`${path.basename(prog)}: ${[e.stdout, e.stderr].join('\n').trim() || e.message}`); }
}

// Il Node.js delle TV può essere molto vecchio (4.4 sulle prime): si traduce tutto in ES5
// e si aggiungono le poche funzioni che gli mancano.
const AGGIUNTE = `
if (!Array.prototype.includes) Object.defineProperty(Array.prototype, 'includes', { value: function (x) { return this.indexOf(x) >= 0; } });
if (!Buffer.alloc) {
  Buffer.alloc = function (n) { var b = new Buffer(n); b.fill(0); return b; };
  Object.defineProperty(Buffer, 'from', { value: function (x, c) { return new Buffer(x, c); } });
}
`;

function unisci(ts) {
  const moduli = { servizio: 'tizen/servizio.js', '../server': 'server.js', './lib/ws': 'lib/ws.js', './motore/gioco': 'motore/gioco.js' };
  const risorse = {};
  for (const f of ['config.json', 'parole.json']) risorse[f] = fs.readFileSync(path.join(radice, f)).toString('base64');
  const aggiungi = (d) => fs.readdirSync(path.join(radice, d), { withFileTypes: true }).forEach((x) => {
    const nome = d + '/' + x.name;
    if (x.isDirectory()) aggiungi(nome); else risorse[nome] = fs.readFileSync(path.join(radice, nome)).toString('base64');
  });
  aggiungi('public');
  const corpi = Object.keys(moduli).map((k) => {
    const js = ts.transpileModule(leggi(moduli[k]), { compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.CommonJS, downlevelIteration: true, ignoreDeprecations: '5.0' } }).outputText;
    return `${JSON.stringify(k)}: function (module, exports, require, __dirname) {\n${js}\n}`;
  });
  return `'use strict';\n${AGGIUNTE}
var risorse = ${JSON.stringify(risorse)};
var moduli = {\n${corpi.join(',\n')}\n};
var fatti = { risorse: { exports: risorse } };
var nativo = require;
function prendi(k) {
  if (!moduli[k] && !fatti[k]) return nativo(k);
  if (!fatti[k]) { fatti[k] = { exports: {} }; moduli[k](fatti[k], fatti[k].exports, richiedi, __dirname); }
  return fatti[k].exports;
}
function richiedi(k) { return prendi(k); }
richiedi.main = null;
module.exports = prendi('servizio');
`;
}

// Prepara la cartella dell'app, ancora senza firma.
function prepara(build) {
  let ts;
  try { ts = require('typescript'); } catch (e) { throw new Error('manca TypeScript: esegui una volta "npm install".'); }
  esegui(process.execPath, [path.join(__dirname, 'controlla.js')]);
  const { config } = require('../server').carica(require('../server').daCartella(radice));
  fs.rmSync(build, { recursive: true, force: true });
  fs.mkdirSync(path.join(build, 'font'), { recursive: true });
  for (const f of ['base.css', 'tv.css', 'tv.js', 'qr.js', 'suoni.js']) fs.copyFileSync(path.join(radice, 'public', f), path.join(build, f));
  fs.cpSync(path.join(radice, 'public', 'font'), path.join(build, 'font'), { recursive: true });
  fs.copyFileSync(path.join(radice, 'tizen', 'icona.png'), path.join(build, 'icona.png'));
  fs.writeFileSync(path.join(build, 'config.xml'), leggi('tizen/config.xml').replace('@VERSIONE@', require('../package.json').version));
  fs.writeFileSync(path.join(build, 'samsung.js'), leggi('tizen/samsung.js').replace('3000 /*PORTA*/', String(config.porta)));
  const pagina = leggi('public/tv.html');
  const segno = '<script src="tv.js"></script>';
  if (!pagina.includes(segno)) throw new Error('tv.html è cambiato: non trovo ' + segno);
  fs.writeFileSync(path.join(build, 'index.html'), pagina.replace(segno, '<script src="$WEBAPIS/webapis/webapis.js"></script>\n<script src="samsung.js"></script>\n' + segno));
  fs.writeFileSync(path.join(build, 'servizio.js'), unisci(ts));
}

function crea() {
  const casa = os.homedir();
  const studio = [process.env.TIZEN_STUDIO, 'C:\\tizen-studio', 'C:\\Tizen', path.join(casa, 'tizen-studio')].find((x) => x && fs.existsSync(path.join(x, 'tools', 'ide', 'bin')));
  console.log("Preparo l'app…");
  prepara(build);
  if (process.argv.includes('--senza-firma')) return console.log('Pronta in ' + build);
  if (!studio) throw new Error('Non trovo Tizen Studio. Installalo, oppure imposta TIZEN_STUDIO con la sua cartella.');
  const tizen = path.join(studio, 'tools', 'ide', 'bin', win ? 'tizen.bat' : 'tizen');
  const sdb = path.join(studio, 'tools', win ? 'sdb.exe' : 'sdb');

  console.log('Firmo…');
  const profilo = process.env.TIZEN_PROFILO;
  const uscita = fs.mkdtempSync(path.join(os.tmpdir(), 'intesa-'));
  const detto = esegui(tizen, ['package', '-t', 'wgt', ...(profilo ? ['-s', profilo] : []), '-o', uscita, '--', build]);
  const fatto = fs.readdirSync(uscita).find((x) => x.endsWith('.wgt'));
  if (!fatto) throw new Error(detto);
  const finale = path.join(radice, 'intesa.wgt');
  fs.copyFileSync(path.join(uscita, fatto), finale);
  fs.rmSync(uscita, { recursive: true, force: true });
  fs.rmSync(build, { recursive: true, force: true });
  console.log(`\nFatto: ${finale} (${Math.round(fs.statSync(finale).size / 1024)} KB)`);

  const tv = process.argv.slice(2).find((x) => !x.startsWith('--'));
  if (!tv) return undefined;
  const nome = tv.includes(':') || tv.startsWith('emulator') ? tv : tv + ':26101';
  console.log(`\nInstallo su ${nome}…`);
  if (!nome.startsWith('emulator')) console.log(esegui(sdb, ['connect', nome]));
  const esito = esegui(tizen, ['install', '-s', nome, '-n', 'intesa.wgt', '--', radice]);
  if (!/successfully installed|install completed/i.test(esito)) throw new Error('installazione non riuscita.\n' + esito);
  console.log(esegui(tizen, ['run', '-s', nome, '-p', 'rEaZiNtEsa.Intesa']));
  return undefined;
}

module.exports = { prepara };
if (require.main === module) try { crea(); } catch (e) { console.error('\nApp non creata o non installata. ' + e.message); process.exitCode = 1; }
