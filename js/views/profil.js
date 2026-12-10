import { I } from '../icons.js';
import { esc, timeAgo, tcase } from '../util.js';
import { CONFIG } from '../config.js';
import { state, tetapanKetua, kunciSegar, segarKunci, hidupkanKunci, tukarKunci, canEdit, setting, tetapkanTetapan } from '../store.js';
import { senaraiIsu } from '../semak.js';
import { hasToken } from '../google.js';
import { header, initials, busy, toast, openSheet } from '../ui.js';
import { installCard } from '../install.js';
import { kunciBaharu, pautanKetua } from '../ketua.js';

const ROLE = { 'ADMIN': 'Admin', 'FOCAL PERSON': 'Focal person', 'KETUA': 'Ketua (lihat sahaja)', 'LIHAT': 'Lihat sahaja' };

// Kawalan pautan lihat sahaja (untuk ketua dan anggota ronda), untuk admin sahaja (TETAPAN dikunci kepada pemilik Sheet).
function kadKetua() {
  const k = tetapanKetua();
  let isi;
  if (!k.ada || !k.skrip) isi = '<p class="sub2">Skrip pautan belum dipasang dalam TETAPAN.</p>';
  else if (!k.kunci) {
    isi = `<p class="sub2">Pautan dimatikan. Hidupkan supaya anggota dan ketua boleh melihat app tanpa log masuk.</p>
      <div class="row-btns"><button type="button" class="btn primary sm" data-k="baharu">${I.plus}Hidupkan pautan</button></div>`;
  } else {
    isi = `<p class="sub2">Sesiapa yang ada pautan ini boleh melihat sahaja, tanpa log masuk. Alamat, telefon, nama pengurus, no. resit dan gambar tidak dipaparkan.</p>
      <div class="row-btns">
        <button type="button" class="btn primary sm" data-k="kongsi">${I.share}Kongsi pautan</button>
        <button type="button" class="btn ghost sm" data-k="salin">${I.copy}Salin</button>
      </div>
      <div class="row-btns">
        <button type="button" class="btn ghost sm" data-k="tukar">${I.refresh}Tukar pautan</button>
        <button type="button" class="btn ghost sm danger" data-k="mati">${I.x}Matikan</button>
      </div>`;
  }
  return `<section class="card" id="kad-ketua"><h2 class="h2">Pautan lihat sahaja</h2>${isi}</section>`;
}

// Pautan ke skrin pengurusan data (admin dan focal person). Di PC, semuanya juga ada dalam menu tepi.
function kadUrus() {
  if (!canEdit()) return '';
  const n = senaraiIsu().aktif.length;
  const i = (href, tajuk, sub, kanan = '') => `<a class="row-i" href="${href}"><span class="row-m"><span class="row-n">${tajuk}</span><span class="row-s">${sub}</span></span>${kanan || I.chevron}</a>`;
  return `<section class="rows" aria-labelledby="urus-h">
      <div class="rows-h"><h2 class="h2" id="urus-h">Urus data</h2></div>
      ${i('#/betul', 'Perlu dibetulkan', 'Bayaran pelik, rekod berganda, tarikh salah', n ? `<span class="badge warn">${n}</span>` : '')}
      ${i('#/tong', 'Tong sampah', 'Rekod yang dipadam, boleh dipulihkan 30 hari', state.tong.length ? `<span class="badge mute">${state.tong.length}</span>` : '')}
      ${i('#/log', 'Log aktiviti', 'Siapa tambah, sunting dan padam rekod')}
      ${i('#/import', 'Import Excel', 'Tambah banyak permit dari fail Excel atau CSV')}
      ${i('#/kadar', 'Kadar dan jenis permit', 'Kadar, kod ID, jenis baharu dan kadar khemah')}
      ${state.role === 'ADMIN' ? i('#/pengguna', 'Pengguna', 'Tambah focal person, kongsi Sheet dan kunci', `<span class="badge mute">${state.tetapan.users.length + 1}</span>`) : ''}
    </section>`;
}

// Rupa paparan: ikut tetapan telefon atau komputer, gelap ("Bilik operasi") atau terang ("Rasmi"). Disimpan di peranti ini.
function kadRupa() {
  const p = window.ampTema ? window.ampTema.pilihan() : 'auto';
  const o = (v, label) => `<button type="button" role="radio" aria-checked="${p === v}" data-rupa="${v}">${label}</button>`;
  return `<section class="card" aria-labelledby="rupa-h">
      <div><h2 class="h2" id="rupa-h">Rupa paparan</h2><span class="sub">Disimpan di peranti ini sahaja.</span></div>
      <div class="seg" role="radiogroup" aria-labelledby="rupa-h">${o('auto', 'Ikut peranti')}${o('gelap', 'Gelap')}${o('terang', 'Terang')}</div>
    </section>`;
}

// Paparan tambahan untuk semua peranan. Di PC, semuanya juga ada dalam menu tepi.
function kadPaparan() {
  const i = (href, tajuk, sub) => `<a class="row-i" href="${href}"><span class="row-m"><span class="row-n">${tajuk}</span><span class="row-s">${sub}</span></span>${I.chevron}</a>`;
  return `<section class="rows" aria-labelledby="lihat-h">
      <div class="rows-h"><h2 class="h2" id="lihat-h">Paparan lain</h2></div>
      ${i('#/pemilik', 'Pemilik', canEdit() ? 'Semua permit setiap pemohon, gabung ejaan nama' : 'Semua permit setiap pemohon')}
      ${i('#/peta', 'Peta premis', 'Permit yang ada koordinat, berwarna ikut status')}
      ${i('#/laporan', 'Laporan PDF', 'Ringkasan kutipan dan status permit untuk dicetak')}
    </section>`;
}

// Emel ringkasan mingguan dihantar oleh skrip Google berasingan. App hanya hidupkan atau matikan melalui TETAPAN.
const EMEL = 'Emel ringkasan mingguan';
function kadEmel() {
  const hidup = String(setting(EMEL) || '').trim().toUpperCase() === 'YA';
  const fp = state.tetapan.users.filter((u) => u.peranan === 'FOCAL PERSON').length;
  return `<section class="card" id="kad-emel">
      <h2 class="h2">Emel ringkasan mingguan</h2>
      <p class="sub2">Setiap Isnin pukul 8 pagi: permit tamat, akan tamat dalam 30 hari, kutipan minggu lepas dan rekod perlu dibetulkan. Dihantar kepada ${fp ? `${fp} focal person dalam TETAPAN` : 'pemilik Sheet sahaja (belum ada focal person dalam TETAPAN)'}.</p>
      <div class="drow"><span class="dl">Status</span><span class="dv">${hidup ? '<span class="pill ok">Hidup</span>' : '<span class="pill mute">Mati</span>'}</span></div>
      <div class="row-btns"><button type="button" class="btn ${hidup ? 'ghost' : 'primary'} sm" id="emel-tg">${hidup ? `${I.x}Matikan emel` : `${I.mail}Hidupkan emel`}</button></div>
      <p class="sub2">Skrip emel perlu dipasang sekali dalam Google Apps Script oleh pemilik Sheet.</p>
    </section>`;
}

function sahkan(tajuk, teks, butang) {
  return new Promise((resolve) => {
    let ok = false;
    const close = openSheet(`<h2 class="h2">${tajuk}</h2><p class="sub">${teks}</p>
      <button type="button" class="btn primary big" id="s-ok">${butang}</button>
      <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet) => {
      sheet.querySelector('#s-ok').addEventListener('click', () => { ok = true; close(); });
    }, () => resolve(ok));
  });
}

async function salin(teks) {
  try {
    await navigator.clipboard.writeText(teks);
    toast('Pautan disalin.', 'ok');
  } catch { window.prompt('Salin pautan ini:', teks); }
}

// Semak kunci terkini dalam Sheet dahulu, supaya pautan yang sudah mati tidak dikongsi.
async function kongsi(b, ctx, act) {
  const lama = tetapanKetua().kunci;
  let k = tetapanKetua();
  if (!kunciSegar()) {
    busy(b, true, 'Menyemak…');
    try { k = await ctx.withAuth(segarKunci); } catch (err) { busy(b, false); ctx.fail(err); return; }
    busy(b, false);
    if (k.kunci !== lama) ctx.rerender();
    if (!k.kunci) { toast('Pautan ini sudah dimatikan.', 'err'); return; }
  }
  const link = pautanKetua(k);
  if (act === 'kongsi' && navigator.share) {
    try {
      await navigator.share({ title: 'Monitoring System SDC', text: 'Monitoring System SDC (lihat sahaja, tanpa log masuk):', url: link });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  await salin(link);
}

async function urusKetua(b, ctx) {
  const act = b.dataset.k;
  if (act === 'salin' || act === 'kongsi') return kongsi(b, ctx, act);
  if (act === 'tukar' && !(await sahkan('Tukar pautan?', 'Pautan lama terus berhenti berfungsi. Hantar pautan baharu kepada semua yang menggunakannya.', 'Tukar pautan'))) return undefined;
  if (act === 'mati' && !(await sahkan('Matikan pautan?', 'Sesiapa yang guna pautan ini tidak lagi dapat melihat data.', 'Matikan'))) return undefined;
  busy(b, true, 'Menyimpan…');
  try {
    let mesej = 'Pautan sedia untuk dikongsi.';
    if (act === 'baharu') {
      const baharu = await ctx.withAuth(() => hidupkanKunci(kunciBaharu));
      if (!baharu) mesej = 'Pautan sudah dihidupkan sebelum ini. Pautan yang sama dikekalkan.';
    } else {
      const kunci = act === 'mati' ? '' : kunciBaharu();
      await ctx.withAuth(() => tukarKunci(kunci));
      if (act === 'mati') mesej = 'Pautan dimatikan.';
    }
    toast(mesej, 'ok');
    ctx.rerender();
  } catch (err) { busy(b, false); ctx.fail(err); }
  return undefined;
}

export default {
  nav: 'utama',
  render() {
    const u = state.user || {};
    return `<div class="page">
      ${header('Profil', { back: '#/utama' })}
      <section class="card prof">
        ${state.ketua ? `<img class="who-logo" src="icons/icon-192.png" alt="" width="56" height="56">
        <div><div class="b">Monitoring System SDC</div><div class="sub">Tanpa log masuk</div>
        <span class="pill cyan">Lihat sahaja</span></div>`
    : `<span class="avatar lg">${esc(initials(u.name, u.email))}</span>
        <div><div class="b">${esc(u.name || u.email || '-')}</div><div class="sub">${esc(u.email || '')}</div>
        <span class="pill cyan">${esc(ROLE[state.role] || tcase(state.role))}</span></div>`}
      </section>
      <section class="card">
        ${state.ketua ? '' : `<div class="drow"><span class="dl">Google Sheet</span><span class="dv">${esc(state.sheetTitle || '-')}</span></div>`}
        <div class="drow"><span class="dl">Data dikemas kini</span><span class="dv">${state.loadedAt ? esc(timeAgo(state.loadedAt)) : '-'}${state.offline ? ' · luar talian' : ''}</span></div>
        <div class="drow"><span class="dl">Rekod</span><span class="dv">${state.records.length}</span></div>
        <div class="row-btns">
          <button type="button" class="btn ghost sm" id="reload">${I.refresh}Muat semula</button>
          ${state.demo || state.ketua ? '' : `<a class="btn ghost sm" href="https://docs.google.com/spreadsheets/d/${esc(state.sheetId)}/edit" target="_blank" rel="noopener">${I.sheet}Buka Sheet</a>`}
        </div>
      </section>
      ${kadRupa()}
      ${kadPaparan()}
      ${kadUrus()}
      ${state.role === 'ADMIN' ? kadKetua() : ''}
      ${state.role === 'ADMIN' ? kadEmel() : ''}
      ${installCard()}
      <section class="card">
        <div class="row-btns">
          ${state.ketua ? `<button type="button" class="btn ghost sm" id="keluar-ketua">${I.logout}Log masuk admin / focal person</button>`
    : `<button type="button" class="btn ghost sm" id="switch">${I.sheet}Tukar Google Sheet</button>
          <button type="button" class="btn ghost sm danger" id="logout">${I.logout}Log keluar</button>`}
        </div>
      </section>
      <div class="sub center">Monitoring System SDC versi ${esc(CONFIG.version)}${state.demo ? ' · mod demo' : ''}</div>
    </div>`;
  },
  bind(el, ctx) {
    el.querySelectorAll('[data-rupa]').forEach((b) => b.addEventListener('click', () => {
      if (window.ampTema) window.ampTema.tetap(b.dataset.rupa);
    }));
    el.querySelector('#reload').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      busy(b, true, 'Memuat…');
      try { await ctx.withAuth(() => ctx.reload()); ctx.rerender(); } catch (err) { busy(b, false); ctx.fail(err); }
    });
    if (state.ketua) {
      el.querySelector('#keluar-ketua').addEventListener('click', () => ctx.keluarKetua());
      return;
    }
    el.querySelector('#logout').addEventListener('click', () => ctx.logout());
    el.querySelector('#switch').addEventListener('click', () => ctx.switchSheet());
    const tg = el.querySelector('#emel-tg');
    if (tg) {
      tg.addEventListener('click', async () => {
        const hidup = String(setting(EMEL) || '').trim().toUpperCase() === 'YA';
        busy(tg, true, 'Menyimpan…');
        try {
          await ctx.withAuth(() => tetapkanTetapan(EMEL, hidup ? 'TIDAK' : 'YA'));
          toast(hidup ? 'Emel mingguan dimatikan' : 'Emel mingguan dihidupkan');
          ctx.rerender();
        } catch (err) { busy(tg, false); ctx.fail(err); }
      });
    }
    const kad = el.querySelector('#kad-ketua');
    if (!kad) return;
    kad.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) urusKetua(b, ctx); });
    // Tunjuk keadaan pautan terkini tanpa menunggu muat semula.
    if (hasToken() && !kunciSegar()) {
      const lama = tetapanKetua().kunci;
      segarKunci().then((k) => {
        if (k.kunci !== lama && document.contains(kad) && !kad.querySelector('[data-k]:disabled')) ctx.rerender();
      }).catch(() => {});
    }
  },
};
