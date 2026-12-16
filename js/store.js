// Data app: baca dari Google Sheet (DAFTAR dan TETAPAN), kira ringkasan, dan tulis rekod.
// Lajur dikenal pasti ikut tajuk, jadi susunan lajur dalam Sheet boleh berubah.
import { sheets, drive } from './google.js';
import {
  toDate, numOrNull, str, today, addDays, addMonths, diffDays, fmtLong, dayName, norm, isoDate, toNum, driveId, fromIso, fmtDate, fmtRM, scase,
} from './util.js';
import { permitNumbers } from './imbas.js';
import { ambilDataKetua } from './ketua.js';
import {
  TAB, TAB_MUAT, julat, muatTambahan, catat, keTong, buangDariTong, bersihTong, tambahBaris, buangBaris, siriSekarang,
} from './tab.js';

const DAFTAR = 'DAFTAR';
const TETAPAN = 'TETAPAN';

export const state = {
  demo: false,
  sheetId: '',
  sheetTitle: '',
  meta: null,
  user: null,
  ownerEmail: '',
  role: 'LIHAT',
  ketua: null,
  cols: {},
  tcols: {},
  scols: {},
  records: [],
  byId: new Map(),
  renewals: new Map(),
  tetapan: { jenis: [], kawasan: [], settings: [], units: [], users: [] },
  tong: [],
  semakan: [],
  pemilik: [],
  loadedAt: 0,
  offline: false,
  versi: '', // versi fail Sheet (Drive) semasa data dimuat
  tanda: '', // cap ringkas kandungan data, untuk tahu sama ada data benar-benar berubah
};

const COLS = {
  id: ['ID Rekod'],
  jenis: ['Jenis Permit'],
  tempoh: ['Jenis Tempoh'],
  noPermit: ['No. Permit'],
  idLama: ['ID Rekod Terdahulu', 'No. Permit Terdahulu'],
  nama: ['Nama Pemohon / Syarikat', 'Nama Pemohon', 'Nama Syarikat'],
  pengurus: ['Nama Pengurus Premis', 'Nama Pengurus'],
  alamat: ['Alamat'],
  telefon: ['No. Telefon'],
  kawasan: ['Kawasan'],
  kedudukan: ['Kedudukan Petak / Lokasi', 'Kedudukan'],
  kuantiti: ['Kuantiti'],
  k10: ['Khemah 10x10 (bil.)'],
  k20: ['Khemah 20x20 (bil.)'],
  hiburan: ['Hiburan (bil.)'],
  mula: ['Tarikh Mula'],
  tamat: ['Tarikh Tamat'],
  kadarKhas: ['Kadar Khas (RM)'],
  dibayar: ['Jumlah Dibayar (RM)'],
  tarikhBayar: ['Tarikh Bayar'],
  resit: ['No. Resit'],
  koordinat: ['Koordinat (lat, long)', 'Koordinat'],
  permitAsal: ['Permit Asal (pautan)', 'Permit Asal'],
  gambarLokasi: ['Gambar Lokasi (pautan)', 'Gambar Lokasi'],
  catatan: ['Catatan'],
  status: ['Status'],
  baki: ['Baki Hari'],
  tempohHari: ['Tempoh (Hari)'],
  tempohBulan: ['Tempoh (Bulan)'],
  unitKuantiti: ['Unit Kuantiti'],
  asasKadar: ['Asas Kadar'],
  kadar: ['Kadar Digunakan (RM)'],
  jumlah: ['Jumlah Keseluruhan (RM)', 'Jumlah Sepatutnya (RM)', 'Jumlah Keseluruhan'],
  unit: ['Unit Bahagian'],
};

// Lajur yang diisi oleh pengguna. Lajur lain dikira oleh formula dalam Sheet.
export const INPUT_KEYS = [
  'id', 'jenis', 'tempoh', 'noPermit', 'idLama', 'nama', 'pengurus', 'alamat', 'telefon', 'kawasan', 'kedudukan',
  'kuantiti', 'k10', 'k20', 'hiburan', 'mula', 'tamat', 'kadarKhas', 'dibayar', 'tarikhBayar', 'resit', 'koordinat',
  'permitAsal', 'gambarLokasi', 'catatan',
];
// Nama medan untuk log aktiviti, import dan semakan.
export const LABEL = {
  id: 'ID rekod', jenis: 'Jenis permit', tempoh: 'Jenis tempoh', noPermit: 'No. permit', idLama: 'ID rekod terdahulu', nama: 'Nama',
  pengurus: 'Pengurus premis', alamat: 'Alamat', telefon: 'No. telefon', kawasan: 'Kawasan', kedudukan: 'Kedudukan', kuantiti: 'Kuantiti',
  k10: 'Khemah 10x10', k20: 'Khemah 20x20', hiburan: 'Hiburan', mula: 'Tarikh mula', tamat: 'Tarikh tamat', kadarKhas: 'Kadar khas',
  dibayar: 'Jumlah dibayar', tarikhBayar: 'Tarikh bayar', resit: 'No. resit', koordinat: 'Koordinat', permitAsal: 'Permit asal',
  gambarLokasi: 'Gambar lokasi', catatan: 'Catatan',
};
const DATE_KEYS = new Set(['mula', 'tamat', 'tarikhBayar']);
const NUM_KEYS = new Set(['kuantiti', 'k10', 'k20', 'hiburan', 'kadarKhas', 'dibayar', 'baki', 'tempohHari', 'tempohBulan', 'kadar', 'jumlah']);

const TCOLS = {
  jenis: ['Jenis Permit'],
  unitKuantiti: ['Unit Kuantiti'],
  asasKadar: ['Asas Kadar'],
  kadarStandard: ['Kadar Standard (RM)', 'Kadar Standard'],
  unit: ['Unit Bahagian'],
  kod: ['Kod ID'],
  kadarHarian: ['Kadar Harian (RM)', 'Kadar Harian'],
  namaSurat: ['Nama Dalam Surat'],
  kawasan: ['Kawasan'],
  label: ['Tetapan'],
  nilai: ['Nilai'],
  senaraiUnit: ['Senarai Unit'],
  email: ['Emel Pengguna APP', 'Emel Pengguna'],
  namaPengguna: ['Nama'],
  peranan: ['Peranan'],
};

const hnorm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

function mapHeaders(row, spec) {
  const hs = (row || []).map(hnorm);
  const idx = {};
  for (const [k, names] of Object.entries(spec)) {
    for (const n of names) {
      const i = hs.indexOf(hnorm(n));
      if (i >= 0) { idx[k] = i; break; }
    }
  }
  return idx;
}

export function colLetter(i) {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function cellText(v) {
  if (typeof v === 'number') return String(v);
  return str(v);
}

function phoneText(v) {
  if (typeof v === 'number') {
    const s = String(v);
    return s.startsWith('6') ? s : '0' + s;
  }
  return str(v);
}

function parseRecord(row, i, c) {
  const g = (k) => (c[k] != null ? row[c[k]] : '');
  const r = { row: i + 1 };
  for (const k of Object.keys(COLS)) {
    const v = g(k);
    if (DATE_KEYS.has(k)) r[k] = toDate(v);
    else if (NUM_KEYS.has(k)) r[k] = numOrNull(v);
    else if (k === 'telefon') r[k] = phoneText(v);
    else r[k] = cellText(v);
  }
  r.id = r.id.toUpperCase();
  r.idLama = r.idLama.toUpperCase();
  r.jenis = r.jenis.toUpperCase();
  r.tempoh = r.tempoh.toUpperCase();
  r.status = r.status.toUpperCase();
  r.kawasan = r.kawasan.toUpperCase();
  return r;
}

function warnDays() {
  return toNum(setting('amaran')) || 30;
}

// Dipakai bila formula Sheet tiada (mod demo, atau rekod baru sebelum dimuat semula).
function computeDerived(r) {
  const t = today();
  r.baki = r.tamat ? diffDays(t, r.tamat) : null;
  if (state.renewals.has(r.id)) r.status = 'DIPERBAHARUI';
  else if (isRekod(r.jenis)) r.status = 'REKOD';
  else if (r.tempoh === 'SEKALI BAYAR') r.status = 'SAH';
  else if (!r.tamat) r.status = 'TIADA TARIKH';
  else if (r.tempoh === 'BERMUSIM') r.status = r.baki >= 0 ? 'SAH' : 'SELESAI';
  else if (r.baki < 0) r.status = 'TAMAT';
  else if (r.baki <= warnDays()) r.status = 'AKAN TAMAT';
  else r.status = 'SAH';
  const info = jenisInfo(r.jenis);
  if (!r.unit && info) r.unit = info.unit;
  if (r.mula && r.tamat) {
    r.tempohHari = diffDays(r.mula, r.tamat) + 1;
    r.tempohBulan = Math.round(r.tempohHari / 30.4375);
  }
  if (r.jumlah == null) {
    const a = anggaran(r);
    r.jumlah = a ? a.total : null;
  }
}

function ingest(d, t, s) {
  const c = mapHeaders(d[0], COLS);
  if (c.id == null || c.nama == null) {
    throw new Error('Tajuk lajur DAFTAR tidak dikenali. Lajur "ID Rekod" dan "Nama Pemohon / Syarikat" diperlukan.');
  }
  state.cols = c;
  parseTetapan(t);
  const recs = [];
  for (let i = 1; i < d.length; i++) {
    const r = parseRecord(d[i] || [], i, c);
    if (r.id) recs.push(r);
  }
  state.records = recs;
  state.byId = new Map(recs.map((r) => [r.id, r]));
  state.renewals = new Map();
  for (const r of recs) if (r.idLama && state.byId.has(r.idLama)) state.renewals.set(r.idLama, r);
  for (const r of recs) {
    // Status DIPERBAHARUI ikut pautan semasa (sama seperti formula Sheet), contohnya selepas rekod dipulihkan.
    const putus = r.status === 'DIPERBAHARUI' && !state.renewals.has(r.id);
    if (!r.status || c.status == null || putus) computeDerived(r);
    else if (state.renewals.has(r.id)) r.status = 'DIPERBAHARUI';
  }
}

function parseTetapan(t) {
  const c = mapHeaders(t[0], TCOLS);
  state.tcols = c;
  const g = (row, k) => (c[k] != null ? row[c[k]] : '');
  const out = { jenis: [], kawasan: [], settings: [], units: [], users: [] };
  state._tRaw = t;
  for (let i = 1; i < t.length; i++) {
    const row = t[i] || [];
    const j = str(g(row, 'jenis'));
    if (j) {
      out.jenis.push({
        row: i + 1,
        jenis: j.toUpperCase(),
        unitKuantiti: str(g(row, 'unitKuantiti')),
        asasKadar: str(g(row, 'asasKadar')).toUpperCase(),
        kadarStandard: numOrNull(g(row, 'kadarStandard')),
        unit: str(g(row, 'unit')),
        kod: str(g(row, 'kod')).toUpperCase(),
        kadarHarian: numOrNull(g(row, 'kadarHarian')),
        namaSurat: str(g(row, 'namaSurat')),
      });
    }
    const k = str(g(row, 'kawasan'));
    if (k) out.kawasan.push(k.toUpperCase());
    const lb = str(g(row, 'label'));
    if (lb) out.settings.push({ label: lb, value: g(row, 'nilai'), row: i + 1 });
    const u = str(g(row, 'senaraiUnit'));
    if (u) out.units.push(u);
    const e = str(g(row, 'email'));
    if (e.includes('@')) out.users.push({ row: i + 1, email: e.toLowerCase(), nama: str(g(row, 'namaPengguna')), peranan: str(g(row, 'peranan')).toUpperCase() });
  }
  state.tetapan = out;
}

export function setting(key) {
  const k = norm(key);
  const s = state.tetapan.settings.find((x) => norm(x.label).includes(k));
  return s ? s.value : '';
}

export const jenisInfo = (j) => state.tetapan.jenis.find((x) => x.jenis === String(j || '').toUpperCase());

// Jenis untuk rekod hasil sahaja (Asas Kadar REKOD dalam TETAPAN, contoh LPKP): tiada tarikh tamat dan tiada surat.
export const isRekod = (j) => (jenisInfo(j) || {}).asasKadar === 'REKOD';

function resolveRole(email) {
  const e = String(email || '').toLowerCase();
  if (state.ketua) return 'KETUA';
  if (state.demo) return 'ADMIN';
  if (state.ownerEmail && e === state.ownerEmail.toLowerCase()) return 'ADMIN';
  const u = state.tetapan.users.find((x) => x.email === e);
  if (u) return u.peranan || 'FOCAL PERSON';
  return state.tetapan.users.length ? 'LIHAT' : 'ADMIN';
}

export const canEdit = () => !state.ketua && (state.role === 'ADMIN' || state.role === 'FOCAL PERSON');

// ---------- Muat data ----------

const cacheKey = () => `amp-cache:${state.sheetId}`;

function saveCache(raw) {
  try { localStorage.setItem(cacheKey(), JSON.stringify(raw)); } catch {}
}

export function hasCache() {
  try { return !!localStorage.getItem(cacheKey()); } catch { return false; }
}

function applyRaw(raw) {
  ingest(raw.d, raw.t, raw.s);
  muatTambahan(raw.x || {});
  state.user = raw.user;
  state.ownerEmail = raw.ownerEmail || '';
  state.sheetTitle = raw.title || '';
  state.loadedAt = raw.loadedAt || Date.now();
  state.role = resolveRole(state.user && state.user.email);
}

export function loadCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(cacheKey()) || 'null');
    if (!raw) return false;
    applyRaw(raw);
    state.offline = true;
    return true;
  } catch {
    return false;
  }
}

// Pautan ketua: data lihat sahaja dari skrip Google.
async function loadKetua() {
  const j = await ambilDataKetua(state.ketua);
  const raw = { d: j.d, t: j.t, s: [], user: { email: '', name: 'Paparan lihat sahaja', photo: '' }, ownerEmail: '', title: j.title || '', loadedAt: Date.now() };
  applyRaw(raw);
  state.tanda = capData(raw);
  state.offline = false;
  saveCache(raw);
}

// Cap ringkas (djb2) kandungan data mentah.
function capData(raw) {
  const s = JSON.stringify([raw.d, raw.t, raw.x || {}]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h >>> 0}`;
}

// Muat yang bermula lebih awal tidak boleh menimpa data dari muat yang lebih baru
// (contohnya semakan data langsung yang perlahan selesai selepas awak sendiri menyimpan rekod).
let muatKe = 0;
let muatDipakai = 0;

export async function load() {
  if (state.ketua) return loadKetua();
  if (state.demo) return loadDemo();
  const no = ++muatKe;
  const id = state.sheetId;
  // Versi dibaca sebelum data, jadi data yang dimuat sekurang-kurangnya sebaru versi ini.
  const [meta, fv] = await Promise.all([sheets.meta(id), drive.file(id, 'version').catch(() => null)]);
  state.meta = meta;
  const titles = meta.sheets.map((x) => x.properties.title);
  if (!titles.includes(DAFTAR) || !titles.includes(TETAPAN)) {
    throw new Error('Google Sheet ini tiada tab DAFTAR dan TETAPAN. Semak pautan Sheet.');
  }
  const extra = TAB_MUAT.filter((k) => titles.includes(TAB[k].title));
  const ranges = [`${DAFTAR}!A1:AZ`, `${TETAPAN}!A1:Z`, ...extra.map(julat)];
  const needUser = !state.user;
  const [vals, about, file] = await Promise.all([
    sheets.batchGet(id, ranges),
    needUser ? drive.about() : Promise.resolve(null),
    state.ownerEmail ? Promise.resolve(null) : drive.file(id, 'owners(emailAddress)').catch(() => null),
  ]);
  if (about) {
    state.user = { email: about.user.emailAddress, name: about.user.displayName || '', photo: about.user.photoLink || '' };
    try { localStorage.setItem('amp-email', state.user.email); } catch {}
  }
  if (file && file.owners && file.owners[0]) state.ownerEmail = file.owners[0].emailAddress;
  const v = vals.valueRanges.map((x) => x.values || []);
  const x = {};
  extra.forEach((k, i) => { x[k] = v[2 + i]; });
  const raw = { d: v[0], t: v[1], s: [], x, user: state.user, ownerEmail: state.ownerEmail, title: meta.properties.title, loadedAt: Date.now() };
  if (no < muatDipakai) return;
  muatDipakai = no;
  applyRaw(raw);
  state.versi = (fv && fv.version) || '';
  state.tanda = capData(raw);
  state.offline = false;
  saveCache(raw);
  jadualBersih();
}

// Versi fail Sheet dari Drive. Nombor ini naik setiap kali sesiapa menulis ke Sheet, jadi ia cara murah
// (satu permintaan kecil) untuk tahu sama ada ada data baharu tanpa membaca seluruh DAFTAR.
export async function versiSheet() {
  if (state.demo) return String(state._demoVer || 0);
  const f = await drive.file(state.sheetId, 'version');
  return (f && f.version) || '';
}

// Tong sampah dibersihkan sekali-sekala (rekod lebih 30 hari), oleh admin atau focal person, di belakang.
function jadualBersih() {
  if (!canEdit() || !state.tong.length) return;
  const KEY = `amp-tong-bersih:${state.sheetId}`;
  try { if (Date.now() - Number(localStorage.getItem(KEY) || 0) < 12 * 3600000) return; localStorage.setItem(KEY, String(Date.now())); } catch {}
  bersihTong().catch((e) => console.warn('Tong sampah tidak dapat dibersihkan', e));
}

async function loadDemo() {
  if (!state._demoRaw) {
    const res = await fetch('__demo/data.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('Data demo tiada.');
    state._demoRaw = await res.json();
    if (!state._demoRaw.x) state._demoRaw.x = {};
  }
  const raw = state._demoRaw;
  applyRaw({ ...raw, loadedAt: Date.now() });
  state.versi = String(state._demoVer || 0);
  state.tanda = capData(raw);
  state.offline = false;
}

// ---------- Ringkasan ----------

export function counts() {
  const c = { 'SAH': 0, 'AKAN TAMAT': 0, 'TAMAT': 0 };
  for (const r of state.records) if (c[r.status] != null) c[r.status]++;
  return c;
}

export function perhatian() {
  const akan = state.records.filter((r) => r.status === 'AKAN TAMAT').sort((a, b) => (a.baki ?? 0) - (b.baki ?? 0));
  const tamat = state.records.filter((r) => r.status === 'TAMAT').sort((a, b) => (b.tamat || 0) - (a.tamat || 0));
  return [...tamat, ...akan];
}

export function years() {
  const ys = new Set([today().getUTCFullYear()]);
  for (const r of state.records) if (r.tarikhBayar) ys.add(r.tarikhBayar.getUTCFullYear());
  return [...ys].sort((a, b) => b - a);
}

export function hasil(year) {
  const months = Array(12).fill(0);
  const byUnit = new Map(state.tetapan.units.map((u) => [u, 0]));
  const byJenis = new Map();
  const unitJenis = new Map(); // unit -> Map(jenis -> jumlah setahun)
  const monthUnit = Array.from({ length: 12 }, () => new Map()); // bulan -> Map(unit -> { total, jenis: Map })
  let total = 0;
  let count = 0;
  for (const r of state.records) {
    if (!r.tarikhBayar || r.tarikhBayar.getUTCFullYear() !== year || !r.dibayar) continue;
    const v = r.dibayar;
    months[r.tarikhBayar.getUTCMonth()] += v;
    total += v;
    count++;
    const u = r.unit || (jenisInfo(r.jenis) || {}).unit || 'Lain-lain';
    byUnit.set(u, (byUnit.get(u) || 0) + v);
    byJenis.set(r.jenis, (byJenis.get(r.jenis) || 0) + v);
    const uj = unitJenis.get(u) || new Map();
    uj.set(r.jenis, (uj.get(r.jenis) || 0) + v);
    unitJenis.set(u, uj);
    const bulan = monthUnit[r.tarikhBayar.getUTCMonth()];
    const mu = bulan.get(u) || { total: 0, jenis: new Map() };
    mu.total += v;
    mu.jenis.set(r.jenis, (mu.jenis.get(r.jenis) || 0) + v);
    bulan.set(u, mu);
  }
  return { months, byUnit, byJenis, unitJenis, monthUnit, total, count };
}

export function chain(r) {
  const seen = new Set([r.id]);
  const prev = [];
  let p = r;
  while (p.idLama && state.byId.has(p.idLama) && !seen.has(p.idLama)) {
    p = state.byId.get(p.idLama);
    seen.add(p.id);
    prev.push(p);
  }
  const next = [];
  let n = r;
  while ((n = state.renewals.get(n.id)) && !seen.has(n.id)) {
    seen.add(n.id);
    next.push(n);
  }
  return { prev, next };
}

// Kumpul rekod ikut jenis permit, ikut susunan jenis dalam TETAPAN. Jenis yang tiada dalam TETAPAN di hujung.
// Setiap kumpulan mengekalkan susunan rekod yang diberi.
export function groupByJenis(rows) {
  const order = state.tetapan.jenis.map((x) => x.jenis);
  const rank = (j) => { const i = order.indexOf(j); return i < 0 ? 999 : i; };
  const m = new Map();
  for (const r of rows) {
    const k = r.jenis || 'TIADA JENIS';
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return [...m.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
    .map(([jenis, list]) => ({ jenis, rows: list }));
}

// Permit lain atas nama yang serupa: satu nama ialah permulaan nama yang lain, tanpa SDN, BHD, PLT atau BERHAD.
// Contoh: "SEN SEN" sepadan dengan "SEN SEN DEPARTMENTAL STORE SDN BHD". Sejarah pembaharuan rekod ini dan
// rekod lama yang sudah diperbaharui tidak disenaraikan.
const BUANG_NAMA = new Set(['SDN', 'BHD', 'PLT', 'BERHAD']);
const tokNama = (n) => String(n || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter((t) => t && !BUANG_NAMA.has(t));
const awalan = (a, b) => a.length <= b.length && a.every((t, i) => t === b[i]);

export function namaSerupa(r, limit = 8) {
  const a = tokNama(r.nama);
  if (a.join('').length < 4) return [];
  const { prev, next } = chain(r);
  const skip = new Set([r.id, ...prev.map((x) => x.id), ...next.map((x) => x.id)]);
  const RANK = { 'TAMAT': 0, 'AKAN TAMAT': 1, 'SAH': 2 };
  return state.records
    .filter((x) => !skip.has(x.id) && x.nama && x.status !== 'DIPERBAHARUI')
    .filter((x) => { const b = tokNama(x.nama); return b.length && (awalan(a, b) || awalan(b, a)); })
    .sort((x, y) => (RANK[x.status] ?? 3) - (RANK[y.status] ?? 3) || (y.tamat || y.mula || 0) - (x.tamat || x.mula || 0))
    .slice(0, limit);
}

// Pemohon kerap: dikumpul ikut nama, rekod terbaru dahulu.
export function frequent(limit = 8) {
  const m = new Map();
  for (const r of state.records) {
    const k = norm(r.nama);
    if (!k) continue;
    const e = m.get(k) || { nama: r.nama, count: 0, latest: r };
    e.count++;
    if ((r.mula || 0) > (e.latest.mula || 0)) e.latest = r;
    m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || (b.latest.mula || 0) - (a.latest.mula || 0)).slice(0, limit);
}

export const shortName = (nama) =>
  String(nama || '').replace(/\b(SDN\.?\s*BHD\.?|BHD|PLT|ENTERPRISE|MARKETING|TRADING|\(.*?\))/gi, '').replace(/\s+/g, ' ').trim();

// Anggaran jumlah keseluruhan, sama dengan formula lajur Jumlah Keseluruhan dalam DAFTAR.
export function anggaran(f) {
  const info = jenisInfo(f.jenis) || {};
  const bermusim = f.tempoh === 'BERMUSIM';
  const sekali = f.tempoh === 'SEKALI BAYAR';
  const asas = bermusim ? 'SEHARI' : sekali ? 'SEKALI' : info.asasKadar || '';
  const kadar = f.kadarKhas || (bermusim ? info.kadarHarian : info.kadarStandard) || 0;
  if (!kadar) return null;
  if (sekali) {
    const q = f.kuantiti || 1;
    return { total: q * kadar, ket: `${q} ${info.unitKuantiti || 'unit'} × RM${kadar}, sekali bayar` };
  }
  if (!f.mula || !f.tamat || f.tamat < f.mula) return null;
  const hari = diffDays(f.mula, f.tamat) + 1;
  const bulan = Math.round(hari / 30.4375);
  const qty = f.kuantiti || 1;
  const unitQ = info.unitKuantiti || 'unit';
  let total;
  let ket;
  if (asas === 'SEHARI') {
    const r10 = toNum(setting('khemah 10'));
    const r20 = toNum(setting('khemah 20'));
    const rh = toNum(setting('hiburan sehari'));
    const extra = (f.k10 || 0) * r10 + (f.k20 || 0) * r20 + (f.hiburan || 0) * rh;
    total = (qty * kadar + extra) * hari;
    ket = `${qty} ${unitQ} × RM${kadar}${extra ? ` + RM${extra} tambahan` : ''} × ${hari} hari`;
  } else if (asas === 'SEBULAN') {
    total = qty * kadar * bulan;
    ket = `${qty} ${unitQ} × RM${kadar} × ${bulan} bulan`;
  } else if (asas === 'SETAHUN') {
    total = (qty * kadar * bulan) / 12;
    ket = `${qty} ${unitQ} × RM${kadar} setahun × ${bulan} bulan`;
  } else {
    total = qty * kadar;
    ket = `${qty} ${unitQ} × RM${kadar}`;
  }
  return { total, ket };
}

// ---------- Tulis ----------

function encodeCell(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date) return isoDate(v);
  if (typeof v === 'number') return v;
  const s = String(v);
  if (/^[=+\-@]/.test(s) || /^[\d\s.,/:()-]+$/.test(s)) return "'" + s;
  return s;
}

async function freshIds() {
  const res = await sheets.batchGet(state.sheetId, [`${DAFTAR}!A1:A`]);
  return (res.valueRanges[0].values || []).map((r) => str(r[0]).toUpperCase());
}

export function nextId(jenis, mula, ids) {
  const info = jenisInfo(jenis);
  const kod = (info && info.kod) || String(jenis || 'PMT').replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase();
  const y = (mula || today()).getUTCFullYear();
  const prefix = `${kod}-${y}-`;
  let max = 0;
  for (const id of ids) {
    if (id.startsWith(prefix)) {
      const n = parseInt(id.slice(prefix.length), 10);
      if (n > max) max = n;
    }
  }
  return prefix + String(max + 1).padStart(3, '0');
}

function cellRanges(row, data) {
  return INPUT_KEYS.filter((k) => k in data && state.cols[k] != null).map((k) => ({
    range: `${DAFTAR}!${colLetter(state.cols[k])}${row}`,
    values: [[encodeCell(data[k])]],
  }));
}

// Teks nilai untuk log aktiviti.
function nilaiTeks(k, v) {
  if (v == null || v === '') return '(kosong)';
  if (v instanceof Date) return fmtDate(v);
  if (k === 'dibayar' || k === 'kadarKhas') return fmtRM(v);
  if (k === 'permitAsal' || k === 'gambarLokasi') return 'pautan gambar';
  const s = String(v).replace(/\s+/g, ' ');
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
}

const samaNilai = (a, b) => {
  if (a instanceof Date || b instanceof Date) return (a ? +a : null) === (b ? +b : null);
  return String(a ?? '') === String(b ?? '');
};

export function bezaTeks(r, changes) {
  return Object.entries(changes)
    .filter(([k, v]) => k !== 'id' && INPUT_KEYS.includes(k) && !samaNilai(r ? r[k] : '', v))
    .map(([k, v]) => `${LABEL[k] || k}: ${nilaiTeks(k, r ? r[k] : '')} → ${nilaiTeks(k, v)}`)
    .join('; ');
}

// Mod demo: tulis terus ke data mentah (format sama seperti Sheet), kemudian kira semula.
const TERBITAN = ['status', 'baki', 'tempohHari', 'tempohBulan', 'kadar', 'jumlah'];
function demoTulis(row, data, baru = false) {
  const set = (k, v) => {
    const c = state.cols[k];
    if (c == null) return;
    while (row.length <= c) row.push('');
    row[c] = v instanceof Date ? fmtDate(v) : v == null ? '' : v;
  };
  for (const [k, v] of Object.entries(data)) if (INPUT_KEYS.includes(k)) set(k, v);
  for (const k of TERBITAN) set(k, '');
  if (baru) {
    const info = jenisInfo(data.jenis) || {};
    set('unitKuantiti', info.unitKuantiti || '');
    set('asasKadar', info.asasKadar || '');
  }
}
function demoBaris(id) {
  const d = state._demoRaw.d;
  const i = state.cols.id;
  return d.find((row, n) => n > 0 && String(row[i] || '').toUpperCase() === id);
}
const demoMuat = () => { applyRaw({ ...state._demoRaw, loadedAt: Date.now() }); state.tanda = capData(state._demoRaw); };

// ID yang pernah dipakai, termasuk rekod dalam Tong sampah, supaya ID lama tidak diberi kepada rekod baru.
const idTong = () => state.tong.map((t) => t.id);

// ditulis(id) dipanggil sebaik sahaja baris masuk Sheet, sebelum log dan muat semula, supaya cubaan semula tidak menulis dua kali.
export async function addRecord(data, { ditulis } = {}) {
  const clean = {};
  for (const k of INPUT_KEYS) if (data[k] != null && data[k] !== '') clean[k] = data[k];
  let id;
  if (state.demo) {
    id = nextId(data.jenis, data.mula, [...state.records.map((r) => r.id), ...idTong()]);
    const row = new Array(state._demoRaw.d[0].length).fill('');
    demoTulis(row, { ...clean, id }, true);
    state._demoRaw.d.push(row);
  } else {
    const ids = await freshIds();
    id = nextId(data.jenis, data.mula, [...ids, ...idTong()]);
    clean.id = id;
    await sheets.batchValues(state.sheetId, cellRanges(ids.length + 1, clean));
  }
  if (ditulis) ditulis(id);
  const bayar = data.dibayar ? ` · ${fmtRM(data.dibayar)}` : '';
  await catat([{ tindakan: 'TAMBAH', id, butiran: `${scase(data.jenis)} · ${data.nama || ''}${data.idLama ? ` · pembaharuan ${data.idLama}` : ''}${bayar}` }]);
  if (state.demo) demoMuat(); else await load();
  return id;
}

export async function updateRecord(id, changes) {
  return updateMany([id], changes);
}

// Tambah banyak baris di bawah DAFTAR (contohnya dari import Excel). Grid dibesarkan jika baris tidak cukup.
async function pastikanBaris(akhir) {
  const g = await sheets.grid(state.sheetId);
  const sh = (g.sheets || []).find((x) => x.properties.title === DAFTAR);
  if (!sh) return;
  const ada = sh.properties.gridProperties.rowCount;
  if (akhir > ada) {
    await sheets.batchUpdate(state.sheetId, [{ appendDimension: { sheetId: sh.properties.sheetId, dimension: 'ROWS', length: akhir - ada + 50 } }]);
  }
}

export async function addMany(list, { tindakan = 'IMPORT', sumber = '' } = {}) {
  if (!list.length) return [];
  const ids = state.demo ? state.records.map((r) => r.id) : await freshIds();
  const pakai = [...ids, ...idTong()];
  const mula = ids.length + 1;
  const ranges = [];
  const out = [];
  list.forEach((data, i) => {
    const clean = {};
    for (const k of INPUT_KEYS) if (data[k] != null && data[k] !== '') clean[k] = data[k];
    const id = nextId(data.jenis, data.mula, pakai);
    pakai.push(id);
    clean.id = id;
    if (state.demo) {
      const row = new Array(state._demoRaw.d[0].length).fill('');
      demoTulis(row, clean, true);
      state._demoRaw.d.push(row);
    } else ranges.push(...cellRanges(mula + i, clean));
    out.push(id);
  });
  if (!state.demo) {
    await pastikanBaris(mula + list.length);
    for (let i = 0; i < ranges.length; i += 3000) await sheets.batchValues(state.sheetId, ranges.slice(i, i + 3000));
  }
  await catat(list.map((d, i) => ({
    tindakan, id: out[i], butiran: [scase(d.jenis), d.nama || '', d.dibayar ? fmtRM(d.dibayar) : '', sumber].filter(Boolean).join(' · '),
  })));
  if (state.demo) demoMuat(); else await load();
  return out;
}

// Muat semula selepas menulis tab tambahan (PEMILIK, SEMAKAN).
export const muatSemula = () => (state.demo ? demoMuat() : load());

// Padam rekod: rekod disalin ke Tong sampah dahulu, kemudian dibuang dari DAFTAR.
// Pemilik Sheet membuang baris itu terus. Focal person tidak boleh membuang baris (lajur automatik DAFTAR
// dikunci kepada pemilik), jadi butiran rekod dikosongkan dan baris kosong ditinggalkan.
// Rekod lain yang menunjuk rekod ini sebagai "ID Rekod Terdahulu" dibuang pautannya (dipaut semula bila dipulihkan).
const isOwner = () => !!(state.user && state.user.email && state.ownerEmail
  && state.user.email.toLowerCase() === state.ownerEmail.toLowerCase());

export const deleteRecord = (id, opts) => deleteMany([id], opts);

// Medan input rekod untuk disimpan dalam Tong sampah (tarikh sebagai yyyy-mm-dd).
function rekodJson(r) {
  const o = {};
  for (const k of INPUT_KEYS) {
    const v = r[k];
    if (v == null || v === '') continue;
    o[k] = v instanceof Date ? isoDate(v) : v;
  }
  return o;
}
function dariJson(o) {
  const r = {};
  for (const k of INPUT_KEYS) {
    const v = o[k];
    if (v == null || v === '') continue;
    r[k] = DATE_KEYS.has(k) ? fromIso(v) : v;
  }
  return r;
}

// Padam beberapa rekod serentak. Satu bacaan ID, satu tulisan, kemudian muat semula sekali.
export async function deleteMany(list, { sebab = '' } = {}) {
  const set = new Set(list);
  const refs = state.records.filter((x) => set.has(x.idLama) && !set.has(x.id)).map((x) => x.id);
  const recs = list.map((id) => state.byId.get(id)).filter(Boolean);
  const refsOf = (id) => state.records.filter((x) => x.idLama === id && !set.has(x.id)).map((x) => x.id);
  let ids = null;
  let rows = [];
  if (!state.demo) {
    ids = await freshIds();
    rows = [...set].map((id) => ids.indexOf(id));
    const hilang = [...set].filter((id, i) => rows[i] < 1);
    if (hilang.length) throw new Error(`Rekod ${hilang.join(', ')} tidak dijumpai dalam DAFTAR. Muat semula dan cuba lagi.`);
  }
  // Salinan ke Tong sampah dahulu: jika langkah seterusnya gagal, data tidak hilang.
  const tong = await keTong(recs.map((r) => ({ rec: rekodJson(r), refs: refsOf(r.id) })), sebab);
  let cleared = false;
  if (state.demo) {
    const d = state._demoRaw.d;
    const iId = state.cols.id;
    const iLama = state.cols.idLama;
    state._demoRaw.d = d.filter((row, n) => n === 0 || !set.has(String(row[iId] || '').toUpperCase()));
    if (iLama != null) for (const row of state._demoRaw.d) if (set.has(String(row[iLama] || '').toUpperCase())) row[iLama] = '';
  } else {
    const cLama = state.cols.idLama;
    const pautan = [];
    if (cLama != null) {
      for (const ref of refs) {
        const i = ids.indexOf(ref);
        if (i > 0) pautan.push({ range: `${DAFTAR}!${colLetter(cLama)}${i + 1}`, values: [['']] });
      }
    }
    if (pautan.length) await sheets.batchValues(state.sheetId, pautan);
    cleared = !isOwner();
    if (!cleared) {
      const meta = state.meta || await sheets.meta(state.sheetId);
      const sh = meta.sheets.find((x) => x.properties.title === DAFTAR);
      // Dari bawah ke atas supaya nombor baris yang belum dipadam tidak beralih.
      const reqs = [...rows].sort((a, b) => b - a).map((idx) => ({
        deleteDimension: { range: { sheetId: sh.properties.sheetId, dimension: 'ROWS', startIndex: idx, endIndex: idx + 1 } },
      }));
      try {
        await sheets.batchUpdate(state.sheetId, reqs);
      } catch (e) {
        if (!e.status || e.status >= 500) throw e;
        cleared = true;
      }
    }
    if (cleared) {
      const n = Math.max(...INPUT_KEYS.map((k) => state.cols[k]).filter((x) => x != null)) + 1;
      await sheets.batchValues(state.sheetId, rows.map((idx) => ({
        range: `${DAFTAR}!A${idx + 1}:${colLetter(n - 1)}${idx + 1}`, values: [new Array(n).fill('')],
      })));
    }
  }
  await catat(recs.map((r) => ({ tindakan: 'PADAM', id: r.id, butiran: `${scase(r.jenis)} · ${r.nama} dialih ke Tong sampah${sebab ? `. Sebab: ${sebab}` : ''}` })));
  if (state.demo) demoMuat(); else await load();
  return { refs, cleared, tong };
}

// Pulihkan rekod dari Tong sampah ke DAFTAR, dengan ID asal. Jika ID itu sudah dipakai rekod lain,
// rekod diberi ID baharu. Rekod yang dahulu menunjuk rekod ini sebagai pembaharuan dipaut semula.
export async function pulihkan(items) {
  if (!items.length) return [];
  const hasil = [];
  const lain = state.tong.filter((t) => !items.includes(t)).map((t) => t.id);
  const ids = state.demo ? state.records.map((r) => r.id) : await freshIds();
  const ranges = [];
  let row = ids.length + 1;
  for (const t of items) {
    const rec = dariJson(t.d.rec);
    let id = t.id;
    if (ids.includes(id)) id = nextId(rec.jenis, rec.mula, [...ids, ...lain]);
    ids.push(id);
    rec.id = id;
    const pautSemula = (t.d.refs || []).filter((ref) => { const x = state.byId.get(ref); return x && !x.idLama; });
    if (state.demo) {
      const baris = new Array(state._demoRaw.d[0].length).fill('');
      demoTulis(baris, rec, true);
      state._demoRaw.d.push(baris);
      for (const ref of pautSemula) { const b = demoBaris(ref); if (b) demoTulis(b, { idLama: id }); }
    } else {
      ranges.push(...cellRanges(row, rec));
      row++;
      for (const ref of pautSemula) {
        const i = ids.indexOf(ref);
        if (i > 0 && state.cols.idLama != null) ranges.push({ range: `${DAFTAR}!${colLetter(state.cols.idLama)}${i + 1}`, values: [[id]] });
      }
    }
    hasil.push({ lama: t.id, baru: id });
  }
  if (ranges.length) await sheets.batchValues(state.sheetId, ranges);
  await buangDariTong(items);
  await catat(hasil.map((h) => ({ tindakan: 'PULIH', id: h.baru, butiran: h.baru !== h.lama ? `Dipulihkan dari Tong sampah dengan ID baharu (asal ${h.lama})` : 'Dipulihkan dari Tong sampah' })));
  if (state.demo) demoMuat(); else await load();
  return hasil;
}

// Buang terus dari Tong sampah (admin). Tidak boleh dipulihkan lagi.
export async function buangTerus(items) {
  if (!items.length) return 0;
  const n = await buangDariTong(items);
  await catat(items.map((t) => ({ tindakan: 'BUANG TERUS', id: t.id, butiran: `${scase(t.jenis)} · ${t.pemohon} dibuang terus dari Tong sampah` })));
  if (state.demo) demoMuat(); else await load();
  return n;
}

// Senarai Perlu dibetulkan: tanda isu sebagai "bukan masalah" (bukan = true), atau batalkan tanda itu.
export async function tandaSemakan(isu, bukan = true) {
  const u = state.user || {};
  if (bukan) {
    await tambahBaris('semakan', [{ kunci: isu.key, id: isu.ids.join(', '), keputusan: 'BUKAN MASALAH', emel: u.email || '', masa: siriSekarang() }]);
    await catat(isu.ids.map((id) => ({ tindakan: 'BUKAN MASALAH', id, butiran: isu.teks })));
  } else {
    await buangBaris('semakan', (x) => str(x.kunci) === isu.key);
    await catat(isu.ids.map((id) => ({ tindakan: 'SEMAK SEMULA', id, butiran: `Tanda bukan masalah dibatalkan: ${isu.teks}` })));
  }
  if (state.demo) demoMuat(); else await load();
}

// Ubah medan pada satu atau beberapa rekod (Sunting, Sunting serentak dan sunting terus dalam Jadual).
export async function updateMany(list, changes) {
  const data = { ...changes };
  delete data.id;
  if (!list.length || !Object.keys(data).length) return;
  const log = list.map((id) => ({ id, butiran: bezaTeks(state.byId.get(id), data) })).filter((x) => x.butiran);
  if (state.demo) {
    for (const id of list) { const b = demoBaris(id); if (b) demoTulis(b, data); }
  } else {
    const ids = await freshIds();
    const ranges = [];
    for (const id of list) {
      const idx = ids.indexOf(id);
      if (idx < 1) throw new Error(`Rekod ${id} tidak dijumpai dalam DAFTAR. Muat semula dan cuba lagi.`);
      ranges.push(...cellRanges(idx + 1, data));
    }
    await sheets.batchValues(state.sheetId, ranges);
  }
  await catat(log.map((x) => ({ tindakan: list.length > 1 ? 'SUNTING SERENTAK' : 'SUNTING', id: x.id, butiran: x.butiran })));
  if (state.demo) demoMuat(); else await load();
}

function blankRecord() {
  const r = {};
  for (const k of Object.keys(COLS)) r[k] = DATE_KEYS.has(k) || NUM_KEYS.has(k) ? null : '';
  return r;
}

async function saveSetting(keyword, value) {
  const k = norm(keyword);
  const s = state.tetapan.settings.find((x) => norm(x.label).includes(k));
  if (!s || state.tcols.nilai == null) return;
  if (!state.demo) await sheets.batchValues(state.sheetId, [{ range: `${TETAPAN}!${colLetter(state.tcols.nilai)}${s.row}`, values: [[value]] }]);
  s.value = value;
}

// Tukar satu tetapan dalam TETAPAN (admin sahaja). Jika baris belum ada, ia ditambah di bawah tetapan terakhir.
export async function tetapkanTetapan(label, nilai) {
  const c = state.tcols;
  if (c.label == null || c.nilai == null) throw new Error('Lajur "Tetapan" dan "Nilai" tiada dalam TETAPAN.');
  const k = norm(label);
  let s = state.tetapan.settings.find((x) => norm(x.label).includes(k));
  const tulis = [];
  if (!s) {
    s = { label, value: '', row: Math.max(1, ...state.tetapan.settings.map((x) => x.row)) + 1 };
    tulis.push({ range: `${TETAPAN}!${colLetter(c.label)}${s.row}`, values: [[label]] });
  }
  tulis.push({ range: `${TETAPAN}!${colLetter(c.nilai)}${s.row}`, values: [[nilai]] });
  if (state.demo) {
    const t = state._demoRaw.t;
    while (t.length < s.row) t.push([]);
    const row = t[s.row - 1];
    row[c.label] = s.label;
    row[c.nilai] = nilai;
  } else {
    await sheets.batchValues(state.sheetId, tulis);
  }
  if (!state.tetapan.settings.includes(s)) state.tetapan.settings.push(s);
  s.value = nilai;
}

// ---------- Kadar, jenis permit dan pengguna (Fasa 5) ----------
// TETAPAN dikunci kepada pemilik Sheet, jadi hanya pemilik boleh mengubahnya dari app.
// Formula DAFTAR membaca jenis dari TETAPAN!A2:G (julat terbuka) dan kadar tambahan dari sel tetap L2:L5,
// jadi baris tetapan sedia ada tidak dialih; nilai sahaja yang ditukar.

const TETAPAN_ADMIN = 'Hanya pemilik Google Sheet boleh mengubah TETAPAN.';
export const bolehUbahTetapan = () => state.demo || isOwner();

export const JENIS_KEYS = ['jenis', 'unit', 'kod', 'asasKadar', 'unitKuantiti', 'kadarStandard', 'kadarHarian'];
const LABEL_JENIS = {
  jenis: 'Jenis', unit: 'Unit', kod: 'Kod ID', asasKadar: 'Asas kadar', unitKuantiti: 'Unit kuantiti', kadarStandard: 'Kadar standard', kadarHarian: 'Kadar harian',
};
const teksTetapan = (k, v) => {
  if (v == null || v === '') return 'kosong';
  return k.startsWith('kadar') ? fmtRM(v) : String(v);
};
const samaTetapan = (a, b) => {
  const na = numOrNull(a);
  const nb = numOrNull(b);
  if (na != null || nb != null) return na === nb;
  return str(a) === str(b);
};

// Baca TETAPAN terkini sebelum menulis, supaya baris yang baru diisi dari peranti lain tidak ditimpa.
async function tetapanSegar() {
  if (state.demo) { parseTetapan(state._demoRaw.t); return; }
  const res = await sheets.batchGet(state.sheetId, [`${TETAPAN}!A1:Z`]);
  const t = (res.valueRanges && res.valueRanges[0] && res.valueRanges[0].values) || [];
  if (!t.length) throw new Error('Tab TETAPAN tidak dapat dibaca. Cuba lagi.');
  parseTetapan(t);
}

// sel: [{ row, key, value }], key ialah lajur dalam TCOLS.
async function tulisTetapan(sel) {
  const c = state.tcols;
  if (state.demo) {
    const t = state._demoRaw.t;
    for (const s of sel) {
      while (t.length < s.row) t.push([]);
      const row = t[s.row - 1];
      while (row.length <= c[s.key]) row.push('');
      row[c[s.key]] = s.value == null ? '' : s.value;
    }
    return;
  }
  await sheets.batchValues(state.sheetId, sel.map((s) => ({
    range: `${TETAPAN}!${colLetter(c[s.key])}${s.row}`,
    values: [[s.value == null ? '' : typeof s.value === 'number' ? s.value : encodeCell(s.value)]],
  })));
}

// Baris pertama (dari `mula`) yang semua lajur `keys` kosong. Lajur lain dalam baris sama tidak disentuh.
function barisKosong(keys, mula) {
  const c = state.tcols;
  const t = state._tRaw || [];
  let row = Math.max(2, mula);
  while (!keys.every((k) => c[k] == null || str((t[row - 1] || [])[c[k]]) === '')) row++;
  return row;
}

// Tambah jenis permit baharu (asal kosong) atau ubah kadar jenis sedia ada. Nama jenis sedia ada tidak ditukar
// kerana rekod DAFTAR merujuk nama itu.
export async function simpanJenis(asal, data) {
  if (!bolehUbahTetapan()) throw new Error(TETAPAN_ADMIN);
  await tetapanSegar();
  const c = state.tcols;
  if (c.jenis == null) throw new Error('Lajur "Jenis Permit" tiada dalam TETAPAN.');
  const semua = state.tetapan.jenis;
  const lama = asal ? semua.find((x) => x.jenis === asal) : null;
  if (asal && !lama) throw new Error(`${asal} tidak dijumpai dalam TETAPAN. Muat semula dan cuba lagi.`);
  const jenis = asal || str(data.jenis).toUpperCase().replace(/\s+/g, ' ');
  if (!jenis) throw new Error('Isi nama jenis permit.');
  if (!asal && semua.some((x) => x.jenis === jenis)) throw new Error(`${jenis} sudah ada dalam senarai.`);
  const kod = str(data.kod).toUpperCase();
  if (!/^[A-Z]{2,4}$/.test(kod)) throw new Error('Kod ID mesti 2 hingga 4 huruf, contoh PKL.');
  const sama = semua.find((x) => x.kod === kod && x.jenis !== jenis);
  if (sama) throw new Error(`Kod ${kod} sudah dipakai oleh ${sama.jenis}.`);
  const baru = {
    jenis, unit: str(data.unit), kod, asasKadar: str(data.asasKadar).toUpperCase(), unitKuantiti: str(data.unitKuantiti),
    kadarStandard: data.kadarStandard ?? null, kadarHarian: data.kadarHarian ?? null,
  };
  const row = lama ? lama.row : barisKosong(JENIS_KEYS, Math.max(1, ...semua.map((x) => x.row)) + 1);
  const sel = [];
  const ubah = [];
  for (const k of JENIS_KEYS) {
    if (c[k] == null || (k === 'jenis' && lama)) continue;
    if (lama && samaTetapan(lama[k], baru[k])) continue;
    sel.push({ row, key: k, value: baru[k] });
    if (lama) ubah.push(`${LABEL_JENIS[k].toLowerCase()} ${teksTetapan(k, lama[k])} → ${teksTetapan(k, baru[k])}`);
  }
  if (!sel.length) return false;
  await tulisTetapan(sel);
  await catat([{ tindakan: 'TETAPAN', id: '', butiran: lama ? `${jenis}: ${ubah.join(', ')}` : `Jenis permit baharu ${jenis}, kod ${kod}` }]);
  if (state.demo) demoMuat(); else await load();
  return true;
}

// Ubah nilai tetapan sedia ada, contohnya kadar khemah. list: [{ kunci, label, nilai }].
export async function ubahTetapan(list) {
  if (!bolehUbahTetapan()) throw new Error(TETAPAN_ADMIN);
  await tetapanSegar();
  if (state.tcols.nilai == null) throw new Error('Lajur "Nilai" tiada dalam TETAPAN.');
  const sel = [];
  const ubah = [];
  for (const { kunci, label, nilai } of list) {
    const k = norm(kunci);
    const s = state.tetapan.settings.find((x) => norm(x.label).includes(k));
    if (!s) throw new Error(`Baris "${label || kunci}" tiada dalam TETAPAN.`);
    if (samaTetapan(s.value, nilai)) continue;
    sel.push({ row: s.row, key: 'nilai', value: nilai });
    const rm = /rm/i.test(s.label);
    const t = (v) => (v == null || v === '' ? 'kosong' : rm ? fmtRM(numOrNull(v)) : String(v));
    ubah.push(`${label || s.label} ${t(s.value)} → ${t(nilai)}`);
  }
  if (!sel.length) return false;
  await tulisTetapan(sel);
  await catat([{ tindakan: 'TETAPAN', id: '', butiran: ubah.join(', ') }]);
  if (state.demo) demoMuat(); else await load();
  return true;
}

// Sasaran kutipan setahun ikut unit. list: [{ unit, nilai }], nilai null mengosongkan sasaran unit itu.
export const labelSasaran = (tahun, unit) => `Sasaran kutipan ${tahun}: ${unit}`;
export async function simpanSasaran(tahun, list) {
  if (!bolehUbahTetapan()) throw new Error(TETAPAN_ADMIN);
  await tetapanSegar();
  if (state.tcols.label == null || state.tcols.nilai == null) throw new Error('Lajur "Tetapan" dan "Nilai" tiada dalam TETAPAN.');
  const sel = [];
  const ubah = [];
  let akhir = Math.max(1, ...state.tetapan.settings.map((x) => x.row));
  for (const { unit, nilai } of list) {
    const label = labelSasaran(tahun, unit);
    const s = state.tetapan.settings.find((x) => x.label.toUpperCase() === label.toUpperCase());
    if (s ? samaTetapan(s.value, nilai) : nilai == null) continue;
    let row = s && s.row;
    if (!row) {
      row = barisKosong(['label', 'nilai'], akhir + 1);
      akhir = row;
      sel.push({ row, key: 'label', value: label });
    }
    sel.push({ row, key: 'nilai', value: nilai });
    ubah.push(`${unit}: ${s && numOrNull(s.value) != null ? fmtRM(numOrNull(s.value)) : 'tiada'} → ${nilai == null ? 'tiada' : fmtRM(nilai)}`);
  }
  if (!sel.length) return false;
  await tulisTetapan(sel);
  await catat([{ tindakan: 'TETAPAN', id: '', butiran: `Sasaran kutipan ${tahun}. ${ubah.join('; ')}` }]);
  if (state.demo) demoMuat(); else await load();
  return true;
}

// Senarai pengguna app dalam TETAPAN (Emel Pengguna APP, Nama, Peranan). Perkongsian Sheet dibuat dalam akses.js.
// Tidak memuat semula data: akses.js mencatat log dan memuat semula selepas perkongsian selesai.
export async function tulisPengguna(asal, { email, nama, peranan }) {
  if (!bolehUbahTetapan()) throw new Error(TETAPAN_ADMIN);
  await tetapanSegar();
  const c = state.tcols;
  if (c.email == null || c.peranan == null) throw new Error('Lajur "Emel Pengguna APP" dan "Peranan" tiada dalam TETAPAN.');
  const e = str(email || asal).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('Emel tidak sah. Contoh: nama@gmail.com');
  if (state.ownerEmail && e === state.ownerEmail.toLowerCase()) throw new Error('Ini emel pemilik Sheet. Pemilik sentiasa admin.');
  const users = state.tetapan.users;
  const lama = asal ? users.find((u) => u.email === asal) : null;
  if (asal && !lama) throw new Error(`${asal} tidak dijumpai dalam TETAPAN. Muat semula dan cuba lagi.`);
  if (!asal && users.some((u) => u.email === e)) throw new Error(`${e} sudah ada dalam senarai pengguna.`);
  const u = { email: e, nama: str(nama).toUpperCase(), peranan: str(peranan).toUpperCase() || 'FOCAL PERSON' };
  const row = lama ? lama.row : barisKosong(['email', 'namaPengguna', 'peranan'], 2);
  const sel = [];
  if (!lama) sel.push({ row, key: 'email', value: e });
  if (c.namaPengguna != null && (!lama || lama.nama !== u.nama)) sel.push({ row, key: 'namaPengguna', value: u.nama });
  if (!lama || lama.peranan !== u.peranan) sel.push({ row, key: 'peranan', value: u.peranan });
  if (sel.length) await tulisTetapan(sel);
  if (state.demo) parseTetapan(state._demoRaw.t);
  return { ...u, row, lama };
}

export async function padamPengguna(email) {
  if (!bolehUbahTetapan()) throw new Error(TETAPAN_ADMIN);
  await tetapanSegar();
  const u = state.tetapan.users.find((x) => x.email === email);
  if (!u) return null;
  const c = state.tcols;
  await tulisTetapan(['email', 'namaPengguna', 'peranan'].filter((k) => c[k] != null).map((key) => ({ row: u.row, key, value: '' })));
  if (state.demo) parseTetapan(state._demoRaw.t);
  return u;
}

// Pautan ketua: ID skrip dan kunci ada dalam TETAPAN. Kunci kosong bermaksud pautan dimatikan.
export function tetapanKetua() {
  const ada = state.tetapan.settings.some((x) => norm(x.label).includes('kuncipautanketua'));
  return { ada, skrip: str(setting('skrip pautan ketua')), kunci: str(setting('kunci pautan ketua')) };
}

// Baca semula TETAPAN sahaja. Pautan mungkin dihidupkan atau ditukar dari telefon lain, jadi kunci dalam ingatan boleh jadi lama.
let kunciDibaca = 0;
export const kunciSegar = () => state.demo || Date.now() - kunciDibaca < 60000;

export async function segarKunci() {
  if (!state.demo) {
    const res = await sheets.batchGet(state.sheetId, [`${TETAPAN}!A1:Z`]);
    const t = (res.valueRanges && res.valueRanges[0] && res.valueRanges[0].values) || [];
    if (!t.length) throw new Error('Tab TETAPAN tidak dapat dibaca. Cuba lagi.');
    parseTetapan(t);
    try {
      const raw = JSON.parse(localStorage.getItem(cacheKey()) || 'null');
      if (raw) saveCache({ ...raw, t });
    } catch {}
  }
  kunciDibaca = Date.now();
  return tetapanKetua();
}

async function tulisKunci(kunci) {
  if (!tetapanKetua().ada) throw new Error('Baris "Kunci pautan ketua" tiada dalam TETAPAN.');
  await saveSetting('kunci pautan ketua', kunci);
  const k = await segarKunci();
  if (k.kunci !== kunci) throw new Error('Pautan tidak dapat disimpan. Cuba lagi.');
}

// Hidupkan: guna kunci yang sudah ada dalam Sheet. Kunci baharu dibuat hanya jika sel itu kosong.
export async function hidupkanKunci(buat) {
  const k = await segarKunci();
  if (k.kunci) return false;
  await tulisKunci(buat());
  return true;
}

export async function tukarKunci(kunci) {
  await segarKunci();
  await tulisKunci(kunci);
}

async function folder(keyword, name) {
  let id = str(setting(keyword));
  if (id) return id;
  const f = await drive.createFolder(name);
  id = f.id;
  await saveSetting(keyword, id);
  return id;
}

// Kecilkan gambar sebelum dimuat naik (data telefon lebih jimat, OCR masih jelas).
// Jika createImageBitmap gagal (gambar kamera yang sangat besar pada sesetengah telefon), cuba melalui <img>,
// supaya gambar asal berbilang MB tidak dihantar.
function loadImg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar tidak dapat dibuka.')); };
    img.src = url;
  });
}

export async function compressImage(file, max = 2000, q = 0.86) {
  let src;
  try { src = await createImageBitmap(file); } catch { try { src = await loadImg(file); } catch { return file; } }
  try {
    const w = src.width || src.naturalWidth;
    const h = src.height || src.naturalHeight;
    const sc = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * sc);
    c.height = Math.round(h * sc);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    if (src.close) src.close();
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
    return blob || file;
  } catch {
    return file;
  }
}

export async function uploadPhoto(blob, name) {
  if (state.demo) return { id: 'demo', webViewLink: URL.createObjectURL(blob) };
  const parent = await folder('folder gambar', 'APP Monitoring Permit - Gambar');
  return drive.upload(blob, { name, parents: [parent], mimeType: blob.type || 'image/jpeg' }, { timeout: 120000 });
}

// OCR guna Google Drive: gambar ditukar ke Google Doc sementara, teksnya dibaca, kemudian dibuang ke Sampah.
// Mod demo membaca teks contoh dari pelayan ujian (bukan dari repo). kind: 'permit' atau 'resit'.
export async function ocrText(blob, kind = 'permit') {
  if (state.demo) {
    const res = await fetch(`__demo/ocr/${kind}.txt`, { cache: 'no-store' });
    return res.ok ? res.text() : '';
  }
  const parent = await folder('folder gambar', 'APP Monitoring Permit - Gambar');
  const doc = await drive.upload(blob, { name: 'OCR sementara', mimeType: 'application/vnd.google-apps.document', parents: [parent] }, { timeout: 60000 });
  try {
    return await drive.exportFile(doc.id, 'text/plain', { timeout: 30000 });
  } finally {
    drive.trash(doc.id).catch(() => {});
  }
}

export async function ocrPermit(blob) {
  return permitNumbers(await ocrText(blob, 'permit'));
}

export { addMonths };
