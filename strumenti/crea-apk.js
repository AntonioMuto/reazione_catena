'use strict';
// Crea intesa.apk per Android TV. Uso: npm run apk
// Servono Android SDK (build-tools e una piattaforma) e un JDK 17 o successivo.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const API = 24;

const win = process.platform === 'win32';
const radice = path.join(__dirname, '..');
const android = path.join(radice, 'android');
const build = path.join(android, 'build');

const versione = (a, b) => a.localeCompare(b, undefined, { numeric: true });
function ultima(dir, filtro) {
  const v = fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => filtro.test(x)).sort(versione) : [];
  if (!v.length) throw new Error(`Non trovo niente in ${dir}: installalo dall'SDK Manager di Android Studio.`);
  return path.join(dir, v[v.length - 1]);
}
function esegui(prog, arg, opz) {
  // I .bat dell'SDK si limitano ad avviare Java: li evitiamo chiamando i .jar.
  try { return execFileSync(prog, arg, Object.assign({ stdio: ['ignore', 'pipe', 'pipe'] }, opz)); } catch (e) {
    throw new Error(`${path.basename(prog)}: ${String(e.stderr || '') || e.message}`);
  }
}
const elenca = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? elenca(path.join(d, x.name)) : [path.join(d, x.name)]));

function crea() {
  const casa = os.homedir();
  const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(casa, 'Library', 'Android', 'sdk'), path.join(casa, 'Android', 'Sdk')].find((x) => x && fs.existsSync(x));
  if (!sdk) throw new Error("Non trovo l'Android SDK. Installa Android Studio, oppure imposta ANDROID_HOME.");
  const jdk = (n) => (process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', n) : n) + (win ? '.exe' : '');
  const strumenti = ultima(path.join(sdk, 'build-tools'), /^\d+(\.\d+)+$/);
  const piattaforma = path.join(ultima(path.join(sdk, 'platforms'), /^android-\d+$/), 'android.jar');
  const exe = (n) => path.join(strumenti, n + (win ? '.exe' : ''));

  console.log('Controllo le parole…');
  esegui(process.execPath, [path.join(__dirname, 'controlla.js')]);
  fs.rmSync(build, { recursive: true, force: true });
  const risorse = path.join(build, 'assets');
  for (const d of ['classi', 'dex', 'assets']) fs.mkdirSync(path.join(build, d), { recursive: true });
  fs.cpSync(path.join(radice, 'public'), path.join(risorse, 'public'), { recursive: true });
  fs.copyFileSync(path.join(radice, 'motore', 'gioco.js'), path.join(risorse, 'public', 'gioco.js'));
  for (const f of ['config.json', 'parole.json']) fs.copyFileSync(path.join(radice, f), path.join(risorse, f));

  console.log("Compilo l'app…");
  esegui(exe('aapt2'), ['compile', '--dir', path.join(android, 'res'), '-o', path.join(build, 'res.zip')]);
  const grezzo = path.join(build, 'grezzo.apk');
  esegui(exe('aapt2'), ['link', '-o', grezzo, '-I', piattaforma, '--manifest', path.join(android, 'AndroidManifest.xml'),
    '--min-sdk-version', String(API), '--target-sdk-version', '34', '--version-code', '1', '--version-name', require('../package.json').version, path.join(build, 'res.zip')]);
  esegui(jdk('javac'), ['-encoding', 'UTF-8', '-nowarn', '--release', '8', '-cp', piattaforma, '-d', path.join(build, 'classi'), ...elenca(path.join(android, 'java'))]);
  esegui(jdk('java'), ['-cp', path.join(strumenti, 'lib', 'd8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', String(API), '--lib', piattaforma, '--output', path.join(build, 'dex'), ...elenca(path.join(build, 'classi'))]);
  // Le pagine si aggiungono con jar: su Windows aapt2 scrive "public\\tv.html" e Android non le trova.
  esegui(jdk('jar'), ['uf', grezzo, '-C', path.join(build, 'dex'), 'classes.dex', '-C', build, 'assets']);

  console.log('Firmo…');
  const chiavi = path.join(android, 'reazione.keystore');
  if (!fs.existsSync(chiavi)) {
    esegui(jdk('keytool'), ['-genkeypair', '-keystore', chiavi, '-storepass', 'reazione', '-keypass', 'reazione', '-alias', 'reazione', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=Reazione']);
  }
  const finale = path.join(radice, 'intesa.apk');
  esegui(exe('zipalign'), ['-f', '-p', '4', grezzo, finale]);
  esegui(jdk('java'), ['-jar', path.join(strumenti, 'lib', 'apksigner.jar'), 'sign', '--ks', chiavi, '--ks-pass', 'pass:reazione', '--ks-key-alias', 'reazione', finale]);
  fs.rmSync(build, { recursive: true, force: true });
  console.log(`\nFatto: ${finale} (${Math.round(fs.statSync(finale).size / 1024)} KB)`);
}

try { crea(); } catch (e) { console.error('\nAPK non creato. ' + e.message); process.exitCode = 1; }
