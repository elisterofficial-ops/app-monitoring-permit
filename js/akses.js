// Akses pengguna app: senarai dalam TETAPAN, perkongsian Google Sheet dan folder gambar, dan kunci Sheet.
// Hanya pemilik Sheet boleh menjalankannya (TETAPAN dikunci kepada pemilik, dan hanya pemilik boleh mengubah perkongsian).
// Menambah emel sebagai "test user" OAuth di Google Cloud tidak boleh dibuat oleh app: Google tidak membenarkannya.
import { drive, sheets } from './google.js';
import { state, setting, tulisPengguna, padamPengguna, muatSemula } from './store.js';
import { catat } from './tab.js';
import { str } from './util.js';

export const PERANAN = {
  'FOCAL PERSON': { label: 'Focal person', sub: 'Tambah, sunting dan padam rekod', role: 'writer' },
  'KETUA': { label: 'Lihat sahaja', sub: 'Log masuk untuk melihat data, tanpa mengubahnya', role: 'reader' },
};
export const perananInfo = (p) => PERANAN[p] || (p === 'ADMIN' ? { label: 'Admin', sub: '', role: 'writer' } : PERANAN['FOCAL PERSON']);

export const AKSES_LABEL = { owner: 'Pemilik', writer: 'Boleh sunting', commenter: 'Boleh komen', reader: 'Boleh lihat' };

// Pautan app yang terus membuka Sheet ini (pengguna baharu tidak perlu menampal ID Sheet).
export const pautanApp = () => `${location.origin}${location.pathname}?sheet=${encodeURIComponent(state.sheetId)}`;
export const GCLOUD_AUDIENCE = 'https://console.cloud.google.com/auth/audience';

// Fail yang dikongsi dengan setiap pengguna app.
function failKongsi() {
  return [
    { key: 'sheet', nama: 'Google Sheet', id: state.sheetId },
    { key: 'gambar', nama: 'Folder gambar', id: str(setting('folder gambar')) },
  ].filter((f) => f.id);
}
// Fail ciri surat yang lama. Tidak dikongsi lagi, tetapi aksesnya ditarik bila pengguna dibuang.
function failLama() {
  return [
    ['folder surat', 'Folder surat'], ['template surat', 'Template surat'], ['template permit tamat', 'Template permit tamat'],
  ].map(([k, nama]) => ({ key: k, nama, id: str(setting(k)) })).filter((f) => f.id);
}

// Mod demo: perkongsian disimulasikan dalam ingatan.
let demoLonggar = 0;
function demoAkses() {
  if (!state._demoAkses) {
    state._demoAkses = Object.fromEntries(state.tetapan.users.map((u) => {
      const r = perananInfo(u.peranan).role;
      return [u.email, { sheet: r, gambar: r }];
    }));
  }
  return state._demoAkses;
}

const samaEmel = (p, email) => p.type === 'user' && str(p.emailAddress).toLowerCase() === email;

// Akses setiap emel kepada Sheet dan folder gambar: Map emel -> { sheet: role, gambar: role }.
export async function semakAkses() {
  const fails = failKongsi();
  const akses = new Map();
  if (state.demo) {
    for (const [e, v] of Object.entries(demoAkses())) akses.set(e, { ...v });
    return { fail: fails.map((f) => f.key), akses };
  }
  const lists = await Promise.all(fails.map((f) => drive.permissions(f.id).catch(() => null)));
  fails.forEach((f, i) => {
    for (const p of lists[i] || []) {
      if (p.type !== 'user' || !p.emailAddress) continue;
      const e = p.emailAddress.toLowerCase();
      if (!akses.has(e)) akses.set(e, {});
      akses.get(e)[f.key] = p.role;
    }
  });
  return { fail: fails.filter((_, i) => lists[i]).map((f) => f.key), akses };
}

// Akses yang kurang atau berlebihan bagi seorang pengguna, ikut perananya.
export function isuAkses(u, semak) {
  if (!semak) return [];
  const mahu = perananInfo(u.peranan).role;
  const a = semak.akses.get(u.email) || {};
  const out = [];
  for (const f of failKongsi()) {
    if (!semak.fail.includes(f.key)) continue;
    const ada = a[f.key];
    if (ada === 'owner') continue;
    if (!ada) out.push(`${f.nama} belum dikongsi`);
    else if (mahu === 'writer' && ada !== 'writer') out.push(`${f.nama}: ${AKSES_LABEL[ada] || ada}, patut boleh sunting`);
    else if (mahu === 'reader' && ada === 'writer') out.push(`${f.nama}: boleh sunting, patut boleh lihat sahaja`);
  }
  return out;
}

function mesejJemputan() {
  return `Anda ditambah sebagai pengguna Monitoring System SDC. Buka app di ${pautanApp()} dan log masuk dengan akaun Google ini.`;
}

// Kongsi Sheet dan folder gambar ikut peranan. Emel jemputan Google dihantar untuk Sheet sahaja.
async function beriAkses(email, peranan, { notify = false } = {}) {
  const role = perananInfo(peranan).role;
  if (state.demo) {
    demoAkses()[email] = { sheet: role, gambar: role };
    if (role === 'writer') demoLonggar = 5;
    return failKongsi().map((f) => f.nama);
  }
  const siap = [];
  for (const f of failKongsi()) {
    const perms = await drive.permissions(f.id);
    const p = perms.find((x) => samaEmel(x, email));
    if (p && (p.role === 'owner' || p.role === role)) continue;
    if (p) {
      await drive.setRole(f.id, p.id, role);
    } else {
      const jemput = notify && f.key === 'sheet';
      try {
        await drive.share(f.id, email, role, { notify: jemput, message: jemput ? mesejJemputan() : '' });
      } catch (e) {
        // Emel tanpa akaun Google hanya boleh dikongsi dengan emel jemputan.
        if (e.status !== 400 || jemput) throw e;
        await drive.share(f.id, email, role, { notify: true });
      }
    }
    siap.push(f.nama);
  }
  return siap;
}

async function tarikAkses(email) {
  if (state.demo) {
    delete demoAkses()[email];
    return failKongsi().map((f) => f.nama);
  }
  const siap = [];
  for (const f of [...failKongsi(), ...failLama()]) {
    let perms;
    try { perms = await drive.permissions(f.id); } catch { continue; }
    for (const p of perms) {
      if (!samaEmel(p, email) || p.role === 'owner') continue;
      await drive.unshare(f.id, p.id);
      siap.push(f.nama);
    }
  }
  return siap;
}

// Kunci penuh (bukan amaran sahaja) dalam Sheet: TETAPAN, DASHBOARD, CARI, tajuk dan lajur automatik DAFTAR.
// Bila Sheet dikongsi sebagai editor, Google menambah orang itu ke setiap kunci, jadi kunci dikembalikan kepada pemilik sahaja.
export async function semakKunci() {
  if (state.demo) return { jumlah: 5, longgar: Array.from({ length: demoLonggar }, () => ({})) };
  const pemilik = str(state.ownerEmail).toLowerCase();
  const r = await sheets.protections(state.sheetId);
  const keras = [];
  for (const sh of r.sheets || []) for (const p of sh.protectedRanges || []) if (!p.warningOnly) keras.push({ p, tab: sh.properties.title });
  const longgar = keras.filter(({ p }) => {
    const e = p.editors || {};
    return e.domainUsersCanEdit || (e.groups || []).length || (e.users || []).some((x) => x.toLowerCase() !== pemilik);
  });
  return { jumlah: keras.length, longgar };
}

export async function kunciSemula() {
  if (state.demo) { const n = demoLonggar; demoLonggar = 0; return n; }
  if (!state.ownerEmail) throw new Error('Pemilik Sheet tidak diketahui. Muat semula dan cuba lagi.');
  const { longgar } = await semakKunci();
  if (!longgar.length) return 0;
  await sheets.batchUpdate(state.sheetId, longgar.map(({ p }) => ({
    updateProtectedRange: { protectedRange: { protectedRangeId: p.protectedRangeId, editors: { users: [state.ownerEmail] } }, fields: 'editors' },
  })));
  return longgar.length;
}

const namaOf = (u) => u.nama || u.email;

// Tambah pengguna: senarai dalam TETAPAN, kongsi Sheet dan folder gambar, kunci semula Sheet.
// Jika perkongsian gagal, pengguna kekal dalam senarai dan admin boleh tekan "Betulkan akses".
export async function tambahPengguna(data, { notify = true } = {}) {
  const u = await tulisPengguna(null, data);
  const info = perananInfo(u.peranan);
  const hasil = { u, kongsi: [], kunci: 0, gagal: '' };
  try {
    hasil.kongsi = await beriAkses(u.email, u.peranan, { notify });
    if (info.role === 'writer') hasil.kunci = await kunciSemula();
  } catch (e) {
    hasil.gagal = e.message || String(e);
  }
  await catat([{
    tindakan: 'PENGGUNA', id: '',
    butiran: `Tambah ${namaOf(u)} (${u.email}) sebagai ${info.label}${hasil.kongsi.length ? `. Dikongsi: ${hasil.kongsi.join(', ')}` : ''}${hasil.gagal ? `. Perkongsian gagal: ${hasil.gagal}` : ''}`,
  }]);
  await muatSemula();
  return hasil;
}

export async function ubahPengguna(email, data) {
  const u = await tulisPengguna(email, data);
  const lama = u.lama || {};
  const tukar = lama.peranan !== u.peranan;
  const hasil = { u, kongsi: [], kunci: 0, gagal: '' };
  if (tukar) {
    try {
      hasil.kongsi = await beriAkses(u.email, u.peranan);
      hasil.kunci = await kunciSemula();
    } catch (e) {
      hasil.gagal = e.message || String(e);
    }
  }
  const ubah = [];
  if (lama.nama !== u.nama) ubah.push(`nama ${lama.nama || 'kosong'} → ${u.nama || 'kosong'}`);
  if (tukar) ubah.push(`peranan ${perananInfo(lama.peranan).label} → ${perananInfo(u.peranan).label}`);
  if (ubah.length) await catat([{ tindakan: 'PENGGUNA', id: '', butiran: `${u.email}: ${ubah.join(', ')}${hasil.gagal ? `. Perkongsian gagal: ${hasil.gagal}` : ''}` }]);
  await muatSemula();
  return hasil;
}

export async function betulkanAkses(u) {
  const kongsi = await beriAkses(u.email, u.peranan);
  const kunci = await kunciSemula();
  if (kongsi.length || kunci) await catat([{ tindakan: 'PENGGUNA', id: '', butiran: `Akses ${namaOf(u)} (${u.email}) dibetulkan${kongsi.length ? `: ${kongsi.join(', ')}` : ''}` }]);
  return { kongsi, kunci };
}

// Buang pengguna: keluarkan dari TETAPAN dahulu (app terus menolak log masuknya), kemudian tarik akses fail.
export async function buangPengguna(u) {
  await padamPengguna(u.email);
  let tarik = [];
  let gagal = '';
  try { tarik = await tarikAkses(u.email); } catch (e) { gagal = e.message || String(e); }
  await catat([{
    tindakan: 'PENGGUNA', id: '',
    butiran: `Buang ${namaOf(u)} (${u.email})${tarik.length ? `. Akses ditarik: ${[...new Set(tarik)].join(', ')}` : ''}${gagal ? `. Tarik akses gagal: ${gagal}` : ''}`,
  }]);
  await muatSemula();
  return { tarik, gagal };
}

export async function kunciSemulaLog() {
  const n = await kunciSemula();
  if (n) await catat([{ tindakan: 'PENGGUNA', id: '', butiran: `${n} kunci Sheet dikembalikan kepada pemilik sahaja` }]);
  return n;
}
