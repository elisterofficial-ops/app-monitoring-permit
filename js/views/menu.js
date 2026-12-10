// Menu telefon, disusun ikut unit: setiap unit boleh dibuka untuk lihat jenis permitnya, papan unit dan laporan unit.
// Di bawahnya paparan umum dan pentadbiran. Di PC, semua ini ada dalam menu tepi.
import { I } from '../icons.js';
import { esc, fmtRM, today, scase } from '../util.js';
import { state, canEdit, isRekod } from '../store.js';
import { initials } from '../ui.js';
import { bilIsu } from '../semak.js';
import { unitPendek, unitPenuh, unitKunci, senaraiUnit, warnaUnit, rekodUnit, kiraUnit, hasilUnit, jenisUnit } from '../unit.js';

const ROLE = { 'ADMIN': 'Admin', 'FOCAL PERSON': 'Focal person', 'LIHAT': 'Lihat sahaja', 'KETUA': 'Lihat sahaja' };
const buka = new Set();
let bukaAdmin = false;

function kadUnit(u, h) {
  const c = kiraUnit(u);
  const td = c['AKAN TAMAT'] + c.TAMAT;
  const v = h.byUnit.get(u) || 0;
  const p = h.total ? Math.round((v / h.total) * 100) : 0;
  const k = unitKunci(u);
  const rows = rekodUnit(u);
  const uj = h.unitJenis.get(u) || new Map();
  const jenis = jenisUnit(u).map((j) => {
    const js = rows.filter((r) => r.jenis === j);
    const aktif = isRekod(j) ? `${js.length} rekod` : `${js.filter((r) => ['SAH', 'AKAN TAMAT', 'TAMAT'].includes(r.status)).length} aktif`;
    return `<a class="mn-j" href="#/cari?jenis=${encodeURIComponent(j)}"><span class="mn-jn">${esc(scase(j))}</span><span class="sub">${esc(aktif)}</span><span class="mono">${esc(fmtRM(uj.get(j) || 0, 0))}</span></a>`;
  }).join('');
  return `<details class="pn mn-u" data-u="${k}"${buka.has(k) ? ' open' : ''}>
      <summary>
        <span class="mn-sw" style="background:${warnaUnit(u)}" aria-hidden="true"></span>
        <span class="mn-um">
          <span class="iu-r"><span class="b">${esc(unitPendek(u))}</span><span class="mono">${esc(fmtRM(v, 0))}</span></span>
          <span class="sub">${esc(unitPenuh(u))}</span>
          <span class="sub">${c.SAH + td} aktif · <span class="${td ? 'amber' : 'ok-t'}">${td ? `${td} perlu tindakan` : 'semua sah'}</span> · ${p}% kutipan</span>
        </span>
        <span class="mn-chev">${I.down}</span>
      </summary>
      <div class="mn-isi">
        ${jenis || '<span class="sub">Tiada jenis permit.</span>'}
        <div class="mn-btn">
          <a class="btn primary" href="#/utama?unit=${k}">Papan unit</a>
          <a class="btn ghost" href="#/laporan?unit=${k}">Laporan unit</a>
        </div>
      </div>
    </details>`;
}

export default {
  nav: 'menu',
  render() {
    const y = today().getUTCFullYear();
    const h = hasilUnit(y, null);
    const units = senaraiUnit();
    const edit = canEdit();
    const u = state.user || {};
    const item = (href, ic, label, n = 0) => `<a class="mn-i" href="${href}">${ic}<span>${label}</span>${n ? `<span class="side-c">${n}</span>` : ''}${I.chevron}</a>`;
    return `<div class="page">
      <div class="top">
        <div class="top-t"><span class="lbl-k">Bahagian Penguatkuasa</span><h1 class="h1">Menu</h1></div>
        <a class="icon-btn" href="#/utama" aria-label="Tutup menu">${I.x}</a>
      </div>

      <section class="mn-sec" aria-labelledby="mn-uh">
        <div class="mn-tot"><span class="lbl-k" id="mn-uh">Unit · kutipan ${y}</span><span class="mono b">${esc(fmtRM(h.total))}</span></div>
        <div class="stk besar" aria-hidden="true">${units.map((x) => `<i style="flex:${h.byUnit.get(x) || 0} 1 0;background:${warnaUnit(x)}"></i>`).join('')}</div>
        ${units.map((x) => kadUnit(x, h)).join('')}
      </section>

      <section class="mn-sec" aria-labelledby="mn-gh">
        <span class="lbl-k" id="mn-gh">Umum</span>
        <div class="pn mn-l">
          ${item('#/jadual', I.sheet, 'Jadual DAFTAR')}
          ${item('#/pemilik', I.user, 'Pemilik')}
          ${item('#/peta', I.pin, 'Peta premis')}
          ${edit ? item('#/betul', I.alert, 'Perlu dibetulkan', bilIsu()) : ''}
          ${item('#/laporan', I.doc, 'Laporan PDF semua unit')}
        </div>
      </section>

      ${edit ? `<details class="pn mn-l mn-admin"${bukaAdmin ? ' open' : ''}>
        <summary class="mn-i">${I.gear}<span>Pentadbiran</span><span class="mn-chev">${I.down}</span></summary>
        ${item('#/log', I.refresh, 'Log aktiviti')}
        ${item('#/kadar', I.doc, 'Kadar dan jenis')}
        ${state.role === 'ADMIN' ? item('#/pengguna', I.user, 'Pengguna') : ''}
        ${item('#/tong', I.trash, 'Tong sampah', state.tong.length)}
      </details>` : ''}

      <a class="pn mn-prof" href="#/profil">
        ${state.ketua ? '<img class="who-logo" src="icons/icon-192.png" alt="" width="40" height="40">' : `<span class="avatar">${esc(initials(u.name, u.email))}</span>`}
        <span class="mn-um"><span class="b">${state.ketua ? 'Paparan lihat sahaja' : 'Profil saya'}</span><span class="sub">${esc(ROLE[state.role] || 'Profil')}</span></span>
        ${I.chevron}
      </a>
    </div>`;
  },
  bind(el) {
    el.querySelectorAll('details[data-u]').forEach((d) => d.addEventListener('toggle', () => {
      if (d.open) buka.add(d.dataset.u); else buka.delete(d.dataset.u);
    }));
    const a = el.querySelector('.mn-admin');
    if (a) a.addEventListener('toggle', () => { bukaAdmin = a.open; });
  },
};
