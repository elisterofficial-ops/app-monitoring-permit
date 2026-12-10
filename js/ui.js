// Komponen paparan yang dikongsi semua skrin.
import { I } from './icons.js';
import { esc, statusCls, fmtDate, fmtMed, scase, tcase, STATUS } from './util.js';

export function badge(status) {
  return `<span class="badge ${statusCls(status)}">${esc((STATUS[status] && STATUS[status].label) || status || '-')}</span>`;
}

// Skrin lebar (PC): menu tepi, Utama versi PC dan Jadual DAFTAR. Di bawah lebar ini, susun atur phone.
export const WIDE = window.matchMedia('(min-width: 1024px)');
export const isWide = () => WIDE.matches;

// Ikon setiap jenis permit, supaya kumpulan dalam senarai mudah dibezakan.
const JENIS_IC = {
  'PARKING': '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M10 17V7h3.5a3 3 0 0 1 0 6H10"/>',
  'SIGNBOARD': '<rect x="3" y="4" width="18" height="10" rx="1.5"/><path d="M12 14v7M8 21h8"/>',
  'FISHTAIL': '<path d="M6 21V3"/><path d="M6 4c3-1.5 5 1.5 8 0s4-1 4-1v9s-1-.5-4 1-5-1.5-8 0"/>',
  'BANNER': '<path d="M5 21V4M5 4h13l-3 4 3 4H5"/>',
  'KAKI LIMA': '<path d="M3 9l1.5-5h15L21 9M3 9h18M4 9v12h16V9M9 21v-6h6v6"/>',
  'ROLLER SHUTTER': '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 7h16M4 11h16M4 15h16"/>',
  'SEWAAN TERMINAL BAS': '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M8 21v-3M16 21v-3"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/>',
  'LESEN HIBURAN': '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  'PESTA RIA': '<circle cx="12" cy="10" r="6"/><path d="M12 4v12M6 10h12M8 21l4-5 4 5"/>',
  'LPKP': '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 13l2 2 4-4"/>',
  'GERAI': '<path d="M3 10l2-6h14l2 6"/><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 13v8h14v-8"/>',
};

export function jenisIcon(j) {
  const k = String(j || '').toUpperCase();
  const p = JENIS_IC[k] || (k.includes('BANNER') ? JENIS_IC.BANNER : k.includes('GERAI') ? JENIS_IC.GERAI : '');
  if (!p) return I.doc;
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

// Tajuk kumpulan jenis: ikon, nama jenis (huruf besar) dan bilangan. `kanan` untuk pautan "lagi" di hujung.
export function groupHead(jenis, info, kanan = '') {
  return `<div class="grp-h"><span class="grp-ic">${jenisIcon(jenis)}</span><span class="grp-n">${esc(jenis)}</span>${info ? `<span class="grp-c">${esc(info)}</span>` : ''}${kanan}</div>`;
}

// Satu baris permit: nama, jenis dan lokasi di kiri; status dan tarikh di kanan. Dipakai di Utama dan Cari.
// noJenis: jenis tidak diulang dalam baris bila senarai sudah dikumpul ikut jenis.
export function recordRow(r, { noJenis = false, tambahan = '' } = {}) {
  const cls = statusCls(r.status);
  const dim = r.status === 'DIPERBAHARUI' || r.status === 'SELESAI';
  const label = r.status === 'AKAN TAMAT' && r.baki != null ? `${r.baki} hari` : (STATUS[r.status] && STATUS[r.status].label) || r.status || '-';
  const lokasi = r.kawasan ? tcase(r.kawasan) : r.kedudukan ? tcase(r.kedudukan) : '';
  const qty = r.kuantiti && r.unitKuantiti ? `${r.kuantiti} ${r.unitKuantiti === 'lot' ? 'petak' : r.unitKuantiti}` : '';
  const sub = [noJenis ? r.id : scase(r.jenis), lokasi, qty].filter(Boolean).join(' · ');
  let bila = '';
  if (r.status === 'REKOD') bila = fmtMed(r.mula);
  else if (r.tempoh === 'SEKALI BAYAR' && !r.tamat) bila = 'Sekali bayar';
  else bila = fmtMed(r.tamat);
  return `<a class="row-i${dim ? ' dim' : ''}" href="#/permit/${encodeURIComponent(r.id)}">
    <span class="row-m"><span class="row-n">${esc(r.nama)}</span><span class="row-s">${esc(sub)}</span>${tambahan ? `<span class="row-s baru">${esc(tambahan)}</span>` : ''}</span>
    <span class="row-r"><span class="badge ${cls}">${esc(label)}</span>${bila ? `<span class="row-d">${esc(bila)}</span>` : ''}</span>
  </a>`;
}

let toastTimer;
// aksi: { label, fn } untuk butang dalam toast, contohnya "Batal" selepas rekod dialih ke Tong sampah.
export function toast(msg, kind = '', aksi = null) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${kind}${aksi ? ' aksi' : ''}`;
  if (aksi) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-b';
    b.textContent = aksi.label;
    b.addEventListener('click', () => {
      clearTimeout(toastTimer);
      el.className = 'toast';
      aksi.fn();
    }, { once: true });
    el.append(b);
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, aksi ? 8000 : kind === 'err' ? 5200 : 3200);
}

export function openSheet(html, onMount, onClose) {
  const root = document.getElementById('sheet-root');
  root.innerHTML = `<div class="sheet-backdrop" data-close></div><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grip" aria-hidden="true"></div>${html}</div>`;
  root.classList.add('open');
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    root.classList.remove('open');
    root.innerHTML = '';
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  const sheet = root.querySelector('.sheet');
  if (onMount) onMount(sheet, close);
  const f = sheet.querySelector('input, button:not([data-close])');
  if (f) f.focus({ preventScroll: true });
  return close;
}

export function busy(btn, on, text = 'Sebentar…') {
  if (!btn) return;
  if (on) {
    btn.dataset.label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spin" aria-hidden="true"></span>${esc(text)}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
  }
}

export function header(title, { back = '#/utama', right = '', sub = '' } = {}) {
  return `<header class="hbar">
    <a class="icon-btn" href="${back}" data-back aria-label="Kembali">${I.back}</a>
    <div class="hbar-t"><div class="hbar-title">${esc(title)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div>
    ${right}
  </header>`;
}

// Butang matahari/bulan: tukar antara mod gelap dan terang. Tindakan dipasang sekali dalam app.js (data-tema-togol).
export function temaBtn(cls = 'icon-btn tema-btn', label = false) {
  const t = window.ampTema ? window.ampTema.berkesan() : 'gelap';
  const ke = t === 'gelap' ? 'terang' : 'gelap';
  const ic = t === 'gelap' ? I.sun : I.moon;
  if (label) return `<button type="button" class="${cls}" data-tema-togol>${ic}<span>Mod ${ke}</span></button>`;
  return `<button type="button" class="${cls}" data-tema-togol aria-label="Tukar ke mod ${ke}" title="Tukar ke mod ${ke}">${ic}</button>`;
}

export function empty(title, text = '', action = '') {
  return `<div class="empty"><div class="empty-t">${esc(title)}</div>${text ? `<div class="sub">${esc(text)}</div>` : ''}${action}</div>`;
}

export function recordCard(r, { renewed } = {}) {
  const dim = r.status === 'DIPERBAHARUI' || r.status === 'SELESAI';
  let when = '';
  if (r.status === 'REKOD') when = r.mula ? `Direkod ${fmtDate(r.mula)}` : '';
  else if (r.tamat) {
    if (r.status === 'SAH' || r.status === 'AKAN TAMAT') when = `Tamat ${fmtDate(r.tamat)} · tinggal ${r.baki} hari`;
    else if (r.status === 'TAMAT') when = `Tamat ${fmtDate(r.tamat)} · ${Math.abs(r.baki)} hari lalu`;
    else when = `${r.status === 'SELESAI' ? 'Selesai' : 'Tamat'} ${fmtDate(r.tamat)}`;
  }
  const meta = [scase(r.jenis), r.noPermit || r.id, r.kawasan ? tcase(r.kawasan) : '', r.kuantiti ? `${r.kuantiti} ${r.unitKuantiti || ''}`.trim() : '']
    .filter(Boolean).map(esc).join(' · ');
  return `<a class="rcard${dim ? ' dim' : ''}" href="#/permit/${encodeURIComponent(r.id)}">
    <div class="rcard-top"><div class="rcard-name">${esc(r.nama)}</div>${badge(r.status)}</div>
    <div class="sub">${meta}</div>
    <div class="rcard-foot"><span>${esc(when)}</span>${r.idLama ? `<span class="violet">Pembaharuan ${esc(r.idLama)}</span>` : renewed ? `<span class="muted">Diperbaharui</span>` : ''}</div>
  </a>`;
}

export function stepper(name, label, value, { hint = '' } = {}) {
  const v = Number(value || 0);
  return `<div class="stepper${v ? ' on' : ''}" data-stepper="${name}">
    <div class="stepper-l">${esc(label)}${hint ? ` <span class="muted">· ${esc(hint)}</span>` : ''}</div>
    <div class="stepper-c">
      <button type="button" class="st-btn" data-step="-1" aria-label="Kurangkan ${esc(label)}">−</button>
      <output class="st-v" aria-live="polite">${v}</output>
      <button type="button" class="st-btn" data-step="1" aria-label="Tambah ${esc(label)}">+</button>
    </div>
  </div>`;
}

export function initials(name, email) {
  const s = String(name || email || '?').trim();
  return s.charAt(0).toUpperCase();
}

// Kongsi fail (cth. PDF ke WhatsApp) guna menu kongsi telefon; jika tidak disokong, muat turun.
export async function shareFile(blob, filename, text = '') {
  const file = new File([blob], filename, { type: blob.type || 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename, text });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancel';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return 'downloaded';
}

// Pemilih gambar. Input dilekatkan pada halaman dan dirujuk dari luar: input yang terapung boleh dibuang
// oleh telefon semasa kamera terbuka, lalu gambar yang diambil tidak sampai ke app.
let activeInput = null;
export function pickFile({ capture = true, multiple = false } = {}) {
  return new Promise((resolve) => {
    if (activeInput) activeInput.remove();
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    if (capture) inp.setAttribute('capture', 'environment');
    if (multiple) inp.multiple = true;
    inp.setAttribute('aria-hidden', 'true');
    inp.tabIndex = -1;
    inp.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.appendChild(inp);
    activeInput = inp;
    let done = false;
    const finish = (f) => {
      if (done) return;
      done = true;
      setTimeout(() => { inp.remove(); if (activeInput === inp) activeInput = null; }, 0);
      resolve(f);
    };
    inp.addEventListener('change', () => {
      const files = inp.files ? [...inp.files] : [];
      finish(multiple ? (files.length ? files : null) : files[0] || null);
    });
    inp.addEventListener('cancel', () => finish(null));
    inp.click();
  });
}

export function getLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Peranti ini tidak menyokong lokasi.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(`${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`),
      (e) => reject(new Error(e.code === 1 ? 'Akses lokasi ditolak. Benarkan lokasi untuk app ini.' : 'Lokasi tidak dapat dikesan. Cuba di kawasan terbuka.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  });
}
