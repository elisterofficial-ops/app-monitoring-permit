// Kerangka app: log masuk, penghala (router), navigasi bawah (phone), menu tepi (PC) dan pengendalian ralat.
import { I } from './icons.js';
import { hasToken, signIn, signOut, AuthError } from './google.js';
import { state, load, loadCache, hasCache, canEdit, setting, versiSheet } from './store.js';
import { toast, openSheet, busy, initials, isWide, WIDE, temaBtn } from './ui.js';
import { parseSheetId, esc, tcase, scase } from './util.js';
import { parseKetua, ketuaTersimpan, simpanKetua, buangKetua, samaKetua, PautanError } from './ketua.js';
import { loginView } from './views/login.js';
import { installCard } from './install.js';
import utama from './views/utama.js';
import cari from './views/cari.js';
import jadual from './views/jadual.js';
import butiran from './views/butiran.js';
import menu from './views/menu.js';
import borang from './views/borang.js';
import hasil from './views/hasil.js';
import profil from './views/profil.js';
import tong from './views/tong.js';
import log from './views/log.js';
import betul from './views/betul.js';
import pemilik from './views/pemilik.js';
import importx from './views/importx.js';
import kelompok from './views/kelompok.js';
import peta from './views/peta.js';
import laporan from './views/laporan.js';
import pengguna from './views/pengguna.js';
import kadar from './views/kadar.js';
import harian from './views/harian.js';
import harianBorang from './views/harian-borang.js';
import { mulaPenghantar } from './harian.js';
import { bilIsu } from './semak.js';
import { senaraiUnit, unitPendek, unitKunci, warnaUnit, kiraUnit } from './unit.js';

// 'ketua' ialah Utama: alamat pautan ketua dikekalkan supaya ikon di skrin utama iPhone membawa pautan itu.
const VIEWS = {
  utama, ketua: utama, cari, jadual, permit: butiran, tambah: borang, ulang: borang, baharui: borang, sunting: borang, hasil, profil,
  tong, log, betul, pemilik, import: importx, kelompok, peta, laporan, pengguna, kadar, menu,
  harian, lph: harian, lapor: harianBorang,
};
const EDIT_ONLY = new Set(['tambah', 'ulang', 'baharui', 'sunting', 'tong', 'log', 'betul', 'import', 'kelompok', 'kadar', 'pengguna']);
let app = document.getElementById('app');

// Bekas baru setiap kali skrin dilukis. Skrin memasang pengendali acara pada bekas ini; tanpa bekas baru,
// pengendali dari skrin lama bertindan (contohnya dua imbasan serentak bila butang Imbas ditekan sekali).
function freshApp() {
  const n = app.cloneNode(false);
  app.replaceWith(n);
  app = n;
  return n;
}
const nav = document.getElementById('nav');
const side = document.getElementById('side');
const DEMO = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('demo');

let started = false;
const stack = [];
if (DEMO) window.__ampDemo = { state };

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const [name, ...rest] = (path || '').split('/');
  return { name: name || 'utama', arg: decodeURIComponent(rest.join('/')), q: new URLSearchParams(qs || '') };
}

function renderNav(active, hidden) {
  if (hidden) { nav.hidden = true; return; }
  nav.hidden = false;
  const item = (r, ic, label) =>
    `<a href="#/${r}" class="nav-i${active === r ? ' on' : ''}"${active === r ? ' aria-current="page"' : ''}>${I[ic]}<span>${label}</span></a>`;
  // Menu "Unit" membuka unit, paparan lain dan profil. Ketua dan pautan lihat sahaja tidak nampak Tambah,
  // tetapi semua orang (termasuk pautan lihat sahaja) boleh menulis Laporan harian.
  nav.innerHTML = item('utama', 'home', 'Utama') + item('cari', 'search', 'Cari')
    + (canEdit() ? item('tambah', 'plusc', 'Tambah') : '')
    + item('harian', 'lapor', 'Laporan')
    + item('hasil', 'chart', 'Hasil') + item('menu', 'menu', 'Unit');
}

// Menu tepi di PC. Cari dan Butiran termasuk dalam Jadual DAFTAR.
const SIDE_IC = {
  utama: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  jadual: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  log: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  kadar: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.5"/>',
  pengguna: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
};
const sideIc = (p) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ROLE = { 'ADMIN': 'Admin', 'FOCAL PERSON': 'Focal person', 'LIHAT': 'Lihat sahaja', 'KETUA': 'Lihat sahaja' };

function renderSide(active) {
  side.hidden = false;
  const a = { cari: 'jadual', permit: 'jadual', import: 'tambah' }[active] || active;
  const item = (r, ic, label, n = 0, cls = '') =>
    `<a href="#/${r}" class="side-i${a === r ? ' on' : ''}"${a === r ? ' aria-current="page"' : ''}>${ic}<span>${label}</span>${n ? `<span class="side-c ${cls}" aria-label="${n} perkara">${n}</span>` : ''}</a>`;
  const edit = canEdit();
  const u = state.user || {};
  const majlis = setting('nama majlis');
  const nama = state.ketua ? 'Paparan lihat sahaja' : u.name || u.email || 'Profil';
  const unitAktif = parseHash().q.get('unit') || '';
  side.innerHTML = `<div class="side-brand">
      <span class="side-logo" aria-hidden="true">SDC</span>
      <span class="side-bt"><span class="side-name">Monitoring System SDC</span>${majlis ? `<span class="side-sub">${esc(tcase(majlis))}</span>` : ''}</span>
    </div>
    <nav class="side-nav" aria-label="Menu utama">
      ${item('utama', sideIc(SIDE_IC.utama), 'Utama')}
      ${item('jadual', sideIc(SIDE_IC.jadual), 'Jadual DAFTAR')}
      ${item('pemilik', I.user, 'Pemilik')}
      ${edit ? item('betul', I.alert, 'Perlu dibetulkan', bilIsu()) : ''}
      ${edit ? item('tambah', I.plusc, 'Tambah permit') : ''}
      ${item('hasil', I.chart, 'Hasil')}
      ${item('laporan', I.doc, 'Laporan PDF')}
      ${item('harian', I.lapor, 'Laporan harian')}
      ${item('peta', I.pin, 'Peta premis')}
    </nav>
    <nav class="side-sec side-unit" aria-label="Unit">
      <span class="side-h">Unit</span>
      ${senaraiUnit().map((x) => {
    const k = unitKunci(x);
    const c = kiraUnit(x);
    const td = c['AKAN TAMAT'] + c.TAMAT;
    const on = (a === 'utama' || a === 'hasil' || a === 'laporan') && unitAktif === k;
    return `<a href="#/${a === 'hasil' || a === 'laporan' ? a : 'utama'}?unit=${k}" class="side-i side-u${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''}><span class="side-sw" style="background:${warnaUnit(x)}" aria-hidden="true"></span><span>${esc(unitPendek(x))}</span>${td ? `<span class="side-c" aria-label="${td} perlu tindakan">${td}</span>` : ''}</a>`;
  }).join('')}
    </nav>
    <div class="side-foot">
      ${edit ? `<div class="side-sec">
        ${item('tong', I.trash, 'Tong sampah', state.tong.length, 'mute')}
        ${item('log', sideIc(SIDE_IC.log), 'Log aktiviti')}
        ${item('kadar', sideIc(SIDE_IC.kadar), 'Kadar dan jenis')}
        ${state.role === 'ADMIN' ? item('pengguna', sideIc(SIDE_IC.pengguna), 'Pengguna', state.tetapan.users.length, 'mute') : ''}
      </div>` : ''}
      ${temaBtn('side-i side-tema', true)}
      <a href="#/profil" class="side-prof${a === 'profil' ? ' on' : ''}"${a === 'profil' ? ' aria-current="page"' : ''}>
        ${state.ketua ? '<img class="side-av" src="icons/icon-192.png" alt="" width="36" height="36">' : `<span class="side-av" aria-hidden="true">${esc(initials(u.name, u.email))}</span>`}
        <span class="side-bt"><span class="side-pn">${esc(nama)}</span><span class="side-sub">${esc(ROLE[state.role] || 'Profil')}</span></span>
      </a>
    </div>`;
}

const go = (hash) => { location.hash = hash; };

// Tukar mod gelap/terang dari mana-mana butang data-tema-togol, kemudian lukis semula supaya warna carta dan peta ikut.
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-tema-togol]') && window.ampTema) window.ampTema.togol();
});
if (window.ampTema) window.ampTema.dengar(() => { if (started) route(true); });

// Muat semula data. Jika pautan ketua sudah dimatikan, keluar terus dari paparan.
async function muatSemula() {
  try {
    await load();
  } catch (e) {
    if (!(e instanceof PautanError)) throw e;
    keluarKetua(e.message);
    throw Object.assign(new Error(e.message), { cancelled: true });
  }
}

function makeCtx(r) {
  return {
    ...r,
    go,
    rerender: () => route(true),
    withAuth,
    ensureAuth,
    readyNow,
    fail,
    reload: muatSemula,
    logout,
    switchSheet,
    keluarKetua,
    // Skrin yang boleh dikemas kini di tempat (tanpa dilukis semula) bila data langsung berubah.
    onSegar: (fn) => { segarSkrin = fn; },
  };
}

function route(keepScroll = false) {
  if (!started) return;
  const r = parseHash();
  if (EDIT_ONLY.has(r.name) && !canEdit()) {
    toast('Akaun ini untuk melihat sahaja.', 'err');
    history.replaceState(null, '', '#/utama');
    r.name = 'utama';
  }
  // Senarai pengguna untuk admin sahaja. Focal person masih boleh melihat kadar.
  if (r.name === 'pengguna' && state.role !== 'ADMIN') {
    toast('Hanya admin boleh mengurus pengguna.', 'err');
    history.replaceState(null, '', '#/utama');
    r.name = 'utama';
  }
  // Ciri surat sudah dibuang: pautan lama ke #/surat dibawa ke Utama.
  if (r.name === 'surat') {
    history.replaceState(null, '', '#/utama');
    r.name = 'utama';
  }
  // Satu alamat untuk phone dan PC: Cari di phone menjadi Jadual DAFTAR di PC, dan sebaliknya.
  let name = r.name;
  if (name === 'cari' && isWide()) name = 'jadual';
  else if (name === 'jadual' && !isWide()) name = 'cari';
  const view = VIEWS[name] || utama;
  const ctx = makeCtx(r);
  const y = window.scrollY;
  segarSkrin = null;
  try {
    const html = view.render(ctx);
    freshApp();
    app.innerHTML = html;
    const active = r.name === 'profil' ? 'profil' : view.nav || name;
    navAktif = active;
    renderNav(active, view.hideNav);
    renderSide(active);
    if (view.bind) view.bind(app, ctx);
  } catch (e) {
    console.error(e);
    freshApp();
    app.innerHTML = `<div class="page"><div class="empty"><div class="empty-t">Skrin ini gagal dipaparkan</div><div class="sub">${String(e.message || e)}</div><a class="btn ghost" href="#/utama">Kembali ke Utama</a></div></div>`;
  }
  window.scrollTo(0, keepScroll ? y : 0);
  document.title = 'Monitoring System SDC';
}

window.addEventListener('hashchange', () => {
  const h = location.hash;
  const k = parseKetua(h);
  if (k && !samaKetua(k, state.ketua)) { location.reload(); return; }
  if (stack.length > 1 && stack[stack.length - 2] === h) stack.pop();
  else stack.push(h);
  route();
});

// Tukar antara susun atur phone dan PC bila tetingkap dibesarkan atau dikecilkan.
let wasWide = isWide();
function onWidth() {
  const w = isWide();
  if (w === wasWide) return;
  wasWide = w;
  if (started) route(true);
}
WIDE.addEventListener('change', onWidth);
window.addEventListener('resize', onWidth);

// PC: kekunci / terus ke kotak carian.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !started || !isWide()) return;
  if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (document.getElementById('sheet-root').classList.contains('open')) return;
  e.preventDefault();
  const inp = app.querySelector('[data-slash]');
  if (inp) { inp.focus(); inp.select(); } else go('#/jadual');
});

// Butang kembali: guna sejarah dalam app jika ada, supaya carian tidak hilang.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-back]');
  if (b && stack.length > 1) {
    e.preventDefault();
    history.back();
    return;
  }
  const ins = e.target.closest('[data-install]');
  if (ins && window.__ampInstall) {
    window.__ampInstall.prompt();
    window.__ampInstall.userChoice.finally(() => { window.__ampInstall = null; refreshInstallCards(); });
    return;
  }
  if (e.target.closest('[data-install-x]')) {
    try { localStorage.setItem('amp-install-x', '1'); } catch {}
    route(true);
    return;
  }
  const cp = e.target.closest('[data-copy]');
  if (cp) copyText(cp.dataset.copy);
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Pautan disalin. Tampal di Chrome atau Safari.', 'ok');
  } catch {
    window.prompt('Salin pautan ini:', text);
  }
}

function refreshInstallCards() {
  document.querySelectorAll('.install-card').forEach((el) => {
    const html = installCard();
    if (html) el.outerHTML = html; else el.remove();
  });
  if (started && parseHash().name === 'utama') route(true);
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__ampInstall = e;
  refreshInstallCards();
});

window.addEventListener('appinstalled', () => {
  window.__ampInstall = null;
  toast('App dipasang. Buka dari ikon di skrin utama.', 'ok');
  refreshInstallCards();
});

function reconnect() {
  return new Promise((resolve, reject) => {
    let ok = false;
    openSheet(`<h2 class="h2">Sambung semula</h2>
      <p class="sub">Sesi log masuk Google tamat setiap sejam. Tekan butang di bawah untuk sambung semula, kemudian tindakan tadi akan diteruskan.</p>
      <button type="button" class="btn google big" id="re">${I.google}<span>Sambung dengan Google</span></button>
      <p class="err" id="re-err" role="alert"></p>`, (sheet, close) => {
      const b = sheet.querySelector('#re');
      b.addEventListener('click', async () => {
        busy(b, true, 'Menyambung…');
        try {
          await signIn();
          ok = true;
          close();
          resolve();
        } catch (err) {
          busy(b, false);
          sheet.querySelector('#re-err').textContent = err.message;
        }
      });
    }, () => { if (!ok) reject(Object.assign(new Error('Dibatalkan.'), { cancelled: true })); });
  });
}

async function ensureAuth() {
  if (state.demo || state.ketua || hasToken()) return;
  await reconnect();
}

// Untuk butang yang membuka kamera atau galeri: iPhone hanya membuka pemilih gambar jika ia dipanggil terus
// dalam tekanan jari, tanpa menunggu apa-apa dahulu. Pulangkan true jika sesi sah (teruskan serta-merta);
// jika tidak, minta sambung semula dan pengguna tekan butang itu sekali lagi.
function readyNow() {
  if (state.demo || hasToken()) return true;
  reconnect().then(() => toast('Disambung semula. Tekan butang tadi sekali lagi.', 'ok')).catch(() => {});
  return false;
}

async function withAuth(fn) {
  await ensureAuth();
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) {
      await reconnect();
      return fn();
    }
    throw e;
  }
}

function fail(err) {
  if (err && err.cancelled) return;
  console.error(err);
  toast((err && err.message) || 'Ralat tidak diketahui.', 'err');
}

function start() {
  started = true;
  if (!location.hash || location.hash === '#') history.replaceState(null, '', '#/utama');
  stack.length = 0;
  stack.push(location.hash);
  route();
  mulaLangsung();
  mulaPenghantar();
}

// ---------- Data langsung ----------
// Bila app sedang dibuka di skrin, versi Sheet disemak setiap 8 saat. Jika orang lain (contohnya dari phone)
// menulis ke Sheet, data dimuat semula dan skrin dikemas kini sendiri. Sebagai sandaran, data dibaca penuh
// setiap 2 minit. Pautan ketua tiada versi, jadi data dibaca penuh setiap minit.
const SEMAK_MS = 8000;
const PENUH_MS = 120000;
const PENUH_KETUA_MS = 60000;
// Skrin yang selamat dilukis semula. Borang, peta, laporan, kadar dan pengguna tidak diganggu semasa digunakan:
// data baharu dimuat bila awak beralih ke skrin lain.
const LUKIS_SEMULA = new Set(['utama', 'ketua', 'permit', 'hasil', 'tong', 'log', 'betul', 'pemilik', 'profil', 'menu']);
let segarSkrin = null;
let navAktif = 'utama';
let langsungMasa = null;
let langsungJeda = false;
let semakSibuk = false;
let akhirPenuh = Date.now();
let langsungTimer = 0;

function umumLangsung() {
  state.langsung = { masa: langsungMasa, jeda: langsungJeda };
  window.dispatchEvent(new CustomEvent('amp-langsung'));
}

function mulaLangsung() {
  if (langsungTimer) return;
  langsungTimer = setInterval(() => semakLangsung(), SEMAK_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) semakLangsung(); });
  window.addEventListener('focus', () => semakLangsung());
  window.addEventListener('online', () => semakLangsung());
}

function bolehSegar() {
  if (!started || document.hidden) return false;
  if (document.getElementById('sheet-root').classList.contains('open')) return false;
  const a = document.activeElement;
  const dalam = a && a !== document.body && app.contains(a);
  if (dalam && a.matches('.cell-inp')) return false;
  if (segarSkrin) return true;
  if (dalam && (a.matches('select') || (a.matches('input, textarea') && a.value))) return false;
  return LUKIS_SEMULA.has(parseHash().name);
}

async function semakLangsung() {
  if (!started || semakSibuk || document.hidden || !navigator.onLine) return;
  if (langsungJeda) {
    if (!hasToken()) return;
    sambungLangsung(false);
  }
  if (!state.demo && !state.ketua && !hasToken()) { jedaLangsung(); return; }
  semakSibuk = true;
  try {
    const penuh = Date.now() - akhirPenuh >= (state.ketua ? PENUH_KETUA_MS : PENUH_MS);
    let berubah = penuh;
    if (!state.ketua) {
      const v = await versiSheet();
      if (v && v !== state.versi) berubah = true;
    }
    langsungMasa = new Date();
    if (berubah && bolehSegar()) {
      const tanda = state.tanda;
      const lama = new Set(state.records.map((r) => r.id));
      await load();
      akhirPenuh = Date.now();
      langsungMasa = new Date();
      if (state.tanda !== tanda) {
        lukisLangsung();
        beritahuBaru(lama);
      }
    }
    umumLangsung();
  } catch (e) {
    if (e instanceof AuthError) jedaLangsung();
    else if (e instanceof PautanError) keluarKetua(e.message);
    else console.warn('Semakan data langsung gagal', e);
  } finally {
    semakSibuk = false;
  }
}

function lukisLangsung() {
  if (segarSkrin) {
    try { segarSkrin(); } catch (e) { console.error(e); route(true); return; }
    renderSide(navAktif);
    return;
  }
  route(true);
}

// Permit yang masuk dari peranti lain.
function beritahuBaru(lama) {
  const baru = state.records.filter((r) => !lama.has(r.id));
  if (!baru.length) return;
  if (baru.length === 1) {
    const r = baru[0];
    toast(`Permit baharu masuk: ${r.nama} (${scase(r.jenis)})`, 'ok', {
      label: 'Lihat',
      fn: () => go(isWide() ? `#/jadual?id=${encodeURIComponent(r.id)}` : `#/permit/${encodeURIComponent(r.id)}`),
    });
  } else {
    toast(`${baru.length} permit baharu masuk.`, 'ok', { label: 'Lihat', fn: () => go('#/jadual?status=baharu&kumpul=tiada&sort=ditambah&dir=desc') });
  }
}

// Sesi Google tamat (setiap sejam): semakan berhenti dan butang sambung semula dipaparkan.
function jedaLangsung() {
  if (langsungJeda) return;
  langsungJeda = true;
  umumLangsung();
  let el = document.getElementById('langsung-jeda');
  if (!el) {
    el = document.createElement('div');
    el.id = 'langsung-jeda';
    el.className = 'langsung-jeda';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.innerHTML = '<span><b>Data tidak dikemas kini.</b> Sesi Google tamat selepas sejam.</span><button type="button" class="toast-b" id="lj-b">Sambung semula</button>';
  el.hidden = false;
  el.querySelector('#lj-b').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    busy(b, true, 'Menyambung…');
    try {
      await signIn();
      sambungLangsung(true);
    } catch (err) {
      busy(b, false);
      toast(err.message, 'err');
    }
  });
}

function sambungLangsung(semakTerus) {
  langsungJeda = false;
  const el = document.getElementById('langsung-jeda');
  if (el) el.hidden = true;
  umumLangsung();
  if (semakTerus) { akhirPenuh = 0; semakLangsung(); }
}

function friendly(e) {
  if (e && (e.status === 403 || e.status === 404)) {
    return 'Akaun Google ini tiada akses ke Sheet permit. Minta admin kongsi Sheet dengan emel awak, atau semak pautan Sheet.';
  }
  return (e && e.message) || 'Ralat tidak diketahui.';
}

function showLogin(error = '') {
  started = false;
  nav.hidden = true;
  side.hidden = true;
  const needSheet = !state.sheetId;
  freshApp();
  app.innerHTML = loginView({ needSheet, hasCache: !!state.sheetId && hasCache(), error });
  const err = app.querySelector('#login-err');
  const btn = app.querySelector('#btn-login');
  btn.addEventListener('click', async () => {
    err.textContent = '';
    if (needSheet) {
      const teks = app.querySelector('#sheet-url').value;
      const k = parseKetua(teks);
      if (k) { busy(btn, true, 'Memuatkan data…'); mulaKetua(k); return; }
      const id = parseSheetId(teks);
      if (!id) { err.textContent = 'Pautan Google Sheet tidak sah. Salin pautan penuh dari bar alamat Sheet.'; return; }
      state.sheetId = id;
      try { localStorage.setItem('amp-sheet', id); } catch {}
    }
    busy(btn, true, 'Log masuk…');
    try {
      await signIn();
      btn.innerHTML = '<span class="spin" aria-hidden="true"></span>Memuatkan data…';
      await load();
      start();
    } catch (e) {
      busy(btn, false);
      err.textContent = friendly(e);
    }
  });
  const off = app.querySelector('#btn-offline');
  if (off) off.addEventListener('click', () => { if (loadCache()) start(); });
}

function logout() {
  signOut();
  try { localStorage.removeItem(`amp-cache:${state.sheetId}`); } catch {}
  state.user = null;
  state.ownerEmail = '';
  showLogin();
}

function switchSheet() {
  try {
    localStorage.removeItem(`amp-cache:${state.sheetId}`);
    localStorage.removeItem('amp-sheet');
  } catch {}
  state.sheetId = '';
  state.user = null;
  state.ownerEmail = '';
  showLogin();
}

// Keluar dari paparan ketua, kembali ke log masuk admin dan focal person.
function keluarKetua(mesej = '') {
  buangKetua();
  state.ketua = null;
  state.user = null;
  state.sheetTitle = '';
  try { state.sheetId = localStorage.getItem('amp-sheet') || ''; } catch { state.sheetId = ''; }
  history.replaceState(null, '', location.pathname + location.search + '#/utama');
  showLogin(mesej);
}

// Paparan ketua: lihat sahaja, tanpa log masuk Google.
async function mulaKetua(k) {
  simpanKetua(k);
  state.ketua = k;
  state.sheetId = 'ketua';
  // iPhone: tanpa manifest, ikon di skrin utama menyimpan alamat semasa (pautan ketua), bukan start_url biasa.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) document.querySelectorAll('link[rel="manifest"]').forEach((x) => x.remove());
  const had = loadCache();
  if (had) start();
  try {
    await load();
    if (had) route(true); else start();
  } catch (e) {
    if (e instanceof PautanError) { keluarKetua(e.message); return; }
    if (had) toast(e.offline ? 'Luar talian. Memaparkan data simpanan.' : friendly(e), e.offline ? '' : 'err');
    else showKetuaGagal(friendly(e), k);
  }
}

function showKetuaGagal(mesej, k) {
  started = false;
  nav.hidden = true;
  side.hidden = true;
  freshApp();
  app.innerHTML = `<div class="page"><div class="empty"><div class="empty-t">Data belum dapat dimuatkan</div><div class="sub">${mesej}</div>
    <button type="button" class="btn primary" id="k-cuba">Cuba lagi</button></div></div>`;
  app.querySelector('#k-cuba').addEventListener('click', (e) => { busy(e.currentTarget, true, 'Memuatkan…'); mulaKetua(k); });
}

async function boot() {
  if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});
  const params = new URLSearchParams(location.search);
  const sp = params.get('sheet');
  if (sp) {
    const id = parseSheetId(sp);
    if (id) { try { localStorage.setItem('amp-sheet', id); } catch {} }
    params.delete('sheet');
    const qs = params.toString();
    history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : '') + location.hash);
  }
  const ketua = parseKetua(location.hash) || ketuaTersimpan();
  if (ketua) { await mulaKetua(ketua); return; }
  state.demo = DEMO;
  if (DEMO) {
    state.sheetId = 'demo';
    try { await load(); start(); } catch (e) { showLogin(e.message); }
    return;
  }
  try { state.sheetId = localStorage.getItem('amp-sheet') || ''; } catch { state.sheetId = ''; }
  if (!state.sheetId || !hasToken()) { showLogin(); return; }
  const had = loadCache();
  if (had) start();
  try {
    await load();
    if (had) route(true); else start();
  } catch (e) {
    if (e instanceof AuthError) { if (!had) showLogin(); return; }
    if (had) toast(e.offline ? 'Luar talian. Memaparkan data simpanan.' : `Data tidak dapat dikemas kini: ${friendly(e)}`, e.offline ? '' : 'err');
    else showLogin(friendly(e));
  }
}

boot();
