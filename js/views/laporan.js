// Laporan PDF: ringkasan kutipan dan status permit untuk satu tempoh, sedia dicetak atau disimpan sebagai PDF
// (butang Cetak membuka dialog cetak pelayar; pilih "Simpan sebagai PDF").
import { I } from '../icons.js';
import { esc, fmtRM, fmtLong, fmtJam, fmtDate, BULAN, scase, tcase, today, isoDate } from '../util.js';
import { state, years, setting } from '../store.js';
import { unitOf, unitPenuh, unitKunci, senaraiUnit, cariUnit, kiraUnit } from '../unit.js';
import { header } from '../ui.js';
import { unjuran, nilaiPembaharuan } from '../unjuran.js';

const BAHAGIAN = [
  ['unit', 'Kutipan ikut unit dan jenis', true],
  ['bulan', 'Kutipan ikut bulan', true],
  ['tamat', 'Permit tamat belum diperbaharui', true],
  ['akan', 'Akan tamat dalam 30 hari', true],
  ['unjuran', 'Unjuran kutipan', true],
  ['bayaran', 'Senarai semua bayaran', false],
];
const pilih = new Set(BAHAGIAN.filter((b) => b[2]).map((b) => b[0]));

const unitNama = (u) => tcase(String(u || 'Lain-lain').replace(/^UNIT\s+/i, ''));

// Unjuran untuk satu unit sahaja (atau semua bila u kosong).
function unjuranUnit(u) {
  const v = unjuran();
  if (!u) return v;
  const kira = (rows) => { const r2 = rows.filter((x) => unitOf(x.r) === u); return { rows: r2, n: r2.length, nilai: r2.reduce((t, x) => t + x.nilai, 0) }; };
  const tunggak = kira(v.tunggak.rows);
  const bulan = v.bulan.map((b) => ({ ...b, ...kira(b.rows) }));
  return { ...v, tunggak, bulan, jumlah: tunggak.nilai + bulan.reduce((t, b) => t + b.nilai, 0) };
}
const n = (v) => `<td class="n">${esc(fmtRM(v))}</td>`;

function data(tahun, bulan, un) {
  const bayar = state.records.filter((r) => r.dibayar && r.tarikhBayar && r.tarikhBayar.getUTCFullYear() === tahun
    && (bulan < 0 || r.tarikhBayar.getUTCMonth() === bulan) && (!un || unitOf(r) === un)).sort((a, b) => a.tarikhBayar - b.tarikhBayar);
  const jumlah = bayar.reduce((s, r) => s + r.dibayar, 0);
  const unit = new Map();
  for (const r of bayar) {
    const u = unitOf(r);
    if (!unit.has(u)) unit.set(u, new Map());
    const m = unit.get(u);
    const x = m.get(r.jenis) || { n: 0, v: 0 };
    x.n++; x.v += r.dibayar;
    m.set(r.jenis, x);
  }
  const ikutBulan = Array.from({ length: 12 }, () => ({ n: 0, v: 0 }));
  for (const r of bayar) { const b = ikutBulan[r.tarikhBayar.getUTCMonth()]; b.n++; b.v += r.dibayar; }
  return { bayar, jumlah, unit, ikutBulan };
}

function dokumen(tahun, bulan, un) {
  const d = data(tahun, bulan, un);
  const c = kiraUnit(un);
  const u = unjuranUnit(un);
  const dlm = (r) => !un || unitOf(r) === un;
  const tamat = state.records.filter((r) => r.status === 'TAMAT' && dlm(r)).sort((a, b) => b.tamat - a.tamat);
  const akan = state.records.filter((r) => r.status === 'AKAN TAMAT' && dlm(r)).sort((a, b) => a.tamat - b.tamat);
  const tempoh = bulan >= 0 ? `${BULAN[bulan]} ${tahun}` : `Januari hingga Disember ${tahun}`;
  const majlis = setting('nama majlis');
  const now = new Date();
  const oleh = state.ketua ? '' : ` oleh ${(state.user && (state.user.name || state.user.email)) || ''}`;
  const unitRows = [...d.unit.entries()].sort((a, b) => [...b[1].values()].reduce((s, x) => s + x.v, 0) - [...a[1].values()].reduce((s, x) => s + x.v, 0));
  const jadual = (kepala, rows, kaki = '') => `<table><thead><tr>${kepala}</tr></thead><tbody>${rows}</tbody>${kaki ? `<tfoot><tr>${kaki}</tr></tfoot>` : ''}</table>`;
  const tiada = (t) => `<p class="lp-s">${esc(t)}</p>`;
  const s = [];
  if (pilih.has('unit')) {
    s.push(`<h2>${un ? 'Kutipan ikut jenis permit' : 'Kutipan ikut unit dan jenis permit'}</h2>${d.bayar.length ? jadual('<th>Unit</th><th>Jenis permit</th><th class="n">Bayaran</th><th class="n">Jumlah (RM)</th>',
      unitRows.map(([un, m]) => [...m.entries()].sort((a, b) => b[1].v - a[1].v).map(([j, x], i) => `<tr><td>${i ? '' : esc(unitNama(un))}</td><td>${esc(scase(j))}</td><td class="n">${x.n}</td>${n(x.v)}</tr>`).join('')).join(''),
      `<td colspan="2">Jumlah</td><td class="n">${d.bayar.length}</td>${n(d.jumlah)}`) : tiada('Tiada bayaran direkodkan dalam tempoh ini.')}`);
  }
  if (pilih.has('bulan') && bulan < 0) {
    s.push(`<h2>Kutipan ikut bulan</h2>${jadual('<th>Bulan</th><th class="n">Bayaran</th><th class="n">Jumlah (RM)</th>',
      d.ikutBulan.map((x, i) => `<tr><td>${BULAN[i]}</td><td class="n">${x.n || '-'}</td>${x.v ? n(x.v) : '<td class="n">-</td>'}</tr>`).join(''),
      `<td>Jumlah</td><td class="n">${d.bayar.length}</td>${n(d.jumlah)}`)}`);
  }
  if (pilih.has('tamat')) {
    s.push(`<h2>Permit tamat belum diperbaharui (${tamat.length})</h2>${tamat.length ? jadual('<th>Bil</th><th>ID rekod</th><th>Nama</th><th>Jenis</th><th>Kawasan</th><th>Tamat</th><th class="n">Nilai pembaharuan</th>',
      tamat.map((r, i) => { const v = r.tempoh === 'TAHUNAN' ? nilaiPembaharuan(r).nilai : 0; return `<tr><td>${i + 1}</td><td class="id">${esc(r.id)}</td><td>${esc(r.nama)}</td><td>${esc(scase(r.jenis))}</td><td>${esc(tcase(r.kawasan || r.kedudukan || ''))}</td><td>${esc(fmtDate(r.tamat))}</td>${v ? n(v) : '<td class="n">-</td>'}</tr>`; }).join('')) : tiada('Tiada permit tamat yang belum diperbaharui.')}`);
  }
  if (pilih.has('akan')) {
    s.push(`<h2>Akan tamat dalam 30 hari (${akan.length})</h2>${akan.length ? jadual('<th>Bil</th><th>ID rekod</th><th>Nama</th><th>Jenis</th><th>Kawasan</th><th>Tamat</th><th class="n">Baki hari</th>',
      akan.map((r, i) => `<tr><td>${i + 1}</td><td class="id">${esc(r.id)}</td><td>${esc(r.nama)}</td><td>${esc(scase(r.jenis))}</td><td>${esc(tcase(r.kawasan || r.kedudukan || ''))}</td><td>${esc(fmtDate(r.tamat))}</td><td class="n">${r.baki ?? '-'}</td></tr>`).join('')) : tiada('Tiada permit yang akan tamat dalam 30 hari.')}`);
  }
  if (pilih.has('unjuran')) {
    s.push(`<h2>Unjuran kutipan 12 bulan</h2>${jadual('<th>Bulan pembaharuan</th><th class="n">Permit</th><th class="n">Nilai (RM)</th>',
      `<tr><td>Menunggu diperbaharui (sudah tamat)</td><td class="n">${u.tunggak.n}</td>${n(u.tunggak.nilai)}</tr>${u.bulan.map((b) => `<tr><td>${esc(b.label)}</td><td class="n">${b.n || '-'}</td>${b.nilai ? n(b.nilai) : '<td class="n">-</td>'}</tr>`).join('')}`,
      `<td>Jumlah boleh dikutip</td><td class="n">${u.tunggak.n + u.bulan.reduce((x, b) => x + b.n, 0)}</td>${n(u.jumlah)}`)}
      <p class="lp-s">Nilai ikut kadar TETAPAN untuk setahun; jenis tanpa kadar ikut bayaran terakhir. Permit bermusim dan sekali bayar tidak dikira.</p>`);
  }
  if (pilih.has('bayaran')) {
    s.push(`<h2>Senarai bayaran (${d.bayar.length})</h2>${d.bayar.length ? jadual('<th>Tarikh bayar</th><th>ID rekod</th><th>Nama</th><th>Jenis</th><th>No. resit</th><th class="n">RM</th>',
      d.bayar.map((r) => `<tr><td>${esc(fmtDate(r.tarikhBayar))}</td><td class="id">${esc(r.id)}</td><td>${esc(r.nama)}</td><td>${esc(scase(r.jenis))}</td><td>${esc(r.resit || '-')}</td>${n(r.dibayar)}</tr>`).join(''),
      `<td colspan="5">Jumlah</td>${n(d.jumlah)}`) : tiada('Tiada bayaran.')}`);
  }
  return `<article class="lp-doc" id="lp-doc">
    <h1>Laporan Permit Bahagian Penguatkuasa</h1>
    ${un ? `<div class="lp-unit">${esc(unitPenuh(un))}</div>` : ''}
    <div class="lp-s">${esc([majlis ? tcase(majlis) : '', `Tempoh: ${tempoh}`].filter(Boolean).join(' · '))}</div>
    <div class="lp-s">Dijana ${esc(fmtLong(today()))}, ${esc(fmtJam(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()))))}${esc(oleh)} · Monitoring System SDC</div>
    <div class="lp-kpi">
      <div><b>${esc(fmtRM(d.jumlah))}</b><span>Kutipan ${esc(tempoh)} (${d.bayar.length} bayaran)</span></div>
      <div><b>${c.SAH || 0}</b><span>Permit sah</span></div>
      <div><b>${c['AKAN TAMAT'] || 0}</b><span>Akan tamat dalam 30 hari</span></div>
      <div><b>${c.TAMAT || 0}</b><span>Tamat belum diperbaharui (${esc(fmtRM(u.tunggak.nilai, 0))})</span></div>
    </div>
    ${s.join('')}
    <div class="lp-ttd"><div>Disediakan oleh</div><div>Disemak oleh</div></div>
  </article>`;
}

export default {
  nav: 'laporan',
  render(ctx) {
    const ys = years();
    const tahun = Number(ctx.q.get('tahun')) || ys[0] || today().getUTCFullYear();
    const bulan = ctx.q.has('bulan') ? Number(ctx.q.get('bulan')) : -1;
    const un = cariUnit(ctx.q.get('unit'));
    return `<div class="page wide">
      ${header('Laporan PDF', { back: '#/hasil', sub: 'Ringkasan kutipan dan status permit untuk dicetak atau dihantar' })}
      <section class="card lp-ctl-card">
        <div class="lp-ctl">
          <div class="fld"><label class="lbl" for="lp-u">Unit</label><select id="lp-u" class="inp sel"><option value="">Semua unit</option>${senaraiUnit().map((x) => `<option value="${unitKunci(x)}"${x === un ? ' selected' : ''}>${esc(unitPenuh(x))}</option>`).join('')}</select></div>
          <div class="fld"><label class="lbl" for="lp-t">Tahun</label><select id="lp-t" class="inp sel">${ys.map((y) => `<option${y === tahun ? ' selected' : ''}>${y}</option>`).join('')}</select></div>
          <div class="fld"><label class="lbl" for="lp-b">Bulan</label><select id="lp-b" class="inp sel"><option value="-1">Sepanjang tahun</option>${BULAN.map((b, i) => `<option value="${i}"${i === bulan ? ' selected' : ''}>${b}</option>`).join('')}</select></div>
          <button type="button" class="btn primary" id="lp-cetak">${I.download}Cetak / Simpan PDF</button>
        </div>
        <div class="lp-ck">${BAHAGIAN.map(([k, l]) => `<label><input type="checkbox" class="cb" data-bhg="${k}"${pilih.has(k) ? ' checked' : ''}>${esc(l)}</label>`).join('')}</div>
        <p class="sub" style="margin:0">Dalam dialog cetak, pilih "Simpan sebagai PDF" untuk dapatkan fail PDF. Di telefon: Kongsi, kemudian Cetak.</p>
      </section>
      ${dokumen(tahun, bulan, un)}
    </div>`;
  },
  bind(el, ctx) {
    const pergi = () => {
      const t = el.querySelector('#lp-t').value;
      const b = el.querySelector('#lp-b').value;
      const un = el.querySelector('#lp-u').value;
      ctx.go(`#/laporan?tahun=${t}${b !== '-1' ? `&bulan=${b}` : ''}${un ? `&unit=${un}` : ''}`);
    };
    el.querySelector('#lp-u').addEventListener('change', pergi);
    el.querySelector('#lp-t').addEventListener('change', pergi);
    el.querySelector('#lp-b').addEventListener('change', pergi);
    el.addEventListener('change', (e) => {
      const k = e.target.dataset && e.target.dataset.bhg;
      if (!k) return;
      if (e.target.checked) pilih.add(k); else pilih.delete(k);
      ctx.rerender();
    });
    el.querySelector('#lp-cetak').addEventListener('click', () => {
      const lama = document.title;
      const t = el.querySelector('#lp-t').value;
      const b = Number(el.querySelector('#lp-b').value);
      const un = cariUnit(el.querySelector('#lp-u').value);
      document.title = `Laporan permit ${un ? `${unitNama(un)} ` : ''}${b >= 0 ? `${BULAN[b]} ` : ''}${t} (${isoDate(today())})`;
      window.print();
      setTimeout(() => { document.title = lama; }, 1000);
    });
  },
};
