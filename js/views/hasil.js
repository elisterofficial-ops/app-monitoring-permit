import { esc, fmtRM, fmtNum, fmtK, BULAN, BULAN_PENDEK, today, scase } from '../util.js';
import { I } from '../icons.js';
import { years } from '../store.js';
import { unitPendek, unitPenuh, unitKunci, senaraiUnit, cariUnit, warnaUnit, hasilUnit, tabUnit } from '../unit.js';
import { kadSasaran, bukaSasaran } from '../sasaran.js';
import { tabHasil, renderUnjuran, bindUnjuran } from './unjuran-v.js';

// Warna ikut tema (token --p1 hingga --p9 dalam app.css).
const PALETTE = ['var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)', 'var(--p5)', 'var(--p6)', 'var(--p7)', 'var(--p8)', 'var(--p9)'];

const desc = (a, b) => b[1] - a[1];

// Senarai jenis permit di bawah sesuatu unit.
const jenisRows = (map) => [...map.entries()].filter(([, v]) => v > 0).sort(desc)
  .map(([j, v]) => `<div class="pj"><span>${esc(scase(j))}</span><span class="mono">${esc(fmtRM(v))}</span></div>`).join('');

// Satu bulan: jumlah, kemudian setiap unit dan jenis permitnya.
function bulanRow(h, i, buka, u) {
  const v = h.months[i];
  if (!v) return `<div class="drow"><span class="dl">${BULAN[i]}</span><span class="dv mono">-</span></div>`;
  const units = [...h.monthUnit[i].entries()].filter(([x]) => !u || x === u).sort((a, b) => b[1].total - a[1].total);
  return `<details class="pb" data-pb="${i}"${buka ? ' open' : ''}>
    <summary><span>${BULAN[i]}</span><span class="mono">${esc(fmtRM(v))}</span></summary>
    ${units.map(([x, un]) => `<div class="pu"><div class="pu-h"><span>${esc(unitPendek(x))}</span><b class="mono">${esc(fmtRM(un.total))}</b></div>${jenisRows(un.jenis)}</div>`).join('')}
  </details>`;
}

export default {
  nav: 'hasil',
  render(ctx) {
    if (ctx.q.get('v') === 'unjuran') return renderUnjuran(ctx);
    const ys = years();
    const y = Number(ctx.q.get('tahun')) || ys[0];
    const u = cariUnit(ctx.q.get('unit'));
    const h = hasilUnit(y, u);
    const semua = senaraiUnit();
    const max = Math.max(...h.months, 0);
    const now = today();
    const curMonth = now.getUTCFullYear() === y ? now.getUTCMonth() : -1;
    const top = max ? h.months.indexOf(max) : -1;
    const lastData = h.months.reduce((acc, v, i) => (v ? i : acc), -1);
    const span = lastData + 1;
    const avg = span > 0 ? h.total / span : 0;
    const bars = h.months.map((v, i) => {
      const hgt = max ? Math.max((v / max) * 120, v ? 6 : 3) : 3;
      const cls = v ? (i === top ? 'bar puncak' : 'bar') : 'bar zero';
      // Semua unit: bar bertindan ikut warna unit. Satu unit: satu warna.
      const seg = !u && v ? semua.map((x) => { const t = (h.monthUnit[i].get(x) || { total: 0 }).total; return t ? `<i style="flex:${t} 1 0;background:${warnaUnit(x)}"></i>` : ''; }).join('') : '';
      return `<button type="button" class="bcol" data-m="${i}" aria-label="${BULAN[i]}: ${fmtRM(v)}">
        ${i === top ? `<span class="bval">${fmtK(v)}</span>` : ''}
        <span class="${cls}${seg ? ' sb' : ''}${i === curMonth ? ' now' : ''}" style="height:${hgt.toFixed(0)}px">${seg}</span>
      </button>`;
    }).join('');
    const units = semua.map((x) => [x, h.byUnit.get(x) || 0]);
    const jenis = [...h.byJenis.entries()].filter(([, v]) => v > 0).sort(desc);
    return `<div class="page">
      <div class="top">
        <div class="top-t"><span class="lbl-k">Hasil · ${esc(u ? unitPendek(u) : 'Bahagian Penguatkuasa')}</span><h1 class="h1">Kutipan ${y}</h1></div>
        <label class="year"><span class="sr">Tahun</span><select id="tahun">${ys.map((x) => `<option${x === y ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      </div>
      ${tabHasil('kutipan')}
      ${tabUnit(u, (k) => `#/hasil?tahun=${y}${k ? `&unit=${k}` : ''}`)}

      <section class="card neon">
        <div class="lbl-k">${esc(u ? unitPenuh(u) : `Semua unit, ${y}`)}</div>
        <div class="hero-amt big">${esc(fmtRM(h.total))}</div>
        <div class="sub" id="mline">${top >= 0 ? `Tertinggi ${BULAN[top]}, ${esc(fmtRM(max))}` : 'Belum ada kutipan direkodkan untuk tahun ini.'}</div>
        <div class="bars" role="group" aria-label="Kutipan bulanan ${y}">${bars}</div>
        <div class="bars-l" aria-hidden="true">${BULAN_PENDEK.map((m, i) => `<span${i === curMonth ? ' class="violet"' : ''}>${m.charAt(0)}</span>`).join('')}</div>
        ${u ? '' : `<div class="pk-leg">${semua.map((x) => `<span><i style="background:${warnaUnit(x)}"></i>${esc(unitPendek(x))}</span>`).join('')}</div>`}
      </section>

      ${kadSasaran(y, u)}

      ${u ? '' : `<section class="card">
        <div><h2 class="h2">Ikut unit</h2><div class="sub">Tekan unit untuk lihat jenis permitnya.</div></div>
        <div class="ulist">${units.map(([x, v]) => {
          const bar = `<div class="ubar"><div style="width:${h.total ? ((v / h.total) * 100).toFixed(1) : 0}%;background:${warnaUnit(x)}"></div></div>`;
          const buka = `<a class="mini" href="#/hasil?tahun=${y}&unit=${unitKunci(x)}">Buka unit ${esc(unitPendek(x))}</a>`;
          if (!v) return `<div><div class="urow"><span>${esc(unitPendek(x))}</span><b class="mono muted">${esc(fmtRM(v))}</b></div>${bar}</div>`;
          return `<details class="ud"><summary><div class="urow"><span>${esc(unitPendek(x))}</span><b class="mono">${esc(fmtRM(v))}</b></div>${bar}</summary>
            <div class="pu">${jenisRows(h.unitJenis.get(x) || new Map())}${buka}</div></details>`;
        }).join('')}</div>
      </section>`}

      <section class="card">
        <h2 class="h2">Ikut jenis permit${u ? `, ${esc(unitPendek(u))}` : ''}</h2>
        ${jenis.length ? `<div class="stack" role="img" aria-label="${esc(jenis.map(([j, v]) => `${scase(j)} ${((v / h.total) * 100).toFixed(1)} peratus`).join(', '))}">
          ${jenis.map(([, v], i) => `<div style="width:${((v / h.total) * 100).toFixed(1)}%;background:${PALETTE[i % PALETTE.length]}"></div>`).join('')}
        </div>
        <div class="legend">${jenis.map(([j, v], i) => `<div><div class="lg-l"><span class="sw" style="background:${PALETTE[i % PALETTE.length]}"></span>${esc(scase(j))}</div><div class="mono lg-v">${esc(fmtNum(v))}</div></div>`).join('')}</div>`
        : '<div class="sub">Tiada kutipan.</div>'}
      </section>

      <div class="tiles2">
        <a class="tile2 cyan" href="#/cari"><div class="tile-n">${h.count}</div><div class="sub2">Bayaran diterima ${y}</div></a>
        <div class="tile2 violet"><div class="tile-n">${esc(fmtRM(avg, 0))}</div><div class="sub2">${span > 0 ? `Purata sebulan, ${BULAN_PENDEK[0]} hingga ${BULAN_PENDEK[lastData]}` : 'Purata sebulan'}</div></div>
      </div>

      <section class="card" id="pecahan">
        <div><h2 class="h2">Pecahan setiap bulan</h2><div class="sub">Tekan bulan untuk lihat hasil setiap unit dan jenis permit.</div></div>
        <div>${h.months.map((v, i) => bulanRow(h, i, i === (curMonth >= 0 && h.months[curMonth] ? curMonth : lastData), u)).join('')}</div>
      </section>

      <section class="card" aria-labelledby="lp-h">
        <div class="lp-kh">${I.doc}<h2 class="h2" id="lp-h">Laporan PDF</h2></div>
        <div class="fld"><label class="lbl" for="hl-u">Unit</label><select id="hl-u" class="inp sel"><option value="">Semua unit</option>${semua.map((x) => `<option value="${unitKunci(x)}"${x === u ? ' selected' : ''}>${esc(unitPenuh(x))}</option>`).join('')}</select></div>
        <div class="fld"><label class="lbl" for="hl-b">Tempoh</label><select id="hl-b" class="inp sel"><option value="-1">Januari hingga Disember ${y}</option>${BULAN.map((b, i) => `<option value="${i}">${b} ${y}</option>`).join('')}</select></div>
        <button type="button" class="btn primary wide" id="hl-jana">${I.doc}Buka laporan ${esc(u ? unitPendek(u) : 'semua unit')}</button>
      </section>
    </div>`;
  },
  bind(el, ctx) {
    if (ctx.q.get('v') === 'unjuran') { bindUnjuran(el, ctx); return; }
    const kunci = ctx.q.get('unit') || '';
    el.querySelector('#tahun').addEventListener('change', (e) => ctx.go(`#/hasil?tahun=${e.target.value}${kunci ? `&unit=${kunci}` : ''}`));
    const ys = years();
    const y = Number(ctx.q.get('tahun')) || ys[0];
    const h = hasilUnit(y, cariUnit(kunci));
    const ks = el.querySelector('[data-sasaran]');
    if (ks) ks.addEventListener('click', () => bukaSasaran(ctx, y));
    const hu = el.querySelector('#hl-u');
    hu.addEventListener('change', () => {
      el.querySelector('#hl-jana').lastChild.textContent = `Buka laporan ${hu.value ? hu.selectedOptions[0].textContent.replace(/^Unit\s+/i, '') : 'semua unit'}`;
    });
    el.querySelector('#hl-jana').addEventListener('click', () => {
      const b = el.querySelector('#hl-b').value;
      ctx.go(`#/laporan?tahun=${y}${b !== '-1' ? `&bulan=${b}` : ''}${hu.value ? `&unit=${hu.value}` : ''}`);
    });
    el.querySelector('.bars').addEventListener('click', (e) => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      const i = Number(b.dataset.m);
      el.querySelectorAll('.bcol').forEach((x) => x.classList.toggle('sel', x === b));
      el.querySelector('#mline').textContent = `${BULAN[i]} ${y}: ${fmtRM(h.months[i])}`;
      // Buka pecahan bulan yang ditekan pada carta.
      el.querySelectorAll('[data-pb]').forEach((x) => { x.open = Number(x.dataset.pb) === i; });
    });
  },
};
