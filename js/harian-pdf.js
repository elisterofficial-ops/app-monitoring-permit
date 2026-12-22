// Susun atur PDF Laporan harian ikut lakaran 22 Dis 2026: kepala dengan logo, jadual maklumat, penemuan,
// jadual kesalahan ikut undang-undang, tindakan, kehadiran dan tandatangan, kemudian gambar 4 semuka.
// Modul ini tiada kod skrin (DOM): ia menerima teks yang sudah siap dan gambar JPEG, dan memulangkan bait PDF.
import { Pdf, lebar, balut } from './pdf.js';

const KIRI = 42;
const LEBAR = 595.28 - 84;
const KANAN = KIRI + LEBAR;
const ATAS = 30;
const ATAS_SAMBUNG = 36;
const BAWAH = 786;
const HITAM = [0.07, 0.07, 0.07];
const KELABU = [0.851, 0.851, 0.851];
const KEPALA_JADUAL = [0.925, 0.925, 0.925];
const KUMPULAN = [0.965, 0.965, 0.965];
const PUDAR = [0.333, 0.333, 0.333];
const GARIS_PUDAR = [0.6, 0.6, 0.6];
const TEBAL_LUAR = 1.1;
const TEBAL_DALAM = 0.7;

// Garis dasar teks dalam kotak baris setinggi lh yang bermula di y.
const dasar = (y, lh, saiz) => y + lh / 2 + saiz * 0.35;

function lukisLogo(pdf, logo, x, y, w, h) {
  if (!logo) return;
  const s = Math.min(w / logo.w, h / logo.h);
  const lw = logo.w * s;
  const lh = logo.h * s;
  pdf.gambar(logo, x + (w - lw) / 2, y + (h - lh) / 2, lw, lh);
}

function kepala(pdf, s, y) {
  const lajurLogo = s.logo ? 69 : 0;
  const tx = KIRI + lajurLogo;
  const tw = LEBAR - lajurLogo - 30;
  const tajuk = balut('LAPORAN HARIAN PEMANTAUAN DAN AKTIVITI', 13.5, true, tw);
  const sub = balut(`BAHAGIAN PENGUATKUASA${s.namaMajlis ? `, ${s.namaMajlis}` : ''}`, 11.25, true, tw);
  const lh1 = 18.2;
  const lh2 = 15.2;
  const th = tajuk.length * lh1 + 3 + sub.length * lh2;
  const h = Math.max(68, th + 16);
  pdf.kotak(KIRI, y, LEBAR, h, { garis: HITAM, tebal: TEBAL_LUAR });
  if (s.logo) pdf.garis(tx, y, tx, y + h, { tebal: TEBAL_LUAR, warna: HITAM });
  lukisLogo(pdf, s.logo, KIRI + 6.75, y + 6.25, lajurLogo - 13.5, h - 12.5);
  let ty = y + (h - th) / 2;
  const tengah = tx + (LEBAR - lajurLogo) / 2;
  for (const b of tajuk) { pdf.teks(tengah - lebar(b, 13.5, true) / 2, dasar(ty, lh1, 13.5), b, { saiz: 13.5, tebal: true, warna: HITAM }); ty += lh1; }
  ty += 3;
  for (const b of sub) { pdf.teks(tengah - lebar(b, 11.25, true) / 2, dasar(ty, lh2, 11.25), b, { saiz: 11.25, tebal: true, warna: HITAM }); ty += lh2; }
  return y + h;
}

// Jadual maklumat: label kelabu dan nilai, dua pasang sebaris atau satu pasang melintang.
function maklumat(pdf, baris, y) {
  const c1 = 123;
  const c3 = 93;
  const c2 = (LEBAR - c1 - c3) / 2;
  const saiz = 9.75;
  const lh = 13.65;
  const pv = 4.5;
  const ph = 9;
  const mula = y;
  baris.forEach((b, i) => {
    const sel = b.length === 1
      ? [[b[0][0], c1, true], [b[0][1], LEBAR - c1, false]]
      : [[b[0][0], c1, true], [b[0][1], c2, false], [b[1][0], c3, true], [b[1][1], c2, false]];
    const isi = sel.map(([t, w, lbl]) => balut(t || '-', saiz, lbl, w - ph * 2));
    const h = Math.max(...isi.map((x) => x.length)) * lh + pv * 2;
    let x = KIRI;
    sel.forEach(([, w, lbl], j) => {
      if (lbl) pdf.kotak(x, y, w, h, { isi: KELABU });
      isi[j].forEach((t, k) => pdf.teks(x + ph, dasar(y + pv + k * lh, lh, saiz), t, { saiz, tebal: lbl, warna: HITAM }));
      if (j < sel.length - 1) pdf.garis(x + w, y, x + w, y + h, { tebal: TEBAL_DALAM, warna: HITAM });
      x += w;
    });
    if (i < baris.length - 1) pdf.garis(KIRI, y + h, KANAN, y + h, { tebal: TEBAL_DALAM, warna: HITAM });
    y += h;
  });
  pdf.kotak(KIRI, mula, LEBAR, y - mula, { garis: HITAM, tebal: TEBAL_LUAR });
  return y;
}

// Aliran kandungan dalam kotak bersempadan yang boleh bersambung ke muka seterusnya.
class Aliran {
  constructor(pdf, y) {
    this.pdf = pdf;
    this.y = y;
    this.atas = null;
    this.tajukSemasa = '';
    this.ulang = null;
  }

  buka() {
    this.atas = this.y;
    this.pdf.garis(KIRI, this.y, KANAN, this.y, { tebal: TEBAL_LUAR, warna: HITAM });
  }

  tutup() {
    if (this.atas == null) return;
    const { pdf } = this;
    pdf.garis(KIRI, this.atas, KIRI, this.y, { tebal: TEBAL_LUAR, warna: HITAM });
    pdf.garis(KANAN, this.atas, KANAN, this.y, { tebal: TEBAL_LUAR, warna: HITAM });
    pdf.garis(KIRI, this.y, KANAN, this.y, { tebal: TEBAL_LUAR, warna: HITAM });
    this.atas = null;
  }

  // Pastikan ada ruang h; jika tidak, tutup kotak, buka muka baharu dan ulang tajuk bahagian.
  ruang(h) {
    if (this.y + h <= BAWAH) return;
    this.tutup();
    this.pdf.tambahMuka();
    this.y = ATAS_SAMBUNG;
    this.buka();
    if (this.tajukSemasa) this.tajuk(`${this.tajukSemasa} (SAMBUNGAN)`, { sambung: true });
    if (this.ulang) this.ulang();
  }

  // perlu: ruang minimum selepas tajuk, supaya tajuk tidak tinggal seorang di hujung muka.
  tajuk(t, { sambung = false, perlu = 40 } = {}) {
    const h = 23.25;
    if (!sambung) {
      this.tajukSemasa = '';
      this.ulang = null;
      this.ruang(h + perlu);
      this.tajukSemasa = t;
    }
    const { pdf } = this;
    pdf.kotak(KIRI, this.y, LEBAR, h, { isi: KELABU });
    if (this.y > this.atas) pdf.garis(KIRI, this.y, KANAN, this.y, { tebal: TEBAL_DALAM, warna: HITAM });
    pdf.garis(KIRI, this.y + h, KANAN, this.y + h, { tebal: TEBAL_DALAM, warna: HITAM });
    pdf.teks(KIRI + 9, dasar(this.y, h, 10.5), t, { saiz: 10.5, tebal: true, warna: HITAM });
    this.y += h;
  }

  jarak(h) { this.y = Math.min(this.y + h, BAWAH); }

  perenggan(teks, { saiz = 10.5, lh = 15.75, indent = 10.5 } = {}) {
    this.jarak(6);
    for (const b of balut(teks, saiz, false, LEBAR - indent * 2)) {
      this.ruang(lh);
      this.pdf.teks(KIRI + indent, dasar(this.y, lh, saiz), b, { saiz, warna: HITAM });
      this.y += lh;
    }
    this.jarak(6);
  }

  senaraiBernombor(item, { saiz = 10.5, lh = 15.75 } = {}) {
    this.jarak(4.5);
    const xNo = KIRI + 10.5;
    const xTeks = KIRI + 27;
    item.forEach((t, i) => {
      balut(t, saiz, false, KANAN - 10.5 - xTeks).forEach((b, k) => {
        this.ruang(lh);
        if (k === 0) this.pdf.teks(xNo, dasar(this.y, lh, saiz), `${i + 1}.`, { saiz, warna: HITAM });
        this.pdf.teks(xTeks, dasar(this.y, lh, saiz), b, { saiz, warna: HITAM });
        this.y += lh;
      });
    });
    this.jarak(4.5);
  }

  // Jadual kesalahan: BIL, BYLAW / SEKSYEN, KESALAHAN, dengan baris kumpulan ikut undang-undang.
  jadual(kumpulan) {
    const { pdf } = this;
    const x0 = KIRI + 10.5;
    const x1 = KANAN - 10.5;
    const w = [22.5, 93, x1 - x0 - 115.5];
    const pv = 3.75;
    const ph = 7.5;
    const garisSel = (y, h, cols) => {
      pdf.kotak(x0, y, x1 - x0, h, { garis: HITAM, tebal: TEBAL_DALAM });
      let x = x0;
      for (let i = 0; i < cols - 1; i++) { x += w[i]; pdf.garis(x, y, x, y + h, { tebal: TEBAL_DALAM, warna: HITAM }); }
    };
    const kepalaJadual = () => {
      const h = 9 * 1.45 + pv * 2;
      pdf.kotak(x0, this.y, x1 - x0, h, { isi: KEPALA_JADUAL });
      garisSel(this.y, h, 3);
      ['BIL', 'BYLAW / SEKSYEN', 'KESALAHAN'].forEach((t, i) => {
        const x = x0 + w.slice(0, i).reduce((a, b) => a + b, 0);
        pdf.teks(x + (i === 0 ? 4 : ph), dasar(this.y + pv, 9 * 1.45, 9), t, { saiz: 9, tebal: true, warna: HITAM });
      });
      this.y += h;
    };
    this.jarak(6);
    this.ruang(90);
    kepalaJadual();
    this.ulang = kepalaJadual;
    let bil = 0;
    const saiz = 9.75;
    const lh = saiz * 1.45;
    for (const g of kumpulan) {
      const tg = balut(g.penuh, saiz, true, x1 - x0 - ph * 2);
      const hg = tg.length * lh + pv * 2;
      this.ruang(hg + lh + pv * 2);
      pdf.kotak(x0, this.y, x1 - x0, hg, { isi: KUMPULAN, garis: HITAM, tebal: TEBAL_DALAM });
      tg.forEach((t, k) => pdf.teks(x0 + ph, dasar(this.y + pv + k * lh, lh, saiz), t, { saiz, tebal: true, warna: HITAM }));
      this.y += hg;
      for (const it of g.item) {
        bil++;
        const sel = [`${bil}.`, it.s, it.t].map((t, i) => balut(t, saiz, false, w[i] - (i === 0 ? 6 : ph * 2)));
        const h = Math.max(...sel.map((x) => x.length)) * lh + pv * 2;
        this.ruang(h);
        garisSel(this.y, h, 3);
        let x = x0;
        sel.forEach((baris, i) => {
          baris.forEach((t, k) => pdf.teks(x + (i === 0 ? 4 : ph), dasar(this.y + pv + k * lh, lh, saiz), t, { saiz, warna: HITAM }));
          x += w[i];
        });
        this.y += h;
      }
    }
    this.ulang = null;
    this.jarak(6);
  }
}

function tandatangan(pdf, s, al) {
  const lh = 15.75;
  const h = lh * 3 + 33 + 6;
  if (al.y + h > BAWAH + 10) {
    pdf.tambahMuka();
    al.y = ATAS_SAMBUNG;
  }
  let y = al.y + 12;
  pdf.teks(KIRI, dasar(y, lh, 10.5), 'Disediakan oleh,', { saiz: 10.5, warna: HITAM });
  y += lh + 33;
  pdf.garis(KIRI, y, KIRI + 180, y, { tebal: 0.75, warna: HITAM });
  y += 2;
  pdf.teks(KIRI, dasar(y, lh, 10.5), `(${String(s.oleh || '').toUpperCase()})`, { saiz: 10.5, tebal: true, warna: HITAM });
  y += lh;
  const jaw = [s.jawatan, s.pasukan].filter(Boolean).join(', ');
  if (jaw) pdf.teks(KIRI, dasar(y, lh, 10.5), jaw, { saiz: 10.5, warna: HITAM });
}

function mukaGambar(pdf, s, senarai, mula) {
  pdf.tambahMuka();
  let y = ATAS_SAMBUNG;
  const hT = 27.75;
  const ringkas = balut(s.ringkas, 10.5, false, LEBAR - 21);
  const hR = ringkas.length * 15.75 + 15;
  pdf.kotak(KIRI, y, LEBAR, hT, { isi: KELABU });
  pdf.teks(KIRI + 9, dasar(y, hT, 10.5), 'GAMBAR SOKONGAN', { saiz: 10.5, tebal: true, warna: HITAM });
  pdf.garis(KIRI, y + hT, KANAN, y + hT, { tebal: TEBAL_DALAM, warna: HITAM });
  ringkas.forEach((t, k) => pdf.teks(KIRI + 10.5, dasar(y + hT + 7.5 + k * 15.75, 15.75, 10.5), t, { saiz: 10.5, warna: HITAM }));
  pdf.kotak(KIRI, y, LEBAR, hT + hR, { garis: HITAM, tebal: TEBAL_LUAR });
  y += hT + hR + 12;
  const sela = 12;
  const cw = (LEBAR - sela) / 2;
  const ch = 285;
  senarai.forEach((g, i) => {
    const x = KIRI + (i % 2) * (cw + sela);
    const yy = y + Math.floor(i / 2) * (ch + 6 + 14 + sela);
    pdf.kotak(x, yy, cw, ch, { isi: KEPALA_JADUAL });
    if (g && g.bytes) {
      const sk = Math.min(cw / g.w, ch / g.h);
      const w = g.w * sk;
      const h = g.h * sk;
      pdf.gambar(g, x + (cw - w) / 2, yy + (ch - h) / 2, w, h);
    } else {
      const t = 'Gambar tidak dapat dimuatkan';
      pdf.teks(x + (cw - lebar(t, 9.75)) / 2, yy + ch / 2, t, { saiz: 9.75, warna: PUDAR });
    }
    pdf.kotak(x, yy, cw, ch, { garis: GARIS_PUDAR, tebal: 0.75 });
    pdf.teks(x, yy + ch + 6 + 10, (g && g.teks) || `Gambar ${mula + i + 1}`, { saiz: 9.75, warna: HITAM });
  });
}

function kaki(pdf, s) {
  const jumlah = pdf.muka.length;
  pdf.muka.forEach((m, i) => {
    pdf.m = m;
    pdf.garis(KIRI, 800, KANAN, 800, { tebal: 0.75, warna: GARIS_PUDAR });
    pdf.teks(KIRI, 814, s.dijana, { saiz: 9, warna: PUDAR });
    const t = `Muka ${i + 1} daripada ${jumlah}`;
    pdf.teks(KANAN - lebar(t, 9), 814, t, { saiz: 9, warna: PUDAR });
  });
}

function susun(s, teksGambar) {
  const pdf = new Pdf();
  pdf.tambahMuka();
  let y = kepala(pdf, s, ATAS) + 7.5;
  const baris = [
    [['SUMBER LAPORAN', s.sumber], ['NO. LAPORAN', s.no]],
    [['TARIKH', s.tarikh], ['MASA', s.masa]],
    [['LOKASI', s.lokasi]],
  ];
  baris.push(s.aktiviti ? [['JENIS AKTIVITI', s.jenisAktiviti]] : [['TUJUAN PEMANTAUAN', s.tujuan]]);
  baris.push([['KOORDINAT GPS', s.koordinat || '-'], ['GAMBAR', teksGambar]]);
  baris.push([['DISEDIAKAN OLEH', s.oleh], ['PASUKAN', s.pasukan || '-']]);
  y = maklumat(pdf, baris, y) + 7.5;

  const al = new Aliran(pdf, y);
  al.buka();
  al.tajuk(s.aktiviti ? 'BUTIRAN AKTIVITI' : 'KETERANGAN PEMANTAUAN');
  al.perenggan(s.penemuan || '-');
  al.tajuk('KATEGORI KESALAHAN', { perlu: 100 });
  const kump = [...(s.kesalahan || [])];
  if (s.kesalahanLain) kump.push({ penuh: 'Lain-lain', item: [{ s: '-', t: s.kesalahanLain }] });
  if (s.aktiviti || !kump.length) al.perenggan('Tidak Berkenaan');
  else al.jadual(kump);
  al.tajuk('TINDAKAN');
  al.perenggan(s.tindakan || 'Tidak Berkenaan');
  al.tajuk('KEHADIRAN');
  if (s.kehadiran && s.kehadiran.length) al.senaraiBernombor(s.kehadiran);
  else al.perenggan('-');
  al.tutup();
  tandatangan(pdf, s, al);
  const mukaTeks = pdf.muka.length;

  const g = s.gambar || [];
  for (let i = 0; i < g.length; i += 4) mukaGambar(pdf, s, g.slice(i, i + 4), i);
  kaki(pdf, s);
  return { pdf, mukaTeks };
}

// s: teks siap untuk setiap medan (lihat views/harian.js), logo dan gambar sebagai { w, h, bytes }.
export function binaPdf(s) {
  const n = (s.gambar || []).length;
  const teks = (mukaTeks) => {
    if (!n) return 'Tiada';
    const akhir = mukaTeks + Math.ceil(n / 4);
    return `${n} keping (muka ${mukaTeks + 1}${akhir > mukaTeks + 1 ? ` hingga ${akhir}` : ''})`;
  };
  // Dua kali: kali pertama untuk tahu bilangan muka teks, supaya nombor muka gambar tepat.
  const cuba = susun(s, teks(1));
  const akhir = cuba.mukaTeks === 1 ? cuba : susun(s, teks(cuba.mukaTeks));
  return akhir.pdf.binaan({ tajuk: s.no ? `Laporan harian ${s.no}` : 'Laporan harian' });
}
