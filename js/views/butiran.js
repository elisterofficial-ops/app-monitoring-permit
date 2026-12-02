// Butiran permit: jenis permit, nama, status yang jelas, maklumat penting dan butang besar.
// Kandungan yang sama dipakai dalam panel tepi Jadual DAFTAR di PC (detailBody dan bindDetail).
import { I } from '../icons.js';
import { esc, fmtDate, fmtLong, fmtMed, fmtRM, dayName, scase, tcase, waNumber, mapsUrl, BULAN, tempohLabel, STATUS } from '../util.js';
import { state, chain, canEdit, updateRecord, deleteRecord, uploadPhoto, compressImage, namaSerupa } from '../store.js';
import { header, empty, toast, busy, pickFile, getLocation, openSheet, jenisIcon, badge } from '../ui.js';
import { scanPermit, confirmNumber } from './scan.js';

const clsOf = (s) => ({ 'SAH': 'ok', 'AKAN TAMAT': 'warn', 'TAMAT': 'bad' }[s] || 'mute');

function waText(r) {
  const lines = [
    `*${scase(r.jenis)}* · ${r.status === 'REKOD' ? 'Rekod' : tempohLabel(r.tempoh)}`,
    r.nama,
    `ID rekod: ${r.id}${r.noPermit ? ` · No. permit: ${r.noPermit}` : ''}`,
    r.kawasan ? `Kawasan: ${tcase(r.kawasan)}${r.kedudukan ? `, ${r.kedudukan}` : ''}` : '',
    r.status === 'REKOD' ? (r.mula ? `Tarikh: ${fmtDate(r.mula)}` : '')
      : r.mula && r.tamat ? `Tempoh: ${fmtDate(r.mula)} hingga ${fmtDate(r.tamat)}` : r.mula && r.tempoh === 'SEKALI BAYAR' ? `Sekali bayar sejak ${fmtDate(r.mula)}, tiada tarikh tamat` : '',
    `Status: ${r.status}${r.baki != null && r.baki >= 0 && (r.status === 'SAH' || r.status === 'AKAN TAMAT') ? ` (${r.baki} hari lagi)` : ''}`,
    r.koordinat ? `Lokasi: ${mapsUrl(r.koordinat)}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

function row(label, value, extra = '') {
  return `<div class="drow"><span class="dl">${esc(label)}</span><span class="dv">${value}${extra}</span></div>`;
}

// Jalur status: satu ayat besar dan satu baris tarikh.
function band(r) {
  let t = '';
  let s = '';
  if (r.status === 'REKOD') {
    t = 'Rekod sahaja';
    s = r.mula ? `Direkod ${esc(fmtLong(r.mula))}` : '';
  } else if (r.tempoh === 'SEKALI BAYAR' && r.status === 'SAH') {
    t = 'Sah · sekali bayar';
    s = 'Tiada tarikh tamat';
  } else if (r.status === 'SAH') {
    t = `Sah · ${r.baki} hari lagi`;
    s = `Tamat ${esc(dayName(r.tamat))}, ${esc(fmtLong(r.tamat))}`;
  } else if (r.status === 'AKAN TAMAT') {
    t = `Akan tamat · ${r.baki} hari lagi`;
    s = `Tarikh tamat ${esc(fmtLong(r.tamat))} · perlu diperbaharui`;
  } else if (r.status === 'TAMAT') {
    const n = Math.abs(r.baki);
    t = n === 0 ? 'Tamat hari ini' : `Tamat ${n} hari lalu`;
    s = `Tarikh tamat ${esc(fmtLong(r.tamat))} · belum diperbaharui`;
  } else if (r.status === 'DIPERBAHARUI') {
    const n = state.renewals.get(r.id);
    t = 'Sudah diperbaharui';
    s = `${n ? `Diganti oleh <a href="#/permit/${encodeURIComponent(n.id)}">${esc(n.id)}</a> · ` : ''}tamat ${esc(fmtLong(r.tamat))}`;
  } else if (r.status === 'SELESAI') {
    t = 'Selesai';
    s = `Permit bermusim tamat ${esc(fmtLong(r.tamat))}`;
  } else {
    t = 'Tiada tarikh tamat';
    s = 'Tarikh tamat belum diisi dalam rekod.';
  }
  return `<div class="band ${clsOf(r.status)}"><span class="band-t">${esc(t)}</span>${s ? `<span class="band-s">${s}</span>` : ''}</div>`;
}

// Pengesahan sebelum memadam: nyatakan apa yang hilang dan bahawa ia tidak boleh dibatalkan dalam app.
function sahkanPadam(r) {
  const refs = state.records.filter((x) => x.idLama === r.id).map((x) => x.id);
  return new Promise((resolve) => {
    let ok = false;
    const close = openSheet(`<h2 class="h2">Padam rekod ini?</h2>
      <p class="sub2" style="margin:0"><b>${esc(r.id)}</b> · ${esc(r.nama)}</p>
      <p class="sub" style="margin:0">Rekod dibuang dari DAFTAR${r.dibayar ? ` dan kutipan berkurang ${esc(fmtRM(r.dibayar))}` : ''}.${refs.length ? ` Pautan pembaharuan dalam ${esc(refs.join(', '))} juga dibuang.` : ''} Tindakan ini tidak boleh dibatalkan dalam app.</p>
      <button type="button" class="btn big" id="p-ok" style="background:var(--rose);color:#1f0a0a">${I.trash}Padam</button>
      <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet) => {
      sheet.querySelector('#p-ok').addEventListener('click', () => { ok = true; close(); });
    }, () => resolve(ok));
  });
}

const pageLink = (x) => `#/permit/${encodeURIComponent(x.id)}`;

function histItem(x, link = pageLink) {
  const period = x.mula && x.tamat ? `${fmtMed(x.mula)} hingga ${fmtMed(x.tamat)}` : fmtMed(x.mula) || x.id;
  const label = (STATUS[x.status] && STATUS[x.status].label) || x.status;
  const sub = [x.id, label, x.dibayar != null ? fmtRM(x.dibayar) : ''].filter(Boolean).join(' · ');
  return `<a href="${link(x)}" class="hist-i">
    <span class="hist-m"><span class="hist-t">${esc(period)}</span><span class="hist-s">${esc(sub)}</span></span>${I.chevron}</a>`;
}

// Permit lain atas nama yang serupa, contohnya kaki lima dan parking atas nama syarikat yang sama.
function serupaItem(x, link) {
  const sub = [x.nama, x.kawasan ? tcase(x.kawasan) : ''].filter(Boolean).join(' · ');
  return `<a href="${link(x)}" class="hist-i">
    <span class="hist-m"><span class="hist-t">${esc(x.jenis)} · ${esc(x.id)}</span><span class="hist-s">${esc(sub)}</span></span>${badge(x.status)}</a>`;
}

const unitOf = (r) => (r.unitKuantiti === 'lot' ? 'petak' : r.unitKuantiti || '');

// Jenis permit ditulis besar di atas nama, supaya jelas ini permit parking, kaki lima atau lain-lain.
export function jenisTag(r) {
  const j = r.jenis || 'TIADA JENIS';
  const label = /^(PERMIT|LESEN|LPKP)/.test(j) ? j : `PERMIT ${j}`;
  const sub = [r.id, r.kuantiti ? `${r.kuantiti} ${unitOf(r)}`.trim() : ''].filter(Boolean).join(' · ');
  return `<div class="jtag"><span class="jtag-ic">${jenisIcon(j)}</span><span class="jtag-t"><span class="jtag-n">${esc(label)}</span><span class="sub">${esc(sub)}</span></span></div>`;
}

// Jalur status, butang, maklumat, sejarah, permit atas nama serupa dan butang Padam.
// link: alamat untuk rekod lain (halaman penuh di phone, panel di Jadual DAFTAR).
// btnsFirst: butang di atas maklumat (panel PC), supaya Baharui terus nampak.
export function detailBody(r, { link = pageLink, btnsFirst = false } = {}) {
  const edit = canEdit();
  const { prev, next } = chain(r);
  const serupa = namaSerupa(r);
  const unit = unitOf(r);
  const lokasi = [r.kawasan ? esc(tcase(r.kawasan)) : '', r.kedudukan ? `<span class="sub">${esc(r.kedudukan)}</span>` : ''].filter(Boolean).join('<br>');
  const tempoh = r.status === 'REKOD' || (r.tempoh === 'SEKALI BAYAR' && !r.tamat)
    ? (r.mula ? esc(fmtMed(r.mula)) : '-')
    : r.mula && r.tamat ? `${esc(fmtMed(r.mula))} hingga ${esc(fmtMed(r.tamat))}` : '<span class="muted">Belum diisi</span>';
  const bayar = r.dibayar != null
    ? `${esc(fmtRM(r.dibayar))}${r.tarikhBayar ? `<br><span class="sub">${BULAN[r.tarikhBayar.getUTCMonth()]} ${r.tarikhBayar.getUTCFullYear()}</span>` : ''}`
    : '<span class="muted">Belum diisi</span>';
  const beza = r.jumlah != null && (r.dibayar == null || Math.abs(r.jumlah - r.dibayar) > 0.5);

  const btns = [];
  const renew = edit && r.tempoh !== 'SEKALI BAYAR' && r.status !== 'REKOD';
  if (renew) btns.push(`<a class="bbtn primary wide" href="#/baharui/${encodeURIComponent(r.id)}">${I.renew}Baharui permit</a>`);
  if (r.koordinat) btns.push(`<a class="bbtn${renew ? '' : ' primary'}" href="${esc(mapsUrl(r.koordinat))}" target="_blank" rel="noopener">${I.pin}Buka peta</a>`);
  else if (edit) btns.push(`<button type="button" class="bbtn dashed" data-act="lokasi">${I.locate}Tanda lokasi</button>`);
  if (r.permitAsal) btns.push(`<a class="bbtn" href="${esc(r.permitAsal)}" target="_blank" rel="noopener">${I.doc}Permit asal</a>`);
  else if (edit) btns.push(`<button type="button" class="bbtn dashed" data-act="permit">${I.camera}Gambar permit</button>`);
  if (r.gambarLokasi) btns.push(`<a class="bbtn" href="${esc(r.gambarLokasi)}" target="_blank" rel="noopener">${I.image}Gambar lokasi</a>`);
  else if (edit) btns.push(`<button type="button" class="bbtn dashed" data-act="gambar">${I.camera}Gambar lokasi</button>`);
  btns.push(`<a class="bbtn" href="https://wa.me/${waNumber(r.telefon)}?text=${encodeURIComponent(waText(r))}" target="_blank" rel="noopener">${I.wa}WhatsApp</a>`);

  const bbtns = `<div class="bbtns">${btns.join('')}</div>`;
  return `${band(r)}
      ${btnsFirst ? bbtns : ''}

      <section class="card dl-card">
        ${row('No. permit', r.noPermit ? esc(r.noPermit) : '<span class="muted">Belum diisi</span>', !r.noPermit && edit ? ` <button type="button" class="mini" data-act="imbas">Imbas permit</button>` : '')}
        ${lokasi ? row('Lokasi', lokasi) : ''}
        ${r.kuantiti ? row(unit === 'petak' ? 'Bilangan petak' : 'Kuantiti', esc(`${r.kuantiti}${unit && unit !== 'petak' ? ` ${unit}` : ''}`)) : ''}
        ${r.k10 || r.k20 || r.hiburan ? row('Tambahan', esc([r.k10 ? `${r.k10} khemah 10x10` : '', r.k20 ? `${r.k20} khemah 20x20` : '', r.hiburan ? `${r.hiburan} hiburan` : ''].filter(Boolean).join(', '))) : ''}
        ${row(r.status === 'REKOD' ? 'Tarikh' : 'Tempoh', tempoh)}
        ${row('Jenis tempoh', r.status === 'REKOD' ? 'Rekod sahaja' : esc(tempohLabel(r.tempoh)))}
        ${row('Bayaran', bayar)}
        ${beza ? row('Jumlah ikut kadar', esc(fmtRM(r.jumlah))) : ''}
        ${r.resit ? row('No. resit', esc(r.resit)) : ''}
        ${!state.ketua && r.pengurus ? row('Pengurus premis', esc(r.pengurus)) : ''}
        ${r.alamat ? row('Alamat', esc(r.alamat).replace(/\n/g, '<br>')) : ''}
        ${r.telefon ? row('No. telefon', `<a href="tel:${esc(r.telefon.replace(/\s/g, ''))}">${esc(r.telefon)}</a>`) : ''}
        ${r.catatan ? row('Catatan', `<span class="sub" style="text-align:right">${esc(r.catatan)}</span>`) : ''}
      </section>

      ${btnsFirst ? '' : bbtns}

      ${prev.length || next.length ? `<section class="hist">
        ${next.length ? `<h2 class="h2">Permit lebih baharu</h2>${next.reverse().map((x) => histItem(x, link)).join('')}` : ''}
        ${prev.length ? `<h2 class="h2">Permit terdahulu</h2>${prev.map((x) => histItem(x, link)).join('')}` : ''}
      </section>` : ''}

      ${serupa.length ? `<section class="hist">
        <h2 class="h2">Permit lain atas nama serupa</h2>
        ${serupa.map((x) => serupaItem(x, link)).join('')}
      </section>` : ''}

      ${edit ? `<button type="button" class="btn ghost danger wide" data-act="padam" style="margin-top:8px">${I.trash}Padam rekod</button>` : ''}`;
}

// Tindakan butang dalam butiran. afterDelete: ke mana selepas rekod dipadam.
export function bindDetail(el, r, ctx, { afterDelete = '#/cari' } = {}) {
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    try {
      if (act === 'lokasi') {
        busy(b, true, 'Mengesan…');
        const k = await getLocation();
        await ctx.withAuth(() => updateRecord(r.id, { koordinat: k }));
        toast('Lokasi disimpan.', 'ok');
        ctx.rerender();
      } else if (act === 'imbas') {
        if (!ctx.readyNow()) return;
        const res = await scanPermit(r.id);
        if (!res) return;
        const changes = r.permitAsal ? {} : { permitAsal: res.link };
        const num = await confirmNumber(res.candidates);
        if (num) changes.noPermit = num;
        await ctx.withAuth(() => updateRecord(r.id, changes));
        toast(num ? `No. permit ${num} disimpan.` : 'Gambar permit disimpan.', 'ok');
        ctx.rerender();
      } else if (act === 'padam') {
        if (!(await sahkanPadam(r))) return;
        busy(b, true, 'Memadam…');
        await ctx.withAuth(() => deleteRecord(r.id));
        toast(`Rekod ${r.id} dipadam.`, 'ok');
        history.replaceState(null, '', afterDelete);
        ctx.rerender();
      } else if (act === 'permit' || act === 'gambar') {
        const file = await pickFile();
        if (!file) return;
        busy(b, true, 'Memuat naik…');
        const blob = await compressImage(file);
        const label = act === 'permit' ? 'permit asal' : 'gambar lokasi';
        const up = await ctx.withAuth(() => uploadPhoto(blob, `${r.id} - ${label}.jpg`));
        await ctx.withAuth(() => updateRecord(r.id, act === 'permit' ? { permitAsal: up.webViewLink } : { gambarLokasi: up.webViewLink }));
        toast('Gambar disimpan.', 'ok');
        ctx.rerender();
      }
    } catch (err) {
      busy(b, false);
      ctx.fail(err);
    }
  });
}

export default {
  nav: 'cari',
  render(ctx) {
    const r = state.byId.get(String(ctx.arg || '').toUpperCase());
    if (!r) return `<div class="page">${header('Butiran permit', { back: '#/cari' })}${empty('Rekod tidak dijumpai', 'Mungkin ID rekod telah ditukar dalam Sheet.')}</div>`;
    return `<div class="page">
      <div class="ptop">
        <a class="back" href="#/cari" data-back>${I.back}Kembali</a>
        ${canEdit() ? `<a class="icon-btn" href="#/sunting/${encodeURIComponent(r.id)}" aria-label="Sunting rekod">${I.edit}</a>` : ''}
      </div>
      <div class="ptitle">
        ${jenisTag(r)}
        <h1 class="h1">${esc(r.nama)}</h1>
      </div>
      ${detailBody(r)}
    </div>`;
  },
  bind(el, ctx) {
    const r = state.byId.get(String(ctx.arg || '').toUpperCase());
    if (r) bindDetail(el, r, ctx);
  },
};
