// Utama. Phone: carian, tiga nombor status, Perlu tindakan ikut jenis dan kutipan tahun ini.
// PC: papan pemuka dengan empat nombor, carta kutipan bulanan, kutipan ikut unit, Perlu tindakan ikut jenis,
// permit yang tamat bulan depan dan bayaran terkini.
import { I } from '../icons.js';
import { esc, fmtRM, fmtLong, fmtMed, fmtShort, fmtK, today, timeAgo, dayName, tcase, scase, diffDays, BULAN, BULAN_PENDEK, addMonths, ymd } from '../util.js';
import { state, perhatian, groupByJenis, canEdit, isRekod } from '../store.js';
import { initials, recordRow, groupHead, isWide, badge, temaBtn } from '../ui.js';
import { senaraiIsu } from '../semak.js';
import { petaKecil } from '../petakecil.js';
import { capaian, barCapaian, teksCapaian } from '../sasaran.js';
import { unitOf, unitPendek, unitPenuh, unitKunci, senaraiUnit, cariUnit, warnaUnit, rekodUnit, kiraUnit, hasilUnit, jenisUnit, tabUnit } from '../unit.js';

const permit = (r) => `#/jadual?id=${encodeURIComponent(r.id)}`;
const boleBaharui = (r) => canEdit() && r.tempoh !== 'SEKALI BAYAR' && r.status !== 'REKOD';

function offline() {
  return state.offline ? `<div class="offline">Luar talian. Data dikemas kini ${esc(timeAgo(state.loadedAt))}.</div>` : '';
}

// ---------- Phone: pusat kawalan ----------

const hariIni = () => `${dayName(today())}, ${today().getUTCDate()} ${BULAN[today().getUTCMonth()]}`;
const href = (q) => (k) => `#/utama?${new URLSearchParams({ ...(k ? { unit: k } : {}), ...q })}`.replace(/\?$/, '');

function barisTindakan(r, lalu) {
  const h = lalu ? Math.max(0, diffDays(r.tamat, today())) : r.baki ?? 0;
  const lokasi = r.kawasan ? tcase(r.kawasan) : r.kedudukan ? tcase(r.kedudukan) : '';
  return `<a class="tk-i" href="#/permit/${encodeURIComponent(r.id)}">
      <span class="tk-h ${lalu ? 'bad' : 'warn'}"><b>${h}</b><small>${lalu ? 'hari lalu' : 'hari lagi'}</small></span>
      <span class="tk-m"><span class="tk-n">${esc(r.nama)}</span><span class="tk-s">${esc([r.id, scase(r.jenis), lokasi].filter(Boolean).join(' · '))}</span></span>
      ${I.chevron}
    </a>`;
}

function phone(ctx) {
  const y = today().getUTCFullYear();
  const u = cariUnit(ctx.q.get('unit'));
  const kunci = u ? unitKunci(u) : '';
  const c = kiraUnit(u);
  const aktif = c.SAH + c['AKAN TAMAT'] + c.TAMAT;
  const h = hasilUnit(y, u);
  const rows = rekodUnit(u);
  const tamat = rows.filter((r) => r.status === 'TAMAT').sort((a, b) => (b.tamat || 0) - (a.tamat || 0));
  const akan = rows.filter((r) => r.status === 'AKAN TAMAT').sort((a, b) => (a.baki ?? 0) - (b.baki ?? 0));
  const td = tamat.length + akan.length;
  const mx = Math.max(1, ...h.months);
  const bln = today().getUTCMonth();
  const spark = h.months.map((v, i) => `<i class="${i === bln ? 'now' : ''}" style="height:${Math.max(2, Math.round((v / mx) * 30))}px"></i>`).join('');
  const peta = petaKecil(rows.filter((r) => ['SAH', 'AKAN TAMAT', 'TAMAT'].includes(r.status)));
  const tab0 = tamat.length ? 'tamat' : 'akan';
  const ss = capaian(y, u);
  const PER = 5;
  const uq = kunci ? `&unit=${kunci}` : '';
  const senarai = (list, lalu) => list.slice(0, PER).map((r) => barisTindakan(r, lalu)).join('')
    + (list.length > PER ? `<a class="btn ghost wide" href="#/cari?status=${lalu ? 'TAMAT' : 'AKAN%20TAMAT'}${uq}">Lihat semua ${list.length} ${lalu ? 'tamat' : 'akan tamat'}</a>` : '');

  let tengah;
  if (!u) {
    const tot = h.total || 1;
    tengah = `<section class="pk-sec" aria-labelledby="iu-h">
        <div class="pk-h"><h2 class="h2" id="iu-h">Ikut unit</h2><span class="sub">Tekan untuk buka papan unit</span></div>
        ${senaraiUnit().map((x) => {
    const cx = kiraUnit(x);
    const t = cx['AKAN TAMAT'] + cx.TAMAT;
    const v = h.byUnit.get(x) || 0;
    const p = Math.round((v / tot) * 100);
    const cs = capaian(y, x);
    return `<a class="pn iu" href="${href({})(unitKunci(x))}">
            <span class="iu-r"><span class="b">${esc(unitPendek(x))}</span><span class="mono">${esc(fmtRM(v, 0))}</span></span>
            <span class="iu-r sub"><span>${cx.SAH + t} aktif · <span class="${t ? 'amber' : 'ok-t'}">${t ? `${t} perlu tindakan` : 'semua sah'}</span></span><span>${ss ? (cs ? `${cs.peratus}% sasaran` : 'tiada sasaran') : `${p}% kutipan`}</span></span>
            <span class="iu-bar"><i style="width:${ss ? Math.min(100, cs ? cs.peratus : 0) : p}%;background:${warnaUnit(x)}"></i></span>
          </a>`;
  }).join('')}
      </section>`;
  } else {
    const uj = h.unitJenis.get(u) || new Map();
    tengah = `<section class="pn pk-papan" aria-labelledby="pu-h">
        <div><span class="lbl-k" id="pu-h">Papan unit</span><div class="sub2">${esc(unitPenuh(u))}</div></div>
        ${jenisUnit(u).map((j) => {
    const js = rows.filter((r) => r.jenis === j);
    const s = js.filter((r) => r.status === 'SAH').length;
    const a = js.filter((r) => r.status === 'AKAN TAMAT').length;
    const t = js.filter((r) => r.status === 'TAMAT').length;
    const rk = isRekod(j);
    const ket = rk ? `${js.length} rekod, untuk rekod sahaja` : s + a + t ? [s && `${s} sah`, a && `${a} akan tamat`, t && `${t} tamat`].filter(Boolean).join(' · ') : 'Tiada permit aktif sekarang';
    return `<a class="pj-i" href="#/cari?jenis=${encodeURIComponent(j)}">
            <span class="iu-r"><span class="b">${esc(scase(j))}</span><span class="mono">${esc(fmtRM(uj.get(j) || 0, 0))}</span></span>
            ${!rk && s + a + t ? `<span class="stk"><i class="ok" style="flex:${s} 1 0"></i><i class="warn" style="flex:${a} 1 0"></i><i class="bad" style="flex:${t} 1 0"></i></span>` : ''}
            <span class="sub">${esc(ket)}</span>
          </a>`;
  }).join('')}
        <a class="btn primary wide" href="#/laporan?unit=${kunci}">${I.doc}Laporan unit ini</a>
      </section>`;
  }

  return `<div class="page pk">
      ${offline()}
      <div class="top">
        <div class="top-t">
          <span class="lbl-k pk-lb">Pusat kawalan <span class="pk-live${state.offline ? ' jeda' : ''}"><i></i>${state.offline ? 'Luar talian' : 'Langsung'}</span></span>
          <h1 class="h1">${esc(hariIni())}</h1>
        </div>
        <div class="top-r">
          ${temaBtn()}
          <a class="icon-btn" href="#/menu" aria-label="Buka menu unit">${I.menu}</a>
        </div>
      </div>

      <a class="search" href="#/cari">${I.search}<span>Cari nama, no. permit atau lokasi</span></a>

      ${tabUnit(u, href({}))}

      <section class="pn pk-stat" aria-label="Status permit">
        <div class="pk-st-h"><span class="lbl-k">Permit aktif · ${esc(u ? unitPendek(u) : 'Semua unit')}</span>${aktif ? `<span class="mono ok-t">${Math.round((c.SAH / aktif) * 100)}% sah</span>` : ''}</div>
        <div class="pk-big"><span class="pk-n">${aktif}</span><span class="sub2">permit dalam pantauan</span></div>
        ${aktif ? `<div class="stk besar"><i class="ok" style="flex:${c.SAH} 1 0"></i><i class="warn" style="flex:${c['AKAN TAMAT']} 1 0"></i><i class="bad" style="flex:${c.TAMAT} 1 0"></i></div>` : ''}
        <div class="pk-3">
          <a href="#/cari?status=SAH${uq}"><b class="ok-t">${c.SAH}</b><span class="lbl-k">Sah</span></a>
          <a href="#/cari?status=AKAN%20TAMAT${uq}"><b class="amber">${c['AKAN TAMAT']}</b><span class="lbl-k">≤ 30 hari</span></a>
          <a href="#/cari?status=TAMAT${uq}"><b class="bad-t">${c.TAMAT}</b><span class="lbl-k">Tamat</span></a>
        </div>
      </section>

      <div class="pk-2">
        <a class="pn pk-t" href="#/hasil${kunci ? `?unit=${kunci}` : ''}">
          <span class="lbl-k">Kutipan ${y}</span>
          <span class="pk-tn">${esc(fmtRM(h.total, 0))}</span>
          <span class="sub">${h.count} bayaran</span>
          ${ss ? `${barCapaian(ss)}<span class="sub${ss.capai ? ' ok-t' : ''}">${esc(teksCapaian(ss))}</span>` : ''}
          <span class="pk-spark" aria-hidden="true">${spark}</span>
        </a>
        <a class="pn pk-t" href="#tindakan" data-ke="tindakan">
          <span class="lbl-k">Perlu tindakan</span>
          <span class="pk-tn ${td ? 'amber' : 'ok-t'}">${td}</span>
          <span class="sub">${td ? `${tamat.length} tamat · ${akan.length} akan tamat` : 'Semua permit sah'}</span>
          <span class="pk-lihat">Lihat senarai</span>
        </a>
      </div>

      ${tengah}

      <section class="pn pk-peta" aria-labelledby="pkm-h">
        <div class="pk-ph"><div><h2 class="h2" id="pkm-h">Peta premis</h2><span class="sub">${peta.ada ? `${peta.ada} premis berkoordinat${peta.luar ? ` · ${peta.luar} lagi di luar pekan` : ''}` : 'Tiada premis berkoordinat'}</span></div><a class="mini" href="#/peta">Buka peta</a></div>
        <div class="pkm-box">${peta.html}</div>
        <div class="pk-leg"><span><i class="ok"></i>Sah</span><span><i class="warn"></i>Akan tamat</span><span><i class="bad"></i>Tamat</span></div>
      </section>

      <section class="pk-sec" id="tindakan" aria-labelledby="tk-h">
        <h2 class="h2" id="tk-h">Perlu tindakan</h2>
        ${td ? `<div class="seg" role="tablist">
          <button type="button" role="tab" aria-checked="${tab0 === 'tamat'}" data-tk="tamat">Tamat <span class="mono">${tamat.length}</span></button>
          <button type="button" role="tab" aria-checked="${tab0 === 'akan'}" data-tk="akan">Akan tamat <span class="mono">${akan.length}</span></button>
        </div>
        <div class="tk-l" data-tkl="tamat"${tab0 === 'tamat' ? '' : ' hidden'}>${senarai(tamat, true) || '<p class="sub">Tiada permit tamat.</p>'}</div>
        <div class="tk-l" data-tkl="akan"${tab0 === 'akan' ? '' : ' hidden'}>${senarai(akan, false) || '<p class="sub">Tiada permit akan tamat dalam 30 hari.</p>'}</div>`
    : '<div class="pn pk-ok"><i></i>Tiada permit tamat atau akan tamat dalam paparan ini.</div>'}
      </section>
      ${betulPhone()}
    </div>`;
}

// Bilangan perkara dalam Perlu dibetulkan (admin dan focal person sahaja).
function betulPhone() {
  if (!canEdit()) return '';
  const n = senaraiIsu().aktif.length;
  if (!n) return '';
  return `<a class="kutipan" href="#/betul">
      <span><span class="sub">Semakan data</span><br><span class="b">${n} perkara perlu dibetulkan</span></span>
      <span class="small">Lihat</span>
    </a>`;
}

const ISU_LABEL = { BAYARAN: 'Bayaran pelik', SEPARUH: 'Bayaran diisi separuh', BERGANDA: 'Mungkin berganda', TARIKH: 'Tarikh salah', TEMPOH: 'Semak jenis tempoh' };
function betulCard() {
  if (!canEdit()) return '';
  const { aktif } = senaraiIsu();
  if (!aktif.length) return '';
  return `<section class="card dcard">
      <div><h2 class="h2">Perlu dibetulkan</h2><span class="sub">${aktif.length} perkara · <a href="#/betul">Lihat semua</a></span></div>
      ${aktif.slice(0, 3).map((i) => `<a class="mini-i" href="#/betul"><span class="mini-m"><span class="mini-s up">${esc(ISU_LABEL[i.jenis])} · ${esc(i.ids.join(', '))}</span><span class="mini-n">${esc(i.r.nama)}</span></span></a>`).join('')}
    </section>`;
}

// ---------- PC ----------

// "4 parking, 3 kaki lima": pecahan ikut jenis untuk kad nombor.
function pecahan(rows) {
  const g = groupByJenis(rows);
  const s = g.slice(0, 3).map((x) => `${x.rows.length} ${x.jenis.toLowerCase()}`).join(', ');
  return g.length > 3 ? `${s}, dan lain-lain` : s;
}

function kpi(cls, label, value, sub, href, lagi = '') {
  return `<a class="kpi" href="${href}"><span class="kpi-l ${cls}">${esc(label)}</span><span class="kpi-n">${esc(value)}</span><span class="kpi-s">${esc(sub)}</span>${lagi}</a>`;
}

function carta(y, ini, lalu) {
  const t = today();
  const max = Math.max(1, ...ini.months, ...lalu.months);
  const step = Math.ceil(max / 3 / 1000) * 1000 || 1;
  const top = step * 3;
  const pct = (v) => `${Math.max(v ? 1.5 : 0, (v / top) * 100).toFixed(2)}%`;
  const bulanIni = t.getUTCFullYear() === y ? t.getUTCMonth() : 12;
  let best = 0;
  ini.months.forEach((v, i) => { if (v > ini.months[best]) best = i; });
  const lebih = ini.months.filter((v, i) => i <= bulanIni && v > lalu.months[i]).length;
  const label = `Carta bar kutipan setiap bulan, ${y} banding ${y - 1}. ${y} lebih tinggi pada ${lebih} daripada ${Math.min(12, bulanIni + 1)} bulan.${ini.total ? ` Tertinggi ${BULAN[best]} ${y}, ${fmtRM(ini.months[best])}.` : ''}`;
  const cols = ini.months.map((v, i) => `<div class="cc">
      <span class="cb prev" style="height:${pct(lalu.months[i])}" title="${esc(`${BULAN[i]} ${y - 1}: ${fmtRM(lalu.months[i])}`)}"></span>
      <span class="cb cur${i === best && v ? ' puncak' : ''}${i > bulanIni ? ' fut' : ''}" style="height:${pct(v)}" title="${esc(`${BULAN[i]} ${y}: ${fmtRM(v)}`)}">${i === best && v ? `<span class="cv">${esc(fmtK(v))}</span>` : ''}</span>
    </div>`).join('');
  const hariIni = t.getUTCDate();
  const nota = [
    ini.total ? `Tertinggi ${BULAN[best]} ${y}, ${fmtRM(ini.months[best])}.` : `Tiada kutipan direkod pada ${y}.`,
    bulanIni < 12 && hariIni <= 15 ? `${BULAN[bulanIni]} ${y} baru ${hariIni} hari, sebab itu masih rendah.` : '',
  ].filter(Boolean).join(' ');
  return `<section class="card dcard">
      <div class="card-h"><h2 class="h2">Kutipan bulanan</h2>
        <span class="lg"><span><span class="lg-sw cur" aria-hidden="true"></span>${y}</span><span><span class="lg-sw prev" aria-hidden="true"></span>${y - 1}</span></span>
      </div>
      <div class="chart">
        <div class="cy" aria-hidden="true">${[3, 2, 1, 0].map((n) => `<span>${esc(fmtK(step * n))}</span>`).join('')}</div>
        <div class="cw">
          <div class="cbars" role="img" aria-label="${esc(label)}">${cols}</div>
          <div class="cx" aria-hidden="true">${BULAN_PENDEK.map((m) => `<span>${m}</span>`).join('')}</div>
        </div>
      </div>
      <p class="sub" style="margin:0">${esc(nota)}</p>
    </section>`;
}

function ikutUnit(y, ini, lalu) {
  const units = senaraiUnit().map((u) => [u, ini.byUnit.get(u) || 0]);
  const ada = !!capaian(y);
  const rows = units.map(([u, v]) => {
    const p = ini.total ? Math.round((v / ini.total) * 100) : 0;
    const l = lalu.byUnit.get(u) || 0;
    const cs = capaian(y, u);
    return `<div class="du">
        <div class="urow"><a href="#/utama?unit=${unitKunci(u)}">${esc(unitPendek(u))}</a><b class="mono">${esc(fmtRM(v))}</b></div>
        <div class="ubar"><div style="width:${ada ? Math.min(100, cs ? cs.peratus : 0) : p}%;background:${warnaUnit(u)}"></div></div>
        <span class="sub">${ada ? (cs ? `<span class="${cs.capai ? 'ok-t' : ''}">${esc(teksCapaian(cs))}</span>` : 'Tiada sasaran') : `${p}%`} · ${y - 1}: ${l ? esc(fmtRM(l)) : 'tiada rekod'}</span>
      </div>`;
  }).join('');
  return `<section class="card dcard">
      <div class="card-h"><h2 class="h2">Ikut unit, ${y}</h2><a class="small" href="#/hasil">Hasil penuh</a></div>
      ${rows || '<span class="sub">Tiada unit dalam TETAPAN.</span>'}
    </section>`;
}

// PC, satu unit dipilih: kutipan dan status setiap jenis permit dalam unit itu.
function jenisCard(u, y, ini) {
  const rows = rekodUnit(u);
  const tot = ini.total || 1;
  const isi = jenisUnit(u).map((j) => {
    const js = rows.filter((r) => r.jenis === j);
    const v = ini.byJenis.get(j) || 0;
    const st = isRekod(j) ? `${js.length} rekod` : ['SAH', 'AKAN TAMAT', 'TAMAT'].map((k) => [k, js.filter((r) => r.status === k).length]).filter(([, n]) => n).map(([k, n]) => `${n} ${k === 'SAH' ? 'sah' : k === 'TAMAT' ? 'tamat' : 'akan tamat'}`).join(' · ') || 'tiada permit aktif';
    return `<div class="du">
        <div class="urow"><a href="#/jadual?jenis=${encodeURIComponent(j)}">${esc(scase(j))}</a><b class="mono">${esc(fmtRM(v))}</b></div>
        <div class="ubar"><div style="width:${Math.round((v / tot) * 100)}%"></div></div>
        <span class="sub">${esc(st)}</span>
      </div>`;
  }).join('');
  return `<section class="card dcard">
      <div class="card-h"><div><h2 class="h2">Ikut jenis permit, ${y}</h2><span class="sub">${esc(unitPenuh(u))}</span></div><a class="small" href="#/laporan?unit=${unitKunci(u)}">Laporan unit</a></div>
      ${isi || '<span class="sub">Tiada jenis permit untuk unit ini.</span>'}
    </section>`;
}

function lokasiQty(r) {
  const lokasi = r.kawasan ? tcase(r.kawasan) : r.kedudukan ? tcase(r.kedudukan) : '';
  const qty = r.kuantiti && r.unitKuantiti ? `${r.kuantiti} ${r.unitKuantiti === 'lot' ? 'petak' : r.unitKuantiti}` : '';
  return [lokasi, qty].filter(Boolean).join(' · ');
}

function statusSpan(r) {
  if (r.status === 'AKAN TAMAT' && r.baki != null) return `<span class="badge warn">${r.baki} hari</span>`;
  return badge(r.status);
}

// uq: penapis unit untuk pautan ke Jadual (kosong bila semua unit).
function perluTable(list, uq = '') {
  const PER = 4;
  const edit = canEdit();
  const n = edit ? 5 : 4;
  const groups = groupByJenis(list);
  const body = groups.map((g) => {
    const t = g.rows.filter((r) => r.status === 'TAMAT').length;
    const a = g.rows.length - t;
    const info = [t ? `${t} tamat` : '', a ? `${a} akan tamat` : ''].filter(Boolean).join(' · ');
    const lagi = g.rows.length - PER;
    return `<tbody>
        <tr class="gr"><th colspan="${n}" scope="colgroup">${groupHead(g.jenis, info)}</th></tr>
        ${g.rows.slice(0, PER).map((r) => `<tr>
          <td><a class="nm" href="${permit(r)}"><span>${esc(r.nama)}</span><small>${esc(r.id)}</small></a></td>
          <td>${esc(lokasiQty(r))}</td>
          <td class="nw">${esc(fmtMed(r.tamat))}</td>
          <td>${statusSpan(r)}</td>
          ${edit ? `<td class="num">${boleBaharui(r) ? `<a class="renew" href="#/baharui/${encodeURIComponent(r.id)}">Baharui</a>` : ''}</td>` : ''}
        </tr>`).join('')}
        ${lagi > 0 ? `<tr class="more"><td colspan="${n}"><a class="small" href="#/jadual?status=perhatian&jenis=${encodeURIComponent(g.jenis)}${uq}">Lihat ${lagi} lagi ${esc(g.jenis.toLowerCase())}</a></td></tr>` : ''}
      </tbody>`;
  }).join('');
  const t = list.filter((r) => r.status === 'TAMAT').length;
  return `<section class="card dcard flush">
      <div class="card-h pad"><div><h2 class="h2">Perlu tindakan</h2><span class="sub">${t} tamat, ${list.length - t} akan tamat dalam 30 hari</span></div>
        <a class="small" href="#/jadual?status=perhatian${uq}">Buka dalam Jadual</a></div>
      ${list.length ? `<div class="tscroll"><table class="tbl">
        <thead><tr><th scope="col">Nama</th><th scope="col">Lokasi</th><th scope="col">Tarikh tamat</th><th scope="col">Status</th>${edit ? '<th scope="col"><span class="sr">Tindakan</span></th>' : ''}</tr></thead>
        ${body}
      </table></div>` : '<p class="sub pad" style="margin:0">Tiada permit yang tamat atau akan tamat.</p>'}
    </section>`;
}

function bulanDepan(u) {
  const t = today();
  const mula = ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, 1);
  const akhir = addMonths(mula, 1);
  const rows = rekodUnit(u)
    .filter((r) => (r.status === 'SAH' || r.status === 'AKAN TAMAT') && r.tamat && r.tamat >= mula && r.tamat < akhir)
    .sort((a, b) => a.tamat - b.tamat);
  const groups = groupByJenis(rows);
  return `<section class="card dcard">
      <div><h2 class="h2">Tamat bulan depan</h2><span class="sub">${BULAN[mula.getUTCMonth()]} ${mula.getUTCFullYear()} · ${rows.length} permit</span></div>
      ${groups.map((g) => `<div class="mini-g">
        <h3 class="mini-h">${esc(g.jenis)} · ${g.rows.length}</h3>
        ${g.rows.map((r) => `<a class="mini-i" href="${permit(r)}"><span class="mini-m"><span class="mini-n">${esc(r.nama)}</span><span class="mini-s">${esc(r.id)}</span></span><span class="mini-d">${esc(fmtShort(r.tamat))}</span></a>`).join('')}
      </div>`).join('') || '<span class="sub">Tiada permit yang tamat bulan depan.</span>'}
    </section>`;
}

function bayaranTerkini(u) {
  const rows = rekodUnit(u).filter((r) => r.tarikhBayar && r.dibayar)
    .sort((a, b) => b.tarikhBayar - a.tarikhBayar || b.row - a.row).slice(0, 4);
  return `<section class="card dcard">
      <h2 class="h2">Bayaran terkini</h2>
      ${rows.map((r) => `<a class="mini-i" href="${permit(r)}"><span class="mini-m"><span class="mini-s up">${esc(r.jenis)} · ${esc(fmtShort(r.tarikhBayar).toUpperCase())}</span><span class="mini-n">${esc(r.nama)}</span></span><span class="mini-d mono">${esc(fmtRM(r.dibayar))}</span></a>`).join('') || '<span class="sub">Tiada bayaran direkod.</span>'}
    </section>`;
}

function pc(ctx) {
  const y = today().getUTCFullYear();
  const u = cariUnit(ctx.q.get('unit'));
  const ini = hasilUnit(y, u);
  const lalu = hasilUnit(y - 1, u);
  const c = kiraUnit(u);
  const list = perhatian().filter((r) => !u || unitOf(r) === u);
  const rows = rekodUnit(u);
  const akan = rows.filter((r) => r.status === 'AKAN TAMAT');
  const tamat = rows.filter((r) => r.status === 'TAMAT');
  const uq = u ? `&unit=${unitKunci(u)}` : '';
  const ss = capaian(y, u);
  return `<div class="page full dash">
      ${offline()}
      <div class="dtop">
        <div class="top-t">
          <span class="lbl-k pk-lb">Pusat kawalan <span class="pk-live${state.offline ? ' jeda' : ''}"><i></i>${state.offline ? 'Luar talian' : 'Langsung'}</span></span>
          <h1 class="h1">${esc(`${dayName(today())}, ${fmtLong(today())}`)}</h1>
        </div>
        <div class="dtop-r">
          <form class="dsearch" id="dsearch" role="search">
            <label class="sr" for="dq">Cari permit</label>
            ${I.search}
            <input id="dq" type="search" data-slash placeholder="Cari nama, no. permit atau lokasi" autocomplete="off">
            <kbd aria-hidden="true">/</kbd>
          </form>
          ${canEdit() ? `<a class="btn primary" href="#/tambah">${I.plusc}Tambah permit</a>` : ''}
        </div>
      </div>

      ${tabUnit(u, (k) => `#/utama${k ? `?unit=${k}` : ''}`)}

      <div class="kpis">
        ${kpi('ok', 'Sah', String(c.SAH), 'permit masih berjalan', `#/jadual?status=SAH${uq}`)}
        ${kpi('warn', 'Akan tamat', String(c['AKAN TAMAT']), akan.length ? pecahan(akan) : 'tiada dalam 30 hari', `#/jadual?status=AKAN%20TAMAT${uq}`)}
        ${kpi('bad', 'Tamat', String(c.TAMAT), tamat.length ? pecahan(tamat) : 'tiada', `#/jadual?status=TAMAT${uq}`)}
        ${kpi('', `Kutipan ${y}${u ? ` · ${unitPendek(u)}` : ''}`, fmtRM(ini.total), `${ini.count} bayaran · ${y - 1}: ${fmtRM(lalu.total)}`, `#/hasil${u ? `?unit=${unitKunci(u)}` : ''}`,
    ss ? `${barCapaian(ss)}<span class="kpi-s${ss.capai ? ' ok-t' : ''}">${esc(teksCapaian(ss))}</span>` : '')}
      </div>

      <div class="dgrid">
        ${carta(y, ini, lalu)}
        ${u ? jenisCard(u, y, ini) : ikutUnit(y, ini, lalu)}
      </div>

      <div class="dgrid">
        ${perluTable(list, uq)}
        <div class="dcol">
          ${betulCard()}
          ${bulanDepan(u)}
          ${bayaranTerkini(u)}
        </div>
      </div>
    </div>`;
}

export default {
  nav: 'utama',
  render(ctx) {
    return isWide() ? pc(ctx) : phone(ctx);
  },
  bind(el, ctx) {
    // Telefon: tukar senarai Tamat / Akan tamat tanpa melompat ke atas skrin.
    el.querySelectorAll('[data-tk]').forEach((b) => b.addEventListener('click', () => {
      el.querySelectorAll('[data-tk]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      el.querySelectorAll('[data-tkl]').forEach((l) => { l.hidden = l.dataset.tkl !== b.dataset.tk; });
    }));
    const ke = el.querySelector('[data-ke]');
    if (ke) ke.addEventListener('click', (e) => { e.preventDefault(); el.querySelector('#tindakan').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    const f = el.querySelector('#dsearch');
    if (!f) return;
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = el.querySelector('#dq').value.trim();
      ctx.go(`#/jadual?status=semua${q ? `&q=${encodeURIComponent(q)}` : ''}`);
    });
  },
};
