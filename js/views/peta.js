// Peta premis: permit yang ada koordinat ditanda ikut status. Leaflet disimpan dalam app (vendor/leaflet),
// jubin peta dari OpenStreetMap. Permit tanpa koordinat disenaraikan supaya boleh dilengkapkan di Butiran.
import { esc, scase, tcase, fmtMed, STATUS } from '../util.js';
import { state, canEdit } from '../store.js';
import { header, recordRow } from '../ui.js';

const SERIAN = [1.1666, 110.5666];
const RANK = { 'TAMAT': 0, 'AKAN TAMAT': 1, 'SAH': 2 };
const PENAPIS = [
  ['aktif', 'Semua', ['SAH', 'AKAN TAMAT', 'TAMAT']],
  ['tindakan', 'Perlu tindakan', ['AKAN TAMAT', 'TAMAT']],
  ['sah', 'Masih berjalan', ['SAH', 'AKAN TAMAT']],
  ['tamat', 'Tamat', ['TAMAT']],
];
const LANGKAH = 30;

let muat = null;
function muatLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!muat) {
    muat = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'vendor/leaflet/leaflet.css';
      document.head.appendChild(css);
      const s = document.createElement('script');
      s.src = 'vendor/leaflet/leaflet.js';
      s.onload = () => resolve(window.L);
      s.onerror = () => { muat = null; reject(new Error('Peta tidak dapat dimuat. Semak sambungan internet.')); };
      document.head.appendChild(s);
    });
  }
  return muat;
}

export function koordinat(v) {
  const m = String(v || '').match(/(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (lat === 0 && lng === 0)) return null;
  return [lat, lng];
}

function pilihan(ctx) {
  const s = PENAPIS.find((x) => x[0] === ctx.q.get('s')) || PENAPIS[0];
  const j = String(ctx.q.get('j') || '').toUpperCase();
  const rows = state.records.filter((r) => s[2].includes(r.status) && (!j || r.jenis === j));
  return { s, j, rows };
}

const warna = () => {
  const cs = getComputedStyle(document.documentElement);
  const v = (n, d) => cs.getPropertyValue(n).trim() || d;
  return { 'SAH': v('--green', '#86efac'), 'AKAN TAMAT': v('--amber', '#fcd34d'), 'TAMAT': v('--rose', '#fca5a5'), lain: v('--grey', '#c5cbd3') };
};

export default {
  nav: 'peta',
  render(ctx) {
    const { s, j, rows } = pilihan(ctx);
    const ada = rows.filter((r) => koordinat(r.koordinat));
    const tiada = rows.filter((r) => !koordinat(r.koordinat)).sort((a, b) => (RANK[a.status] ?? 3) - (RANK[b.status] ?? 3) || a.nama.localeCompare(b.nama));
    const had = Number(ctx.q.get('n') || LANGKAH);
    const q = (o) => {
      const p = new URLSearchParams({ s: s[0], ...(j ? { j } : {}), ...o });
      if (p.get('s') === 'aktif') p.delete('s');
      for (const [k, v] of [...p]) if (!v) p.delete(k);
      const t = p.toString();
      return `#/peta${t ? `?${t}` : ''}`;
    };
    return `<div class="page full">
      ${header('Peta premis', { back: '#/utama', sub: `${ada.length} permit di peta · ${tiada.length} belum ada koordinat` })}
      <div class="fbar">
        <div class="chips" role="group" aria-label="Status">${PENAPIS.map((x) => `<a class="chip${x === s ? ' on' : ''}" href="${q({ s: x[0], n: '' })}">${esc(x[1])}</a>`).join('')}</div>
        <label class="sr" for="pt-j">Jenis permit</label>
        <select id="pt-j" class="inp sel"><option value="">Semua jenis</option>${state.tetapan.jenis.map((x) => `<option value="${esc(x.jenis)}"${x.jenis === j ? ' selected' : ''}>${esc(scase(x.jenis))}</option>`).join('')}</select>
      </div>
      <div class="pt-wrap">
        <div>
          <div id="peta" class="pt-map" role="region" aria-label="Peta premis"></div>
          <div class="pt-leg">${['SAH', 'AKAN TAMAT', 'TAMAT'].map((k) => `<span><i data-w="${k}"></i>${esc(STATUS[k] ? STATUS[k].label : k)}</span>`).join('')}</div>
        </div>
        <section class="rows" aria-labelledby="pt-t">
          <div class="rows-h"><h2 class="h2" id="pt-t">Belum ada koordinat</h2><span class="sub">${tiada.length}</span></div>
          <div class="rows-empty">${canEdit() ? 'Buka permit semasa berada di premis dan tekan butang lokasi untuk simpan koordinat.' : 'Koordinat diisi oleh focal person dari halaman permit.'}</div>
          ${tiada.slice(0, had).map((r) => recordRow(r)).join('')}
          ${tiada.length > had ? `<a class="btn ghost wide pm-more" href="${q({ n: had + LANGKAH })}">Tunjuk ${Math.min(LANGKAH, tiada.length - had)} lagi</a>` : ''}
        </section>
      </div>
    </div>`;
  },
  bind(el, ctx) {
    const W = warna();
    el.querySelectorAll('[data-w]').forEach((i) => { i.style.background = W[i.dataset.w]; });
    el.querySelector('#pt-j').addEventListener('change', (e) => {
      const p = new URLSearchParams(ctx.q);
      if (e.target.value) p.set('j', e.target.value); else p.delete('j');
      p.delete('n');
      const t = p.toString();
      ctx.go(`#/peta${t ? `?${t}` : ''}`);
    });
    const box = el.querySelector('#peta');
    const { rows } = pilihan(ctx);
    muatLeaflet().then((L) => {
      if (!box.isConnected) return;
      const map = L.map(box, { zoomControl: true }).setView(SERIAN, 14);
      map.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(map);
      // Permit di premis yang sama dikumpul dalam satu penanda.
      const kump = new Map();
      for (const r of rows) {
        const k = koordinat(r.koordinat);
        if (!k) continue;
        const key = `${k[0].toFixed(5)},${k[1].toFixed(5)}`;
        if (!kump.has(key)) kump.set(key, { k, rows: [] });
        kump.get(key).rows.push(r);
      }
      const titik = [];
      for (const { k, rows: rs } of kump.values()) {
        rs.sort((a, b) => (RANK[a.status] ?? 3) - (RANK[b.status] ?? 3));
        const c = W[rs[0].status] || W.lain;
        const m = L.circleMarker(k, { radius: rs.length > 1 ? 10 : 8, color: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0a0b0c', weight: 2, fillColor: c, fillOpacity: 0.95 }).addTo(map);
        m.bindPopup(`<div class="pt-pop">${rs.map((r) => `<div style="margin-bottom:6px"><b>${esc(r.nama)}</b>${esc([scase(r.jenis), r.kawasan ? tcase(r.kawasan) : '', r.tamat ? `${r.status === 'SAH' ? 'Sah hingga' : STATUS[r.status] ? STATUS[r.status].label : r.status} ${fmtMed(r.tamat)}` : ''].filter(Boolean).join(' · '))}<br><a href="#/permit/${encodeURIComponent(r.id)}">Buka ${esc(r.id)}</a></div>`).join('')}</div>`);
        titik.push(k);
      }
      if (titik.length) map.fitBounds(titik, { padding: [30, 30], maxZoom: 17 });
      setTimeout(() => map.invalidateSize(), 50);
    }).catch((err) => {
      box.innerHTML = `<div class="empty"><div class="sub">${esc(err.message)}</div></div>`;
    });
  },
};
