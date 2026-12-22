// Laporan harian (Pemantauan Harian dan Aktiviti Harian): data, simpanan dalam telefon, penghantaran dan PDF.
// Admin dan focal person menulis terus ke tab LAPORAN HARIAN dalam Sheet (log masuk Google).
// Pengguna pautan lihat sahaja menghantar melalui skrip pautan, yang menulis ke tab yang sama atas nama pemilik Sheet.
// Laporan sendiri dikenal pasti dengan emel (log masuk Google) atau kod rahsia telefon (pautan lihat sahaja);
// hanya cincangan (SHA-256) kod itu disimpan dalam Sheet.
import { CONFIG } from './config.js';
import { state, setting, uploadPhoto } from './store.js';
import { bacaTab, tambahBaris, ubahBaris, bacaBaris, siriSekarang, dariSiri } from './tab.js';
import { drive, hasToken, AuthError } from './google.js';
import { PautanError } from './ketua.js';
import { idbSemua, idbSimpan, idbBuang, simpanGambar, ambilGambar, keBlob } from './idb.js';
import { UNDANG, cariKesalahan, seksyen } from './kesalahan.js';
import { binaPdf } from './harian-pdf.js';
import { toast } from './ui.js';
import { str, norm, tcase, dayName, fmtLong, fmtJam } from './util.js';

export const SUMBER = { PEMANTAUAN: 'Pemantauan Harian', AKTIVITI: 'Aktiviti Harian' };
export const TINDAKAN = ['Notis Amaran', 'Kompaun', 'Sitaan', 'Tidak Berkenaan'];
export const TB = 'Tidak Berkenaan';
export const PERANAN = ['Ketua pasukan', 'Anggota', 'Juru gambar & video', 'Pemandu', 'Agensi luar'];
export const MAKS_GAMBAR = 10;

export class SkripLama extends Error {
  constructor() { super('Skrip pautan belum dikemas kini untuk Laporan harian. Laporan disimpan dalam telefon. Minta admin kemas kini skrip.'); }
}

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));

const umum = () => window.dispatchEvent(new CustomEvent('amp-harian'));

// ---------- Profil dalam telefon ----------

const PROFIL = 'amp-lapor-saya';

export function profil() {
  try { return JSON.parse(localStorage.getItem(PROFIL) || 'null') || {}; } catch { return {}; }
}

export function simpanProfil(p) {
  const lama = profil();
  const baru = { ...lama, ...p };
  if (!baru.token) baru.token = uuid() + uuid();
  try { localStorage.setItem(PROFIL, JSON.stringify(baru)); } catch {}
  return baru;
}

const token = () => profil().token || simpanProfil({}).token;

export const profilLengkap = () => !!str(profil().nama);

// Cadangan nama untuk kali pertama: nama dalam senarai pengguna TETAPAN, atau nama akaun Google.
export function lalaiProfil() {
  const p = profil();
  const u = state.user || {};
  const e = str(u.email).toLowerCase();
  const t = state.tetapan.users.find((x) => x.email === e);
  return {
    nama: p.nama || (t && t.nama) || (state.ketua ? '' : str(u.name)),
    jawatan: p.jawatan || '',
    pasukan: p.pasukan || '',
  };
}

async function cincang(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
}

let hashSaya = '';
let hashUntuk = '';
export async function sediaPemilik() {
  const t = token();
  if (!hashSaya || hashUntuk !== t) { hashSaya = await cincang(t); hashUntuk = t; }
  return hashSaya;
}

const emelSaya = () => (state.ketua || state.demo ? '' : str((state.user || {}).email).toLowerCase());

export function milikSaya(r) {
  if (!r) return false;
  if (r._lokal) return true;
  const e = emelSaya();
  if (e && str(r.emel).toLowerCase() === e) return true;
  return !!(hashSaya && r.pemilik && r.pemilik === hashSaya);
}

// ---------- Tukar antara baris Sheet dan objek laporan ----------

const baris = (v) => str(v).replace(/\r/g, '').split('\n').map((x) => x.trim()).filter(Boolean);
const pautanGambar = (id) => `https://drive.google.com/file/d/${id}/view`;

function idGambar(teks) {
  const m = teks.match(/\/d\/([a-zA-Z0-9_-]{10,})/) || teks.match(/^([a-zA-Z0-9_-]{10,})$/);
  return m ? m[1] : '';
}

export function dariBaris(o) {
  const sumber = str(o.sumber).toLowerCase().startsWith('aktiviti') ? 'AKTIVITI' : 'PEMANTAUAN';
  const tindakan = str(o.tindakan).split(/;|\n/).map((x) => x.trim()).filter(Boolean);
  return {
    row: o.row,
    id: str(o.id).toUpperCase(),
    kunci: str(o.kunci),
    sumber,
    masa: typeof o.masa === 'number' ? o.masa : 0,
    lokasi: str(o.lokasi),
    koordinat: str(o.koordinat),
    tujuan: sumber === 'AKTIVITI' ? '' : str(o.tujuan),
    jenisAktiviti: str(o.jenisAktiviti),
    penemuan: String(o.penemuan == null ? '' : o.penemuan).replace(/\r/g, '').trim(),
    kesalahan: sumber === 'AKTIVITI' ? [] : baris(o.kesalahan),
    kesalahanLain: sumber === 'AKTIVITI' ? '' : str(o.kesalahanLain),
    tindakan: sumber === 'AKTIVITI' ? [TB] : tindakan,
    kehadiran: baris(o.kehadiran).map((x) => {
      const i = x.lastIndexOf(', ');
      return i > 0 ? { nama: x.slice(0, i).trim(), peranan: x.slice(i + 2).trim() } : { nama: x, peranan: '' };
    }),
    gambar: baris(o.gambar).map((x) => {
      const [p, masaTeks = ''] = x.split(' · ');
      return { id: idGambar(p.trim()), masaTeks: masaTeks.trim() };
    }).filter((g) => g.id),
    oleh: str(o.oleh),
    jawatan: str(o.jawatan),
    pasukan: str(o.pasukan),
    emel: str(o.emel),
    dicipta: typeof o.dicipta === 'number' ? o.dicipta : 0,
    dikemaskini: typeof o.dikemaskini === 'number' ? o.dikemaskini : 0,
    dipadam: typeof o.dipadam === 'number' ? o.dipadam : (str(o.dipadam) ? 1 : 0),
    pemilik: str(o.pemilik),
  };
}

export function keBaris(r) {
  const akt = r.sumber === 'AKTIVITI';
  return {
    id: r.id || '',
    kunci: r.kunci,
    sumber: SUMBER[r.sumber],
    masa: r.masa,
    lokasi: r.lokasi || '',
    koordinat: r.koordinat || '',
    tujuan: akt ? '' : r.tujuan || '',
    jenisAktiviti: akt ? r.jenisAktiviti || '' : '',
    penemuan: r.penemuan || '',
    kesalahan: akt ? '' : (r.kesalahan || []).join('\n'),
    kesalahanLain: akt ? '' : r.kesalahanLain || '',
    tindakan: akt ? TB : (r.tindakan || []).join('; '),
    kehadiran: (r.kehadiran || []).map((k) => (k.peranan ? `${k.nama}, ${k.peranan}` : k.nama)).join('\n'),
    gambar: (r.gambar || []).filter((g) => g.id).map((g) => pautanGambar(g.id) + (g.masaTeks ? ` · ${g.masaTeks}` : '')).join('\n'),
    oleh: r.oleh || '',
    jawatan: r.jawatan || '',
    pasukan: r.pasukan || '',
    emel: r.emel || '',
    dicipta: r.dicipta || '',
    dikemaskini: r.dikemaskini || '',
    dipadam: r.dipadam || '',
    pemilik: r.pemilik || '',
  };
}

// Laporan dari versi 1.17.0 (Kawasan dan Butiran Tempat) ke bentuk semasa (satu medan Lokasi).
export function seragam(r) {
  if (!r || r.lokasi != null) return r;
  r.lokasi = [tcase(r.kawasan), r.tempat].filter(Boolean).join(' · ');
  if (r.tujuan == null) r.tujuan = '';
  delete r.kawasan;
  delete r.tempat;
  return r;
}

// Peranan penyedia dalam Kehadiran: pilihan terakhir dalam telefon, kemudian senarai ANGGOTA.
export function perananSaya(p = profil()) {
  const a = cariAnggota(p.nama);
  return p.peranan || (a && a.peranan) || 'Ketua pasukan';
}

// Laporan kosong untuk borang baharu.
export function laporanBaharu(sumber = 'PEMANTAUAN') {
  const p = profil();
  return {
    kunci: uuid(),
    _lokal: true,
    _status: 'draf',
    id: '',
    sumber,
    masa: siriSekarang(),
    lokasi: '',
    koordinat: '',
    tujuan: '',
    jenisAktiviti: '',
    penemuan: '',
    kesalahan: [],
    kesalahanLain: '',
    tindakan: [],
    kehadiran: p.nama ? [{ nama: p.nama, peranan: perananSaya(p) }] : [],
    gambar: [],
    oleh: p.nama || '',
    jawatan: p.jawatan || '',
    pasukan: p.pasukan || '',
  };
}

// ---------- Skrip pautan lihat sahaja ----------

const RALAT_SKRIP = {
  'bukan-pemilik': 'Laporan ini dihantar dari telefon lain. Hanya penghantar asal boleh mengubahnya.',
  'tiada': 'Laporan ini tiada lagi dalam Sheet.',
  'besar': 'Gambar terlalu besar untuk dihantar.',
  'folder': 'Folder gambar belum ditetapkan dalam TETAPAN. Minta admin semak.',
  'gambar': 'Gambar tidak dapat dibuka.',
  'sibuk': 'Sheet sedang sibuk. Cuba lagi sebentar.',
};

async function skrip(a, extra = {}) {
  const k = state.ketua;
  let res;
  try {
    res = await fetch(`${CONFIG.skripKetua}${k.skrip}/exec`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ k: k.kunci, a, ...extra }),
      credentials: 'omit',
      redirect: 'follow',
    });
  } catch {
    const e = new Error('Tiada line. Laporan disimpan dalam telefon dan akan dihantar sendiri.');
    e.offline = true;
    throw e;
  }
  let j = null;
  try { j = await res.json(); } catch {}
  if (!j) throw new Error('Skrip pautan tidak menjawab. Cuba lagi sebentar.');
  if (j.ralat === 'kunci') throw new PautanError('Pautan ini sudah ditukar atau dimatikan. Minta pautan baharu daripada admin.');
  // Skrip versi lama mengabaikan tindakan dan memulangkan data permit.
  if (j.ok && Array.isArray(j.d) && Array.isArray(j.t)) throw new SkripLama();
  if (!j.ok) throw new Error(RALAT_SKRIP[j.ralat] || 'Skrip pautan gagal. Cuba lagi sebentar.');
  return j;
}

function base64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
    fr.onerror = () => reject(new Error('Gambar tidak dapat dibaca.'));
    fr.readAsDataURL(blob);
  });
}

function dariBase64(b64, type = 'image/jpeg') {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return new Blob([u], { type });
}

// ---------- Senarai laporan ----------

const kunciCache = () => `amp-harian:${state.sheetId}`;
let senarai = null;
let anggota = null;
let dimuatPada = 0;
let muatJanji = null;

function bacaCache() {
  try {
    const c = JSON.parse(localStorage.getItem(kunciCache()) || 'null');
    if (c && Array.isArray(c.r)) { senarai = c.r.map(seragam); dimuatPada = c.at || 0; }
    if (c && Array.isArray(c.a)) anggota = c.a;
  } catch {}
}

export function laporanSemua() {
  if (!senarai) bacaCache();
  return senarai || [];
}

// Senarai anggota dari tab ANGGOTA: { nama, jawatan, pasukan, peranan }.
export function senaraiAnggota() {
  if (!anggota) bacaCache();
  return anggota || [];
}

export function cariAnggota(nama) {
  const k = norm(nama);
  return k ? senaraiAnggota().find((a) => norm(a.nama) === k) || null : null;
}

const dariAnggota = (o) => ({ nama: str(o.nama).replace(/\s+/g, ' '), jawatan: str(o.jawatan), pasukan: str(o.pasukan), peranan: str(o.peranan) });

export const masaDimuat = () => dimuatPada;
export const sudahDimuat = () => !!senarai;

function simpanCache() {
  try { localStorage.setItem(kunciCache(), JSON.stringify({ at: dimuatPada, r: senarai, a: anggota || [] })); } catch {}
}

async function bacaSemua() {
  if (state.ketua) {
    const j = await skrip('laporan', { hari: 400 });
    return { rows: bacaBaris('harian', j.r || []), ang: j.a ? bacaBaris('anggota', j.a) : null };
  }
  const [rows, ang] = await Promise.all([bacaTab('harian'), bacaTab('anggota').catch(() => null)]);
  return { rows, ang };
}

export function muatLaporan() {
  if (muatJanji) return muatJanji;
  muatJanji = (async () => {
    await sediaPemilik();
    const { rows, ang } = await bacaSemua();
    senarai = rows.map(dariBaris).filter((r) => r.kunci && !r.dipadam);
    if (ang) anggota = ang.map(dariAnggota).filter((a) => a.nama);
    dimuatPada = Date.now();
    simpanCache();
    umum();
    return senarai;
  })().finally(() => { muatJanji = null; });
  return muatJanji;
}

function gantiDalamSenarai(r) {
  const s = laporanSemua().filter((x) => x.kunci !== r.kunci);
  if (!r.dipadam) s.push(r);
  senarai = s;
  simpanCache();
}

// ---------- Draf dan laporan belum dihantar (dalam telefon) ----------

let keluarCache = [];

export async function senaraiKeluar() {
  keluarCache = (await idbSemua('keluar').catch(() => [])).map(seragam);
  return keluarCache;
}

export const keluarSemasa = () => keluarCache;
export const bilBelum = () => keluarCache.filter((r) => r._status === 'hantar').length;

export async function simpanDraf(r) {
  r._lokal = true;
  r._status = r._status || 'draf';
  r._ubah = Date.now();
  await idbSimpan('keluar', r);
  await senaraiKeluar();
  umum();
}

export async function buangDraf(kunci) {
  await idbBuang('keluar', kunci);
  await senaraiKeluar();
  umum();
}

// Laporan untuk paparan: dari telefon dahulu (versi terbaru yang belum dihantar), kemudian dari Sheet.
export function cariLaporan(kunci) {
  return keluarCache.find((r) => r.kunci === kunci) || laporanSemua().find((r) => r.kunci === kunci) || null;
}

// ---------- Hantar ----------

function idBaharu(rows, tahun) {
  const re = new RegExp(`^LPH-${tahun}-(\\d+)$`);
  let maks = 0;
  for (const r of rows) {
    const m = re.exec(str(r.id).toUpperCase());
    if (m) maks = Math.max(maks, Number(m[1]));
  }
  return `LPH-${tahun}-${String(maks + 1).padStart(3, '0')}`;
}

const tahunLaporan = (r) => (dariSiri(r.masa) || new Date()).getUTCFullYear();
const bersih = (r) => {
  const o = { ...r };
  Object.keys(o).forEach((k) => { if (k.startsWith('_')) delete o[k]; });
  delete o.row;
  return o;
};

async function naikGambar(blob, nama) {
  if (state.demo) return `demo-${uuid()}`;
  if (state.ketua) {
    const j = await skrip('gambar-naik', { nama, data: await base64(blob), t: token() });
    if (!j.id) throw new SkripLama();
    return j.id;
  }
  const f = await uploadPhoto(blob, nama);
  return f.id;
}

async function tulisTerus(r) {
  const rows = await bacaTab('harian');
  const kini = siriSekarang();
  const ada = rows.find((x) => str(x.kunci) === r.kunci);
  if (ada) {
    const lama = dariBaris(ada);
    if (lama.dipadam) throw new Error(RALAT_SKRIP.tiada);
    if (!milikSaya(lama)) throw new Error(RALAT_SKRIP['bukan-pemilik']);
    const baru = { ...bersih(r), id: lama.id, dicipta: lama.dicipta, emel: lama.emel, pemilik: lama.pemilik, dikemaskini: kini, dipadam: '' };
    await ubahBaris('harian', ada.row, keBaris(baru));
    return baru;
  }
  const tahun = tahunLaporan(r);
  let baru = { ...bersih(r), id: idBaharu(rows, tahun), dicipta: kini, dikemaskini: '', dipadam: '', emel: emelSaya(), pemilik: await sediaPemilik() };
  await tambahBaris('harian', [keBaris(baru)]);
  // Dua orang menghantar serentak boleh mendapat nombor sama: yang kemudian ambil nombor seterusnya.
  const lepas = await bacaTab('harian');
  const sama = lepas.filter((x) => str(x.id).toUpperCase() === baru.id);
  const saya = lepas.find((x) => str(x.kunci) === r.kunci);
  if (sama.length > 1 && saya && str(sama[0].kunci) !== r.kunci) {
    baru = { ...baru, id: idBaharu(lepas, tahun) };
    await ubahBaris('harian', saya.row, keBaris(baru));
  }
  return baru;
}

async function tulisSkrip(r) {
  const o = keBaris(bersih(r));
  delete o.emel;
  delete o.pemilik;
  const j = await skrip('hantar', { r: o, t: token() });
  if (!j.id) throw new SkripLama();
  return { ...bersih(r), id: j.id, dicipta: j.dicipta || siriSekarang(), pemilik: await sediaPemilik(), emel: '' };
}

async function hantarSatu(r) {
  for (let i = 0; i < r.gambar.length; i++) {
    const g = r.gambar[i];
    if (g.id || !g.buf) continue;
    const blob = keBlob(g);
    const id = await naikGambar(blob, `${r.kunci.slice(0, 8)} gambar ${i + 1}.jpg`);
    await simpanGambar(id, blob).catch(() => {});
    r.gambar[i] = { id, masaTeks: g.masaTeks || '' };
    // Simpan selepas setiap gambar, supaya gambar tidak dimuat naik dua kali jika line terputus.
    await idbSimpan('keluar', r);
  }
  const hasil = state.ketua ? await tulisSkrip(r) : await tulisTerus(r);
  await idbBuang('keluar', r.kunci);
  gantiDalamSenarai(hasil);
  return hasil;
}

let hantarJanji = null;

// Hantar semua laporan yang menunggu. paksa: dipanggil dari butang (boleh minta log masuk semula).
export function hantarSemua({ withAuth = null, senyap = true } = {}) {
  if (hantarJanji) return hantarJanji;
  hantarJanji = (async () => {
    const tunggu = (await senaraiKeluar()).filter((r) => r._status === 'hantar').sort((a, b) => (a._ubah || 0) - (b._ubah || 0));
    if (!tunggu.length) return { dihantar: [], gagal: [] };
    if (!navigator.onLine) return { dihantar: [], gagal: tunggu, offline: true };
    if (!state.demo && !state.ketua && !hasToken() && !withAuth) return { dihantar: [], gagal: tunggu, perluLog: true };
    await sediaPemilik();
    const dihantar = [];
    const gagal = [];
    for (const r of tunggu) {
      try {
        const run = () => hantarSatu(r);
        dihantar.push(withAuth && !state.ketua ? await withAuth(run) : await run());
      } catch (e) {
        if (e && e.cancelled) { gagal.push(r); break; }
        r._ralat = e instanceof AuthError ? 'Sesi Google tamat. Tekan Hantar sekarang untuk sambung semula.' : (e && e.message) || 'Gagal dihantar.';
        await idbSimpan('keluar', r).catch(() => {});
        gagal.push(r);
        if (e && (e.offline || e instanceof SkripLama || e instanceof AuthError || e instanceof PautanError)) break;
      }
    }
    await senaraiKeluar();
    umum();
    if (senyap && dihantar.length) {
      toast(dihantar.length === 1 ? `Laporan ${dihantar[0].id} dihantar.` : `${dihantar.length} laporan dihantar.`, 'ok');
    }
    return { dihantar, gagal };
  })().finally(() => { hantarJanji = null; });
  return hantarJanji;
}

let pemasa = 0;
// Dipanggil sekali selepas app dibuka: cuba hantar bila ada line, bila app dibuka semula dan setiap minit.
export function mulaPenghantar() {
  if (pemasa) return;
  sediaPemilik().catch(() => {});
  const cuba = () => { if (bilBelum() && navigator.onLine && !document.hidden) hantarSemua().catch(() => {}); };
  senaraiKeluar().then(cuba).catch(() => {});
  pemasa = setInterval(cuba, 60000);
  window.addEventListener('online', cuba);
  document.addEventListener('visibilitychange', cuba);
}

// ---------- Padam ----------

export async function padamLaporan(r) {
  const lokal = keluarCache.find((x) => x.kunci === r.kunci);
  const diSheet = laporanSemua().find((x) => x.kunci === r.kunci);
  if (diSheet) {
    if (!milikSaya(diSheet)) throw new Error(RALAT_SKRIP['bukan-pemilik']);
    if (state.ketua) {
      await skrip('padam', { kunci: r.kunci, t: token() });
    } else {
      const rows = await bacaTab('harian');
      const ada = rows.find((x) => str(x.kunci) === r.kunci);
      if (ada) await ubahBaris('harian', ada.row, keBaris({ ...dariBaris(ada), dipadam: siriSekarang() }));
    }
    gantiDalamSenarai({ ...diSheet, dipadam: 1 });
  }
  if (lokal) await idbBuang('keluar', r.kunci);
  await senaraiKeluar();
  umum();
}

// ---------- Gambar ----------

export async function blobGambar(g) {
  if (g.buf) return keBlob(g);
  if (!g.id) return null;
  const ada = await ambilGambar(g.id);
  if (ada) return ada;
  if (state.demo) return null;
  let blob = null;
  if (state.ketua) {
    const j = await skrip('gambar', { id: g.id });
    if (j.data) blob = dariBase64(j.data, j.mime || 'image/jpeg');
  } else {
    blob = await drive.download(g.id);
  }
  if (blob) await simpanGambar(g.id, blob).catch(() => {});
  return blob;
}

async function bukaImej(blob) {
  try { return await createImageBitmap(blob); } catch {}
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Gambar tidak dapat dibuka.'));
      img.src = url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// Tukar mana-mana gambar kepada JPEG RGB (latar putih untuk logo lut sinar) untuk PDF.
async function keJpeg(blob, maks = 1400, q = 0.82) {
  const src = await bukaImej(blob);
  const w = src.width || src.naturalWidth;
  const h = src.height || src.naturalHeight;
  const sk = Math.min(1, maks / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * sk));
  c.height = Math.max(1, Math.round(h * sk));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0, c.width, c.height);
  if (src.close) src.close();
  const out = await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
  if (!out) throw new Error('Gambar tidak dapat diproses.');
  return { w: c.width, h: c.height, bytes: new Uint8Array(await out.arrayBuffer()) };
}

async function logoJpeg() {
  const id = str(setting('logo majlis'));
  if (!id) return null;
  try {
    const blob = await blobGambar({ id });
    return blob ? await keJpeg(blob, 400, 0.9) : null;
  } catch {
    return null;
  }
}

// ---------- Teks paparan dan PDF ----------

export const tarikhLaporan = (r) => dariSiri(r.masa);

export function lokasiTeks(r) {
  return str(r.lokasi);
}

// Kesalahan dikumpul ikut undang-undang, ikut susunan senarai.
export function kumpulanKesalahan(r) {
  const kump = new Map();
  const lain = [];
  for (const k of r.kesalahan || []) {
    const x = cariKesalahan(k);
    if (!x) { lain.push({ s: k, t: '' }); continue; }
    if (!kump.has(x.u)) kump.set(x.u, []);
    kump.get(x.u).push(x);
  }
  const out = UNDANG.filter((u) => kump.has(u.kod)).map((u) => ({ u, penuh: u.penuh, label: u.label, item: kump.get(u.kod) }));
  if (lain.length) out.push({ u: null, penuh: 'Lain-lain', label: 'Lain-lain', item: lain });
  return out;
}

export const seksyenPendek = (s) => String(s || '').replace(/^UUK\s+/i, '');

export function namaFail(r) {
  return `${r.id || 'Draf laporan'} ${SUMBER[r.sumber]}.pdf`;
}

export async function janaPdf(r) {
  const d = tarikhLaporan(r) || dariSiri(siriSekarang());
  const kini = dariSiri(siriSekarang());
  const [logo, ...gambar] = await Promise.all([
    logoJpeg(),
    ...r.gambar.map(async (g, i) => {
      const teks = `Gambar ${i + 1}${g.masaTeks ? ` · diambil ${g.masaTeks}` : ''}`;
      try {
        const blob = await blobGambar(g);
        return blob ? { ...(await keJpeg(blob)), teks } : { teks };
      } catch {
        return { teks };
      }
    }),
  ]);
  const akt = r.sumber === 'AKTIVITI';
  const lokasi = lokasiTeks(r);
  const bytes = binaPdf({
    namaMajlis: str(setting('nama majlis')).toUpperCase(),
    logo,
    no: r.id || 'Belum dihantar',
    sumber: SUMBER[r.sumber],
    tarikh: `${dayName(d)}, ${fmtLong(d)}`,
    masa: fmtJam(d),
    lokasi: lokasi || '-',
    aktiviti: akt,
    jenisAktiviti: r.jenisAktiviti || '-',
    tujuan: r.tujuan || '-',
    koordinat: r.koordinat,
    oleh: r.oleh,
    jawatan: r.jawatan,
    pasukan: r.pasukan,
    penemuan: r.penemuan,
    kesalahan: akt ? [] : kumpulanKesalahan(r).map((g) => ({ penuh: g.penuh, item: g.item.map((x) => ({ s: x.u ? seksyen(x) : x.s, t: x.t })) })),
    kesalahanLain: akt ? '' : r.kesalahanLain,
    tindakan: akt ? TB : (r.tindakan || []).join('; ') || TB,
    kehadiran: (r.kehadiran || []).map((k) => (k.peranan ? `${k.nama}, ${k.peranan}` : k.nama)),
    ringkas: [r.id || 'Belum dihantar', SUMBER[r.sumber], `${fmtLong(d)}, ${fmtJam(d)}`, lokasi].filter(Boolean).join(' · '),
    dijana: `Dijana oleh Monitoring System SDC pada ${fmtLong(kini)}, ${fmtJam(kini)}`,
    gambar,
  });
  return new Blob([bytes], { type: 'application/pdf' });
}

// ---------- Nama untuk Kehadiran ----------

// Calon untuk Kehadiran: { nama, peranan, pasukan, lain }. lain = anggota pasukan lain (disembunyikan dahulu).
// Dengan senarai ANGGOTA: penyedia, nama yang pernah ditanda dalam telefon ini dan pasukan sendiri dahulu,
// kemudian anggota lain ikut pasukan. Tanpa senarai: nama dari laporan 60 hari lepas dan pengguna TETAPAN.
export function calonKehadiran() {
  const p = profil();
  const ang = senaraiAnggota();
  const peta = new Map();
  const tambah = (nama, peranan, lain = false) => {
    const n = str(nama);
    if (!n) return;
    const k = norm(n);
    const a = cariAnggota(n);
    const ada = peta.get(k);
    if (ada) { if (!ada.peranan && peranan) ada.peranan = peranan; if (!lain) ada.lain = false; return; }
    peta.set(k, { nama: a ? a.nama : n, peranan: peranan || (a && a.peranan) || '', pasukan: a ? a.pasukan : '', lain });
  };
  if (p.nama) tambah(p.nama, perananSaya(p));
  (p.pasukanSaya || []).forEach((x) => tambah(x.nama, x.peranan));
  if (ang.length) {
    const saya = cariAnggota(p.nama);
    const pasukan = norm(p.pasukan || (saya && saya.pasukan));
    ang.filter((a) => pasukan && norm(a.pasukan) === pasukan).forEach((a) => tambah(a.nama, a.peranan));
    ang.forEach((a) => tambah(a.nama, a.peranan, true));
    return [...peta.values()];
  }
  const had = siriSekarang() - 60;
  laporanSemua().filter((r) => r.masa >= had).sort((a, b) => b.masa - a.masa)
    .forEach((r) => r.kehadiran.forEach((k) => tambah(k.nama, k.peranan)));
  state.tetapan.users.forEach((u) => tambah(u.nama, ''));
  return [...peta.values()];
}

export function ingatKehadiran(kehadiran) {
  const p = profil();
  const saya = norm(p.nama);
  const lama = p.pasukanSaya || [];
  const peta = new Map(lama.map((x) => [norm(x.nama), x]));
  kehadiran.forEach((k) => { if (norm(k.nama) !== saya) peta.set(norm(k.nama), { nama: k.nama, peranan: k.peranan }); });
  const diri = kehadiran.find((k) => norm(k.nama) === saya);
  simpanProfil({ pasukanSaya: [...peta.values()].slice(-40), ...(diri ? { peranan: diri.peranan } : {}) });
}

const lama = (k) => [...new Set(laporanSemua().slice().sort((a, b) => b.masa - a.masa).map((r) => str(r[k])).filter(Boolean))].slice(0, 30);
export const jenisAktivitiLama = () => lama('jenisAktiviti');
export const lokasiLama = () => lama('lokasi');
export const tujuanLama = () => lama('tujuan');
