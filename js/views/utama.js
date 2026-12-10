// Utama. Phone: carian, tiga nombor status, Perlu tindakan ikut jenis dan kutipan tahun ini.
// PC: papan pemuka dengan empat nombor, carta kutipan bulanan, kutipan ikut unit, Perlu tindakan ikut jenis,
// permit yang tamat bulan depan dan bayaran terkini.
import { I } from '../icons.js';
import { esc, fmtRM, fmtLong, fmtMed, fmtShort, fmtK, today, timeAgo, dayName, tcase, BULAN, BULAN_PENDEK, addMonths, ymd } from '../util.js';
import { state, counts, perhatian, hasil, groupByJenis, canEdit } from '../store.js';
import { initials, recordRow, groupHead, isWide, badge, temaBtn } from '../ui.js';
import { senaraiIsu } from '../semak.js';

const unitName = (u) => tcase(String(u).replace(/^UNIT\s+/i, ''));
const permit = (r) => `#/jadual?id=${encodeURIComponent(r.id)}`;
const boleBaharui = (r) => canEdit() && r.tempoh !== 'SEKALI BAYAR' && r.status !== 'REKOD';

function offline() {
  return state.offline ? `<div class="offline">Luar talian. Data dikemas kini ${esc(timeAgo(state.loadedAt))}.</div>` : '';
}

// ---------- Phone ----------

function phone() {
  const u = state.user || {};
  const y = today().getUTCFullYear();
  const h = hasil(y);
  const c = counts();
  const list = perhatian();
  const groups = groupByJenis(list);
  const PER = 2;
  const perlu = groups.map((g) => {
    const lagi = g.rows.length - PER;
    const more = lagi > 0 ? `<a class="grp-more" href="#/cari?status=perhatian&jenis=${encodeURIComponent(g.jenis)}">${lagi} lagi</a>` : '';
    return groupHead(g.jenis, String(g.rows.length), more) + g.rows.slice(0, PER).map((r) => recordRow(r, { noJenis: true })).join('');
  }).join('');
  return `<div class="page">
      ${offline()}
      <div class="top">
        <div class="top-t">
          <span class="sub">${esc(`${dayName(today())}, ${fmtLong(today())}`)}</span>
          <h1 class="h1">Monitoring System SDC</h1>
        </div>
        <div class="top-r">
          ${temaBtn()}
          <a class="who" href="#/profil" aria-label="Profil dan tetapan">
            ${state.ketua ? '<img class="who-logo" src="icons/icon-192.png" alt="" width="44" height="44">' : `<span class="avatar">${esc(initials(u.name, u.email))}</span>`}
          </a>
        </div>
      </div>

      <a class="search" href="#/cari">${I.search}<span>Cari nama, no. permit atau lokasi</span></a>

      <div class="tiles3">
        <a class="tile" href="#/cari?status=SAH"><span class="tile-n">${c.SAH}</span><span class="tile-l ok">Sah</span></a>
        <a class="tile" href="#/cari?status=AKAN%20TAMAT"><span class="tile-n">${c['AKAN TAMAT']}</span><span class="tile-l warn">Akan tamat</span></a>
        <a class="tile" href="#/cari?status=TAMAT"><span class="tile-n">${c.TAMAT}</span><span class="tile-l bad">Tamat</span></a>
      </div>

      <section class="rows" aria-labelledby="pt-h">
        <div class="rows-h"><h2 class="h2" id="pt-h">Perlu tindakan</h2>${list.length > 4 ? `<a href="#/cari?status=perhatian" class="small">Lihat semua ${list.length}</a>` : ''}</div>
        ${list.length ? perlu : '<div class="rows-empty">Tiada permit yang tamat atau akan tamat.</div>'}
      </section>

      <a class="kutipan" href="#/hasil">
        <span><span class="sub">Kutipan ${y}</span><br><span class="kutipan-v">${esc(fmtRM(h.total))}</span></span>
        <span class="small">Ikut unit</span>
      </a>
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

const ISU_LABEL = { BAYARAN: 'Bayaran pelik', BERGANDA: 'Mungkin berganda', TARIKH: 'Tarikh salah' };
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

function kpi(cls, label, value, sub, href) {
  return `<a class="kpi" href="${href}"><span class="kpi-l ${cls}">${esc(label)}</span><span class="kpi-n">${esc(value)}</span><span class="kpi-s">${esc(sub)}</span></a>`;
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
      <span class="cb cur${i === best && v ? ' top' : ''}${i > bulanIni ? ' fut' : ''}" style="height:${pct(v)}" title="${esc(`${BULAN[i]} ${y}: ${fmtRM(v)}`)}">${i === best && v ? `<span class="cv">${esc(fmtK(v))}</span>` : ''}</span>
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
  const units = [...ini.byUnit.entries()].sort((a, b) => b[1] - a[1]);
  const rows = units.map(([u, v]) => {
    const p = ini.total ? Math.round((v / ini.total) * 100) : 0;
    const l = lalu.byUnit.get(u) || 0;
    return `<div class="du">
        <div class="urow"><span>${esc(unitName(u))}</span><b class="mono">${esc(fmtRM(v))}</b></div>
        <div class="ubar"><div style="width:${p}%"></div></div>
        <span class="sub">${p}% · ${y - 1}: ${l ? esc(fmtRM(l)) : 'tiada rekod'}</span>
      </div>`;
  }).join('');
  return `<section class="card dcard">
      <div class="card-h"><h2 class="h2">Ikut unit, ${y}</h2><a class="small" href="#/hasil">Hasil penuh</a></div>
      ${rows || '<span class="sub">Tiada unit dalam TETAPAN.</span>'}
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

function perluTable(list) {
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
        ${lagi > 0 ? `<tr class="more"><td colspan="${n}"><a class="small" href="#/jadual?status=perhatian&jenis=${encodeURIComponent(g.jenis)}">Lihat ${lagi} lagi ${esc(g.jenis.toLowerCase())}</a></td></tr>` : ''}
      </tbody>`;
  }).join('');
  const t = list.filter((r) => r.status === 'TAMAT').length;
  return `<section class="card dcard flush">
      <div class="card-h pad"><div><h2 class="h2">Perlu tindakan</h2><span class="sub">${t} tamat, ${list.length - t} akan tamat dalam 30 hari</span></div>
        <a class="small" href="#/jadual?status=perhatian">Buka dalam Jadual</a></div>
      ${list.length ? `<div class="tscroll"><table class="tbl">
        <thead><tr><th scope="col">Nama</th><th scope="col">Lokasi</th><th scope="col">Tarikh tamat</th><th scope="col">Status</th>${edit ? '<th scope="col"><span class="sr">Tindakan</span></th>' : ''}</tr></thead>
        ${body}
      </table></div>` : '<p class="sub pad" style="margin:0">Tiada permit yang tamat atau akan tamat.</p>'}
    </section>`;
}

function bulanDepan() {
  const t = today();
  const mula = ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, 1);
  const akhir = addMonths(mula, 1);
  const rows = state.records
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

function bayaranTerkini() {
  const rows = state.records.filter((r) => r.tarikhBayar && r.dibayar)
    .sort((a, b) => b.tarikhBayar - a.tarikhBayar || b.row - a.row).slice(0, 4);
  return `<section class="card dcard">
      <h2 class="h2">Bayaran terkini</h2>
      ${rows.map((r) => `<a class="mini-i" href="${permit(r)}"><span class="mini-m"><span class="mini-s up">${esc(r.jenis)} · ${esc(fmtShort(r.tarikhBayar).toUpperCase())}</span><span class="mini-n">${esc(r.nama)}</span></span><span class="mini-d mono">${esc(fmtRM(r.dibayar))}</span></a>`).join('') || '<span class="sub">Tiada bayaran direkod.</span>'}
    </section>`;
}

function pc() {
  const y = today().getUTCFullYear();
  const ini = hasil(y);
  const lalu = hasil(y - 1);
  const c = counts();
  const list = perhatian();
  const akan = state.records.filter((r) => r.status === 'AKAN TAMAT');
  const tamat = state.records.filter((r) => r.status === 'TAMAT');
  return `<div class="page full dash">
      ${offline()}
      <div class="dtop">
        <div class="top-t">
          <span class="sub">${esc(`${dayName(today())}, ${fmtLong(today())}`)}</span>
          <h1 class="h1">Utama</h1>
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

      <div class="kpis">
        ${kpi('ok', 'Sah', String(c.SAH), 'permit masih berjalan', '#/jadual?status=SAH')}
        ${kpi('warn', 'Akan tamat', String(c['AKAN TAMAT']), akan.length ? pecahan(akan) : 'tiada dalam 30 hari', '#/jadual?status=AKAN%20TAMAT')}
        ${kpi('bad', 'Tamat', String(c.TAMAT), tamat.length ? pecahan(tamat) : 'tiada', '#/jadual?status=TAMAT')}
        ${kpi('', `Kutipan ${y}`, fmtRM(ini.total), `${ini.count} bayaran · ${y - 1}: ${fmtRM(lalu.total)}`, '#/hasil')}
      </div>

      <div class="dgrid">
        ${carta(y, ini, lalu)}
        ${ikutUnit(y, ini, lalu)}
      </div>

      <div class="dgrid">
        ${perluTable(list)}
        <div class="dcol">
          ${betulCard()}
          ${bulanDepan()}
          ${bayaranTerkini()}
        </div>
      </div>
    </div>`;
}

export default {
  nav: 'utama',
  render() {
    return isWide() ? pc() : phone();
  },
  bind(el, ctx) {
    const f = el.querySelector('#dsearch');
    if (!f) return;
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = el.querySelector('#dq').value.trim();
      ctx.go(`#/jadual?status=semua${q ? `&q=${encodeURIComponent(q)}` : ''}`);
    });
  },
};
