// Semakan data: bayaran yang jauh berbeza dengan kadar, rekod yang mungkin berganda dan tarikh yang tidak masuk akal.
// Dipakai oleh senarai Perlu dibetulkan dan semakan sebelum simpan dalam borang. Amaran tidak menghalang simpan.
import { state, jenisInfo, isRekod, anggaran, chain } from './store.js';
import { diffDays, today, fmtMed, fmtRM, isoDate, scase } from './util.js';

// ---------- Nama ----------

const BUANG = new Set(['SDN', 'BHD', 'PLT', 'BERHAD', 'SENDIRIAN', 'LTD', 'CO']);
// Perkataan umum: nama satu perkataan ini tidak dianggap permulaan nama syarikat lain.
const UMUM = new Set(['SYARIKAT', 'KEDAI', 'PUSAT', 'RESTORAN', 'PERNIAGAAN', 'KILANG', 'BENGKEL', 'TADIKA', 'KLINIK', 'GEREJA', 'MAJLIS', 'JABATAN', 'PERSATUAN']);

export const tokens = (n) => String(n || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ')
  .filter((t) => t && !BUANG.has(t));
export const kunciNama = (n) => tokens(n).join('');

// Jarak edit (Levenshtein), berhenti awal bila melebihi had.
export function jarak(a, b, had = 3) {
  if (Math.abs(a.length - b.length) > had) return had + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let min = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < min) min = v;
    }
    if (min > had) return had + 1;
    prev = cur;
  }
  return prev[b.length];
}

// Dua nama mungkin pemilik yang sama: sama selepas buang SDN BHD, tanda baca dan ruang; ejaan beza satu dua huruf
// (FUJI MOTOPOL dan FU JI MOTORPOL); atau satu nama ialah permulaan nama yang lain (SEN SEN dan SEN SEN DEPARTMENTAL STORE).
export function namaMirip(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  const ka = ta.join('');
  const kb = tb.join('');
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const min = Math.min(ka.length, kb.length);
  if (min >= 6 && jarak(ka, kb, 2) <= (min >= 10 ? 2 : 1)) return true;
  const [s, l] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (!s.every((t, i) => t === l[i])) return false;
  if (s.length >= 2) return s.join('').length >= 4;
  return s[0].length >= 5 && !UMUM.has(s[0]);
}

// ---------- Semakan satu rekod ----------

export const NISBAH_MIN = 0.2;
export const NISBAH_MAX = 5;
const MULA_JAUH = 180; // hari
const SETAHUN_MIN = 330; // hari

// Jumlah ikut kadar: formula Sheet jika ada, jika tidak dikira dalam app.
export function kiraan(r) {
  if (r.jumlah != null && r.jumlah > 0) return r.jumlah;
  const a = anggaran(r);
  return a && a.total > 0 ? a.total : null;
}

// Bayaran yang jauh berbeza dengan kiraan (kurang satu perlima atau lebih lima kali), contohnya RM1.80 bagi RM1,800.
export function semakBayaran(r) {
  if (!r.dibayar || r.dibayar <= 0) return null;
  const exp = kiraan(r);
  if (!exp) return null;
  const nisbah = r.dibayar / exp;
  if (nisbah >= NISBAH_MIN && nisbah <= NISBAH_MAX) return null;
  return { exp, nisbah, rendah: nisbah < 1 };
}

export function semakTarikh(r) {
  const out = [];
  if (r.mula && r.tamat) {
    const hari = diffDays(r.mula, r.tamat) + 1;
    const info = jenisInfo(r.jenis) || {};
    if (r.tamat < r.mula) out.push(`Tarikh tamat ${fmtMed(r.tamat)} lebih awal daripada tarikh mula ${fmtMed(r.mula)}.`);
    else if (r.tempoh === 'TAHUNAN' && hari < 28) out.push(`Permit tahunan tetapi tempohnya ${hari} hari sahaja (${fmtMed(r.mula)} hingga ${fmtMed(r.tamat)}).`);
    else if (hari === 1 && r.tempoh === 'BERMUSIM' && !info.kadarHarian) {
      out.push(`Tarikh mula sama dengan tarikh tamat (${fmtMed(r.mula)}). Tempoh 1 hari${r.dibayar ? `, tetapi ${fmtRM(r.dibayar)} dibayar` : ''}.`);
    } else if (r.tempoh === 'TAHUNAN' && hari > 3 * 366) out.push(`Tempoh ${(hari / 365).toFixed(1)} tahun (${fmtMed(r.mula)} hingga ${fmtMed(r.tamat)}), terlalu panjang.`);
  }
  // Tahun tersalah taip (contoh 2027 bagi 2026): ID rekod pun ikut tahun yang salah.
  const lagi = r.mula ? diffDays(today(), r.mula) : 0;
  if (lagi > MULA_JAUH) out.push(`Tarikh mula ${fmtMed(r.mula)} masih ${Math.round(lagi / 30.4375)} bulan lagi. Semak tahunnya.`);
  if (r.tarikhBayar && diffDays(today(), r.tarikhBayar) > 7) out.push(`Tarikh bayar ${fmtMed(r.tarikhBayar)} belum tiba.`);
  return out;
}

// Permit setahun yang ditanda Bermusim: bila tamat ia jadi Selesai, jadi tiada siapa diingatkan untuk baharui.
export function semakTempoh(r) {
  if (r.tempoh !== 'BERMUSIM' || !r.mula || !r.tamat) return '';
  const hari = diffDays(r.mula, r.tamat) + 1;
  if (hari < SETAHUN_MIN) return '';
  return `Ditanda Bermusim tetapi tempohnya ${Math.round(hari / 30.4375)} bulan. Bila tamat, ia terus jadi Selesai dan tidak masuk Perlu tindakan.`;
}

// Bayaran yang diisi separuh: ada tarikh atau resit tanpa jumlah, atau ada jumlah tanpa tarikh.
export function semakSeparuh(r) {
  const jumlah = r.dibayar > 0;
  const resit = String(r.resit || '').trim();
  if (!jumlah && (r.tarikhBayar || resit)) {
    const ada = [r.tarikhBayar ? `Tarikh bayar ${fmtMed(r.tarikhBayar)}` : '', resit ? `${r.tarikhBayar ? 'no.' : 'No.'} resit ${resit}` : ''].filter(Boolean).join(' dan ');
    return `${ada} sudah diisi, tetapi jumlah dibayar kosong.`;
  }
  if (jumlah && !r.tarikhBayar) return `${fmtRM(r.dibayar)} dibayar, tetapi tarikh bayar kosong. Bayaran ini tidak dikira dalam Hasil.`;
  return '';
}

// Had beza tarikh ikut panjang tempoh: permit setahun boleh beza sebulan, permit sehari mesti hari yang sama.
const lama = (x) => (x.mula && x.tamat ? Math.max(0, diffDays(x.mula, x.tamat)) : 0);
const dekat = (a, b, had) => (!a && !b) || (!!a && !!b && Math.abs(diffDays(a, b)) <= had);
const kod = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// Dua nombor resit atau permit yang berlainan bermakna dua bayaran berlainan.
const beza = (a, b) => !!kod(a) && !!kod(b) && kod(a) !== kod(b);
// Jumlah jauh berbeza bermakna permit lain, kecuali bezanya 10, 100 atau 1000 kali ganda (salah taip titik perpuluhan).
function jumlahLain(a, b) {
  if (!(a > 0 && b > 0)) return false;
  const q = Math.max(a, b) / Math.min(a, b);
  if (q <= 1.5) return false;
  const l = Math.log10(q);
  return Math.abs(l - Math.round(l)) > 0.02;
}

// Rekod lain yang mungkin sama: jenis sama, nama mirip, kawasan sama (jika diisi), tempoh hampir sama
// dan tiada bukti ia bayaran berlainan (resit lain, no. permit lain atau jumlah jauh berbeza).
// Rekod dalam rantai pembaharuan yang sama tidak dikira.
export function calonBerganda(r, records = state.records) {
  if (!r.jenis || !r.nama) return [];
  const { prev, next } = r.id && state.byId.has(r.id) ? chain(r) : { prev: [], next: [] };
  const skip = new Set([r.id, r.idLama, ...prev.map((x) => x.id), ...next.map((x) => x.id)].filter(Boolean));
  return records.filter((x) => {
    // Permit baharu belum ada ID, jadi idLama kosong tidak boleh dianggap pautan kepadanya.
    if (skip.has(x.id) || (r.id && x.idLama === r.id) || x.jenis !== r.jenis) return false;
    const had = Math.min(31, Math.floor(Math.min(lama(x), lama(r)) / 4));
    if (!dekat(x.mula, r.mula, had) || !dekat(x.tamat, r.tamat, had)) return false;
    if (beza(x.kawasan || x.kedudukan, r.kawasan || r.kedudukan)) return false;
    if (beza(x.resit, r.resit) || beza(x.noPermit, r.noPermit)) return false;
    if (jumlahLain(x.dibayar, r.dibayar)) return false;
    return namaMirip(x.nama, r.nama);
  });
}

// Permit lama yang mungkin sedang diperbaharui: jenis sama, nama mirip, belum diperbaharui,
// dan tarikh tamatnya tidak jauh dari tarikh mula permit baru.
export function calonPembaharuan(f, kecuali = '') {
  if (!f.jenis || !f.nama || !f.mula || f.idLama) return [];
  return state.records
    .filter((x) => x.id !== kecuali && x.jenis === f.jenis && x.tamat && x.status !== 'DIPERBAHARUI' && !state.renewals.has(x.id)
      && x.tempoh !== 'SEKALI BAYAR' && !isRekod(x.jenis))
    .filter((x) => { const d = diffDays(x.tamat, f.mula); return d >= -120 && d <= 400; })
    .filter((x) => namaMirip(x.nama, f.nama))
    .sort((a, b) => Math.abs(diffDays(a.tamat, f.mula)) - Math.abs(diffDays(b.tamat, f.mula)))
    .slice(0, 2);
}

// ---------- Senarai Perlu dibetulkan ----------

const iso = (d) => (d ? isoDate(d) : '');

// Kunci setiap isu mengandungi nilai yang disemak: jika rekod dibetulkan atau berubah, tanda "bukan masalah" luput.
export function senaraiIsu() {
  const isu = [];
  for (const r of state.records) {
    const b = semakBayaran(r);
    if (b) {
      isu.push({
        jenis: 'BAYARAN', key: `BAYARAN|${r.id}|${r.dibayar}|${Math.round(b.exp * 100) / 100}`, ids: [r.id], r,
        teks: `Dibayar ${fmtRM(r.dibayar)}. Kiraan kadar ${fmtRM(b.exp)}${b.rendah ? '' : `, ${b.nisbah.toFixed(1)} kali ganda`}.`,
      });
    }
    const t = semakTarikh(r);
    if (t.length) isu.push({ jenis: 'TARIKH', key: `TARIKH|${r.id}|${iso(r.mula)}|${iso(r.tamat)}|${iso(r.tarikhBayar)}`, ids: [r.id], r, teks: t.join(' ') });
    const p = semakTempoh(r);
    if (p) isu.push({ jenis: 'TEMPOH', key: `TEMPOH|${r.id}|${iso(r.mula)}|${iso(r.tamat)}`, ids: [r.id], r, teks: p });
    // Rekod lama yang sudah diperbaharui atau selesai tidak disenaraikan semata-mata kerana tarikh bayarnya tiada.
    const sp = semakSeparuh(r);
    if (sp && !(r.dibayar > 0 && (r.status === 'DIPERBAHARUI' || r.status === 'SELESAI'))) {
      isu.push({ jenis: 'SEPARUH', key: `SEPARUH|${r.id}|${r.dibayar || ''}|${iso(r.tarikhBayar)}|${kod(r.resit)}`, ids: [r.id], r, teks: sp });
    }
  }
  const dilihat = new Set();
  for (const r of state.records) {
    for (const x of calonBerganda(r)) {
      const pair = [r.id, x.id].sort();
      const key = `BERGANDA|${pair.join('|')}`;
      if (dilihat.has(key)) continue;
      dilihat.add(key);
      const [a, b] = pair.map((id) => state.byId.get(id));
      const sama = [scase(a.jenis), a.kawasan && a.kawasan === b.kawasan ? 'kawasan sama' : '', 'tempoh hampir sama'].filter(Boolean).join(', ');
      isu.push({ jenis: 'BERGANDA', key, ids: pair, r: a, r2: b, teks: `${sama}.` });
    }
  }
  const abai = new Set(state.semakan.map((s) => s.kunci));
  const RANK = { 'TAMAT': 0, 'AKAN TAMAT': 1, 'SAH': 2 };
  const susun = (a, b) => (RANK[a.r.status] ?? 3) - (RANK[b.r.status] ?? 3) || (b.r.mula || 0) - (a.r.mula || 0);
  const aktif = isu.filter((i) => !abai.has(i.key)).sort(susun);
  const diabai = isu.filter((i) => abai.has(i.key));
  return { aktif, diabai };
}

// Maklumat yang belum diisi pada permit yang masih berjalan (bukan amaran, hanya kiraan).
export function belumLengkap() {
  const aktif = state.records.filter((r) => (r.status === 'SAH' || r.status === 'AKAN TAMAT') && r.tempoh !== 'SEKALI BAYAR');
  return {
    aktif: aktif.length,
    resit: aktif.filter((r) => !r.resit).length,
    noPermit: aktif.filter((r) => !r.noPermit).length,
    kawasan: aktif.filter((r) => !r.kawasan && !r.kedudukan).length,
  };
}

let isuCache = { at: 0, v: null };
// Bilangan isu untuk menu dan Utama (dikira semula bila data dimuat semula).
export function bilIsu() {
  if (isuCache.at !== state.loadedAt || !isuCache.v) isuCache = { at: state.loadedAt, v: senaraiIsu() };
  return isuCache.v.aktif.length;
}
