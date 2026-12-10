// Tong sampah: rekod yang dipadam disimpan 30 hari dan boleh dipulihkan dengan satu klik.
// Pulihkan untuk admin dan focal person. Buang terus dan Kosongkan tong untuk admin sahaja.
import { I } from '../icons.js';
import { esc, fmtMasa, tcase } from '../util.js';
import { state, pulihkan, buangTerus, groupByJenis } from '../store.js';
import { header, empty, toast, busy, openSheet, groupHead } from '../ui.js';
import { TONG_HARI, bakiHari } from '../tab.js';

const isAdmin = () => state.role === 'ADMIN';

function sahkan(tajuk, teks, butang) {
  return new Promise((resolve) => {
    let ok = false;
    const close = openSheet(`<h2 class="h2">${esc(tajuk)}</h2><p class="sub" style="margin:0">${esc(teks)}</p>
      <button type="button" class="btn big" id="t-ok" style="background:var(--rose);color:var(--rose-ink)">${I.trash}${esc(butang)}</button>
      <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet) => {
      sheet.querySelector('#t-ok').addEventListener('click', () => { ok = true; close(); });
    }, () => resolve(ok));
  });
}

function item(t) {
  const r = t.d.rec;
  const qty = r.kuantiti ? `${r.kuantiti} ${r.jenis === 'PARKING' ? 'petak' : 'unit'}` : '';
  const sub = [t.id, r.kawasan ? tcase(r.kawasan) : r.kedudukan || '', qty].filter(Boolean).join(' · ');
  const baki = bakiHari(t);
  return `<div class="tg-i">
    <div class="tg-m"><span class="tg-n">${esc(r.nama || t.pemohon || '-')}</span><span class="sub">${esc(sub)}</span></div>
    <div class="tg-c"><span>${esc(fmtMasa(t.bila) || '-')}</span><span class="sub">oleh ${esc(t.nama || t.emel || '-')}</span></div>
    <div class="tg-c"><span class="${t.sebab ? '' : 'muted'}">${esc(t.sebab || 'Tiada sebab ditulis')}</span></div>
    <div class="tg-c tg-b"><span>${baki} hari lagi</span></div>
    <div class="tg-a">
      <button type="button" class="btn primary sm" data-pulih="${esc(t.d.k)}">${I.renew}Pulihkan</button>
      ${isAdmin() ? `<button type="button" class="link danger" data-buang="${esc(t.d.k)}">Buang terus</button>` : ''}
    </div>
  </div>`;
}

export default {
  nav: 'tong',
  render() {
    const list = [...state.tong].sort((a, b) => (b.masa || 0) - (a.masa || 0));
    const groups = groupByJenis(list.map((t) => ({ ...t, jenis: String(t.jenis || t.d.rec.jenis || '').toUpperCase() })));
    return `<div class="page wide">
      ${header('Tong sampah', { back: '#/profil', sub: `${list.length} rekod · dibuang sendiri selepas ${TONG_HARI} hari` })}
      <div class="note info"><div class="sub2">Butang Padam tidak membuang rekod terus. Rekod dialih ke sini dan boleh dipulihkan ke DAFTAR dengan satu klik. Setiap padam dan pulih dicatat dalam <a href="#/log">Log aktiviti</a>.</div></div>
      ${list.length ? `<section class="card flush tg">
          ${groups.map((g) => `<div class="tg-g">${groupHead(g.jenis, `${g.rows.length} rekod`)}${g.rows.map(item).join('')}</div>`).join('')}
        </section>
        ${isAdmin() ? `<button type="button" class="btn ghost danger" id="kosong">${I.trash}Kosongkan tong (${list.length} rekod)</button>` : ''}`
    : empty('Tong sampah kosong', `Rekod yang dipadam disimpan di sini selama ${TONG_HARI} hari sebelum dibuang.`)}
    </div>`;
  },
  bind(el, ctx) {
    const cari = (k) => state.tong.find((t) => t.d.k === k);
    el.addEventListener('click', async (e) => {
      const p = e.target.closest('[data-pulih]');
      const b = e.target.closest('[data-buang]');
      const k = e.target.closest('#kosong');
      try {
        if (p) {
          const t = cari(p.dataset.pulih);
          if (!t) return;
          busy(p, true, 'Memulihkan…');
          const [h] = await ctx.withAuth(() => pulihkan([t]));
          const msg = h.baru !== h.lama ? `Dipulihkan sebagai ${h.baru} (ID ${h.lama} sudah dipakai rekod lain).` : `${h.baru} dipulihkan ke DAFTAR.`;
          ctx.rerender();
          toast(msg, 'ok', { label: 'Buka', fn: () => ctx.go(`#/permit/${encodeURIComponent(h.baru)}`) });
        } else if (b) {
          const t = cari(b.dataset.buang);
          if (!t) return;
          if (!(await sahkan('Buang terus?', `${t.id} ${t.d.rec.nama || ''} dibuang dari Tong sampah dan tidak boleh dipulihkan lagi.`, 'Buang terus'))) return;
          busy(b, true, 'Membuang…');
          await ctx.withAuth(() => buangTerus([t]));
          ctx.rerender();
          toast(`${t.id} dibuang terus.`, 'ok');
        } else if (k) {
          const all = [...state.tong];
          if (!(await sahkan('Kosongkan Tong sampah?', `${all.length} rekod dibuang terus dan tidak boleh dipulihkan lagi.`, `Buang ${all.length} rekod`))) return;
          busy(k, true, 'Membuang…');
          await ctx.withAuth(() => buangTerus(all));
          ctx.rerender();
          toast('Tong sampah dikosongkan.', 'ok');
        }
      } catch (err) {
        busy(p || b || k, false);
        ctx.fail(err);
      }
    });
  },
};

