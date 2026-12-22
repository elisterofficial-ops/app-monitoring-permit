// Tab tambahan dalam Google Sheet, dicipta oleh app sendiri bila mula diperlukan:
// LOG AKTIVITI (siapa buat apa), TONG SAMPAH (rekod yang dipadam, boleh dipulihkan dalam 30 hari),
// SEMAKAN (amaran yang ditanda "bukan masalah"), PEMILIK (ejaan nama yang dipaut kepada satu pemilik)
// dan LAPORAN HARIAN (laporan pemantauan dan aktiviti anggota).
// Tab ANGGOTA (senarai anggota untuk Kehadiran) diisi oleh admin dalam Sheet; app hanya membacanya.
// Tab DAFTAR dan TETAPAN tidak diubah strukturnya.
import { sheets } from './google.js';
import { state } from './store.js';
import { DAY, str } from './util.js';

export const TAB = {
  log: { title: 'LOG AKTIVITI', masa: 0, cols: [['masa', 'Masa'], ['emel', 'Emel'], ['nama', 'Nama'], ['tindakan', 'Tindakan'], ['id', 'ID Rekod'], ['butiran', 'Butiran']] },
  tong: { title: 'TONG SAMPAH', masa: 0, cols: [['masa', 'Dipadam Pada'], ['emel', 'Emel'], ['nama', 'Nama'], ['sebab', 'Sebab'], ['id', 'ID Rekod'], ['jenis', 'Jenis Permit'], ['pemohon', 'Nama Pemohon'], ['data', 'Data']] },
  semakan: { title: 'SEMAKAN', masa: 4, cols: [['kunci', 'Kunci'], ['id', 'ID Rekod'], ['keputusan', 'Keputusan'], ['emel', 'Emel'], ['masa', 'Masa']] },
  pemilik: { title: 'PEMILIK', masa: 4, cols: [['ejaan', 'Ejaan Dalam DAFTAR'], ['utama', 'Nama Utama'], ['keputusan', 'Keputusan'], ['emel', 'Emel'], ['masa', 'Masa']] },
  // Susunan lajur ini sama dengan skrip pautan lihat sahaja (skrip-ketua/Code.gs, LAJUR_LAPORAN).
  harian: {
    title: 'LAPORAN HARIAN',
    masa: [3, 18, 19, 20],
    cols: [
      ['id', 'ID Laporan'], ['kunci', 'Kunci'], ['sumber', 'Sumber'], ['masa', 'Masa Laporan'], ['lokasi', 'Lokasi'],
      ['koordinat', 'Koordinat'], ['tujuan', 'Tujuan Pemantauan'], ['jenisAktiviti', 'Jenis Aktiviti'],
      ['penemuan', 'Keterangan Pemantauan / Butiran Aktiviti'],
      ['kesalahan', 'Kesalahan'], ['kesalahanLain', 'Kesalahan Lain'], ['tindakan', 'Tindakan'], ['kehadiran', 'Kehadiran'],
      ['gambar', 'Gambar'], ['oleh', 'Disediakan Oleh'], ['jawatan', 'Jawatan'], ['pasukan', 'Pasukan'], ['emel', 'Emel'],
      ['dicipta', 'Dicipta'], ['dikemaskini', 'Dikemas Kini'], ['dipadam', 'Dipadam Pada'], ['pemilik', 'Pemilik'],
    ],
  },
  // Sama dengan skrip pautan (LAJUR_ANGGOTA).
  anggota: { title: 'ANGGOTA', masa: [], cols: [['nama', 'Nama'], ['jawatan', 'Jawatan'], ['pasukan', 'Pasukan'], ['peranan', 'Peranan Dalam Laporan']] },
};

// Tab kecil yang dibaca setiap kali data dimuat. LOG AKTIVITI dibaca bila skrinnya dibuka sahaja.
export const TAB_MUAT = ['tong', 'semakan', 'pemilik'];

export const TONG_HARI = 30;

export const petik = (title) => `'${title.replace(/'/g, "''")}'`;
export const julat = (key) => `${petik(TAB[key].title)}!A1:Z`;

// Masa tempatan sebagai nombor siri Sheets (hari sejak 30/12/1899, pecahan untuk jam).
export function siriSekarang() {
  const n = new Date();
  return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes(), n.getSeconds()) / DAY + 25569;
}

// Nombor siri ke Date. Waktu tempatan disimpan dalam medan UTC, sama seperti tarikh lain dalam app.
export const dariSiri = (n) => (typeof n === 'number' && n > 0 ? new Date(Math.round((n - 25569) * DAY)) : null);

const demoX = () => {
  if (!state._demoRaw.x) state._demoRaw.x = {};
  return state._demoRaw.x;
};

const adaTab = (title) => !!(state.meta && state.meta.sheets.some((s) => s.properties.title === title));

function tabId(title) {
  const s = state.meta && state.meta.sheets.find((x) => x.properties.title === title);
  return s ? s.properties.sheetId : null;
}

// Baris mentah ke objek ikut tajuk lajur. Baris kosong dilangkau. `row` ialah nombor baris dalam Sheet.
export function bacaBaris(key, values) {
  const t = TAB[key];
  const v = values || [];
  const h = (v[0] || []).map((x) => str(x).toLowerCase());
  const idx = t.cols.map(([, name], j) => { const i = h.indexOf(name.toLowerCase()); return i >= 0 ? i : (h.length ? -1 : j); });
  const out = [];
  for (let i = 1; i < v.length; i++) {
    const row = v[i] || [];
    if (!row.some((x) => x !== '' && x != null)) continue;
    const o = { row: i + 1 };
    t.cols.forEach(([k], j) => { o[k] = idx[j] >= 0 && row[idx[j]] != null ? row[idx[j]] : ''; });
    out.push(o);
  }
  return out;
}

// Nilai sel: teks yang nampak seperti nombor atau formula disimpan sebagai teks.
function sel(v) {
  if (v == null) return '';
  if (typeof v === 'number') return v;
  const s = String(v);
  if (/^[=+\-@]/.test(s) || /^[\d\s.,/:()-]+$/.test(s)) return `'${s}`;
  return s;
}

// Cipta tab jika belum ada: baris tajuk tebal dan beku, lajur masa dalam format tarikh dan jam.
async function pastikanTab(key) {
  const t = TAB[key];
  if (state.demo) {
    const x = demoX();
    if (!x[key]) x[key] = [t.cols.map((c) => c[1])];
    return;
  }
  if (adaTab(t.title)) return;
  state.meta = await sheets.meta(state.sheetId);
  if (adaTab(t.title)) return;
  let sid;
  try {
    const res = await sheets.batchUpdate(state.sheetId, [{ addSheet: { properties: { title: t.title, gridProperties: { frozenRowCount: 1 } } } }]);
    sid = res.replies[0].addSheet.properties.sheetId;
  } catch (e) {
    // Pengguna lain mungkin baru mencipta tab yang sama.
    state.meta = await sheets.meta(state.sheetId);
    if (adaTab(t.title)) return;
    throw e;
  }
  await sheets.batchValues(state.sheetId, [{ range: `${petik(t.title)}!A1`, values: [t.cols.map((c) => c[1])] }]);
  await sheets.batchUpdate(state.sheetId, [
    { repeatCell: { range: { sheetId: sid, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } },
    ...[].concat(t.masa).map((c) => ({ repeatCell: { range: { sheetId: sid, startRowIndex: 1, startColumnIndex: c, endColumnIndex: c + 1 }, cell: { userEnteredFormat: { numberFormat: { type: 'DATE_TIME', pattern: 'dd/mm/yyyy hh:mm' } } }, fields: 'userEnteredFormat.numberFormat' } })),
  ]).catch(() => {});
  state.meta = await sheets.meta(state.sheetId);
}

export async function tambahBaris(key, objs) {
  if (!objs.length) return;
  await pastikanTab(key);
  const t = TAB[key];
  const rows = objs.map((o) => t.cols.map(([k]) => sel(o[k])));
  if (state.demo) { demoX()[key].push(...rows.map((r) => r.map((v) => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v)))); return; }
  await sheets.append(state.sheetId, `${petik(t.title)}!A1`, rows);
}

// Tulis semula satu baris (nombor baris dalam Sheet) dengan nilai baharu.
export async function ubahBaris(key, row, obj) {
  const t = TAB[key];
  const vals = t.cols.map(([k]) => sel(obj[k]));
  if (state.demo) {
    demoX()[key][row - 1] = vals.map((v) => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v));
    return;
  }
  await sheets.batchValues(state.sheetId, [{ range: `${petik(t.title)}!A${row}`, values: [vals] }]);
}

export async function bacaTab(key) {
  const t = TAB[key];
  if (state.demo) return bacaBaris(key, demoX()[key] || []);
  if (!adaTab(t.title)) {
    state.meta = await sheets.meta(state.sheetId);
    if (!adaTab(t.title)) return [];
  }
  const res = await sheets.batchGet(state.sheetId, [julat(key)]);
  return bacaBaris(key, res.valueRanges[0].values || []);
}

// Buang baris yang dipilih. Tab dibaca semula dahulu supaya nombor baris tepat walaupun orang lain baru menulis.
export async function buangBaris(key, pilih) {
  const t = TAB[key];
  if (state.demo) {
    const v = demoX()[key];
    if (!v) return 0;
    const buang = new Set(bacaBaris(key, v).filter(pilih).map((r) => r.row));
    demoX()[key] = v.filter((_, i) => !buang.has(i + 1));
    return buang.size;
  }
  const rows = (await bacaTab(key)).filter(pilih);
  if (!rows.length) return 0;
  const sid = tabId(t.title);
  const reqs = rows.map((r) => r.row).sort((a, b) => b - a).map((n) => ({
    deleteDimension: { range: { sheetId: sid, dimension: 'ROWS', startIndex: n - 1, endIndex: n } },
  }));
  await sheets.batchUpdate(state.sheetId, reqs);
  return rows.length;
}

// ---------- Log aktiviti ----------

let logCache = null;

// Catat tindakan. Kegagalan menulis log tidak menggagalkan tindakan asal.
export async function catat(entri) {
  if (state.ketua || !entri.length) return;
  const u = state.user || {};
  const masa = siriSekarang();
  logCache = null;
  try {
    await tambahBaris('log', entri.map((e) => ({ masa, emel: u.email || '', nama: u.name || '', tindakan: e.tindakan, id: e.id || '', butiran: e.butiran || '' })));
  } catch (err) {
    console.warn('Log aktiviti tidak dapat ditulis', err);
  }
}

// Log terbaru dahulu. Disimpan sebentar supaya tukar penapis tidak membaca Sheet semula.
export async function bacaLog({ segar = false } = {}) {
  if (!segar && logCache && Date.now() - logCache.at < 60000) return logCache.rows;
  const rows = (await bacaTab('log')).map((r) => ({ ...r, id: str(r.id).toUpperCase(), tindakan: str(r.tindakan).toUpperCase(), bila: dariSiri(r.masa) }));
  rows.sort((a, b) => (b.masa || 0) - (a.masa || 0) || b.row - a.row);
  logCache = { at: Date.now(), rows };
  return rows;
}

// ---------- Tong sampah ----------

const kunciRawak = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function dataTong(x) {
  try { return JSON.parse(x.data); } catch { return null; }
}

// Data tab yang dibaca bersama DAFTAR: tong sampah, semakan yang diabaikan dan pautan nama pemilik.
export function muatTambahan(x = {}) {
  state.tong = bacaBaris('tong', x.tong).map((t) => ({ ...t, id: str(t.id).toUpperCase(), d: dataTong(t), bila: dariSiri(t.masa) }))
    .filter((t) => t.d && t.d.rec);
  state.semakan = bacaBaris('semakan', x.semakan).map((s) => ({ ...s, kunci: str(s.kunci) }));
  state.pemilik = bacaBaris('pemilik', x.pemilik).map((p) => ({ ...p, ejaan: str(p.ejaan), utama: str(p.utama), keputusan: str(p.keputusan).toUpperCase() }));
}

// Simpan rekod ke tong sebelum dibuang dari DAFTAR. rec: medan input rekod (tarikh sebagai yyyy-mm-dd).
export async function keTong(list, sebab) {
  const u = state.user || {};
  const masa = siriSekarang();
  const items = list.map(({ rec, refs }) => ({
    masa, emel: u.email || '', nama: u.name || '', sebab: sebab || '', id: rec.id, jenis: rec.jenis, pemohon: rec.nama,
    data: JSON.stringify({ k: kunciRawak(), rec, refs }),
  }));
  await tambahBaris('tong', items);
  return items.map((i) => ({ ...i, d: JSON.parse(i.data), bila: dariSiri(masa) }));
}

export function buangDariTong(items) {
  const keys = new Set(items.map((t) => t.d && t.d.k).filter(Boolean));
  return buangBaris('tong', (x) => keys.has((dataTong(x) || {}).k));
}

// Rekod lebih 30 hari dalam tong dibuang terus. Dijalankan sekali-sekala selepas data dimuat.
export async function bersihTong() {
  const had = siriSekarang() - TONG_HARI;
  const lama = state.tong.filter((t) => typeof t.masa === 'number' && t.masa < had);
  if (!lama.length) return 0;
  const n = await buangDariTong(lama);
  state.tong = state.tong.filter((t) => !lama.includes(t));
  if (n) await catat(lama.map((t) => ({ tindakan: 'BUANG TERUS', id: t.id, butiran: `Dibuang sendiri selepas ${TONG_HARI} hari dalam Tong sampah` })));
  return n;
}

export const bakiHari = (t) => (typeof t.masa === 'number' ? Math.max(0, Math.ceil(t.masa + TONG_HARI - siriSekarang())) : TONG_HARI);
