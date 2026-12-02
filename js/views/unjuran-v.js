// Tab Unjuran dalam Hasil: kutipan yang boleh dijangka daripada permit tahunan yang tamat atau akan tamat.
import { I } from '../icons.js';
import { esc, fmtRM, fmtK, fmtMed, scase, tcase, isoDate, today } from '../util.js';
import { groupByJenis } from '../store.js';
import { badge } from '../ui.js';
import { unjuran, HAD_TUNGGAK } from '../unjuran.js';

const LANGKAH = 10;

export const tabHasil = (on) => `<div class="hs-row"><div class="seg hs-tab" role="tablist" aria-label="Paparan hasil">
  <a role="tab" href="#/hasil"${on === 'kutipan' ? ' class="on" aria-selected="true"' : ' aria-selected="false"'}>Kutipan</a>
  <a role="tab" href="#/hasil?v=unjuran"${on === 'unjuran' ? ' class="on" aria-selected="true"' : ' aria-selected="false"'}>Unjuran</a>
</div><a class="btn ghost sm hs-lp" href="#/laporan">${I.doc}<span>Laporan PDF</span></a></div>`;

const kad = (label, nilai, sub, cls = '') => `<div class="kpi"><span class="kpi-l ${cls}">${esc(label)}</span><span class="kpi-n">${esc(fmtRM(nilai, 0))}</span><span class="kpi-s">${esc(sub)}</span></div>`;

function senaraiKejar(u) {
  const t = today();
  const had = new Date(t.getTime() + 92 * 86400000);
  return [...u.tunggak.rows, ...u.bulan.flatMap((b) => b.rows).filter((x) => x.baharu <= had)]
    .sort((a, b) => b.nilai - a.nilai);
}

function baris(x) {
  const r = x.r;
  return `<a class="row-i" href="#/permit/${encodeURIComponent(r.id)}">
    <span class="row-m"><span class="row-n">${esc(r.nama)}</span><span class="row-s">${esc([scase(r.jenis), r.kawasan ? tcase(r.kawasan) : '', `tamat ${fmtMed(r.tamat)}`, x.cara].filter(Boolean).join(' · '))}</span></span>
    <span class="row-r">${badge(r.status)}<span class="row-d mono">${esc(fmtRM(x.nilai))}</span></span>
  </a>`;
}

export function renderUnjuran(ctx) {
  const u = unjuran();
  const b0 = u.bulan[0];
  const tiga = u.bulan.slice(1, 4);
  const tigaN = tiga.reduce((s, b) => s + b.nilai, 0);
  const max = Math.max(u.tunggak.nilai, ...u.bulan.map((b) => b.nilai), 1);
  const bar = (label, v, cls, title) => `<div class="uj-c" title="${esc(title)}">
      <span class="uj-v">${v ? esc(fmtK(v)) : ''}</span>
      <span class="uj-b ${cls}" style="height:${Math.max((v / max) * 130, v ? 6 : 2).toFixed(0)}px"></span>
      <span class="uj-l">${esc(label)}</span></div>`;
  const kejar = senaraiKejar(u);
  const had = Number(ctx.q.get('n') || LANGKAH);
  const jenis = groupByJenis(u.tunggak.rows.map((x) => ({ ...x, jenis: x.r.jenis })));
  return `<div class="page wide">
    <div class="top">
      <div><div class="sub">Permit tahunan yang tamat dan akan tamat</div><h1 class="h1">Unjuran kutipan</h1></div>
      <button type="button" class="btn ghost sm" id="uj-csv">Eksport Excel</button>
    </div>
    ${tabHasil('unjuran')}
    <div class="kpis uj-kpis">
      ${kad('Menunggu diperbaharui', u.tunggak.nilai, `${u.tunggak.n} permit sudah tamat`, 'bad')}
      ${kad(b0.label, b0.nilai, `${b0.n} permit tamat bulan ini`, 'warn')}
      ${kad(`${tiga[0].pendek} hingga ${tiga[2].label}`, tigaN, `${tiga.reduce((s, b) => s + b.n, 0)} permit`)}
      ${kad('Jumlah boleh dikutip', u.jumlah, `12 bulan ke depan termasuk yang menunggu`, 'ok')}
    </div>
    <section class="card">
      <h2 class="h2">Ikut bulan pembaharuan</h2>
      <div class="uj-bars" role="img" aria-label="${esc([`Menunggu ${fmtRM(u.tunggak.nilai)}`, ...u.bulan.map((b) => `${b.label} ${fmtRM(b.nilai)}`)].join(', '))}">
        ${bar('Tunggak', u.tunggak.nilai, 'bad', `Menunggu diperbaharui: ${fmtRM(u.tunggak.nilai)}`)}
        ${u.bulan.map((b, i) => bar(b.pendek, b.nilai, i === 0 ? 'now' : '', `${b.label}: ${fmtRM(b.nilai)}, ${b.n} permit`)).join('')}
      </div>
    </section>
    <div class="uj-cols">
      <section class="rows" aria-labelledby="kejar-h">
        <div class="rows-h"><h2 class="h2" id="kejar-h">Kejar yang besar dulu</h2><span class="sub">${kejar.length} permit · tamat dan 3 bulan ke depan</span></div>
        ${kejar.slice(0, had).map(baris).join('') || '<div class="rows-empty">Tiada permit yang menunggu.</div>'}
        ${kejar.length > had ? `<a class="btn ghost wide pm-more" href="#/hasil?v=unjuran&n=${had + LANGKAH}">Tunjuk ${Math.min(LANGKAH, kejar.length - had)} lagi (${kejar.length - had} berbaki)</a>` : ''}
      </section>
      <section class="rows" aria-labelledby="tg-h">
        <div class="rows-h"><h2 class="h2" id="tg-h">Menunggu ikut jenis</h2><span class="sub mono">${esc(fmtRM(u.tunggak.nilai))}</span></div>
        ${jenis.map((g) => `<div class="row-i"><span class="row-m"><span class="row-n">${esc(scase(g.jenis))}</span><span class="row-s">${g.rows.length} permit tamat</span></span><span class="row-d mono">${esc(fmtRM(g.rows.reduce((s, x) => s + x.nilai, 0)))}</span></div>`).join('') || '<div class="rows-empty">Tiada.</div>'}
      </section>
    </div>
    <p class="sub uj-nota">Cara kira: nilai pembaharuan setahun ikut kadar dalam TETAPAN (contohnya parking RM150 sebulan × petak × 12 bulan). Jenis tanpa kadar ikut bayaran terakhir. Permit bermusim, sekali bayar dan rekod sahaja tidak dikira.${u.lamaSangat ? ` ${u.lamaSangat} permit yang tamat lebih ${HAD_TUNGGAK} hari lalu tidak dikira.` : ''}${u.tiadaNilai ? ` ${u.tiadaNilai} permit tiada kadar dan tiada bayaran, tidak dikira.` : ''}</p>
  </div>`;
}

export function bindUnjuran(el) {
  el.querySelector('#uj-csv').addEventListener('click', () => {
    const u = unjuran();
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Bulan pembaharuan', 'ID Rekod', 'Nama', 'Jenis', 'Kawasan', 'Tarikh tamat', 'Status', 'Nilai (RM)', 'Cara kira']];
    for (const x of u.tunggak.rows) rows.push(['Menunggu (tamat)', x.r.id, x.r.nama, x.r.jenis, x.r.kawasan, isoDate(x.r.tamat), x.r.status, x.nilai.toFixed(2), x.cara]);
    for (const b of u.bulan) for (const x of b.rows) rows.push([b.label, x.r.id, x.r.nama, x.r.jenis, x.r.kawasan, isoDate(x.r.tamat), x.r.status, x.nilai.toFixed(2), x.cara]);
    const csv = rows.map((r) => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv' }));
    a.download = `unjuran-kutipan-${isoDate(today())}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });
}
