// Pemilik: semua permit seorang pemohon atau syarikat walaupun namanya ditulis dengan ejaan berlainan.
// #/pemilik: cadangan gabung nama dan senarai pemilik. #/pemilik/<nama utama>: halaman seorang pemilik.
import { I } from '../icons.js';
import { esc, fmtRM, norm, debounce, scase } from '../util.js';
import { state, canEdit, groupByJenis } from '../store.js';
import { header, empty, toast, busy, groupHead, recordRow } from '../ui.js';
import {
  ejaan, pemilikBagi, kumpulanPemilik, semuaPemilik, pautanPemilik, cadangan, cadanganUtama,
  gabungNama, asingkanNama, tukarNamaUtama, tandaBukanSama,
} from '../pemilik.js';

const LANGKAH = 50;
const BERJALAN = new Set(['SAH', 'AKAN TAMAT']);

const jumlah = (rows) => rows.reduce((s, r) => s + (r.dibayar || 0), 0);

function ringkas(g) {
  const jenis = [...new Set(g.rekod.map((r) => scase(r.jenis)))];
  return [`${g.rekod.length} permit`, jenis.slice(0, 3).join(', ') + (jenis.length > 3 ? ` +${jenis.length - 3}` : ''), g.ejaan.size > 1 ? `${g.ejaan.size} ejaan` : '']
    .filter(Boolean).join(' · ');
}

function barisPemilik(g) {
  const tamat = g.rekod.filter((r) => r.status === 'TAMAT').length;
  return `<a class="row-i" href="${pautanPemilik(g.utama)}">
    <span class="row-m"><span class="row-n">${esc(g.utama)}</span><span class="row-s">${esc(ringkas(g))}</span></span>
    <span class="row-r">${tamat ? `<span class="badge bad">${tamat} tamat</span>` : ''}<span class="row-d">${esc(fmtRM(jumlah(g.rekod)))}</span></span>
  </a>`;
}

function kadCadangan(x) {
  const utama = cadanganUtama(x.ahli);
  return `<div class="pm-g" data-kunci="${esc(x.kunci)}">
    <div class="pm-ahli">
      ${x.ahli.map((a) => `<label class="pm-a"><input type="checkbox" class="cb" checked value="${esc(a.nama)}">
        <span class="pm-am"><span class="pm-an">${esc(a.nama)}</span><span class="sub">${a.n} permit${a.ejaan.length > 1 ? ` · ${a.ejaan.length} ejaan sudah digabung` : ''}</span></span></label>`).join('')}
    </div>
    <div class="pm-f">
      <label class="lbl" for="u-${esc(norm(x.kunci)).slice(0, 40)}">Nama utama</label>
      <select class="inp sel" id="u-${esc(norm(x.kunci)).slice(0, 40)}">${x.ahli.map((a) => `<option${a.nama === utama ? ' selected' : ''}>${esc(a.nama)}</option>`).join('')}</select>
    </div>
    <div class="row-btns">
      <button type="button" class="btn primary sm" data-gabung>${I.check}Gabung</button>
      <button type="button" class="btn ghost sm" data-bukan>Bukan sama</button>
    </div>
  </div>`;
}

function senarai(ctx) {
  const semua = semuaPemilik().sort((a, b) => b.rekod.length - a.rekod.length || a.utama.localeCompare(b.utama));
  const edit = canEdit();
  const c = edit ? cadangan() : { aktif: [], ditolak: [] };
  const digabung = semua.filter((g) => g.ejaan.size > 1).length;
  const had = Number(ctx.q.get('n') || 5);
  const cad = edit && (c.aktif.length || c.ditolak.length) ? `<section class="card pm-cad" aria-labelledby="cad-h">
      <h2 class="h2" id="cad-h">Cadangan gabung nama</h2>
      <p class="sub2" style="margin:0">App jumpa ${c.aktif.length + c.ditolak.length} kumpulan nama yang hampir sama: ${digabung} pemilik sudah digabung, ${c.ditolak.length} ditanda bukan sama, ${c.aktif.length} belum disemak. Tanda ejaan yang betul-betul pemilik sama, pilih nama utama, kemudian tekan Gabung. DAFTAR tidak diubah.</p>
      <div class="pm-gs">${c.aktif.slice(0, had).map(kadCadangan).join('')}</div>
      ${c.aktif.length > had ? `<a class="btn ghost wide" href="#/pemilik?n=${had + 10}">Tunjuk ${Math.min(10, c.aktif.length - had)} lagi (${c.aktif.length - had} berbaki)</a>` : ''}
      ${c.ditolak.length ? `<details class="pm-tolak"><summary>Ditanda bukan sama (${c.ditolak.length})</summary>
        ${c.ditolak.map((x) => `<div class="isu-x"><span>${esc(x.kunci)}</span><button type="button" class="link" data-batal="${esc(x.kunci)}">Batal tanda</button></div>`).join('')}
      </details>` : ''}
    </section>` : '';
  return `<div class="page wide">
    ${header('Pemilik', { back: '#/utama', sub: `${semua.length} pemilik · semua permit ikut nama pemohon` })}
    ${cad}
    <div class="search"><label class="sr" for="pm-q">Cari pemilik</label>${I.search}<input id="pm-q" type="search" placeholder="Nama pemohon atau syarikat" autocomplete="off"></div>
    <section class="rows" id="pm-list" aria-label="Senarai pemilik"></section>
  </div>`;
}

function halaman(ctx, g) {
  const edit = canEdit();
  const rekod = [...g.rekod].sort((a, b) => (b.mula || 0) - (a.mula || 0));
  const berjalan = rekod.filter((r) => BERJALAN.has(r.status)).length;
  const tamat = rekod.filter((r) => r.status === 'TAMAT').length;
  const tahun = rekod.filter((r) => r.mula).map((r) => r.mula.getUTCFullYear());
  const jenis = [...new Set(rekod.map((r) => r.jenis))];
  const ejaanList = [...g.ejaan.entries()].sort((a, b) => (b[0] === g.utama) - (a[0] === g.utama) || b[1] - a[1]);
  const lain = edit ? semuaPemilik().filter((x) => x.utama !== g.utama).sort((a, b) => a.utama.localeCompare(b.utama)) : [];
  const groups = groupByJenis(rekod);
  return `<div class="page wide">
    ${header(g.utama, { back: '#/pemilik', sub: `${rekod.length} permit · ${g.ejaan.size} ejaan nama dalam DAFTAR` })}
    <div class="pm-kpis">
      <div class="kpi"><span class="kpi-l">Rekod permit</span><span class="kpi-n">${rekod.length}</span><span class="kpi-s">${esc(jenis.length === 1 ? scase(jenis[0]) : `${jenis.length} jenis permit`)}</span></div>
      <div class="kpi"><span class="kpi-l ${tamat ? 'bad' : 'ok'}">${tamat ? 'Tamat' : 'Masih berjalan'}</span><span class="kpi-n">${tamat || berjalan}</span><span class="kpi-s">${tamat ? `${berjalan} masih berjalan` : 'tiada yang tamat'}</span></div>
      <div class="kpi"><span class="kpi-l">Jumlah dibayar</span><span class="kpi-n">${esc(fmtRM(jumlah(rekod)))}</span><span class="kpi-s">${tahun.length ? `sejak ${Math.min(...tahun)}` : '-'}</span></div>
    </div>
    <div class="pm-cols">
      <section class="rows" aria-labelledby="ej-h">
        <div class="rows-h"><h2 class="h2" id="ej-h">Ejaan nama</h2><span class="sub">${g.ejaan.size}</span></div>
        ${ejaanList.map(([sp, n]) => `<div class="row-i pm-e">
          <span class="row-m"><span class="row-n">${esc(sp)}</span><span class="row-s">${n} rekod</span></span>
          ${sp === g.utama ? '<span class="pill">Nama utama</span>' : edit ? `<button type="button" class="link" data-asing="${esc(sp)}">Asingkan</button>` : ''}
        </div>`).join('')}
        ${edit && g.ejaan.size > 1 ? `<div class="pm-f pad">
          <label class="lbl" for="pm-ut">Tukar nama utama</label>
          <div class="inrow"><select id="pm-ut" class="inp sel">${ejaanList.map(([sp]) => `<option${sp === g.utama ? ' selected' : ''}>${esc(sp)}</option>`).join('')}</select>
          <button type="button" class="btn ghost sm" id="pm-tukar">Tukar</button></div>
        </div>` : ''}
        ${edit ? `<div class="pm-f pad">
          <label class="lbl" for="pm-lain">Gabung dengan nama lain</label>
          <div class="inrow"><input id="pm-lain" class="inp" list="pm-dl" placeholder="Taip nama pemohon lain" autocomplete="off">
          <button type="button" class="btn ghost sm" id="pm-gab">Gabung</button></div>
          <datalist id="pm-dl">${lain.map((x) => `<option value="${esc(x.utama)}">`).join('')}</datalist>
        </div>` : ''}
      </section>
      <section class="rows" aria-label="Permit pemilik ini">
        ${groups.map((x) => `${groupHead(x.jenis, `${x.rows.length} rekod`)}${x.rows.map((r) => recordRow(r, { noJenis: true })).join('')}`).join('')}
      </section>
    </div>
    ${edit ? `<a class="btn primary big" href="#/tambah/baru?nama=${encodeURIComponent(g.utama)}">${I.plusc}Permit baru untuk pemilik ini</a>` : ''}
  </div>`;
}

export default {
  nav: 'pemilik',
  render(ctx) {
    if (!ctx.arg) return senarai(ctx);
    const sp = ejaan(ctx.arg);
    const g = kumpulanPemilik(sp) || kumpulanPemilik(pemilikBagi(sp));
    if (!g) return `<div class="page">${header('Pemilik', { back: '#/pemilik' })}${empty('Pemilik tidak dijumpai', 'Tiada rekod dalam DAFTAR atas nama ini.')}</div>`;
    return halaman(ctx, g);
  },
  bind(el, ctx) {
    const jalan = async (btn, teks, fn, msg, ke) => {
      busy(btn, true, teks);
      try {
        await ctx.withAuth(fn);
        if (ke) ctx.go(ke); else ctx.rerender();
        toast(msg, 'ok');
      } catch (err) {
        busy(btn, false);
        ctx.fail(err);
      }
    };

    if (!ctx.arg) {
      const list = el.querySelector('#pm-list');
      const q = el.querySelector('#pm-q');
      let had = LANGKAH;
      const semua = semuaPemilik().sort((a, b) => b.rekod.length - a.rekod.length || a.utama.localeCompare(b.utama));
      const draw = () => {
        const n = norm(q.value);
        const f = n ? semua.filter((g) => [...g.ejaan.keys()].some((sp) => norm(sp).includes(n))) : semua;
        list.innerHTML = f.length
          ? `<div class="rows-h"><h2 class="h2">Semua pemilik</h2><span class="sub">${f.length}</span></div>${f.slice(0, had).map(barisPemilik).join('')}
            ${f.length > had ? `<button type="button" class="btn ghost wide pm-more" id="pm-more">Tunjuk ${Math.min(LANGKAH, f.length - had)} lagi (${f.length - had} berbaki)</button>` : ''}`
          : '<div class="rows-empty">Tiada pemilik dengan nama itu.</div>';
      };
      q.addEventListener('input', debounce(() => { had = LANGKAH; draw(); }, 120));
      draw();
      el.addEventListener('click', async (e) => {
        if (e.target.closest('#pm-more')) { had += LANGKAH; draw(); return; }
        const kad = e.target.closest('.pm-g');
        const gab = e.target.closest('[data-gabung]');
        const bkn = e.target.closest('[data-bukan]');
        const btl = e.target.closest('[data-batal]');
        if (gab && kad) {
          const pilih = [...kad.querySelectorAll('input.cb:checked')].map((x) => x.value);
          const utama = kad.querySelector('select').value;
          if (pilih.length < 2) { toast('Tanda sekurang-kurangnya dua nama untuk digabung.', 'err'); return; }
          if (!pilih.includes(utama)) { toast('Nama utama mesti salah satu nama yang ditanda.', 'err'); return; }
          await jalan(gab, 'Menggabung…', () => gabungNama(pilih, utama), `${pilih.length} nama digabung di bawah ${utama}.`);
        } else if (bkn && kad) {
          await jalan(bkn, 'Menyimpan…', () => tandaBukanSama(kad.dataset.kunci, true), 'Ditanda bukan pemilik sama.');
        } else if (btl) {
          await jalan(btl, 'Menyimpan…', () => tandaBukanSama(btl.dataset.batal, false), 'Dikembalikan ke cadangan.');
        }
      });
      return;
    }

    const g = kumpulanPemilik(ejaan(ctx.arg)) || kumpulanPemilik(pemilikBagi(ejaan(ctx.arg)));
    if (!g) return;
    el.addEventListener('click', async (e) => {
      const as = e.target.closest('[data-asing]');
      if (as) {
        await jalan(as, 'Mengasingkan…', () => asingkanNama(as.dataset.asing), `${as.dataset.asing} diasingkan.`);
      } else if (e.target.closest('#pm-tukar')) {
        const b = el.querySelector('#pm-tukar');
        const baru = el.querySelector('#pm-ut').value;
        if (baru === g.utama) return;
        await jalan(b, 'Menukar…', () => tukarNamaUtama(g.utama, baru), `Nama utama kini ${baru}.`, pautanPemilik(baru));
      } else if (e.target.closest('#pm-gab')) {
        const b = el.querySelector('#pm-gab');
        const v = ejaan(el.querySelector('#pm-lain').value);
        const lain = v && (kumpulanPemilik(v) || kumpulanPemilik(pemilikBagi(v)));
        if (!lain) { toast('Nama itu tiada dalam DAFTAR. Pilih dari senarai cadangan.', 'err'); return; }
        if (lain.utama === g.utama) { toast('Nama itu sudah milik pemilik ini.', 'err'); return; }
        await jalan(b, 'Menggabung…', () => gabungNama([g.utama, lain.utama], g.utama), `${lain.utama} digabung di bawah ${g.utama}.`);
      }
    });
  },
};
