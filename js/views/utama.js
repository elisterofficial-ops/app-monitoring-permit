// Utama: carian, tiga nombor status, senarai perlu tindakan dan kutipan tahun ini. Ringkas supaya mudah dibaca.
import { I } from '../icons.js';
import { esc, fmtRM, fmtLong, today, timeAgo, dayName } from '../util.js';
import { state, counts, perhatian, hasil } from '../store.js';
import { initials, recordRow } from '../ui.js';

export default {
  nav: 'utama',
  render() {
    const u = state.user || {};
    const y = today().getUTCFullYear();
    const h = hasil(y);
    const c = counts();
    const list = perhatian();
    return `<div class="page">
      ${state.offline ? `<div class="offline">Luar talian. Data dikemas kini ${esc(timeAgo(state.loadedAt))}.</div>` : ''}
      <div class="top">
        <div class="top-t">
          <span class="sub">${esc(`${dayName(today())}, ${fmtLong(today())}`)}</span>
          <h1 class="h1">Permit Penguatkuasa</h1>
        </div>
        <a class="who" href="#/profil" aria-label="Profil dan tetapan">
          ${state.ketua ? '<img class="who-logo" src="icons/icon-192.png" alt="" width="44" height="44">' : `<span class="avatar">${esc(initials(u.name, u.email))}</span>`}
        </a>
      </div>

      <a class="search" href="#/cari">${I.search}<span>Cari nama, no. permit atau lokasi</span></a>

      <div class="tiles3">
        <a class="tile" href="#/cari?status=SAH"><span class="tile-n">${c.SAH}</span><span class="tile-l ok">Sah</span></a>
        <a class="tile" href="#/cari?status=AKAN%20TAMAT"><span class="tile-n">${c['AKAN TAMAT']}</span><span class="tile-l warn">Akan tamat</span></a>
        <a class="tile" href="#/cari?status=TAMAT"><span class="tile-n">${c.TAMAT}</span><span class="tile-l bad">Tamat</span></a>
      </div>

      <section class="rows" aria-labelledby="pt-h">
        <div class="rows-h"><h2 class="h2" id="pt-h">Perlu tindakan</h2>${list.length > 4 ? `<a href="#/cari?status=perhatian" class="small">Lihat semua ${list.length}</a>` : ''}</div>
        ${list.length ? list.slice(0, 4).map((r) => recordRow(r)).join('') : '<div class="rows-empty">Tiada permit yang tamat atau akan tamat.</div>'}
      </section>

      <a class="kutipan" href="#/hasil">
        <span><span class="sub">Kutipan ${y}</span><br><span class="kutipan-v">${esc(fmtRM(h.total))}</span></span>
        <span class="small">Ikut unit</span>
      </a>
    </div>`;
  },
};
