'use strict';
// Legge i fotogrammi MP3 per misurare la durata e tagliare un estratto senza ricodificare.
const BIT = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const HZ = [44100, 48000, 32000];

function fotogramma(b, i) {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const v = (b[i + 1] >> 3) & 3; // 3=MPEG1, 2=MPEG2, 0=MPEG2.5
  const strato = (b[i + 1] >> 1) & 3; // 1=Layer III
  const kb = b[i + 2] >> 4;
  const h = (b[i + 2] >> 2) & 3;
  if (v === 1 || strato !== 1 || kb === 0 || kb === 15 || h === 3) return null;
  const uno = v === 3;
  const hz = HZ[h] / (uno ? 1 : v === 2 ? 2 : 4);
  const campioni = uno ? 1152 : 576;
  const lung = Math.floor((campioni / 8) * BIT[uno ? 1 : 2][kb] * 1000 / hz) + ((b[i + 2] >> 1) & 1);
  const mono = (b[i + 3] >> 6) === 3;
  const lato = uno ? (mono ? 17 : 32) : (mono ? 9 : 17);
  return { lung, sec: campioni / hz, info: i + 4 + lato };
}

// Restituisce { durata, estratto }: l'estratto dura al massimo "massimo" secondi.
function analizza(b, massimo) {
  let i = 0;
  if (b.length > 10 && b.toString('latin1', 0, 3) === 'ID3') {
    i = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127));
  }
  let durata = 0;
  let inizio = -1;
  let taglio = -1;
  let primo = true;
  while (i < b.length - 4) {
    const f = fotogramma(b, i);
    // Il primo fotogramma vale solo se dopo ne arriva un altro: evita falsi inizi.
    if (!f || (primo && i + f.lung < b.length - 4 && !fotogramma(b, i + f.lung))) { i++; continue; }
    const segno = b.toString('latin1', f.info, f.info + 4);
    if (primo && (segno === 'Xing' || segno === 'Info')) { primo = false; i += f.lung; continue; }
    primo = false;
    if (inizio < 0) inizio = i;
    if (massimo && taglio < 0 && durata + f.sec > massimo) taglio = i;
    durata += f.sec;
    i += f.lung;
  }
  if (inizio < 0) return { durata: 0, estratto: null };
  return { durata, estratto: taglio < 0 ? b : b.subarray(inizio, taglio) };
}

module.exports = { analizza };
