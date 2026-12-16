// Butiran permit: jenis permit, nama, status yang jelas, maklumat penting dan butang besar.
// Kandungan yang sama dipakai dalam panel tepi Jadual DAFTAR di PC (detailBody dan bindDetail).
import { I } from '../icons.js';
import { esc, fmtDate, fmtLong, fmtMed, fmtRM, dayName, scase, tcase, waNumber, mapsUrl, tempohLabel, STATUS, today, diffDays } from '../util.js';
import { state, chain, canEdit, updateRecord, deleteRecord, uploadPhoto, compressImage, namaSerupa } from '../store.js';
import { header, empty, toast, busy, pickFile, getLocation, openSheet, jenisIcon, badge, temaBtn } from '../ui.js';
import { unitOf as unitPermit, unitPendek } from '../unit.js';
import { petaKecil } from '../petakecil.js';
import { koordinat } from './peta.js';
import { scanPermit, confirmNumber } from './scan.js';
import { sahkanPadam, toastPadam } from './padam.js';
import { pemilikBagi, kumpulanPemilik, pautanPemilik } from '../pemilik.js';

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

const pageLink = (x) => `#/permit/${encodeURIComponent(x.id)}`;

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

// Kad status: baki hari dalam nombor besar dan jalur tempoh yang sudah berlalu.
// Rekod sahaja, sekali bayar, diperbaharui dan selesai guna jalur status biasa.
function statusKad(r) {
  const ada = ['SAH', 'AKAN TAMAT', 'TAMAT'].includes(r.status) && r.tamat && r.tempoh !== 'SEKALI BAYAR';
  if (!ada) return band(r);
  const c = clsOf(r.status);
  const lalu = r.status === 'TAMAT';
  const n = lalu ? Math.max(0, diffDays(r.tamat, today())) : r.baki;
  const pct = lalu ? 100 : r.mula && r.tamat > r.mula ? Math.min(100, Math.max(0, Math.round((diffDays(r.mula, today()) / diffDays(r.mula, r.tamat)) * 100))) : 0;
  return `<section class="pn st-k ${c}" aria-label="Status permit">
      <div class="st-kh">
        <div class="st-kn"><span class="st-big">${n}</span><span class="sub2">${lalu ? (n === 0 ? 'tamat hari ini' : 'hari lalu tamat') : 'hari lagi'}</span></div>
        ${badge(r.status)}
      </div>
      <div class="st-bar"><i style="width:${pct}%"></i></div>
      <div class="st-f"><span>${esc(r.mula ? fmtMed(r.mula) : '')}</span><span>${lalu ? 'Belum diperbaharui' : `${pct}% tempoh berlalu`}</span><span>${esc(fmtMed(r.tamat))}</span></div>
    </section>`;
}

// Sejarah permit sebagai garis masa: paling baharu di atas, permit ini ditanda.
function sejarah(r, prev, next, link) {
  if (!prev.length && !next.length) return '';
  const item = (x, cur) => {
    const period = x.mula && x.tamat ? `${fmtMed(x.mula)} hingga ${fmtMed(x.tamat)}` : fmtMed(x.mula) || '';
    const label = (STATUS[x.status] && STATUS[x.status].label) || x.status;
    const ket = [x.id, x.dibayar != null ? fmtRM(x.dibayar) : '', x.resit ? `resit ${x.resit}` : ''].filter(Boolean).join(' · ');
    const isi = `<span class="tl-dot ${clsOf(x.status)}" aria-hidden="true"></span>
        <span class="tl-m"><span class="lbl-k">${esc(period)}</span><span class="tl-t">${esc(cur ? `${label} · permit ini` : label)}</span><span class="sub">${esc(ket)}</span></span>`;
    return cur ? `<div class="tl-i cur">${isi}</div>` : `<a class="tl-i" href="${link(x)}">${isi}${I.chevron}</a>`;
  };
  return `<section class="pk-sec" aria-labelledby="sj-h">
      <h2 class="h2" id="sj-h">Sejarah permit</h2>
      <div class="tl">${[...next].reverse().map((x) => item(x, false)).join('')}${item(r, true)}${prev.map((x) => item(x, false)).join('')}</div>
    </section>`;
}

// Isi butiran: kad status, butang pantas, bayaran, maklumat, lokasi, sejarah, permit atas nama serupa dan butang Padam.
// link: alamat untuk rekod lain (halaman penuh di telefon, panel di Jadual DAFTAR).
export function detailBody(r, { link = pageLink } = {}) {
  const edit = canEdit();
  const { prev, next } = chain(r);
  const serupa = namaSerupa(r);
  const pm = kumpulanPemilik(pemilikBagi(r.nama));
  const unit = unitOf(r);
  const beza = r.jumlah != null && (r.dibayar == null || Math.abs(r.jumlah - r.dibayar) > 0.5);
  const wa = `https://wa.me/${waNumber(r.telefon)}?text=${encodeURIComponent(waText(r))}`;

  // Butang pantas: Baharui, Lokasi, Sunting (atau WhatsApp bila tidak boleh sunting).
  const qa = [];
  // Permit yang sudah diperbaharui tiada butang Baharui, supaya pembaharuannya tidak dibuat dua kali.
  const renew = edit && r.tempoh !== 'SEKALI BAYAR' && r.status !== 'REKOD' && !state.renewals.has(r.id);
  if (renew) qa.push(`<a class="qa primary" href="#/baharui/${encodeURIComponent(r.id)}">${I.renew}Baharui</a>`);
  if (r.koordinat) qa.push(`<a class="qa" href="${esc(mapsUrl(r.koordinat))}" target="_blank" rel="noopener">${I.pin}Lokasi</a>`);
  else if (edit) qa.push(`<button type="button" class="qa dashed" data-act="lokasi">${I.locate}Tanda lokasi</button>`);
  if (edit) qa.push(`<a class="qa" href="#/sunting/${encodeURIComponent(r.id)}">${I.edit}Sunting</a>`);
  // Pautan lihat sahaja tidak menerima nombor telefon, jadi tiada butang WhatsApp di situ.
  else if (!state.ketua) qa.push(`<a class="qa" href="${wa}" target="_blank" rel="noopener">${I.wa}WhatsApp</a>`);

  const lain = [];
  if (r.permitAsal) lain.push(`<a class="bbtn" href="${esc(r.permitAsal)}" target="_blank" rel="noopener">${I.doc}Permit asal</a>`);
  else if (edit) lain.push(`<button type="button" class="bbtn dashed" data-act="permit">${I.camera}Gambar permit</button>`);
  if (r.gambarLokasi) lain.push(`<a class="bbtn" href="${esc(r.gambarLokasi)}" target="_blank" rel="noopener">${I.image}Gambar lokasi</a>`);
  else if (edit) lain.push(`<button type="button" class="bbtn dashed" data-act="gambar">${I.camera}Gambar lokasi</button>`);
  if (edit) lain.push(`<a class="bbtn" href="${wa}" target="_blank" rel="noopener">${I.wa}WhatsApp</a>`);

  const kv = (label, value, cls = '') => `<div class="kv${cls}"><span class="lbl-k">${esc(label)}</span><span class="kv-v">${value}</span></div>`;
  const belum = '<span class="muted">Belum diisi</span>';
  const tempoh = r.status === 'REKOD' || (r.tempoh === 'SEKALI BAYAR' && !r.tamat)
    ? (r.mula ? esc(fmtMed(r.mula)) : '-')
    : r.mula && r.tamat ? `${esc(fmtMed(r.mula))} hingga ${esc(fmtMed(r.tamat))}` : belum;
  const ket = [r.kuantiti ? `${r.kuantiti} ${unit || ''}`.trim() : '', r.status === 'REKOD' ? 'Rekod sahaja' : tempohLabel(r.tempoh)].filter(Boolean).join(' · ');
  const k = koordinat(r.koordinat);
  const peta = k ? petaKecil(state.records.filter((x) => ['SAH', 'AKAN TAMAT', 'TAMAT'].includes(x.status) || x.id === r.id), { pusat: k, lebar: 420, nisbah: 0.42, sorot: r.id }) : null;

  return `${statusKad(r)}

      ${qa.length ? `<div class="qas">${qa.join('')}</div>` : ''}

      <section class="pn by" aria-label="Bayaran">
        <div class="by-h"><span class="lbl-k">Bayaran</span>${r.dibayar ? '<span class="badge ok">Dibayar</span>' : '<span class="badge mute">Belum diisi</span>'}</div>
        <span class="by-amt">${esc(fmtRM(r.dibayar || 0))}</span>
        <span class="sub">${esc(ket)}</span>
        <div class="by-f"><span>${r.tarikhBayar ? `Dibayar ${esc(fmtLong(r.tarikhBayar))}` : 'Tarikh bayar belum diisi'}</span><span>${r.resit ? `Resit ${esc(r.resit)}` : ''}</span></div>
      </section>

      <section class="kv-g" aria-label="Maklumat permit">
        ${kv('Kawasan', r.kawasan ? `${esc(tcase(r.kawasan))}${r.kedudukan ? `<span class="sub">${esc(r.kedudukan)}</span>` : ''}` : r.kedudukan ? esc(r.kedudukan) : belum)}
        ${r.kuantiti ? kv(unit === 'petak' ? 'Bilangan petak' : 'Kuantiti', `<span class="mono">${esc(`${r.kuantiti}${unit && unit !== 'petak' ? ` ${unit}` : ''}`)}</span>`) : ''}
        ${kv(r.status === 'REKOD' ? 'Tarikh' : 'Tempoh', tempoh)}
        ${kv('Jenis tempoh', r.status === 'REKOD' ? 'Rekod sahaja' : esc(tempohLabel(r.tempoh)))}
        ${kv('No. permit', `${r.noPermit ? `<span class="mono">${esc(r.noPermit)}</span>` : belum}${!r.noPermit && edit ? ' <button type="button" class="mini" data-act="imbas">Imbas</button>' : ''}`)}
        ${state.ketua ? '' : kv('Telefon', r.telefon ? `<a href="tel:${esc(r.telefon.replace(/\s/g, ''))}">${esc(r.telefon)}</a>` : belum)}
        ${r.k10 || r.k20 || r.hiburan ? kv('Tambahan', esc([r.k10 ? `${r.k10} khemah 10x10` : '', r.k20 ? `${r.k20} khemah 20x20` : '', r.hiburan ? `${r.hiburan} hiburan` : ''].filter(Boolean).join(', '))) : ''}
        ${beza ? kv('Jumlah ikut kadar', `<span class="mono">${esc(fmtRM(r.jumlah))}</span>`) : ''}
        ${!state.ketua && r.pengurus ? kv('Pengurus premis', esc(r.pengurus)) : ''}
        ${r.alamat ? kv('Alamat', esc(r.alamat).replace(/\n/g, '<br>'), ' wide') : ''}
      </section>

      ${peta ? `<section class="pn pk-peta" aria-labelledby="lk-h">
        <div class="pk-ph"><div><h2 class="h2" id="lk-h">Lokasi premis</h2><span class="sub mono">${esc(k.map((x) => x.toFixed(6)).join(', '))}</span></div><a class="mini" href="${esc(mapsUrl(r.koordinat))}" target="_blank" rel="noopener">Buka peta</a></div>
        <div class="pkm-box sm">${peta.html}</div>
      </section>` : ''}

      ${lain.length ? `<div class="bbtns">${lain.join('')}</div>` : ''}

      ${sejarah(r, prev, next, link)}

      ${r.catatan ? `<section class="pn ct"><span class="lbl-k">Catatan</span><span>${esc(r.catatan)}</span></section>` : ''}

      ${serupa.length ? `<section class="hist">
        <h2 class="h2">Permit lain atas nama serupa</h2>
        ${serupa.map((x) => serupaItem(x, link)).join('')}
      </section>` : ''}

      ${pm && pm.rekod.length > 1 ? `<a class="link center" href="${pautanPemilik(pm.utama)}">${I.user}Semua permit pemilik ini (${pm.rekod.length})</a>` : ''}

      ${edit ? `<a class="link center" href="#/log?id=${encodeURIComponent(r.id)}">Log aktiviti rekod ini</a>
      <button type="button" class="btn ghost danger wide" data-act="padam">${I.trash}Padam rekod</button>` : ''}`;
}

// Tindakan butang dalam butiran. afterDelete: ke mana selepas rekod dipadam. buka: alamat rekod (untuk Batal padam).
export function bindDetail(el, r, ctx, { afterDelete = '#/cari', buka = (id) => `#/permit/${encodeURIComponent(id)}` } = {}) {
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
        const ok = await sahkanPadam([r]);
        if (!ok) return;
        busy(b, true, 'Memadam…');
        const res = await ctx.withAuth(() => deleteRecord(r.id, { sebab: ok.sebab }));
        history.replaceState(null, '', afterDelete);
        ctx.rerender();
        toastPadam(res, [r.id], ctx, buka);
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
    const un = unitPermit(r);
    return `<div class="page">
      <div class="ptop">
        <a class="back" href="#/cari" data-back>${I.back}Kembali</a>
        <div class="ptop-r">${r.row ? `<span class="lbl-k">Baris ${r.row} · DAFTAR</span>` : ''}${temaBtn()}</div>
      </div>
      <div class="ptitle">
        <div class="tags"><span class="tag">${jenisIcon(r.jenis || '')}${esc(scase(r.jenis || 'Tiada jenis'))}</span>${un !== 'Lain-lain' ? `<span class="tag">${esc(unitPendek(un))}</span>` : ''}</div>
        <h1 class="h1">${esc(r.nama)}</h1>
        <span class="sub"><span class="mono">${esc(r.id)}</span>${r.kawasan ? ` · ${esc(tcase(r.kawasan))}` : ''}</span>
      </div>
      ${detailBody(r)}
    </div>`;
  },
  bind(el, ctx) {
    const r = state.byId.get(String(ctx.arg || '').toUpperCase());
    if (r) bindDetail(el, r, ctx);
  },
};
