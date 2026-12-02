// Log aktiviti: siapa tambah, sunting, padam dan pulihkan rekod, terbaru dahulu. Dibaca dari tab LOG AKTIVITI.
import { I } from '../icons.js';
import { esc, norm, debounce, fmtLong, fmtJam, isoDate, today, addDays } from '../util.js';
import { state } from '../store.js';
import { header, empty, busy } from '../ui.js';
import { bacaLog } from '../tab.js';

// Kumpulan tindakan untuk penapis. Warna pil ikut jenis tindakan.
const JENIS = [
  ['TAMBAH', 'Tambah', ['TAMBAH', 'IMPORT']],
  ['SUNTING', 'Sunting', ['SUNTING', 'SUNTING SERENTAK']],
  ['PADAM', 'Padam dan pulih', ['PADAM', 'PULIH', 'BUANG TERUS']],
  ['SEMAK', 'Semakan dan pemilik', ['BUKAN MASALAH', 'SEMAK SEMULA', 'GABUNG NAMA', 'ASINGKAN NAMA', 'BUKAN SAMA', 'NAMA UTAMA']],
  ['TETAPAN', 'Kadar dan pengguna', ['TETAPAN', 'PENGGUNA']],
];
const PIL = { 'TAMBAH': 'ok', 'IMPORT': 'ok', 'PADAM': 'bad', 'BUANG TERUS': 'bad', 'PULIH': 'warn', 'TETAPAN': 'cyan', 'PENGGUNA': 'cyan' };
const LABEL = {
  'TAMBAH': 'Tambah', 'IMPORT': 'Import', 'SUNTING': 'Sunting', 'SUNTING SERENTAK': 'Sunting serentak', 'PADAM': 'Ke tong sampah',
  'PULIH': 'Dipulihkan', 'BUANG TERUS': 'Buang terus', 'BUKAN MASALAH': 'Bukan masalah', 'SEMAK SEMULA': 'Semak semula',
  'GABUNG NAMA': 'Gabung nama', 'ASINGKAN NAMA': 'Asingkan nama', 'BUKAN SAMA': 'Bukan sama', 'NAMA UTAMA': 'Nama utama',
  'TETAPAN': 'Kadar dan jenis', 'PENGGUNA': 'Pengguna',
};
const LANGKAH = 150;

function hari(d) {
  if (!d) return 'Tarikh tidak diketahui';
  const k = isoDate(d);
  if (k === isoDate(today())) return `Hari ini · ${fmtLong(d)}`;
  if (k === isoDate(addDays(today(), -1))) return `Semalam · ${fmtLong(d)}`;
  return fmtLong(d);
}

function baris(x) {
  const id = x.id && state.byId.has(x.id)
    ? `<a href="#/permit/${encodeURIComponent(x.id)}">${esc(x.id)}</a>`
    : x.id ? `<span>${esc(x.id)}</span>` : '';
  return `<div class="lg-i">
    <span class="lg-t">${esc(fmtJam(x.bila))}</span>
    <div class="lg-m">
      <div class="lg-h"><b>${esc(x.nama || x.emel || '-')}</b><span class="pill ${PIL[x.tindakan] || 'mute'}">${esc(LABEL[x.tindakan] || x.tindakan)}</span>${id}</div>
      ${x.butiran ? `<div class="sub">${esc(x.butiran)}</div>` : ''}
    </div>
  </div>`;
}

export default {
  nav: 'log',
  render(ctx) {
    const id = String(ctx.q.get('id') || '').toUpperCase();
    return `<div class="page wide">
      ${header('Log aktiviti', { back: id ? `#/permit/${encodeURIComponent(id)}` : '#/profil', sub: 'Siapa tambah, sunting, padam dan pulihkan rekod' })}
      <div class="fbar">
        <div class="search"><label class="sr" for="lg-q">Cari dalam log</label>${I.search}<input id="lg-q" type="search" placeholder="ID rekod, nama atau perubahan" value="${esc(id)}" autocomplete="off"></div>
        <label class="sr" for="lg-j">Tindakan</label>
        <select id="lg-j" class="inp sel"><option value="">Semua tindakan</option>${JENIS.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>
        <label class="sr" for="lg-u">Pengguna</label>
        <select id="lg-u" class="inp sel"><option value="">Semua pengguna</option></select>
        <button type="button" class="btn ghost sm" id="lg-r">${I.refresh}Muat semula</button>
      </div>
      <div id="lg-list" class="lg"><div class="empty"><div class="sub"><span class="spin" aria-hidden="true"></span> Membaca log aktiviti…</div></div></div>
    </div>`;
  },
  bind(el, ctx) {
    const list = el.querySelector('#lg-list');
    const q = el.querySelector('#lg-q');
    const j = el.querySelector('#lg-j');
    const u = el.querySelector('#lg-u');
    let rows = [];
    let had = LANGKAH;
    const draw = () => {
      const n = norm(q.value);
      const kump = JENIS.find((x) => x[0] === j.value);
      const f = rows.filter((x) => (!kump || kump[2].includes(x.tindakan))
        && (!u.value || (x.emel || x.nama) === u.value)
        && (!n || norm(`${x.id} ${x.nama} ${x.emel} ${x.butiran}`).includes(n)));
      if (!rows.length) {
        list.innerHTML = empty('Belum ada aktiviti', 'Log bermula sebaik rekod pertama ditambah, disunting atau dipadam dari app ini.');
        return;
      }
      if (!f.length) { list.innerHTML = empty('Tiada padanan', 'Cuba perkataan lain atau buang penapis.'); return; }
      let html = '';
      let last = '';
      for (const x of f.slice(0, had)) {
        const k = x.bila ? isoDate(x.bila) : '';
        if (k !== last) { html += `<div class="lg-d">${esc(hari(x.bila))}</div>`; last = k; }
        html += baris(x);
      }
      if (f.length > had) html += `<button type="button" class="btn ghost wide" id="lg-more">Tunjuk ${Math.min(LANGKAH, f.length - had)} lagi (${f.length - had} berbaki)</button>`;
      list.innerHTML = `<div class="sub lg-n">${f.length} aktiviti</div>${html}`;
    };
    const muat = async (segar) => {
      rows = await ctx.withAuth(() => bacaLog({ segar }));
      const users = [...new Map(rows.map((x) => [x.emel || x.nama, x.nama || x.emel])).entries()].filter(([k]) => k);
      u.innerHTML = '<option value="">Semua pengguna</option>' + users.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('');
      draw();
    };
    q.addEventListener('input', debounce(() => { had = LANGKAH; draw(); }, 120));
    j.addEventListener('change', () => { had = LANGKAH; draw(); });
    u.addEventListener('change', () => { had = LANGKAH; draw(); });
    list.addEventListener('click', (e) => { if (e.target.closest('#lg-more')) { had += LANGKAH; draw(); } });
    el.querySelector('#lg-r').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      busy(b, true, 'Memuat…');
      try { await muat(true); } catch (err) { ctx.fail(err); }
      busy(b, false);
    });
    muat(false).catch((err) => {
      if (!el.isConnected) return;
      list.innerHTML = empty('Log tidak dapat dibaca', err.message || '');
      ctx.fail(err);
    });
  },
};
