'use strict';
// Crea reazione.apk per Android TV. Uso: npm run apk
// Servono Android SDK (build-tools, una piattaforma, NDK) e un JDK 17 o successivo.
// La prima volta scarica Node per Android (57 MB); poi funziona senza internet.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const LIBNODE = 'https://github.com/nodejs-mobile/nodejs-mobile/releases/download/v18.20.4/nodejs-mobile-v18.20.4-android.zip';
const IMPRONTA = '\bd7321eaa1a7602fbe0bb87302df2d79d87835cf4363fbdd17c350dbb485c2af';
const ABI = { 'arm64-v8a': 'aarch64-linux-android', 'armeabi-v7a': 'armv7a-linux-androideabi', x86_64: 'x86_64-linux-android' };
const API = 24;

const win = process.platform === 'win32';
const radice = path.join(__dirname, '..');
const android = path.join(radice, 'android');
const libs = path.join(android, 'libs');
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

async function scaricaNode(jar) {
  if (fs.existsSync(path.join(libs, 'include', 'node', 'node.h'))) return;
  console.log('Scarico Node per Android (57 MB, solo la prima volta)…');
  const r = await fetch(LIBNODE);
  if (!r.ok) throw new Error('Scaricamento non riuscito: ' + r.status);
  const dati = Buffer.from(await r.arrayBuffer());
  if (crypto.createHash('sha256').update(dati).digest('hex') !== IMPRONTA) throw new Error('Il file scaricato non è quello previsto: non lo uso.');
  fs.mkdirSync(libs, { recursive: true });
  const zip = path.join(libs, 'node.zip');
  fs.writeFileSync(zip, dati);
  esegui(jar, ['xf', zip], { cwd: libs });
  fs.unlinkSync(zip);
}

async function crea() {
  const casa = os.homedir();
  const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(casa, 'Library', 'Android', 'sdk'), path.join(casa, 'Android', 'Sdk')].find((x) => x && fs.existsSync(x));
  if (!sdk) throw new Error("Non trovo l'Android SDK. Installa Android Studio, oppure imposta ANDROID_HOME.");
  const jdk = (n) => (process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', n) : n) + (win ? '.exe' : '');
  const strumenti = ultima(path.join(sdk, 'build-tools'), /^\d+(\.\d+)+$/);
  const piattaforma = path.join(ultima(path.join(sdk, 'platforms'), /^android-\d+$/), 'android.jar');
  const llvm = path.join(ultima(path.join(sdk, 'ndk'), /^\d/), 'toolchains', 'llvm', 'prebuilt');
  const ndk = ultima(llvm, /./);
  const exe = (n) => path.join(strumenti, n + (win ? '.exe' : ''));

  console.log('Controllo contenuti e canzoni…');
  esegui(process.execPath, [path.join(__dirname, 'controlla.js')]);
  await scaricaNode(jdk('jar'));
  fs.rmSync(build, { recursive: true, force: true });
  for (const d of ['classi', 'dex', 'assets', 'lib', 'gioco']) fs.mkdirSync(path.join(build, d), { recursive: true });

  console.log('Raccolgo i file del gioco…');
  for (const x of ['server.js', 'config.json', 'lib', 'public', 'contenuti', 'assets']) fs.cpSync(path.join(radice, x), path.join(build, 'gioco', x), { recursive: true });
  esegui(jdk('jar'), ['cfM', path.join(build, 'assets', 'gioco.zip'), '-C', path.join(build, 'gioco'), '.']);

  console.log('Compilo la parte nativa…');
  for (const abi of Object.keys(ABI)) {
    const dir = path.join(build, 'lib', abi);
    fs.mkdirSync(dir);
    fs.copyFileSync(path.join(libs, 'bin', abi, 'libnode.so'), path.join(dir, 'libnode.so'));
    const triade = abi === 'armeabi-v7a' ? 'arm-linux-androideabi' : ABI[abi];
    fs.copyFileSync(path.join(ndk, 'sysroot', 'usr', 'lib', triade, 'libc++_shared.so'), path.join(dir, 'libc++_shared.so'));
    esegui(path.join(ndk, 'bin', 'clang++' + (win ? '.exe' : '')), [`--target=${ABI[abi]}${API}`, '-shared', '-fPIC', '-O2', '-std=c++17', '-I', path.join(libs, 'include', 'node'),
      path.join(android, 'jni', 'ponte.cpp'), '-L', dir, '-lnode', '-o', path.join(dir, 'libponte.so')]);
  }

  console.log("Compilo l'app…");
  esegui(exe('aapt2'), ['compile', '--dir', path.join(android, 'res'), '-o', path.join(build, 'res.zip')]);
  const grezzo = path.join(build, 'grezzo.apk');
  esegui(exe('aapt2'), ['link', '-o', grezzo, '-I', piattaforma, '--manifest', path.join(android, 'AndroidManifest.xml'), '-A', path.join(build, 'assets'),
    '--min-sdk-version', String(API), '--target-sdk-version', '34', '--version-code', '1', '--version-name', require('../package.json').version, path.join(build, 'res.zip')]);
  esegui(jdk('javac'), ['-encoding', 'UTF-8', '-nowarn', '--release', '8', '-cp', piattaforma, '-d', path.join(build, 'classi'), ...elenca(path.join(android, 'java'))]);
  esegui(jdk('java'), ['-cp', path.join(strumenti, 'lib', 'd8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', String(API), '--lib', piattaforma, '--output', path.join(build, 'dex'), ...elenca(path.join(build, 'classi'))]);
  esegui(jdk('jar'), ['uf', grezzo, '-C', path.join(build, 'dex'), 'classes.dex', '-C', build, 'lib']);

  console.log('Firmo…');
  const chiavi = path.join(android, 'reazione.keystore');
  if (!fs.existsSync(chiavi)) {
    esegui(jdk('keytool'), ['-genkeypair', '-keystore', chiavi, '-storepass', 'reazione', '-keypass', 'reazione', '-alias', 'reazione', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=Reazione']);
  }
  const finale = path.join(radice, 'reazione.apk');
  esegui(exe('zipalign'), ['-f', '-p', '4', grezzo, finale]);
  esegui(jdk('java'), ['-jar', path.join(strumenti, 'lib', 'apksigner.jar'), 'sign', '--ks', chiavi, '--ks-pass', 'pass:reazione', '--ks-key-alias', 'reazione', finale]);
  fs.rmSync(build, { recursive: true, force: true });
  console.log(`\nFatto: ${finale} (${Math.round(fs.statSync(finale).size / 1048576)} MB)`);
}

crea().catch((e) => { console.error('\nAPK non creato. ' + e.message); process.exitCode = 1; });
