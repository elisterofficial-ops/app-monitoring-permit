// Import Excel atau CSV: pilih fail, padankan lajur dengan medan DAFTAR, semak setiap baris, kemudian import.
// Fail dibaca dalam pelayar sahaja. Rekod baru mendapat ID sendiri dan dicatat sebagai IMPORT dalam Log aktiviti.
import { I } from '../icons.js';
import {
  esc, str, norm, toDate, numOrNull, fromSerial, addDays, addMonths, isoDate, fmtMed, fmtRM, scase, tcase, SEKALI, tempohLabel,
} from '../util.js';
import { state, isRekod, addMany, LABEL } from '../store.js';
import { header, toast, busy } from '../ui.js';
import { findDates } from '../imbas.js';
import { calonBerganda, kunciNama } from '../semak.js';
import { bacaFail } from '../xlsx.js';

const HAD = 1000;

// Tajuk lajur yang dikenali (huruf kecil tanpa simbol). Tajuk DAFTAR sendiri juga dikenali.
const SINONIM = {
  nama: ['namapemohonsyarikat', 'namapemohon', 'namasyarikat', 'nama', 'pemohon', 'syarikat', 'namapremis', 'premis', 'namaperniagaan'],
  jenis: ['jenispermit', 'jenis', 'permit', 'kategori'],
  tempoh: ['jenistempoh', 'tempoh'],
  noPermit: ['nopermit', 'nomborpermit', 'permitno', 'norujukan', 'rujukan', 'nofail'],
  kawasan: ['kawasan', 'lokasi', 'tempat'],
  kedudukan: ['kedudukanpetaklokasi', 'kedudukan', 'kedudukanpetak'],
  kuantiti: ['kuantiti', 'bilangan', 'bilpetak', 'bilangpetak', 'qty', 'petak', 'lot'],
  mula: ['tarikhmula', 'mula', 'dari', 'tarikhkuatkuasa'],
  tamat: ['tarikhtamat', 'tamat', 'hingga', 'sehingga', 'tarikhluput'],
  dibayar: ['jumlahdibayarrm', 'jumlahdibayar', 'jumlah', 'jumlahrm', 'bayaran', 'bayaranrm', 'amaun', 'amaunrm', 'rm'],
  tarikhBayar: ['tarikhbayar', 'tarikhbayaran', 'tarikhresit'],
  resit: ['noresit', 'resit', 'nobil', 'noresitbil'],
  pengurus: ['namapenguruspremis', 'namapengurus', 'pengurus'],
  telefon: ['notelefon', 'telefon', 'notel', 'tel', 'nohp', 'nohandphone', 'phone'],
  alamat: ['alamat', 'alamatpremis'],
  k10: ['khemah10x10bil', 'khemah10x10'],
  k20: ['khemah20x20bil', 'khemah20x20'],
  hiburan: ['hiburanbil', 'hiburan'],
  kadarKhas: ['kadarkhasrm', 'kadarkhas'],
  koordinat: ['koordinatlatlong', 'koordinat'],
  catatan: ['catatan', 'nota', 'ulasan'],
};
const MEDAN = Object.keys(SINONIM);
const WAJIB = new Set(['nama', 'mula']);

let imp = null;

// ---------- Tukar nilai ----------

const tajukTeks = (v) => (v instanceof Date ? fmtMed(v) : str(v));

function tarikh(v) {
  if (v instanceof Date) return v;
  if (typeof v === 'number') return v > 20000 && v < 80000 ? fromSerial(v) : null;
  const s = str(v);
  if (!s) return null;
  return toDate(s) || (findDates(s)[0] || {}).date || null;
}

function padanJenis(v) {
  const s = str(v).toUpperCase();
  if (!s) return '';
  const j = state.tetapan.jenis;
  const t = j.find((x) => x.jenis === s) || j.find((x) => x.kod && x.kod === s)
    || j.find((x) => norm(x.jenis) === norm(s)) || j.find((x) => norm(s).includes(norm(x.jenis)) || norm(x.jenis).includes(norm(s)));
  return t ? t.jenis : '';
}

function padanKawasan(v) {
  const s = str(v).toUpperCase().replace(/\s+/g, ' ');
  if (!s) return '';
  return state.tetapan.kawasan.find((k) => norm(k) === norm(s)) || s;
}

function telefon(v) {
  if (typeof v === 'number') { const s = String(Math.round(v)); return /^[1-9]\d{7,9}$/.test(s) ? `0${s}` : s; }
  return str(v);
}

function tempoh(v, jenis, lalai) {
  if (isRekod(jenis)) return SEKALI;
  const s = str(v).toUpperCase();
  if (s.includes('MUSIM')) return 'BERMUSIM';
  if (s.includes('SEKALI')) return SEKALI;
  if (s.includes('TAHUN')) return 'TAHUNAN';
  return lalai;
}

// ---------- Kesan tajuk dan lajur ----------

function skorTajuk(row) {
  const all = new Set(Object.values(SINONIM).flat());
  return (row || []).filter((c) => typeof c === 'string' && all.has(norm(c))).length;
}

function kesanTajuk(rows) {
  let best = 0;
  let skor = -1;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const s = skorTajuk(rows[i]);
    if (s > skor) { skor = s; best = i; }
  }
  return best;
}

function kesanPeta(tajuk) {
  const h = (tajuk || []).map((c) => norm(tajukTeks(c)));
  const peta = {};
  const dipakai = new Set();
  for (const k of MEDAN) {
    const i = h.findIndex((x, j) => !dipakai.has(j) && x && SINONIM[k].includes(x));
    if (i >= 0) { peta[k] = i; dipakai.add(i); }
  }
  // Tajuk yang bermula dengan nama medan, contohnya "Nama Pemohon (seperti dalam IC)".
  for (const k of MEDAN) {
    if (peta[k] != null) continue;
    const i = h.findIndex((x, j) => !dipakai.has(j) && x && SINONIM[k].some((s) => s.length >= 5 && x.startsWith(s)));
    if (i >= 0) { peta[k] = i; dipakai.add(i); }
  }
  return peta;
}

function mulaFail(nama, helaian) {
  const h = helaian.findIndex((x) => x.rows.some((r) => r && r.length)) ;
  imp = { fail: nama, helaian, h: Math.max(0, h), tajuk: 0, peta: {}, jenisLalai: '', tempohLalai: 'TAHUNAN', buang: new Set(), tambah: new Set(), siap: null };
  pilihHelaian(imp.h);
}

function pilihHelaian(i) {
  imp.h = i;
  const rows = imp.helaian[i].rows;
  imp.tajuk = kesanTajuk(rows);
  imp.peta = kesanPeta(rows[imp.tajuk]);
  imp.buang = new Set();
  imp.tambah = new Set();
}

// ---------- Baris ke rekod ----------

function barisData() {
  const rows = imp.helaian[imp.h].rows;
  const out = [];
  const dilihat = new Map();
  for (let i = imp.tajuk + 1; i < rows.length && out.length < HAD; i++) {
    const row = rows[i] || [];
    if (!row.some((c) => str(c instanceof Date ? 'x' : c))) continue;
    const get = (k) => (imp.peta[k] != null ? row[imp.peta[k]] : '');
    const jenis = padanJenis(get('jenis')) || imp.jenisLalai;
    const t = tempoh(get('tempoh'), jenis, imp.tempohLalai);
    const d = {
      jenis, tempoh: t,
      nama: str(get('nama')).toUpperCase().replace(/\s+/g, ' '),
      pengurus: str(get('pengurus')).toUpperCase(),
      alamat: str(get('alamat')),
      telefon: telefon(get('telefon')),
      kawasan: padanKawasan(get('kawasan')),
      kedudukan: str(get('kedudukan')).toUpperCase(),
      noPermit: str(get('noPermit')).toUpperCase(),
      kuantiti: numOrNull(get('kuantiti')) ?? 1,
      k10: numOrNull(get('k10')), k20: numOrNull(get('k20')), hiburan: numOrNull(get('hiburan')),
      kadarKhas: numOrNull(get('kadarKhas')),
      mula: tarikh(get('mula')),
      tamat: t === SEKALI ? null : tarikh(get('tamat')),
      dibayar: numOrNull(get('dibayar')),
      tarikhBayar: tarikh(get('tarikhBayar')),
      resit: str(get('resit')).toUpperCase(),
      koordinat: str(get('koordinat')),
      catatan: str(get('catatan')),
    };
    if (!d.tamat && d.mula && t === 'TAHUNAN') d.tamat = addDays(addMonths(d.mula, 12), -1);
    const ralat = [];
    if (!d.nama) ralat.push('tiada nama');
    if (!d.jenis) ralat.push('jenis permit tidak dikenali');
    if (!d.mula) ralat.push('tiada tarikh mula');
    if (d.mula && d.tamat && d.tamat < d.mula) ralat.push('tarikh tamat sebelum mula');
    const kunci = `${d.jenis}|${kunciNama(d.nama)}|${isoDate(d.mula)}|${isoDate(d.tamat)}`;
    let ada = '';
    if (!ralat.length) {
      if (dilihat.has(kunci)) ada = `sama dengan baris ${dilihat.get(kunci)} dalam fail`;
      else {
        const c = calonBerganda({ ...d, id: '' });
        if (c.length) ada = `mungkin sudah ada: ${c[0].id} ${c[0].nama}`;
      }
      dilihat.set(kunci, i + 1);
    }
    const kawasanBaru = d.kawasan && !state.tetapan.kawasan.includes(d.kawasan);
    out.push({ baris: i + 1, d, ralat, ada, kawasanBaru });
  }
  return out;
}

const dipilih = (x) => !x.ralat.length && (x.ada ? imp.tambah.has(x.baris) : !imp.buang.has(x.baris));

// ---------- Paparan ----------

function langkah1() {
  return `<section class="card">
    <h2 class="h2">1. Pilih fail</h2>
    <p class="sub2" style="margin:0">Fail Excel (.xlsx) atau CSV. Baris tajuk dikesan sendiri. Fail dibaca dalam peranti ini sahaja dan tidak dimuat naik.</p>
    <div class="row-btns">
      <label class="btn primary" for="im-f">${I.doc}${imp ? 'Tukar fail' : 'Pilih fail'}</label>
      <input id="im-f" type="file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="sr">
      <button type="button" class="btn ghost" id="im-templat">${I.download}Templat CSV</button>
    </div>
    ${imp ? `<p class="sub" style="margin:0"><b>${esc(imp.fail)}</b> · ${imp.helaian.length} helaian</p>` : ''}
  </section>`;
}

function langkah2() {
  const rows = imp.helaian[imp.h].rows;
  const tajuk = rows[imp.tajuk] || [];
  const contoh = rows[imp.tajuk + 1] || [];
  const lajur = Math.max(...rows.slice(imp.tajuk, imp.tajuk + 30).map((r) => (r || []).length), 0);
  const optLajur = (k) => `<option value="">Tiada</option>${Array.from({ length: lajur }, (_, i) => {
    const t = tajukTeks(tajuk[i]) || `Lajur ${i + 1}`;
    const c = tajukTeks(contoh[i]);
    return `<option value="${i}"${imp.peta[k] === i ? ' selected' : ''}>${esc(t)}${c ? ` (cth: ${esc(c.slice(0, 24))})` : ''}</option>`;
  }).join('')}`;
  const jenisAda = imp.peta.jenis != null;
  return `<section class="card">
    <h2 class="h2">2. Padankan lajur</h2>
    <div class="im-grid">
      ${imp.helaian.length > 1 ? `<div class="fld"><label class="lbl" for="im-h">Helaian</label><select id="im-h" class="inp sel">${imp.helaian.map((x, i) => `<option value="${i}"${i === imp.h ? ' selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></div>` : ''}
      <div class="fld"><label class="lbl" for="im-t">Baris tajuk</label><select id="im-t" class="inp sel">${rows.slice(0, 20).map((r, i) => `<option value="${i}"${i === imp.tajuk ? ' selected' : ''}>Baris ${i + 1}: ${esc((r || []).map(tajukTeks).filter(Boolean).slice(0, 3).join(', ').slice(0, 50))}</option>`).join('')}</select></div>
      <div class="fld"><label class="lbl" for="im-jl">Jenis permit${jenisAda ? ' (jika sel kosong)' : ''}</label><select id="im-jl" class="inp sel"><option value="">${jenisAda ? 'Ikut lajur sahaja' : 'Pilih jenis permit'}</option>${state.tetapan.jenis.map((j) => `<option value="${esc(j.jenis)}"${imp.jenisLalai === j.jenis ? ' selected' : ''}>${esc(scase(j.jenis))}</option>`).join('')}</select></div>
      <div class="fld"><label class="lbl" for="im-tl">Jenis tempoh (jika tiada)</label><select id="im-tl" class="inp sel">${['TAHUNAN', 'BERMUSIM', SEKALI].map((t) => `<option value="${t}"${imp.tempohLalai === t ? ' selected' : ''}>${tempohLabel(t)}</option>`).join('')}</select></div>
    </div>
    <div class="im-grid im-peta">
      ${MEDAN.map((k) => `<div class="fld"><label class="lbl" for="im-p-${k}">${esc(LABEL[k] || k)}${WAJIB.has(k) ? ' *' : ''}</label><select id="im-p-${k}" class="inp sel" data-peta="${k}">${optLajur(k)}</select></div>`).join('')}
    </div>
  </section>`;
}

function langkah3() {
  const list = barisData();
  const n = list.filter(dipilih).length;
  const ralat = list.filter((x) => x.ralat.length).length;
  const ada = list.filter((x) => x.ada).length;
  const jumlah = list.filter(dipilih).reduce((s, x) => s + (x.d.dibayar || 0), 0);
  const penuh = imp.helaian[imp.h].rows.length - imp.tajuk - 1 > HAD;
  return `<section class="card flush">
    <div class="pad"><h2 class="h2">3. Semak sebelum import</h2>
    <p class="sub2" style="margin:0">${list.length} baris dibaca: ${n} akan diimport${ada ? `, ${ada} mungkin sudah ada (tidak ditanda)` : ''}${ralat ? `, ${ralat} ada ralat dan dilangkau` : ''}.${penuh ? ` Hanya ${HAD} baris pertama dibaca; pecahkan fail yang lebih besar.` : ''}</p></div>
    <div class="tscroll"><table class="tbl im-tbl">
      <thead><tr><th class="ck"><span class="sr">Pilih</span></th><th>Baris</th><th>Nama</th><th>Jenis</th><th>Kawasan</th><th>Tempoh</th><th class="num">Bayaran</th><th>Semakan</th></tr></thead>
      <tbody>${list.map((x) => {
    const d = x.d;
    const tempohT = d.mula ? `${fmtMed(d.mula)}${d.tamat ? ` hingga ${fmtMed(d.tamat)}` : ''}` : '-';
    const semak = x.ralat.length ? `<span class="pill bad">${esc(x.ralat.join(', '))}</span>`
      : x.ada ? `<span class="pill warn">${esc(x.ada)}</span>` : `<span class="pill ok">Baru</span>${x.kawasanBaru ? ' <span class="pill mute">kawasan baru</span>' : ''}`;
    return `<tr class="${x.ralat.length ? 'im-x' : ''}">
          <td class="ck"><input type="checkbox" class="cb" data-baris="${x.baris}" aria-label="Import baris ${x.baris}"${dipilih(x) ? ' checked' : ''}${x.ralat.length ? ' disabled' : ''}></td>
          <td class="muted">${x.baris}</td><td>${esc(d.nama || '-')}</td><td>${esc(scase(d.jenis) || '-')}</td><td>${esc(tcase(d.kawasan) || '-')}</td>
          <td>${esc(tempohT)}</td><td class="num">${d.dibayar != null ? esc(fmtRM(d.dibayar)) : '-'}</td><td>${semak}</td></tr>`;
  }).join('')}</tbody>
    </table></div>
    <div class="pad"><button type="button" class="btn primary big" id="im-go"${n ? '' : ' disabled'}>${I.check}Import ${n} rekod${jumlah ? ` (${fmtRM(jumlah)})` : ''}</button></div>
  </section>`;
}

function siap() {
  const s = imp.siap;
  return `<section class="card">
    <h2 class="h2">${s.ids.length} rekod diimport</h2>
    <p class="sub2" style="margin:0">Dari ${esc(s.fail)}. ID ${esc(s.ids[0])}${s.ids.length > 1 ? ` hingga ${esc(s.ids[s.ids.length - 1])}` : ''}. Setiap rekod dicatat dalam Log aktiviti sebagai Import.</p>
    <div class="row-btns">
      <a class="btn primary" href="#/jadual">Buka Jadual DAFTAR</a>
      <a class="btn ghost" href="#/log">Log aktiviti</a>
      <button type="button" class="btn ghost" id="im-lagi">Import fail lain</button>
    </div>
  </section>`;
}

function templat() {
  const k = ['jenis', 'tempoh', 'nama', 'pengurus', 'telefon', 'alamat', 'kawasan', 'kedudukan', 'noPermit', 'kuantiti', 'mula', 'tamat', 'dibayar', 'tarikhBayar', 'resit', 'catatan'];
  const csv = `${k.map((x) => LABEL[x]).join(',')}\r\n${['PARKING', 'Tahunan', 'CONTOH SDN BHD', '', '0123456789', '', 'SERIAN PIAZZA', 'Depan kedai', '', '1', '01/01/2027', '31/12/2027', '1800', '01/01/2027', '', ''].join(',')}\r\n`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv' }));
  a.download = 'templat-import-permit.csv';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export default {
  nav: 'import',
  render() {
    return `<div class="page wide">
      ${header('Import Excel', { back: '#/tambah', sub: 'Tambah banyak permit sekaligus dari fail Excel atau CSV' })}
      ${imp && imp.siap ? siap() : `${langkah1()}${imp ? langkah2() + langkah3() : ''}`}
    </div>`;
  },
  bind(el, ctx) {
    const f = el.querySelector('#im-f');
    if (f) {
      f.addEventListener('change', async () => {
        const file = f.files && f.files[0];
        if (!file) return;
        try {
          const helaian = await bacaFail(file);
          if (!helaian.some((x) => x.rows.length > 1)) { toast('Fail ini kosong atau hanya ada satu baris.', 'err'); return; }
          mulaFail(file.name, helaian);
          ctx.rerender();
        } catch (err) {
          toast(err.message || 'Fail tidak dapat dibaca.', 'err');
        }
      });
    }
    el.addEventListener('change', (e) => {
      const t = e.target;
      if (!imp) return;
      if (t.id === 'im-h') pilihHelaian(Number(t.value));
      else if (t.id === 'im-t') { imp.tajuk = Number(t.value); imp.peta = kesanPeta(imp.helaian[imp.h].rows[imp.tajuk]); }
      else if (t.id === 'im-jl') imp.jenisLalai = t.value;
      else if (t.id === 'im-tl') imp.tempohLalai = t.value;
      else if (t.dataset.peta) { if (t.value === '') delete imp.peta[t.dataset.peta]; else imp.peta[t.dataset.peta] = Number(t.value); }
      else if (t.dataset.baris) {
        const b = Number(t.dataset.baris);
        const ada = t.closest('tr').querySelector('.pill.warn');
        if (ada) { if (t.checked) imp.tambah.add(b); else imp.tambah.delete(b); } else if (t.checked) imp.buang.delete(b); else imp.buang.add(b);
      } else return;
      const y = window.scrollY;
      ctx.rerender();
      window.scrollTo(0, y);
    });
    el.addEventListener('click', async (e) => {
      if (e.target.closest('#im-templat')) { templat(); return; }
      if (e.target.closest('#im-lagi')) { imp = null; ctx.rerender(); return; }
      const go = e.target.closest('#im-go');
      if (!go || !imp) return;
      const list = barisData().filter(dipilih).map((x) => x.d);
      if (!list.length) return;
      busy(go, true, `Mengimport ${list.length} rekod…`);
      try {
        const ids = await ctx.withAuth(() => addMany(list, { tindakan: 'IMPORT', sumber: `import ${imp.fail}` }));
        imp.siap = { ids, fail: imp.fail };
        ctx.rerender();
        toast(`${ids.length} rekod diimport.`, 'ok');
      } catch (err) {
        busy(go, false);
        ctx.fail(err);
      }
    });
  },
};
