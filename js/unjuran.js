// Unjuran kutipan: berapa boleh dikutip daripada permit tahunan yang sudah tamat atau akan tamat.
// Nilai pembaharuan: kiraan kadar TETAPAN untuk tempoh setahun (contohnya parking RM150 sebulan × petak × 12),
// jika tiada kadar, ikut bayaran terakhir. Permit bermusim, sekali bayar dan rekod sahaja tidak dikira.
import { state, anggaran, isRekod } from './store.js';
import { today, addDays, addMonths, diffDays, BULAN, BULAN_PENDEK } from './util.js';

export const BULAN_KE_DEPAN = 12;
// Permit yang tamat lebih lama dari ini dianggap tidak akan diperbaharui lagi (premis mungkin tutup).
export const HAD_TUNGGAK = 365;

export function nilaiPembaharuan(r) {
  const mula = addDays(r.tamat, 1);
  const a = anggaran({ ...r, mula, tamat: addDays(addMonths(mula, 12), -1), tempoh: 'TAHUNAN' });
  if (a && a.total > 0) return { nilai: Math.round(a.total * 100) / 100, cara: 'kadar' };
  if (r.dibayar > 0) return { nilai: r.dibayar, cara: 'bayaran terakhir' };
  return { nilai: 0, cara: '' };
}

let cache = null;

export function unjuran() {
  if (cache && cache.records === state.records) return cache.v;
  const t = today();
  const awalBulan = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1));
  const bulan = Array.from({ length: BULAN_KE_DEPAN }, (_, i) => {
    const d = addMonths(awalBulan, i);
    return { i, d, label: `${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`, pendek: BULAN_PENDEK[d.getUTCMonth()], nilai: 0, n: 0, rows: [] };
  });
  const tunggak = { nilai: 0, n: 0, rows: [] };
  let lamaSangat = 0;
  let tiadaNilai = 0;
  for (const r of state.records) {
    if (!r.tamat || r.tempoh !== 'TAHUNAN' || isRekod(r.jenis)) continue;
    if (r.status === 'DIPERBAHARUI' || r.status === 'SELESAI' || state.renewals.has(r.id)) continue;
    const { nilai, cara } = nilaiPembaharuan(r);
    const baharu = addDays(r.tamat, 1);
    const x = { r, nilai, cara, baharu };
    if (r.tamat < t) {
      if (diffDays(r.tamat, t) > HAD_TUNGGAK) { lamaSangat++; continue; }
      if (!nilai) { tiadaNilai++; continue; }
      tunggak.nilai += nilai; tunggak.n++; tunggak.rows.push(x);
      continue;
    }
    const k = (baharu.getUTCFullYear() - awalBulan.getUTCFullYear()) * 12 + baharu.getUTCMonth() - awalBulan.getUTCMonth();
    if (k < 0 || k >= BULAN_KE_DEPAN) continue;
    if (!nilai) { tiadaNilai++; continue; }
    bulan[k].nilai += nilai; bulan[k].n++; bulan[k].rows.push(x);
  }
  const jumlah = tunggak.nilai + bulan.reduce((s, b) => s + b.nilai, 0);
  const v = { tunggak, bulan, jumlah, lamaSangat, tiadaNilai };
  cache = { records: state.records, v };
  return v;
}
