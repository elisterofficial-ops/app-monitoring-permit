// Jadual DAFTAR (PC): semua rekod dalam satu jadual, dikumpul ikut jenis permit. Tapis, susun ikut lajur,
// sunting terus dalam sel, pilih beberapa rekod untuk tindakan serentak, eksport, dan butiran di panel tepi.
// Pautan lihat sahaja dan akaun LIHAT: tiada sunting, tiada tindakan serentak dan tiada eksport.
import { I } from '../icons.js';
import { esc, norm, debounce, tcase, scase, fmtMed, fmtNum, fmtRM, fmtDate, fmtShort, fmtJam, toNum, today, fromIso } from '../util.js';
import { state, canEdit, groupByJenis, updateMany, deleteMany } from '../store.js';
import { toast, busy, openSheet, empty, jenisIcon, badge } from '../ui.js';
import { detailBody, bindDetail, jenisTag } from './butiran.js';
import { sahkanPadam, toastPadam } from './padam.js';
import { baharu, isBaharu, infoBaharu, muatBaharu, HARI_BAHARU } from '../baharu.js';
import { unitOf, cariUnit, senaraiUnit, unitKunci, unitPendek } from '../unit.js';

const STATUS_F = [
  ['aktif', 'Aktif', (r) => r.status === 'SAH' || r.status === 'AKAN TAMAT' || r.status === 'TAMAT'],
  ['perhatian', 'Perlu tindakan', (r) => r.status === 'AKAN TAMAT' || r.status === 'TAMAT'],
  ['baharu', 'Baharu', isBaharu],
  ['SAH', 'Sah', (r) => r.status === 'SAH'],
  ['AKAN TAMAT', 'Akan tamat', (r) => r.status === 'AKAN TAMAT'],
  ['TAMAT', 'Tamat', (r) => r.status === 'TAMAT'],
  ['semua', 'Semua', () => true],
];
const RANK = { 'TAMAT': 0, 'AKAN TAMAT': 1, 'SAH': 2, 'TIADA TARIKH': 3, 'REKOD': 4, 'SELESAI': 5, 'DIPERBAHARUI': 6 };
const SORTS = {
  id: (r) => r.id,
  nama: (r) => r.nama.toUpperCase(),
  kawasan: (r) => r.kawasan || null,
  kuantiti: (r) => r.kuantiti,
  tamat: (r) => (r.tamat ? r.tamat.getTime() : null),
  dibayar: (r) => r.dibayar,
  status: (r) => RANK[r.status] ?? 3,
  ditambah: (r) => { const b = infoBaharu(r); return b && b.bila ? b.bila.getTime() : null; },
};
// Pautan ketua tidak boleh membaca log aktiviti, jadi tiada penapis Baharu.
const statusF = () => (state.ketua ? STATUS_F.filter(([k]) => k !== 'baharu') : STATUS_F);
const PER_GROUP = 30;
const PER_FLAT = 100;
const TUTUP_KEY = 'jd-tutup';

function readParams(q) {
  const st = q.get('status');
  return {
    q: q.get('q') || '',
    status: statusF().some(([k]) => k === st) ? st : 'aktif',
    jenis: (q.get('jenis') || '').toUpperCase(),
    unit: cariUnit(q.get('unit')) ? q.get('unit') : '',
    kawasan: (q.get('kawasan') || '').toUpperCase(),
    tahun: q.get('tahun') || '',
    kumpul: q.get('kumpul') === 'tiada' ? 'tiada' : 'jenis',
    sort: SORTS[q.get('sort')] ? q.get('sort') : 'tamat',
    dir: q.get('dir') === 'desc' ? 'desc' : 'asc',
    id: (q.get('id') || '').toUpperCase(),
  };
}

function toQuery(p, extra = {}) {
  const o = { ...p, ...extra };
  const s = new URLSearchParams();
  if (o.q) s.set('q', o.q);
  if (o.status !== 'aktif') s.set('status', o.status);
  if (o.jenis) s.set('jenis', o.jenis);
  if (o.unit) s.set('unit', o.unit);
  if (o.kawasan) s.set('kawasan', o.kawasan);
  if (o.tahun) s.set('tahun', o.tahun);
  if (o.kumpul !== 'jenis') s.set('kumpul', o.kumpul);
  if (o.sort !== 'tamat') s.set('sort', o.sort);
  if (o.dir !== 'asc') s.set('dir', o.dir);
  if (o.id) s.set('id', o.id);
  const t = s.toString();
  return `#/jadual${t ? `?${t}` : ''}`;
}

// Semua tapisan kecuali status (bilangan pada butang status ikut tapisan lain).
function baseRows(p) {
  const n = norm(p.q);
  const u = cariUnit(p.unit);
  return state.records.filter((r) => (!p.jenis || r.jenis === p.jenis)
    && (!u || unitOf(r) === u)
    && (!p.kawasan || r.kawasan === p.kawasan)
    && (!p.tahun || (r.mula && String(r.mula.getUTCFullYear()) === p.tahun))
    && (!n || norm([r.nama, r.noPermit, r.id, r.idLama, r.kawasan, r.kedudukan, r.pengurus, r.jenis, r.resit].join('|')).includes(n)));
}

function sortRows(rows, key, dir) {
  const f = SORTS[key];
  const m = dir === 'desc' ? -1 : 1;
  return rows.slice().sort((a, b) => {
    const x = f(a);
    const y = f(b);
    if (x == null || y == null) return x == null && y == null ? a.id.localeCompare(b.id) : x == null ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * m || a.id.localeCompare(b.id);
  });
}

const uniq = (xs) => [...new Set(xs.filter(Boolean))];
const kawasanList = () => uniq([...state.tetapan.kawasan, ...state.records.map((r) => r.kawasan)]).sort();
const tahunList = () => uniq(state.records.map((r) => (r.mula ? String(r.mula.getUTCFullYear()) : ''))).sort().reverse();
const jenisList = () => groupByJenis(state.records).map((g) => g.jenis);

function readTutup() {
  try { return new Set(JSON.parse(sessionStorage.getItem(TUTUP_KEY) || '[]')); } catch { return new Set(); }
}
function saveTutup(set) {
  try { sessionStorage.setItem(TUTUP_KEY, JSON.stringify([...set])); } catch {}
}

function statusCell(r) {
  if (r.status === 'AKAN TAMAT' && r.baki != null) return `<span class="badge warn">${r.baki} hari</span>`;
  return badge(r.status);
}

// ---------- Eksport (CSV yang dibuka terus oleh Excel) ----------

const EXPORT = [
  ['ID Rekod', (r) => r.id], ['Jenis Permit', (r) => r.jenis], ['Jenis Tempoh', (r) => r.tempoh], ['No. Permit', (r) => r.noPermit],
  ['ID Rekod Terdahulu', (r) => r.idLama], ['Nama Pemohon / Syarikat', (r) => r.nama], ['Nama Pengurus Premis', (r) => r.pengurus],
  ['Alamat', (r) => r.alamat], ['No. Telefon', (r) => r.telefon], ['Kawasan', (r) => r.kawasan], ['Kedudukan Petak / Lokasi', (r) => r.kedudukan],
  ['Kuantiti', (r) => r.kuantiti], ['Tarikh Mula', (r) => fmtDate(r.mula)], ['Tarikh Tamat', (r) => fmtDate(r.tamat)],
  ['Jumlah Dibayar (RM)', (r) => r.dibayar], ['Tarikh Bayar', (r) => fmtDate(r.tarikhBayar)], ['No. Resit', (r) => r.resit],
  ['Catatan', (r) => r.catatan], ['Status', (r) => r.status], ['Baki Hari', (r) => r.baki], ['Jumlah Keseluruhan (RM)', (r) => r.jumlah],
  ['Unit Bahagian', (r) => r.unit],
];

function csvCell(v) {
  if (v == null) return '';
  let s = String(v);
  if (/^[=+\-@]/.test(s) && typeof v !== 'number') s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function eksport(rows, nama) {
  const lines = [EXPORT.map(([h]) => csvCell(h)).join(',')];
  for (const r of rows) lines.push(EXPORT.map(([, f]) => csvCell(f(r))).join(','));
  const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${nama}-${fmtDate(today()).split('/').reverse().join('-')}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  toast(`${rows.length} rekod dieksport. Fail boleh dibuka dalam Excel.`, 'ok');
}

// ---------- Tindakan serentak ----------

const KOSONG = '__kosong';
const BULK_FIELDS = [
  ['kawasan', 'Kawasan'],
  ['kedudukan', 'Kedudukan petak / lokasi'],
  ['mula', 'Tarikh mula'],
  ['tamat', 'Tarikh tamat'],
  ['tarikhBayar', 'Tarikh bayar'],
  ['catatan', 'Catatan'],
];

function bulkInput(field) {
  if (field === 'kawasan') {
    return `<select class="inp" id="bk-v"><option value="" disabled selected>Pilih kawasan</option>${kawasanList().map((k) => `<option value="${esc(k)}">${esc(tcase(k))}</option>`).join('')}<option value="${KOSONG}">(kosongkan kawasan)</option></select>`;
  }
  if (field === 'mula' || field === 'tamat' || field === 'tarikhBayar') return '<input class="inp" id="bk-v" type="date">';
  if (field === 'catatan') return '<textarea class="inp" id="bk-v" rows="3"></textarea>';
  return '<input class="inp" id="bk-v" type="text" autocomplete="off">';
}

function suntingSerentak(ids, ctx, done) {
  openSheet(`<h2 class="h2">Sunting ${ids.length} rekod serentak</h2>
    <p class="sub" style="margin:0">Nilai yang sama diisi dalam semua rekod yang dipilih. Medan lain tidak berubah.</p>
    <div class="fld"><label class="lbl" for="bk-f">Medan</label>
      <select class="inp" id="bk-f">${BULK_FIELDS.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
    <div class="fld"><label class="lbl" for="bk-v">Nilai baru</label><div id="bk-box">${bulkInput('kawasan')}</div></div>
    <p class="err" id="bk-err" role="alert"></p>
    <button type="button" class="btn primary big" id="bk-ok">${I.check}Simpan untuk ${ids.length} rekod</button>
    <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet, close) => {
    const f = sheet.querySelector('#bk-f');
    f.addEventListener('change', () => { sheet.querySelector('#bk-box').innerHTML = bulkInput(f.value); });
    sheet.querySelector('#bk-ok').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      const field = f.value;
      const raw = (sheet.querySelector('#bk-v').value || '').trim();
      // Nilai kosong tidak disimpan secara tidak sengaja. Kawasan boleh dikosongkan dengan pilihan khas.
      if (!raw) { sheet.querySelector('#bk-err').textContent = 'Isi nilai baru dahulu.'; return; }
      let v = raw === KOSONG ? '' : raw;
      if (field === 'mula' || field === 'tamat' || field === 'tarikhBayar') {
        v = fromIso(raw);
        if (!v) { sheet.querySelector('#bk-err').textContent = 'Tarikh tidak sah.'; return; }
      }
      busy(b, true, 'Menyimpan…');
      try {
        await ctx.withAuth(() => updateMany(ids, { [field]: v }));
        close();
        toast(`${ids.length} rekod dikemas kini.`, 'ok');
        done();
      } catch (err) {
        busy(b, false);
        ctx.fail(err);
      }
    });
  });
}

// ---------- Paparan ----------

export default {
  nav: 'jadual',
  render(ctx) {
    const p = readParams(ctx.q);
    const edit = canEdit();
    const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
    return `<div class="page full jd-page">
      <div class="dtop">
        <div class="top-t">
          <span class="sub jd-tt"><span id="jd-total">${state.records.length} rekod dalam Sheet DAFTAR</span><span class="lgs" id="jd-lgs"></span></span>
          <h1 class="h1">Jadual DAFTAR</h1>
        </div>
        <div class="dtop-r">
          ${edit ? `<button type="button" class="btn ghost" id="jd-xls">${I.download}Eksport Excel</button>
          <a class="btn primary" href="#/tambah">${I.plusc}Tambah permit</a>` : ''}
        </div>
      </div>

      <section class="jd-f" aria-label="Tapisan">
        <div class="jd-frow">
          <div class="dsearch grow">
            <label class="sr" for="jd-q">Cari dalam jadual</label>
            ${I.search}
            <input id="jd-q" type="search" data-slash value="${esc(p.q)}" placeholder="Cari nama, no. permit atau lokasi" autocomplete="off">
            <kbd aria-hidden="true">/</kbd>
          </div>
          <label><span class="sr">Kumpul senarai</span><select class="sel" id="jd-kumpul">${opt('jenis', 'Kumpul ikut jenis', p.kumpul)}${opt('tiada', 'Tanpa kumpulan', p.kumpul)}</select></label>
          <label><span class="sr">Unit</span><select class="sel" id="jd-unit">${opt('', 'Semua unit', p.unit)}${senaraiUnit().map((x) => opt(unitKunci(x), unitPendek(x), p.unit)).join('')}</select></label>
          <label><span class="sr">Jenis permit</span><select class="sel" id="jd-jenis">${opt('', 'Semua jenis', p.jenis)}${jenisList().map((j) => opt(j, scase(j), p.jenis)).join('')}</select></label>
          <label><span class="sr">Kawasan</span><select class="sel" id="jd-kawasan">${opt('', 'Semua kawasan', p.kawasan)}${kawasanList().map((k) => opt(k, tcase(k), p.kawasan)).join('')}</select></label>
          <label><span class="sr">Tahun mula</span><select class="sel" id="jd-tahun">${opt('', 'Semua tahun', p.tahun)}${tahunList().map((y) => opt(y, y, p.tahun)).join('')}</select></label>
        </div>
        <div class="chips" role="group" aria-label="Status" id="jd-chips"></div>
      </section>

      ${edit ? `<div class="bulk" id="jd-bulk">
        <span class="sub" id="jd-hint">Tanda kotak di kiri untuk pilih beberapa rekod. Shift dan klik untuk pilih satu julat.</span>
        <span class="bulk-acts" id="jd-acts" hidden>
          <span class="bulk-n" id="jd-bn"></span>
          <button type="button" class="btn ghost sm" data-bulk="sunting">${I.edit}Sunting serentak</button>
          <button type="button" class="btn ghost sm" data-bulk="eksport">${I.download}Eksport pilihan</button>
          <button type="button" class="btn ghost sm danger" data-bulk="padam">${I.trash}Padam</button>
          <button type="button" class="link" data-bulk="batal">Batal pilih</button>
        </span>
      </div>` : ''}

      <div class="jd-main" id="jd-main"></div>
      <p class="sub jd-foot" id="jd-foot"></p>
    </div>`;
  },
  bind(el, ctx) {
    const p = readParams(ctx.q);
    const edit = canEdit();
    const tutup = readTutup();
    const buka = new Set(); // kumpulan yang ditunjuk semua barisnya
    let flatLimit = PER_FLAT;
    let sel = new Set();
    let order = []; // ID dalam susunan paparan, untuk shift+klik
    let last = -1;
    let filtered = [];
    const main = el.querySelector('#jd-main');
    const chips = el.querySelector('#jd-chips');
    const bulk = el.querySelector('#jd-bulk');

    const sync = () => history.replaceState(null, '', toQuery(p));

    const header = (cols) => cols.map(([k, l, cls]) => {
      if (!k) return `<th scope="col" class="${cls || ''}">${l}</th>`;
      const on = p.sort === k;
      const aria = on ? ` aria-sort="${p.dir === 'asc' ? 'ascending' : 'descending'}"` : '';
      return `<th scope="col" class="${cls || ''}"${aria}><button type="button" class="th-b${on ? ' on' : ''}" data-sort="${k}">${l}${on ? `<span class="th-ar" aria-hidden="true">${p.dir === 'asc' ? '↑' : '↓'}</span>` : ''}</button></th>`;
    }).join('');

    let modBaharu = false;
    const tdTambah = (r) => {
      const b = infoBaharu(r);
      if (!b || !b.bila) return '<td class="nw"></td>';
      return `<td class="nw c-tambah">${esc(`${fmtShort(b.bila)}, ${fmtJam(b.bila)}`)}${b.oleh ? `<small>${esc(b.oleh)}</small>` : ''}</td>`;
    };

    const rowHtml = (r) => {
      const cur = r.id === p.id;
      const dim = r.status === 'DIPERBAHARUI' || r.status === 'SELESAI';
      const lokasi = r.kawasan ? tcase(r.kawasan) : r.kedudukan ? tcase(r.kedudukan) : '';
      const de = edit ? ' title="Klik dua kali untuk sunting"' : '';
      return `<tr data-id="${esc(r.id)}" class="${dim ? 'dim' : ''}${sel.has(r.id) ? ' picked' : ''}"${cur ? ' aria-current="true"' : ''}>
        ${edit ? `<td class="c-opt ck"><input type="checkbox" data-sel="${esc(r.id)}" aria-label="Pilih ${esc(r.id)}"${sel.has(r.id) ? ' checked' : ''}></td>` : ''}
        <td class="c-opt nw">${esc(r.id)}</td>
        <td class="c-nama"><button type="button" class="nmb" data-open="${esc(r.id)}"><span>${esc(r.nama)}${isBaharu(r) && !modBaharu ? ' <span class="pil-baru">Baharu</span>' : ''}</span><small class="c-sub">${esc([r.id, lokasi].filter(Boolean).join(' · '))}</small></button></td>
        ${modBaharu ? tdTambah(r) : ''}
        <td class="c-opt"${edit ? ` data-edit="kawasan"${de}` : ''}>${esc(r.kawasan ? tcase(r.kawasan) : '')}${!r.kawasan && r.kedudukan ? `<span class="muted">${esc(r.kedudukan)}</span>` : ''}</td>
        <td class="c-opt num"${edit ? ` data-edit="kuantiti"${de}` : ''}>${r.kuantiti != null ? esc(fmtNum(r.kuantiti, 0)) : ''}</td>
        <td class="nw">${esc(r.tamat ? fmtMed(r.tamat) : r.tempoh === 'SEKALI BAYAR' ? 'Sekali bayar' : '')}</td>
        <td class="num"${edit ? ` data-edit="dibayar"${de}` : ''}>${r.dibayar != null ? esc(fmtNum(r.dibayar)) : ''}</td>
        <td class="c-opt">${statusCell(r)}</td>
      </tr>`;
    };

    const draw = () => {
      el.querySelector('#jd-total').textContent = `${state.records.length} rekod dalam Sheet DAFTAR`;
      const base = baseRows(p);
      modBaharu = p.status === 'baharu';
      // Butang status dengan bilangan. Bilangan Baharu menunggu log aktiviti dibaca.
      chips.innerHTML = statusF().map(([k, l, f]) => {
        const n = k === 'baharu' && !baharu() ? '…' : base.filter(f).length;
        const t = k === 'baharu' ? ` title="Ditambah melalui app dalam ${HARI_BAHARU} hari lepas"` : '';
        return `<button type="button" class="chip${k === p.status ? ' on' : ''}${k === 'baharu' ? ' chip-baru' : ''}" data-f="${esc(k)}" aria-pressed="${k === p.status}"${t}>${esc(l)} · ${n}</button>`;
      }).join('');
      const fn = statusF().find(([k]) => k === p.status)[2];
      filtered = sortRows(base.filter(fn), p.sort, p.dir);
      const qtyLabel = p.jenis === 'PARKING' ? 'Petak' : 'Kuantiti';
      const cols = [
        ...(edit ? [['', '<input type="checkbox" id="jd-all" aria-label="Pilih semua yang dipaparkan">', 'c-opt ck']] : []),
        ['id', 'ID rekod', 'c-opt'], ['nama', 'Nama pemohon / syarikat', 'c-nama'], ...(modBaharu ? [['ditambah', 'Ditambah', '']] : []), ['kawasan', 'Kawasan', 'c-opt'],
        ['kuantiti', qtyLabel, 'c-opt num'], ['tamat', 'Tarikh tamat', ''], ['dibayar', 'Bayaran (RM)', 'num'], ['status', 'Status', 'c-opt'],
      ];
      const n = cols.length;
      order = [];
      let shown = 0;
      let body = '';
      if (p.kumpul === 'jenis') {
        for (const g of groupByJenis(filtered)) {
          const closed = tutup.has(g.jenis);
          const t = g.rows.filter((r) => r.status === 'TAMAT').length;
          const a = g.rows.filter((r) => r.status === 'AKAN TAMAT').length;
          const info = [`${g.rows.length} rekod`, t ? `${t} tamat` : '', a ? `${a} akan tamat` : ''].filter(Boolean).join(' · ');
          const lim = buka.has(g.jenis) ? g.rows.length : PER_GROUP;
          const vis = closed ? [] : g.rows.slice(0, lim);
          vis.forEach((r) => order.push(r.id));
          shown += vis.length;
          body += `<tbody>
            <tr class="gr"><th colspan="${n}" scope="colgroup"><div class="grp-h">
              <button type="button" class="grp-tg" data-tg="${esc(g.jenis)}" aria-expanded="${!closed}" aria-label="${closed ? 'Buka' : 'Tutup'} kumpulan ${esc(scase(g.jenis))}">${closed ? I.chevron : I.down}</button>
              <span class="grp-ic">${jenisIcon(g.jenis)}</span><span class="grp-n">${esc(g.jenis)}</span><span class="grp-c">${esc(info)}</span>
            </div></th></tr>
            ${vis.map(rowHtml).join('')}
            ${!closed && g.rows.length > lim ? `<tr class="more"><td colspan="${n}"><button type="button" class="lnk" data-more="${esc(g.jenis)}">Tunjuk ${g.rows.length - lim} lagi ${esc(g.jenis.toLowerCase())}</button></td></tr>` : ''}
          </tbody>`;
        }
      } else {
        const vis = filtered.slice(0, flatLimit);
        vis.forEach((r) => order.push(r.id));
        shown = vis.length;
        body = `<tbody>${vis.map(rowHtml).join('')}
          ${filtered.length > flatLimit ? `<tr class="more"><td colspan="${n}"><button type="button" class="lnk" data-more="*">Tunjuk ${Math.min(PER_FLAT, filtered.length - flatLimit)} lagi</button></td></tr>` : ''}</tbody>`;
      }
      const r = p.id ? state.byId.get(p.id) : null;
      if (p.id && !r) p.id = '';
      main.classList.toggle('with-panel', !!r);
      main.innerHTML = `<section class="card jd-card">
          ${filtered.length ? `<table class="tbl jd">
            <thead><tr>${header(cols)}</tr></thead>
            ${body}
          </table>` : modBaharu
            ? empty(baharu() ? 'Tiada permit baharu' : 'Membaca log aktiviti…', baharu() ? `Tiada permit ditambah melalui app dalam ${HARI_BAHARU} hari lepas${p.q || p.unit || p.jenis || p.kawasan || p.tahun ? ' yang sepadan dengan tapisan ini' : ''}.` : 'Senarai permit baharu sedang disediakan.')
            : empty('Tiada rekod dijumpai', 'Cuba sebahagian nama sahaja, atau tukar tapisan.')}
        </section>
        ${r ? `<aside class="panel" id="jd-panel" aria-label="Butiran permit ${esc(r.nama)}">
          <div class="panel-top">
            ${jenisTag(r)}
            <div class="panel-acts">
              ${edit ? `<a class="icon-btn" href="#/sunting/${encodeURIComponent(r.id)}" aria-label="Sunting rekod">${I.edit}</a>` : ''}
              <a class="icon-btn" href="#/permit/${encodeURIComponent(r.id)}" aria-label="Buka halaman penuh">${I.ext}</a>
              <button type="button" class="icon-btn" data-tutup aria-label="Tutup panel">${I.x}</button>
            </div>
          </div>
          <h2 class="panel-h">${esc(r.nama)}</h2>
          ${detailBody(r, { link: (x) => toQuery(p, { id: x.id }), btnsFirst: true })}
        </aside>` : ''}`;
      const all = main.querySelector('#jd-all');
      if (all) {
        const on = order.filter((id) => sel.has(id)).length;
        all.checked = !!order.length && on === order.length;
        all.indeterminate = on > 0 && on < order.length;
      }
      const panel = main.querySelector('#jd-panel');
      if (panel) bindDetail(panel, r, ctx, { afterDelete: toQuery(p, { id: '' }), buka: (id) => toQuery(p, { id }) });
      el.querySelector('#jd-foot').textContent = filtered.length
        ? `Menunjukkan ${shown} daripada ${filtered.length} rekod.${modBaharu ? ` Permit baharu ialah rekod yang ditambah atau diimport melalui app dalam ${HARI_BAHARU} hari lepas.` : ''}${edit ? ' Klik dua kali pada Kawasan, Kuantiti atau Bayaran untuk sunting terus.' : ''}`
        : '';
      drawBulk();
    };

    // Bar tindakan sentiasa ada ruangnya, jadi jadual tidak beralih bila rekod pertama ditanda.
    const drawBulk = () => {
      if (!bulk) return;
      bulk.classList.toggle('on', sel.size > 0);
      el.querySelector('#jd-hint').hidden = sel.size > 0;
      el.querySelector('#jd-acts').hidden = !sel.size;
      el.querySelector('#jd-bn').textContent = `${sel.size} dipilih`;
    };

    const refilter = () => {
      sel = new Set();
      last = -1;
      flatLimit = PER_FLAT;
      buka.clear();
      sync();
      draw();
    };

    const openPanel = (id) => {
      p.id = id;
      sync();
      draw();
      const pn = main.querySelector('#jd-panel');
      if (pn) pn.scrollTop = 0;
    };

    // ---- Tapisan ----
    const q = el.querySelector('#jd-q');
    q.addEventListener('input', debounce(() => { p.q = q.value.trim(); refilter(); }, 150));
    const onSel = (id, key) => el.querySelector(id).addEventListener('change', (e) => { p[key] = e.target.value; refilter(); });
    onSel('#jd-kumpul', 'kumpul');
    onSel('#jd-unit', 'unit');
    onSel('#jd-jenis', 'jenis');
    onSel('#jd-kawasan', 'kawasan');
    onSel('#jd-tahun', 'tahun');
    // Baharu: senarai rata, terbaru di atas. Susunan asal dipulihkan bila keluar dari Baharu.
    let asal = null;
    chips.addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]');
      if (!b) return;
      const lama = p.status;
      p.status = b.dataset.f;
      if (p.status === 'baharu' && lama !== 'baharu') {
        asal = { kumpul: p.kumpul, sort: p.sort, dir: p.dir };
        Object.assign(p, { kumpul: 'tiada', sort: 'ditambah', dir: 'desc' });
      } else if (lama === 'baharu' && p.status !== 'baharu') {
        Object.assign(p, asal || { kumpul: 'jenis', sort: 'tamat', dir: 'asc' });
        if (p.sort === 'ditambah') Object.assign(p, { sort: 'tamat', dir: 'asc' });
        asal = null;
      }
      el.querySelector('#jd-kumpul').value = p.kumpul;
      refilter();
    });

    // ---- Jadual dan panel ----
    main.addEventListener('click', (e) => {
      const inPanel = e.target.closest('#jd-panel');
      if (inPanel) {
        if (e.target.closest('[data-tutup]')) { openPanel(''); return; }
        // Pautan ke rekod lain dalam panel: tukar panel sahaja, jadual kekal.
        const a = e.target.closest('a[href^="#/jadual"]');
        if (a) {
          e.preventDefault();
          const id = new URLSearchParams(a.getAttribute('href').split('?')[1] || '').get('id');
          if (id) openPanel(id.toUpperCase());
        }
        return;
      }
      const o = e.target.closest('[data-open]');
      if (o) { openPanel(o.dataset.open); return; }
      const s = e.target.closest('[data-sort]');
      if (s) {
        const k = s.dataset.sort;
        if (p.sort === k) p.dir = p.dir === 'asc' ? 'desc' : 'asc';
        else { p.sort = k; p.dir = k === 'dibayar' || k === 'kuantiti' || k === 'ditambah' ? 'desc' : 'asc'; }
        sync();
        draw();
        return;
      }
      const tg = e.target.closest('[data-tg]');
      if (tg) {
        const j = tg.dataset.tg;
        if (tutup.has(j)) tutup.delete(j); else tutup.add(j);
        saveTutup(tutup);
        draw();
        return;
      }
      const m = e.target.closest('[data-more]');
      if (m) {
        if (m.dataset.more === '*') flatLimit += PER_FLAT; else buka.add(m.dataset.more);
        draw();
        return;
      }
      const ck = e.target.closest('[data-sel]');
      if (ck) {
        const i = order.indexOf(ck.dataset.sel);
        if (e.shiftKey && last >= 0 && i >= 0) {
          const [a, b] = last < i ? [last, i] : [i, last];
          for (const id of order.slice(a, b + 1)) { if (ck.checked) sel.add(id); else sel.delete(id); }
        } else if (ck.checked) sel.add(ck.dataset.sel);
        else sel.delete(ck.dataset.sel);
        last = i;
        draw();
        return;
      }
      if (e.target.id === 'jd-all') {
        if (e.target.checked) order.forEach((id) => sel.add(id)); else order.forEach((id) => sel.delete(id));
        draw();
      }
    });

    // Shift dan klik pada kotak pilih tidak menanda teks di antara baris.
    main.addEventListener('mousedown', (e) => {
      if (e.shiftKey && e.target.closest('[data-sel]')) e.preventDefault();
    });

    // ---- Sunting terus dalam sel ----
    let editing = null;
    main.addEventListener('dblclick', (e) => {
      const td = e.target.closest('td[data-edit]');
      if (!td || editing || !edit) return;
      const id = td.closest('tr').dataset.id;
      const r = state.byId.get(id);
      if (!r) return;
      const field = td.dataset.edit;
      editing = td;
      const old = td.innerHTML;
      if (field === 'kawasan') {
        td.innerHTML = `<select class="cell-inp" aria-label="Kawasan ${esc(id)}"><option value="">(kosong)</option>${kawasanList().map((k) => `<option value="${esc(k)}"${k === r.kawasan ? ' selected' : ''}>${esc(tcase(k))}</option>`).join('')}</select>`;
      } else {
        const v = r[field] != null ? r[field] : '';
        td.innerHTML = `<input class="cell-inp num" type="number" min="0" step="${field === 'dibayar' ? '0.01' : '1'}" value="${esc(v)}" aria-label="${field === 'dibayar' ? 'Bayaran' : 'Kuantiti'} ${esc(id)}">`;
      }
      const inp = td.querySelector('.cell-inp');
      inp.focus();
      if (inp.select) inp.select();
      let finished = false;
      const cancel = () => {
        if (finished) return;
        finished = true;
        editing = null;
        td.innerHTML = old;
      };
      const save = async () => {
        if (finished) return;
        const raw = inp.value.trim();
        let v;
        if (field === 'kawasan') v = raw;
        else {
          v = raw === '' ? null : toNum(raw);
          if (v != null && v < 0) { toast('Nilai tidak boleh negatif.', 'err'); return; }
        }
        const same = field === 'kawasan' ? (r.kawasan || '') === v : (r[field] ?? null) === v;
        if (same) { cancel(); return; }
        finished = true;
        inp.disabled = true;
        try {
          await ctx.withAuth(() => updateMany([id], { [field]: v }));
          toast(`${id} dikemas kini.`, 'ok');
        } catch (err) {
          ctx.fail(err);
        }
        editing = null;
        draw();
      };
      inp.addEventListener('keydown', (k) => {
        if (k.key === 'Enter') { k.preventDefault(); save(); } else if (k.key === 'Escape') { k.stopPropagation(); cancel(); }
      });
      if (field === 'kawasan') inp.addEventListener('change', save);
      inp.addEventListener('blur', () => setTimeout(cancel, 0));
    });

    // ---- Tindakan serentak dan eksport ----
    if (bulk) bulk.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-bulk]');
      if (!b) return;
      const act = b.dataset.bulk;
      const ids = [...sel].filter((id) => state.byId.has(id));
      if (act === 'batal') { sel = new Set(); draw(); return; }
      if (act === 'eksport') { eksport(ids.map((id) => state.byId.get(id)), 'DAFTAR-pilihan'); return; }
      if (act === 'sunting') { suntingSerentak(ids, ctx, () => { sel = new Set(); draw(); }); return; }
      if (act === 'padam') {
        const rows = ids.map((id) => state.byId.get(id));
        const ok = await sahkanPadam(rows);
        if (!ok) return;
        busy(b, true, 'Memadam…');
        try {
          const res = await ctx.withAuth(() => deleteMany(ids, { sebab: ok.sebab }));
          toastPadam(res, ids, ctx);
          sel = new Set();
          if (ids.includes(p.id)) p.id = '';
          sync();
        } catch (err) {
          ctx.fail(err);
        }
        busy(b, false);
        draw();
      }
    });
    const xls = el.querySelector('#jd-xls');
    if (xls) xls.addEventListener('click', () => eksport(filtered, 'DAFTAR'));

    // Esc menutup panel. Pendengar dibuang sendiri bila skrin ini sudah diganti.
    const onKey = (e) => {
      if (!el.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.key !== 'Escape' || !p.id || editing) return;
      if (document.getElementById('sheet-root').classList.contains('open')) return;
      openPanel('');
    };
    document.addEventListener('keydown', onKey);

    // Penunjuk data langsung di bawah tajuk.
    const lgs = el.querySelector('#jd-lgs');
    const lukisLgs = () => {
      if (!el.isConnected) { window.removeEventListener('amp-langsung', lukisLgs); return; }
      const L = state.langsung || {};
      const jam = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      lgs.className = `lgs${L.jeda ? ' jeda' : ''}`;
      lgs.innerHTML = L.jeda ? '<i aria-hidden="true"></i>Dijeda, sesi Google tamat'
        : `<i aria-hidden="true"></i>Langsung${L.masa ? ` · disemak ${jam(L.masa)}` : ''}`;
      lgs.title = L.jeda ? 'Tekan Sambung semula di bawah skrin untuk terus menerima data terkini.'
        : 'Data dari Sheet disemak setiap beberapa saat. Permit yang ditambah dari phone atau PC lain muncul sendiri.';
    };
    window.addEventListener('amp-langsung', lukisLgs);
    lukisLgs();

    // Data berubah di peranti lain: lukis semula jadual di tempat (carian, pilihan dan kumpulan yang dibuka kekal).
    const drawKekal = () => {
      const pn = main.querySelector('#jd-panel');
      const atas = pn ? pn.scrollTop : 0;
      draw();
      const pn2 = main.querySelector('#jd-panel');
      if (pn2) pn2.scrollTop = atas;
    };
    const segarBaharu = () => {
      const sebelum = baharu();
      muatBaharu().then((m) => { if (el.isConnected && m !== sebelum) drawKekal(); });
    };
    ctx.onSegar(() => { drawKekal(); segarBaharu(); });

    draw();
    segarBaharu();
    // Selepas penghala menatal ke atas: bawa baris rekod yang dibuka ke tengah skrin.
    if (p.id) {
      setTimeout(() => {
        const tr = main.querySelector(`tr[data-id="${CSS.escape(p.id)}"]`);
        if (tr) tr.scrollIntoView({ block: 'center' });
      }, 0);
    }
  },
};
