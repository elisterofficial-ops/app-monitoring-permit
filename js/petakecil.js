// Peta kecil tanpa jubin: titik premis berkoordinat diletak ikut jarak sebenar dalam kotak (lebar dalam meter).
// Dipakai di Utama telefon (semua premis dalam paparan) dan Butiran (premis ini dan jirannya).
import { esc } from './util.js';
import { koordinat } from './views/peta.js';

const RANK = { 'SAH': 0, 'AKAN TAMAT': 1, 'TAMAT': 2 };
const cls = (s) => (s === 'TAMAT' ? 'bad' : s === 'AKAN TAMAT' ? 'warn' : s === 'SAH' ? 'ok' : 'mute');

export function petaKecil(rows, { pusat = null, lebar = 1600, nisbah = 196 / 356, sorot = '', kosong = 'Belum ada koordinat premis untuk paparan ini.' } = {}) {
  const titik = rows.map((r) => ({ r, k: koordinat(r.koordinat) })).filter((x) => x.k);
  if (!titik.length) return { html: `<span class="pkm-kosong">${esc(kosong)}</span>`, ada: 0, luar: 0 };
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const lat0 = pusat ? pusat[0] : med(titik.map((x) => x.k[0]));
  const lng0 = pusat ? pusat[1] : med(titik.map((x) => x.k[1]));
  const kos = Math.cos((lat0 * Math.PI) / 180);
  const tinggi = lebar * nisbah;
  let luar = 0;
  const pins = titik.map(({ r, k }) => {
    const x = 50 + (((k[1] - lng0) * 111320 * kos) / lebar) * 100;
    const y = 50 - (((k[0] - lat0) * 110574) / tinggi) * 100;
    if (x < 3 || x > 97 || y < 4 || y > 96) { luar++; return null; }
    return { r, x, y };
  }).filter(Boolean).sort((p, q) => (p.r.id === sorot) - (q.r.id === sorot) || (RANK[p.r.status] ?? 0) - (RANK[q.r.status] ?? 0));
  const skala = lebar >= 1200 ? 500 : 100;
  const html = pins.map(({ r, x, y }) => `<a class="pkm-pin ${cls(r.status)}${r.id === sorot ? ' cur' : ''}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%" href="#/permit/${encodeURIComponent(r.id)}" aria-label="${esc(`${r.nama}, ${r.id}`)}" title="${esc(r.nama)}"></a>`).join('')
    + `<span class="pkm-skala" aria-hidden="true"><i style="width:${((skala / lebar) * 100).toFixed(2)}%"></i>${skala} m</span>`;
  return { html, ada: pins.length, luar };
}
