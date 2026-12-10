// Unit Bahagian Penguatkuasa: nama pendek, kunci untuk alamat (#/utama?unit=aduan) dan ringkasan setiap unit.
// Senarai unit datang dari TETAPAN, jadi unit baharu muncul sendiri.
import { state, jenisInfo, hasil } from './store.js';
import { tcase } from './util.js';

export const unitOf = (r) => r.unit || (jenisInfo(r.jenis) || {}).unit || 'Lain-lain';

export function unitPendek(u) {
  const s = String(u || '').toUpperCase();
  if (s.includes('KAWALAN BANGUNAN') || s.includes('ADUAN')) return 'Kawalan Bangunan';
  if (s.includes('PENGIKLANAN')) return 'Pengiklanan';
  if (s.includes('HIBURAN') || s.includes('PENJAJA')) return 'Hiburan & Penjaja';
  return tcase(s.replace(/^UNIT\s+/, '')) || 'Lain-lain';
}

export const unitPenuh = (u) => tcase(String(u || 'Lain-lain'));

// "UNIT ADUAN AWAM, ..." -> "aduan"
export const unitKunci = (u) => String(u || 'lain').toUpperCase().replace(/^UNIT\s+/, '').split(/[^A-Z0-9]+/)[0].toLowerCase() || 'lain';

export function senaraiUnit() {
  const list = state.tetapan.units.filter(Boolean);
  for (const r of state.records) {
    const u = unitOf(r);
    if (u !== 'Lain-lain' && !list.includes(u)) list.push(u);
  }
  return list;
}

export const cariUnit = (kunci) => (kunci ? senaraiUnit().find((u) => unitKunci(u) === kunci) || null : null);

// Warna tetap setiap unit (ikut susunan TETAPAN), ikut tema.
export const warnaUnit = (u) => `var(--u${(Math.max(0, senaraiUnit().indexOf(u)) % 4) + 1})`;

export const rekodUnit = (u) => (u ? state.records.filter((r) => unitOf(r) === u) : state.records);

export function kiraUnit(u) {
  const c = { 'SAH': 0, 'AKAN TAMAT': 0, 'TAMAT': 0 };
  for (const r of rekodUnit(u)) if (c[r.status] != null) c[r.status]++;
  return c;
}

// Kutipan setahun untuk satu unit (atau semua bila u kosong), bentuk sama seperti hasil().
export function hasilUnit(y, u) {
  const h = hasil(y);
  if (!u) return h;
  const months = h.monthUnit.map((m) => (m.get(u) || { total: 0 }).total);
  const count = state.records.filter((r) => r.dibayar && r.tarikhBayar && r.tarikhBayar.getUTCFullYear() === y && unitOf(r) === u).length;
  return { ...h, months, total: h.byUnit.get(u) || 0, count, byJenis: h.unitJenis.get(u) || new Map() };
}

// Jenis permit dalam satu unit: ikut TETAPAN dahulu, kemudian jenis lain yang ada dalam rekod.
export function jenisUnit(u) {
  const list = state.tetapan.jenis.filter((j) => j.unit === u).map((j) => j.jenis);
  for (const r of state.records) if (unitOf(r) === u && r.jenis && !list.includes(r.jenis)) list.push(r.jenis);
  return list;
}

// Tab unit: Semua, kemudian setiap unit dengan bilangan permit aktif (sah + akan tamat + tamat).
export function tabUnit(aktif, href) {
  const n = (u) => { const c = kiraUnit(u); return c.SAH + c['AKAN TAMAT'] + c.TAMAT; };
  const t = (u, label) => {
    const on = (aktif || null) === (u || null);
    return `<a class="utab${on ? ' on' : ''}" href="${href(u ? unitKunci(u) : '')}"${on ? ' aria-current="true"' : ''}>${label}<span class="utab-n">${n(u)}</span></a>`;
  };
  return `<nav class="utabs" aria-label="Pilih unit">${t(null, 'Semua')}${senaraiUnit().map((u) => t(u, unitPendek(u))).join('')}</nav>`;
}
