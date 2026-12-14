// Cari (phone): satu kotak carian, penapis status dan jenis, senarai dikumpul ikut jenis permit.
// Di PC, alamat #/cari dibuka sebagai Jadual DAFTAR.
import { I } from '../icons.js';
import { esc, norm, debounce, scase, fmtShort, fmtJam } from '../util.js';
import { state, groupByJenis } from '../store.js';
import { recordRow, empty, groupHead } from '../ui.js';
import { baharu, isBaharu, infoBaharu, muatBaharu, HARI_BAHARU } from '../baharu.js';
import { unitOf, cariUnit, unitKunci, unitPendek, jenisUnit } from '../unit.js';

const FILTERS = [
  ['semua', 'Semua'],
  ['baharu', 'Baharu'],
  ['perhatian', 'Perlu tindakan'],
  ['SAH', 'Sah'],
  ['AKAN TAMAT', 'Akan tamat'],
  ['TAMAT', 'Tamat'],
];

// Yang perlu tindakan dahulu, kemudian yang masih sah, dan rekod lama di bawah.
const RANK = { 'TAMAT': 0, 'AKAN TAMAT': 1, 'SAH': 2, 'TIADA TARIKH': 3, 'REKOD': 4, 'SELESAI': 5, 'DIPERBAHARUI': 6 };

function match(r, f) {
  if (f === 'semua') return true;
  if (f === 'perhatian') return r.status === 'AKAN TAMAT' || r.status === 'TAMAT';
  if (f === 'aktif') return r.status === 'SAH' || r.status === 'AKAN TAMAT' || r.status === 'TAMAT'; // dari Jadual DAFTAR di PC
  if (f === 'BERMUSIM') return r.tempoh === 'BERMUSIM';
  if (f === 'baharu') return isBaharu(r);
  return r.status === f;
}

// u: unit (dari tab unit di Utama), kosong untuk semua unit.
export function search(q, f, j, u = null) {
  const n = norm(q);
  let rows = state.records.filter((r) => match(r, f) && (!j || r.jenis === j) && (!u || unitOf(r) === u));
  if (n) {
    rows = rows.filter((r) => norm([r.nama, r.noPermit, r.id, r.idLama, r.kawasan, r.kedudukan, r.pengurus, r.jenis].join('|')).includes(n));
  }
  // Baharu: terbaru di atas.
  if (f === 'baharu') {
    const masa = (r) => { const b = infoBaharu(r); return b && b.bila ? b.bila.getTime() : 0; };
    return rows.sort((a, b) => masa(b) - masa(a));
  }
  return rows.sort((a, b) => (RANK[a.status] ?? 3) - (RANK[b.status] ?? 3)
    || (a.status === 'AKAN TAMAT' ? (a.baki ?? 0) - (b.baki ?? 0) : (b.tamat || b.mula || 0) - (a.tamat || a.mula || 0)));
}

function jenisAda(u) {
  const s = new Set(state.records.map((r) => r.jenis).filter(Boolean));
  return u ? jenisUnit(u).filter((x) => s.has(x)) : [...s].sort();
}

const pilihanJenis = (u, j) => `<option value="">Semua jenis</option>
            ${jenisAda(u).map((x) => `<option value="${esc(x)}"${x === j ? ' selected' : ''}>${esc(scase(x))}</option>`).join('')}`;

export default {
  nav: 'cari',
  render(ctx) {
    const q = ctx.q.get('q') || '';
    const f = ctx.q.get('status') || 'semua';
    const j = ctx.q.get('jenis') || '';
    const u = cariUnit(ctx.q.get('unit'));
    return `<div class="page">
      <h1 class="h1">Cari permit</h1>
      ${u ? `<p class="cari-unit sub">Unit ${esc(unitPendek(u))} sahaja · <button type="button" class="link" id="unit-x">Tunjuk semua unit</button></p>` : ''}
      <div class="search">
        <label class="sr" for="q">Cari permit</label>
        ${I.search}
        <input id="q" type="search" value="${esc(q)}" placeholder="Nama, no. permit atau lokasi" autocomplete="off" enterkeyhint="search">
        <button type="button" class="clear" aria-label="Kosongkan carian" ${q ? '' : 'hidden'}>${I.x}</button>
      </div>
      <div class="chips" role="group" aria-label="Tapis status">
        ${FILTERS.filter(([k]) => !(k === 'baharu' && state.ketua)).map(([k, l]) => `<button type="button" class="chip${k === f ? ' on' : ''}" data-f="${esc(k)}" aria-pressed="${k === f}">${l}</button>`).join('')}
      </div>
      <div class="cari-bar">
        <span class="count" id="count"></span>
        <label><span class="sr">Jenis permit</span>
          <select class="sel" id="jenis">
            ${pilihanJenis(u, j)}
          </select>
        </label>
      </div>
      <div id="results"></div>
    </div>`;
  },
  bind(el, ctx) {
    let q = ctx.q.get('q') || '';
    let f = ctx.q.get('status') || 'semua';
    let j = ctx.q.get('jenis') || '';
    let u = cariUnit(ctx.q.get('unit'));
    let limit = 40;
    const input = el.querySelector('#q');
    const clear = el.querySelector('.clear');
    const out = el.querySelector('#results');
    const count = el.querySelector('#count');

    const sync = () => {
      const p = new URLSearchParams();
      if (q) p.set('q', q);
      if (f !== 'semua') p.set('status', f);
      if (j) p.set('jenis', j);
      if (u) p.set('unit', unitKunci(u));
      const s = p.toString();
      history.replaceState(null, '', `#/cari${s ? `?${s}` : ''}`);
    };

    const draw = () => {
      const rows = search(q, f, j, u);
      if (f === 'baharu') {
        count.textContent = baharu() ? `${rows.length} permit ditambah dalam ${HARI_BAHARU} hari lepas` : 'Membaca log aktiviti…';
        // Senarai rata, terbaru di atas, dengan masa dan nama yang menambah.
        let html = rows.length
          ? `<section class="rows" aria-label="Permit baharu">${rows.slice(0, limit).map((r) => {
            const b = infoBaharu(r);
            return recordRow(r, { tambahan: b && b.bila ? `Ditambah ${fmtShort(b.bila)}, ${fmtJam(b.bila)}${b.oleh ? ` · ${b.oleh}` : ''}` : '' });
          }).join('')}</section>`
          : baharu() ? empty('Tiada permit baharu', `Tiada permit ditambah melalui app dalam ${HARI_BAHARU} hari lepas.`) : '';
        if (rows.length > limit) html += `<button type="button" class="btn ghost wide" data-more style="margin-top:12px">Tunjuk lagi (${rows.length - limit})</button>`;
        out.innerHTML = html;
        return;
      }
      count.textContent = `${rows.length} permit dijumpai`;
      // Kumpul ikut jenis supaya permit parking, kaki lima dan lain-lain tidak bercampur.
      let left = limit;
      const parts = [];
      for (const g of groupByJenis(rows)) {
        if (left <= 0) break;
        parts.push(groupHead(g.jenis, String(g.rows.length)) + g.rows.slice(0, left).map((r) => recordRow(r, { noJenis: true })).join(''));
        left -= g.rows.length;
      }
      let html = rows.length
        ? `<section class="rows" aria-label="Keputusan carian">${parts.join('')}</section>`
        : empty('Tiada permit dijumpai', 'Cuba sebahagian nama sahaja, atau tukar penapis.');
      if (rows.length > limit) html += `<button type="button" class="btn ghost wide" data-more style="margin-top:12px">Tunjuk lagi (${rows.length - limit})</button>`;
      out.innerHTML = html;
    };

    input.addEventListener('input', debounce(() => {
      q = input.value.trim();
      clear.hidden = !q;
      limit = 40;
      sync();
      draw();
    }, 120));
    clear.addEventListener('click', () => {
      input.value = '';
      q = '';
      clear.hidden = true;
      sync();
      draw();
      input.focus();
    });
    el.querySelector('.chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]');
      if (!b) return;
      f = b.dataset.f;
      el.querySelectorAll('[data-f]').forEach((x) => {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-pressed', x === b);
      });
      limit = 40;
      sync();
      draw();
    });
    el.querySelector('#jenis').addEventListener('change', (e) => {
      j = e.target.value;
      limit = 40;
      sync();
      draw();
    });
    out.addEventListener('click', (e) => {
      if (e.target.closest('[data-more]')) { limit += 60; draw(); }
    });
    // Buang penapis unit: senarai jenis kembali kepada semua unit.
    el.querySelector('#unit-x')?.addEventListener('click', () => {
      u = null;
      el.querySelector('.cari-unit').remove();
      el.querySelector('#jenis').innerHTML = pilihanJenis(null, j);
      limit = 40;
      sync();
      draw();
    });
    // Data berubah di peranti lain: senarai dikemas kini di tempat, carian dan penapis kekal.
    const segarBaharu = () => {
      const sebelum = baharu();
      muatBaharu().then((m) => { if (el.isConnected && m !== sebelum) draw(); });
    };
    ctx.onSegar(() => { draw(); segarBaharu(); });
    draw();
    segarBaharu();
    if (!q && !ctx.q.get('status')) input.focus({ preventScroll: true });
  },
};
