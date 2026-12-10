// Padam ke Tong sampah: pengesahan dengan sebab (tidak wajib), dan toast "Batal" yang memulihkan serta-merta.
// Dipakai oleh Butiran (satu rekod) dan Jadual DAFTAR (beberapa rekod).
import { I } from '../icons.js';
import { esc, fmtRM, scase } from '../util.js';
import { state, pulihkan } from '../store.js';
import { openSheet, toast } from '../ui.js';
import { TONG_HARI } from '../tab.js';

// Pulangkan { sebab } jika disahkan, atau null jika dibatalkan.
export function sahkanPadam(rows) {
  const set = new Set(rows.map((r) => r.id));
  const refs = state.records.filter((x) => set.has(x.idLama) && !set.has(x.id)).map((x) => x.id);
  const jumlah = rows.reduce((s, r) => s + (r.dibayar || 0), 0);
  const satu = rows.length === 1;
  const senarai = satu
    ? `<p class="sub2" style="margin:0">${esc(scase(rows[0].jenis))} · <b>${esc(rows[0].id)}</b> ${esc(rows[0].nama)}</p>`
    : `<ul class="padam-l">${rows.slice(0, 6).map((r) => `<li><b>${esc(r.id)}</b> · ${esc(r.nama)}</li>`).join('')}${rows.length > 6 ? `<li class="muted">dan ${rows.length - 6} rekod lagi</li>` : ''}</ul>`;
  return new Promise((resolve) => {
    let hasil = null;
    const close = openSheet(`<h2 class="h2">Alih ${satu ? 'rekod ini' : `${rows.length} rekod`} ke Tong sampah?</h2>
      ${senarai}
      <p class="sub" style="margin:0">${satu ? 'Rekod' : 'Semua rekod ini'} dibuang dari DAFTAR${jumlah ? ` dan kutipan berkurang ${esc(fmtRM(jumlah))}` : ''}. Boleh dipulihkan dari Tong sampah dalam masa ${TONG_HARI} hari.${refs.length ? ` Pautan pembaharuan dalam ${esc(refs.join(', '))} dibuang, dan dipaut semula jika dipulihkan.` : ''}</p>
      <div class="fld"><label class="lbl" for="p-sebab">Sebab (tidak wajib)</label>
        <input id="p-sebab" class="inp" autocomplete="off" placeholder="Contoh: berganda dengan rekod lain"></div>
      <button type="button" class="btn big" id="p-ok" style="background:var(--rose);color:var(--rose-ink)">${I.trash}Alih ke Tong sampah</button>
      <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet) => {
      const ok = sheet.querySelector('#p-ok');
      ok.addEventListener('click', () => { hasil = { sebab: sheet.querySelector('#p-sebab').value.trim() }; close(); });
      sheet.querySelector('#p-sebab').addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); });
    }, () => resolve(hasil));
  });
}

// Selepas dipadam: toast dengan butang Batal. buka(id): alamat rekod yang dipulihkan (kosong: lukis semula skrin).
export function toastPadam(res, ids, ctx, buka = null) {
  let msg = ids.length === 1 ? `${ids[0]} dialih ke Tong sampah.` : `${ids.length} rekod dialih ke Tong sampah.`;
  if (res.cleared) msg += ' Baris kosong ditinggalkan dalam DAFTAR untuk admin.';
  toast(msg, 'ok', {
    label: 'Batal',
    fn: async () => {
      try {
        const k = new Set(res.tong.map((t) => t.d.k));
        const items = state.tong.filter((t) => k.has(t.d.k));
        if (!items.length) { toast('Rekod tidak dijumpai dalam Tong sampah. Muat semula dan cuba dari Tong sampah.', 'err'); return; }
        toast('Memulihkan…');
        const h = await ctx.withAuth(() => pulihkan(items));
        toast(h.length === 1 ? `${h[0].baru} dipulihkan.` : `${h.length} rekod dipulihkan.`, 'ok');
        if (buka && h.length === 1) ctx.go(buka(h[0].baru)); else ctx.rerender();
      } catch (e) { ctx.fail(e); }
    },
  });
}
