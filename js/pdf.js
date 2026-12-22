// Penulis PDF ringkas tanpa pustaka luar: muka A4, fon Helvetica dan Helvetica-Bold (WinAnsi), garisan, kotak
// dan gambar JPEG. Koordinat dalam point (1/72 inci), diukur dari penjuru kiri atas muka.
// Huruf yang tiada dalam WinAnsi (contohnya tulisan Cina) dicetak sebagai "?".

// Lebar huruf (per 1000) untuk bait 32 hingga 255, dari metrik rasmi Helvetica.
const LEBAR_BIASA = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,0,278,0,278,278,278,278,278,278,278,278,278,278,278,0,278,0,0,278,278,278,278,278,278,278,278,278,278,278,278,0,278,278,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
const LEBAR_TEBAL = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,0,278,0,278,278,278,278,278,278,278,278,278,278,278,0,278,0,0,278,278,278,278,278,278,278,278,278,278,278,278,0,278,278,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];

const WIN = {
  0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89,
  0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F,
};

function bait(ch) {
  const c = ch.codePointAt(0);
  if (c >= 32 && c < 127) return c;
  if (c === 9) return 32;
  if (c >= 0xA0 && c <= 0xFF) return c;
  return WIN[c] || 63;
}

export function lebar(s, saiz, tebal = false) {
  const t = tebal ? LEBAR_TEBAL : LEBAR_BIASA;
  let w = 0;
  for (const ch of String(s)) w += t[bait(ch) - 32] || 556;
  return (w * saiz) / 1000;
}

// Pecah teks kepada baris yang muat dalam lebar maks. Baris baharu dalam teks asal dikekalkan.
export function balut(s, saiz, tebal, maks) {
  const out = [];
  for (const para of String(s ?? '').replace(/\r/g, '').split('\n')) {
    const kata = para.replace(/\t/g, ' ').split(' ');
    let baris = '';
    for (let k of kata) {
      const cuba = baris ? `${baris} ${k}` : k;
      if (lebar(cuba, saiz, tebal) <= maks) { baris = cuba; continue; }
      if (baris) out.push(baris);
      // Perkataan yang terlalu panjang dipotong ikut huruf.
      while (lebar(k, saiz, tebal) > maks && k.length > 1) {
        let n = k.length - 1;
        while (n > 1 && lebar(k.slice(0, n), saiz, tebal) > maks) n--;
        out.push(k.slice(0, n));
        k = k.slice(n);
      }
      baris = k;
    }
    out.push(baris);
  }
  return out;
}

const n = (v) => String(Math.round(v * 100) / 100);
const rgb = (w) => w.map((x) => n(x)).join(' ');

function teksPdf(s) {
  let o = '';
  for (const ch of String(s)) {
    const b = bait(ch);
    if (b === 40 || b === 41 || b === 92) o += '\\' + String.fromCharCode(b);
    else if (b < 32 || b > 126) o += '\\' + b.toString(8).padStart(3, '0');
    else o += String.fromCharCode(b);
  }
  return o;
}

export class Pdf {
  constructor() {
    this.W = 595.28;
    this.H = 841.89;
    this.muka = [];
    this.imej = [];
    this.m = null;
  }

  tambahMuka() {
    this.m = { ops: [] };
    this.muka.push(this.m);
    return this.m;
  }

  // y ialah garis dasar teks, dari atas.
  teks(x, y, s, { saiz = 10, tebal = false, warna = [0, 0, 0] } = {}) {
    if (s === '' || s == null) return;
    this.m.ops.push(`BT /${tebal ? 'F2' : 'F1'} ${n(saiz)} Tf ${rgb(warna)} rg ${n(x)} ${n(this.H - y)} Td (${teksPdf(s)}) Tj ET`);
  }

  kotak(x, y, w, h, { isi = null, garis = null, tebal = 1 } = {}) {
    const op = isi && garis ? 'B' : isi ? 'f' : 'S';
    this.m.ops.push(`q ${isi ? `${rgb(isi)} rg ` : ''}${garis ? `${rgb(garis)} RG ${n(tebal)} w ` : ''}${n(x)} ${n(this.H - y - h)} ${n(w)} ${n(h)} re ${op} Q`);
  }

  garis(x1, y1, x2, y2, { tebal = 1, warna = [0, 0, 0] } = {}) {
    this.m.ops.push(`q ${rgb(warna)} RG ${n(tebal)} w 0 J ${n(x1)} ${n(this.H - y1)} m ${n(x2)} ${n(this.H - y2)} l S Q`);
  }

  // img: { w, h, bytes } dengan bytes ialah fail JPEG (Uint8Array).
  gambar(img, x, y, w, h) {
    let i = this.imej.indexOf(img);
    if (i < 0) { this.imej.push(img); i = this.imej.length - 1; }
    this.m.ops.push(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(this.H - y - h)} cm /Im${i + 1} Do Q`);
  }

  binaan({ tajuk = '' } = {}) {
    const bahagian = [];
    const ofset = [];
    let pjg = 0;
    const tulis = (x) => {
      const b = typeof x === 'string' ? Uint8Array.from(x, (c) => c.charCodeAt(0) & 255) : x;
      bahagian.push(b);
      pjg += b.length;
    };
    const obj = (no, isi) => { ofset[no] = pjg; tulis(`${no} 0 obj\n`); isi(); tulis('\nendobj\n'); };
    tulis('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const noImej = (i) => 5 + i;
    const noMuka = (i) => 5 + this.imej.length + i * 2;
    const jumlah = 5 + this.imej.length + this.muka.length * 2;
    const noInfo = jumlah;
    obj(1, () => tulis('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => tulis(`<< /Type /Pages /Count ${this.muka.length} /Kids [${this.muka.map((_, i) => `${noMuka(i)} 0 R`).join(' ')}] >>`));
    obj(3, () => tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
    obj(4, () => tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'));
    this.imej.forEach((im, i) => obj(noImej(i), () => {
      tulis(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`);
      tulis(im.bytes);
      tulis('\nendstream');
    }));
    const xo = this.imej.map((_, i) => `/Im${i + 1} ${noImej(i)} 0 R`).join(' ');
    this.muka.forEach((m, i) => {
      const isi = m.ops.join('\n');
      obj(noMuka(i), () => tulis(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(this.W)} ${n(this.H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xo ? ` /XObject << ${xo} >>` : ''} >> /Contents ${noMuka(i) + 1} 0 R >>`));
      obj(noMuka(i) + 1, () => tulis(`<< /Length ${isi.length} >>\nstream\n${isi}\nendstream`));
    });
    const d = new Date();
    const p = (x) => String(x).padStart(2, '0');
    const tarikh = `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    obj(noInfo, () => tulis(`<< /Title (${teksPdf(tajuk)}) /Producer (Monitoring System SDC) /CreationDate (${tarikh}) >>`));
    const xref = pjg;
    let x = `xref\n0 ${jumlah + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= jumlah; i++) x += `${String(ofset[i]).padStart(10, '0')} 00000 n \n`;
    tulis(`${x}trailer\n<< /Size ${jumlah + 1} /Root 1 0 R /Info ${noInfo} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(pjg);
    let o = 0;
    for (const b of bahagian) { out.set(b, o); o += b.length; }
    return out;
  }
}
