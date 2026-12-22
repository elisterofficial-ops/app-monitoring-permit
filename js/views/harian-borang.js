// Borang Laporan harian: #/lapor (baharu, ?sumber=AKTIVITI untuk Aktiviti Harian) dan #/lapor/<kunci> (draf atau sunting).
// Borang disimpan sendiri sebagai draf dalam telefon. Hantar laporan: laporan beratur dalam telefon dan dihantar
// bila ada line, termasuk gambar.
import { I } from '../icons.js';
import { state, compressImage } from '../store.js';
import { toast, busy, openSheet, pickFile, getLocation } from '../ui.js';
import { esc, str, norm, debounce, fmtMed, fmtJam, isoDate, DAY } from '../util.js';
import { dariSiri } from '../tab.js';
import { UNDANG, KESALAHAN, cariKesalahan, seksyen } from '../kesalahan.js';
import { keBuffer, keBlob } from '../idb.js';
import {
  SUMBER, TINDAKAN, TB, PERANAN, MAKS_GAMBAR, laporanBaharu, cariLaporan, simpanDraf, buangDraf, senaraiKeluar, muatLaporan,
  laporanSemua, profil, simpanProfil, profilLengkap, lalaiProfil, calonKehadiran, ingatKehadiran, jenisAktivitiLama,
  lokasiLama, tujuanLama, senaraiAnggota, cariAnggota, perananSaya, hantarSemua, blobGambar, seksyenPendek, milikSaya, sediaPemilik,
} from '../harian.js';

// Draf yang sedang diisi tetapi belum disimpan ke telefon (borang baharu yang belum diubah).
const semasa = new Map();

const salin = (r) => JSON.parse(JSON.stringify({ ...r, gambar: [] }));

function laporanUntuk(ctx) {
  if (!ctx.arg) return null;
  if (semasa.has(ctx.arg)) return semasa.get(ctx.arg);
  const r = cariLaporan(ctx.arg);
  if (!r) return null;
  if (r._lokal) { semasa.set(r.kunci, r); return r; }
  // Sunting laporan yang sudah dihantar: salinan menjadi draf sehingga dihantar semula.
  const f = { ...salin(r), gambar: r.gambar.map((g) => ({ ...g })), _lokal: true, _status: 'draf', _sunting: true };
  semasa.set(f.kunci, f);
  return f;
}

const labelUU = (u) => u.penuh.replace('Pihak Berkuasa Tempatan', 'PBT');
const kosong = (f) => !f.lokasi && !f.tujuan && !f.penemuan && !f.jenisAktiviti && !f.kesalahan.length && !f.kesalahanLain && !f.gambar.length && !f.tindakan.length;
const senaraiPilihan = (id, list) => `<datalist id="${id}">${list.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;

function nilaiMasa(serial) {
  const d = dariSiri(serial);
  if (!d) return '';
  const p = (x) => String(x).padStart(2, '0');
  return `${isoDate(d)}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function dariNilaiMasa(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / DAY + 25569 : 0;
}

// Masa tempatan dalam medan UTC, seperti tarikh lain dalam app.
const jamTempatan = (ms) => {
  const n = new Date(ms);
  return fmtJam(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes())));
};

// ---------- Bahagian borang ----------

function bhgSumber(f) {
  return `<div class="fld"><span class="lbl" id="hb-sl">Sumber laporan</span>
    <div class="seg" role="radiogroup" aria-labelledby="hb-sl">
      ${Object.entries(SUMBER).map(([k, l]) => `<button type="button" role="radio" data-sumber="${k}" aria-checked="${f.sumber === k}">${l}</button>`).join('')}
    </div></div>`;
}

function bhgAuto(f) {
  const d = dariSiri(f.masa);
  return `<section class="hb-auto" aria-label="Diisi sendiri">
    <div class="hb-auto-h"><span class="lbl-k">Diisi sendiri</span><button type="button" class="link" data-profil>Tukar</button></div>
    <div class="hb-ai"><span class="hb-ak">Tarikh dan masa</span><span class="hb-av">${esc(d ? `${fmtMed(d)}, ${fmtJam(d)}` : '-')}<button type="button" class="mini" data-masa>Ubah</button></span></div>
    <div class="hb-masa" id="hb-masa" hidden><label class="lbl" for="hb-masa-i">Tarikh dan masa laporan</label><input type="datetime-local" id="hb-masa-i" class="inp" value="${esc(nilaiMasa(f.masa))}"></div>
    <div class="hb-ai"><span class="hb-ak">Disediakan oleh</span><span class="hb-av${f.oleh ? '' : ' muted'}" id="hb-oleh">${esc([f.oleh, f.jawatan].filter(Boolean).join(', ') || 'Belum diisi')}</span></div>
    <div class="hb-ai"><span class="hb-ak">Pasukan</span><span class="hb-av${f.pasukan ? '' : ' muted'}">${esc(f.pasukan || 'Belum diisi')}</span></div>
  </section>`;
}

function bhgLokasi(f) {
  const akt = f.sumber === 'AKTIVITI';
  return `${akt ? `<div class="fld"><label class="lbl" for="hb-jenis">Jenis aktiviti</label>
      <input id="hb-jenis" class="inp" data-k="jenisAktiviti" list="hb-jenis-l" value="${esc(f.jenisAktiviti)}" placeholder="Contoh: cat petak parkir, jaga event" autocomplete="off">
      ${senaraiPilihan('hb-jenis-l', jenisAktivitiLama())}
      <p class="hint">Tulis sendiri.</p></div>` : ''}
    <div class="fld"><label class="lbl" for="hb-lokasi">${akt ? 'Lokasi aktiviti' : 'Lokasi pemantauan'}</label>
      <input id="hb-lokasi" class="inp" data-k="lokasi" list="hb-lokasi-l" value="${esc(f.lokasi)}" placeholder="Contoh: deretan kedai Blok B, Jalan Utama" autocomplete="off">
      ${senaraiPilihan('hb-lokasi-l', lokasiLama())}
      <p class="hint">Taip sendiri.</p></div>
    <div class="hb-gps"><span class="ic-s">${I.locate}</span><span id="hb-gps-t">${f.koordinat ? `GPS diambil sendiri: ${esc(f.koordinat)}` : 'GPS belum diambil'}</span><button type="button" class="mini" data-gps>${f.koordinat ? 'Ambil semula' : 'Ambil GPS'}</button></div>
    ${akt ? '' : `<div class="fld"><label class="lbl" for="hb-tujuan">Tujuan pemantauan</label>
      <input id="hb-tujuan" class="inp" data-k="tujuan" list="hb-tujuan-l" value="${esc(f.tujuan)}" placeholder="Contoh: pemantauan iklan tanpa permit" autocomplete="off">
      ${senaraiPilihan('hb-tujuan-l', tujuanLama())}</div>`}`;
}

function bhgPenemuan(f) {
  const akt = f.sumber === 'AKTIVITI';
  return `<div class="fld"><label class="lbl" for="hb-pen">${akt ? 'Butiran aktiviti' : 'Keterangan pemantauan'}</label>
    <textarea id="hb-pen" class="inp" data-k="penemuan" rows="5" placeholder="${akt ? '1. Cat semula petak parkir…' : '1. Banner dipasang tanpa kebenaran…'}">${esc(f.penemuan)}</textarea>
    <p class="hint">Baris dan nombor kekal sama dalam PDF.</p></div>`;
}

function bhgKesalahan(f) {
  if (f.sumber === 'AKTIVITI') return '<p class="hb-nota">Kategori kesalahan dan Tindakan diisi Tidak Berkenaan untuk Aktiviti Harian.</p>';
  const dipilih = f.kesalahan.map((k) => {
    const x = cariKesalahan(k);
    const u = x && UNDANG.find((y) => y.kod === x.u);
    return `<div class="hb-kes"><span class="hb-kes-m"><span class="hb-kh">${esc(x ? `${u.label} · ${seksyenPendek(x.s)}` : k)}</span>${x ? `<span class="hb-kt">${esc(x.t)}</span>` : ''}</span>
      <button type="button" class="icon-btn sm" data-buang-kes="${esc(k)}" aria-label="Buang ${esc(k)}">${I.x}</button></div>`;
  }).join('');
  return `<div class="fld" id="hb-kes-f"><span class="lbl">Kategori kesalahan</span>
      <p class="hint hb-h0">Dari senarai undang-undang kecil. Boleh pilih lebih daripada satu.</p>
      <div class="hb-kess">${dipilih}</div>
      <button type="button" class="btn ghost wide dashed" data-pilih>${I.plus}<span>${f.kesalahan.length ? 'Tambah atau ubah kesalahan' : 'Tambah kesalahan'}</span></button></div>
    <div class="fld"><label class="lbl" for="hb-lain">Kesalahan lain</label>
      <textarea id="hb-lain" class="inp" data-k="kesalahanLain" rows="2" placeholder="Jika tiada dalam senarai">${esc(f.kesalahanLain)}</textarea></div>
    <div class="fld" id="hb-tin-f"><span class="lbl" id="hb-tl">Tindakan</span>
      <div class="hb-pil" role="group" aria-labelledby="hb-tl">${TINDAKAN.map((t) => {
    const on = f.tindakan.includes(t);
    return `<button type="button" class="hb-op${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" data-tin="${esc(t)}"><span class="hb-box">${on ? I.check : ''}</span>${esc(t)}</button>`;
  }).join('')}</div></div>`;
}

function barisHadir(f, b, i) {
  const on = f.kehadiran.some((x) => norm(x.nama) === norm(b.nama));
  const k = f.kehadiran.find((x) => norm(x.nama) === norm(b.nama));
  const per = (k && k.peranan) || b.peranan || 'Anggota';
  const ops = PERANAN.includes(per) ? PERANAN : [...PERANAN, per];
  return `<div class="hb-hr${on ? ' on' : ''}">
      <button type="button" class="hb-hn" role="checkbox" aria-checked="${on}" data-had="${i}"><span class="hb-box">${on ? I.check : ''}</span><span class="hb-nm">${esc(b.nama)}</span></button>
      <label class="sr" for="hb-per-${i}">Peranan ${esc(b.nama)}</label>
      <select class="sel hb-per" id="hb-per-${i}" data-per="${i}">${ops.map((p) => `<option${p === per ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>
    </div>`;
}

// Baris utama sentiasa dipapar. Anggota pasukan lain dipapar ikut pasukan bila dibuka, atau bila sudah ditanda.
function bhgKehadiran(f, baris, lihatLain) {
  const ditanda = (b) => f.kehadiran.some((x) => norm(x.nama) === norm(b.nama));
  const utama = baris.map((b, i) => [b, i]).filter(([b]) => !b.lain || ditanda(b));
  const lain = baris.map((b, i) => [b, i]).filter(([b]) => b.lain && !ditanda(b));
  const kump = new Map();
  lain.forEach(([b, i]) => {
    const k = b.pasukan || 'Lain-lain';
    if (!kump.has(k)) kump.set(k, []);
    kump.get(k).push([b, i]);
  });
  return `<div class="fld" id="hb-had-f"><span class="lbl">Kehadiran · ${f.kehadiran.length} orang</span>
    <div class="hb-had">${utama.map(([b, i]) => barisHadir(f, b, i)).join('')}</div>
    ${lain.length ? `<button type="button" class="btn ghost wide" data-lain aria-expanded="${lihatLain}">${lihatLain ? 'Sembunyi anggota lain' : `Anggota lain · ${lain.length} orang`}</button>
      ${lihatLain ? [...kump].map(([k, rows]) => `<div class="hb-hg"><span class="lbl-k">${esc(k)}</span><div class="hb-had">${rows.map(([b, i]) => barisHadir(f, b, i)).join('')}</div></div>`).join('') : ''}` : ''}
    <button type="button" class="btn ghost wide dashed" data-tambah-had>${I.plus}<span>Tambah nama atau agensi luar (contoh: PDRM)</span></button></div>`;
}

function bhgGambar(f) {
  const penuh = f.gambar.length >= MAKS_GAMBAR;
  return `<div class="fld" id="hb-gam-f"><span class="lbl">Gambar · ${f.gambar.length} daripada ${MAKS_GAMBAR}</span>
    ${f.gambar.length ? `<div class="hr-gal hb-gal">${f.gambar.map((g, i) => `<div class="hr-th" data-th="${i}"><span class="hr-thn">${i + 1}</span>
      <button type="button" class="hb-gx" data-buang-g="${i}" aria-label="Buang gambar ${i + 1}">${I.x}</button></div>`).join('')}</div>` : ''}
    ${penuh ? '<p class="hint">Had 10 gambar dicapai.</p>' : `<div class="grid2">
      <button type="button" class="btn ghost" data-kamera>${I.camera}<span>Ambil gambar</span></button>
      <button type="button" class="btn ghost" data-galeri>${I.image}<span>Dari galeri</span></button>
    </div>`}</div>`;
}

function isiBorang(f, baris, lihatLain) {
  return `${bhgSumber(f)}${bhgAuto(f)}${bhgLokasi(f)}${bhgPenemuan(f)}${bhgKesalahan(f)}${bhgKehadiran(f, baris, lihatLain)}${bhgGambar(f)}`;
}

// ---------- Pemilih kesalahan (skrin penuh) ----------

function pemilihKesalahan(awal) {
  return new Promise((resolve) => {
    const pilih = new Set(awal);
    let uu = 'Semua';
    let cari = '';
    const ov = document.createElement('div');
    ov.className = 'pk-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'pk-t');
    ov.innerHTML = `<div class="pk-in">
      <div class="pk-top">
        <button type="button" class="icon-btn" data-pk-tutup aria-label="Tutup tanpa simpan">${I.back}</button>
        <div class="grow"><div class="hbar-title" id="pk-t">Pilih kesalahan</div><div class="sub">${KESALAHAN.length} kesalahan · ${UNDANG.length} undang-undang</div></div>
        <button type="button" class="btn primary sm" data-pk-siap>Siap · <span id="pk-n">${pilih.size}</span></button>
      </div>
      <label class="pk-cari">${I.search}<span class="sr">Cari kesalahan</span><input id="pk-cari" type="search" placeholder="Cari kesalahan atau seksyen" autocomplete="off"></label>
      <div id="pk-dip"></div>
      <div><span class="lbl-k">Undang-undang</span><div class="chips pk-uu" role="group" aria-label="Tapis undang-undang">
        ${[['Semua', KESALAHAN.length], ...UNDANG.map((u) => [u.kod, u.bil, u.pendek])].map(([k, n, l]) => `<button type="button" class="chip${k === uu ? ' on' : ''}" data-uu="${k}" aria-pressed="${k === uu}">${esc(l || k)} <span class="muted">${n}</span></button>`).join('')}
      </div></div>
      <div id="pk-s" class="pk-s"></div>
    </div>`;
    const lukisDipilih = () => {
      ov.querySelector('#pk-n').textContent = pilih.size;
      ov.querySelector('#pk-dip').innerHTML = pilih.size ? `<div class="pk-dip"><span class="lbl-k">Dipilih (${pilih.size})</span><div class="chips">${[...pilih].map((k) => `<button type="button" class="chip on pk-dc" data-pk-buang="${esc(k)}" aria-label="Buang ${esc(k)}">${esc(k)}${I.x}</button>`).join('')}</div></div>` : '';
    };
    const lukisSenarai = () => {
      const kata = norm(cari) ? cari.toLowerCase().split(/\s+/).filter(Boolean) : [];
      const kump = UNDANG.filter((u) => uu === 'Semua' || u.kod === uu).map((u) => ({
        u,
        item: KESALAHAN.filter((x) => x.u === u.kod && kata.every((w) => `${x.s} ${x.t} ${u.pendek} ${u.label}`.toLowerCase().includes(w))),
      })).filter((g) => g.item.length);
      ov.querySelector('#pk-s').innerHTML = kump.length ? kump.map((g) => `<section class="pk-g"><div class="pk-gh"><span class="pk-gt">${esc(labelUU(g.u))}</span><span class="sub">${g.item.length} kesalahan</span></div>
        ${g.item.map((x) => {
    const on = pilih.has(x.kunci);
    return `<button type="button" class="pk-row${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" data-pk="${esc(x.kunci)}"><span class="hb-box">${on ? I.check : ''}</span><span class="pk-m"><span class="pk-sk">${esc(seksyen(x))}</span><span class="pk-tk">${esc(x.t)}</span></span></button>`;
  }).join('')}</section>`).join('') : '<div class="empty"><div class="empty-t">Tiada kesalahan sepadan</div><div class="sub">Cuba perkataan lain, atau tulis dalam Kesalahan lain.</div></div>';
    };
    let selesai = false;
    const tutup = (hasil) => {
      if (selesai) return;
      selesai = true;
      ov.remove();
      document.body.classList.remove('pk-buka');
      document.removeEventListener('keydown', kekunci);
      window.removeEventListener('hashchange', keluar);
      resolve(hasil);
    };
    const kekunci = (e) => { if (e.key === 'Escape') tutup(null); };
    const keluar = () => tutup(null);
    ov.addEventListener('click', (e) => {
      if (e.target.closest('[data-pk-tutup]')) { tutup(null); return; }
      if (e.target.closest('[data-pk-siap]')) { tutup([...pilih]); return; }
      const c = e.target.closest('[data-uu]');
      if (c) {
        uu = c.dataset.uu;
        ov.querySelectorAll('[data-uu]').forEach((b) => { b.classList.toggle('on', b === c); b.setAttribute('aria-pressed', String(b === c)); });
        lukisSenarai();
        ov.querySelector('#pk-s').scrollIntoView({ block: 'start' });
        return;
      }
      const b = e.target.closest('[data-pk-buang]');
      if (b) { pilih.delete(b.dataset.pkBuang); lukisDipilih(); lukisSenarai(); return; }
      const r = e.target.closest('[data-pk]');
      if (r) {
        const k = r.dataset.pk;
        if (pilih.has(k)) pilih.delete(k); else pilih.add(k);
        const on = pilih.has(k);
        r.classList.toggle('on', on);
        r.setAttribute('aria-checked', String(on));
        r.querySelector('.hb-box').innerHTML = on ? I.check : '';
        lukisDipilih();
      }
    });
    ov.querySelector('#pk-cari').addEventListener('input', debounce((e) => { cari = e.target.value; lukisSenarai(); }, 150));
    document.addEventListener('keydown', kekunci);
    window.addEventListener('hashchange', keluar);
    document.body.classList.add('pk-buka');
    document.body.append(ov);
    lukisDipilih();
    lukisSenarai();
    ov.querySelector('#pk-cari').focus({ preventScroll: true });
  });
}

// ---------- Profil penyedia ----------

function sheetProfil(onSimpan, wajib = false) {
  const p = { ...lalaiProfil(), ...profil() };
  const ang = senaraiAnggota();
  const pasukan = [...new Set([...ang.map((a) => a.pasukan), ...laporanSemua().map((r) => r.pasukan)].filter(Boolean))].slice(0, 20);
  openSheet(`<h2 class="h2">Maklumat penyedia laporan</h2>
    <p class="sub2">${wajib ? 'Isi sekali sahaja dalam telefon ini.' : 'Disimpan dalam telefon ini.'} Nama ini dicetak dalam PDF sebagai penyedia laporan.</p>
    <div class="fld"><label class="lbl" for="pf-nama">Nama penuh</label><input id="pf-nama" class="inp" list="pf-nama-l" autocomplete="off" value="${esc(p.nama)}">
      ${senaraiPilihan('pf-nama-l', ang.map((a) => a.nama))}
      ${ang.length ? '<p class="hint">Pilih nama dari senarai anggota. Jawatan dan pasukan diisi sendiri.</p>' : ''}</div>
    <div class="fld"><label class="lbl" for="pf-jaw">Jawatan</label><input id="pf-jaw" class="inp" value="${esc(p.jawatan)}" placeholder="Contoh: Pembantu Penguatkuasa"></div>
    <div class="fld"><label class="lbl" for="pf-pas">Pasukan</label><input id="pf-pas" class="inp" list="pf-pas-l" value="${esc(p.pasukan)}" placeholder="Contoh: Pasukan A" autocomplete="off">
      <datalist id="pf-pas-l">${pasukan.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div>
    <p class="err" id="pf-err" role="alert"></p>
    <button type="button" class="btn primary big" id="pf-ok">Simpan</button>`, (sheet, close) => {
    const nm = sheet.querySelector('#pf-nama');
    nm.addEventListener('input', () => {
      const a = cariAnggota(nm.value);
      if (!a) return;
      if (a.jawatan) sheet.querySelector('#pf-jaw').value = a.jawatan;
      if (a.pasukan) sheet.querySelector('#pf-pas').value = a.pasukan;
    });
    sheet.querySelector('#pf-ok').addEventListener('click', () => {
      const nama = sheet.querySelector('#pf-nama').value.trim().replace(/\s+/g, ' ');
      if (!nama) { sheet.querySelector('#pf-err').textContent = 'Isi nama penuh.'; sheet.querySelector('#pf-nama').focus(); return; }
      const lama = profil().nama || '';
      // Peranan yang diingat milik nama lama, jadi dibuang bila nama bertukar.
      const baru = simpanProfil({ nama, jawatan: sheet.querySelector('#pf-jaw').value.trim(), pasukan: sheet.querySelector('#pf-pas').value.trim(), ...(norm(lama) !== norm(nama) ? { peranan: '' } : {}) });
      close();
      onSimpan(baru, lama);
    });
  });
}

// ---------- Paparan ----------

function render(ctx) {
  const f = laporanUntuk(ctx);
  if (ctx.arg && !f) {
    return `<div class="page form-page"><header class="hbar"><a class="icon-btn" href="#/harian" aria-label="Kembali">${I.back}</a><div class="hbar-t"><div class="hbar-title">Laporan harian</div></div></header>
      <div id="hb-tiada"><div class="hr-muat"><span class="spin" aria-hidden="true"></span>Memuatkan laporan…</div></div></div>`;
  }
  const tajuk = f && f._sunting ? `Sunting ${f.id}` : 'Laporan baharu';
  return `<div class="page form-page hb-page">
    <header class="hbar">
      <a class="icon-btn" href="#/harian" data-back aria-label="Kembali">${I.back}</a>
      <div class="hbar-t"><div class="hbar-title">${esc(tajuk)}</div></div>
      <span class="hb-simpan sub" id="hb-simpan" aria-live="polite"></span>
    </header>
    <div class="hb-form" id="hb-form"></div>
    <div class="hb-bawah">
      <div class="grid2">
        <button type="button" class="btn ghost big" data-draf>Simpan draf</button>
        <button type="button" class="btn primary big" data-hantar>Hantar laporan</button>
      </div>
      <p class="hint center">Tiada line? Laporan disimpan dalam telefon dan dihantar sendiri bila ada line.</p>
      <button type="button" class="link danger center" data-buang>${f && f._sunting ? 'Batal sunting' : 'Buang draf'}</button>
    </div>
  </div>`;
}

function bind(el, ctx) {
  let f = laporanUntuk(ctx);
  if (ctx.arg && !f) {
    Promise.all([senaraiKeluar(), muatLaporan().catch(() => null)]).then(() => {
      if (laporanUntuk(ctx)) ctx.rerender();
      else {
        const x = el.querySelector('#hb-tiada');
        if (x) x.innerHTML = '<div class="empty"><div class="empty-t">Laporan tidak dijumpai</div><a class="btn ghost" href="#/harian">Ke senarai laporan</a></div>';
      }
    });
    return;
  }
  if (!ctx.arg) {
    const sumber = ctx.q.get('sumber') === 'AKTIVITI' ? 'AKTIVITI' : 'PEMANTAUAN';
    f = laporanBaharu(sumber);
    semasa.set(f.kunci, f);
    // Alamat tetap untuk draf ini, supaya lukis semula (contohnya tukar tema) tidak membuka borang baharu.
    history.replaceState(null, '', `#/lapor/${encodeURIComponent(f.kunci)}`);
  }
  if (f._sunting === true && !milikSaya({ ...f, _lokal: false })) {
    sediaPemilik().then(() => {
      if (!milikSaya({ ...f, _lokal: false })) { toast('Hanya penyedia laporan boleh menyuntingnya.', 'err'); semasa.delete(f.kunci); ctx.go(`#/lph/${encodeURIComponent(f.kunci)}`); }
    });
  }
  const form = el.querySelector('#hb-form');
  const tanda = el.querySelector('#hb-simpan');
  const urls = new Map();
  let diSimpan = !kosong(f) || !!f._ubah;
  // Baris Kehadiran ditetapkan sekali supaya susunannya tidak melompat semasa ditanda.
  const baris = [];
  let lihatLain = false;
  const tambahBaris = (nama, peranan, x = {}) => {
    if (!nama) return;
    const ada = baris.find((b) => norm(b.nama) === norm(nama));
    if (ada) { if (!x.lain) ada.lain = false; if (!ada.pasukan && x.pasukan) ada.pasukan = x.pasukan; return; }
    baris.push({ nama, peranan, pasukan: x.pasukan || '', lain: !!x.lain });
  };
  const isiCalon = () => {
    const c = calonKehadiran();
    c.filter((x) => !x.lain).slice(0, 30).forEach((x) => tambahBaris(x.nama, x.peranan, x));
    c.filter((x) => x.lain).forEach((x) => tambahBaris(x.nama, x.peranan, x));
  };
  f.kehadiran.forEach((k) => tambahBaris(k.nama, k.peranan));
  isiCalon();

  const simpan = async () => {
    if (!diSimpan && kosong(f)) return;
    diSimpan = true;
    try {
      await simpanDraf(f);
      tanda.textContent = 'Draf disimpan';
    } catch (e) {
      tanda.textContent = 'Draf belum disimpan';
      console.warn(e);
    }
  };
  const simpanLambat = debounce(simpan, 700);
  const ubah = () => { tanda.textContent = ''; simpanLambat(); };

  const pasangThumb = () => {
    form.querySelectorAll('[data-th]').forEach(async (t) => {
      const g = f.gambar[Number(t.dataset.th)];
      if (!g) return;
      let u = urls.get(g);
      if (!u) {
        try {
          const blob = g.buf ? keBlob(g) : await blobGambar(g);
          if (!blob) return;
          u = URL.createObjectURL(blob);
          urls.set(g, u);
        } catch { return; }
      }
      t.style.backgroundImage = `url("${u}")`;
      t.classList.add('ada');
    });
  };
  const lukis = () => {
    form.innerHTML = isiBorang(f, baris, lihatLain);
    pasangThumb();
  };
  // Lukis semula Kehadiran sahaja, supaya medan lain yang sedang ditaip tidak terganggu.
  const lukisHadir = () => {
    const x = form.querySelector('#hb-had-f');
    if (x) x.outerHTML = bhgKehadiran(f, baris, lihatLain);
  };
  lukis();
  // Senarai anggota dan laporan terkini dari Sheet (untuk calon Kehadiran dan cadangan lokasi).
  const bilAwal = baris.length;
  muatLaporan().then(() => { isiCalon(); if (baris.length !== bilAwal) lukisHadir(); }).catch(() => {});
  // Penyedia laporan sentiasa di atas senarai Kehadiran dan ditanda.
  const letakDiri = (p) => {
    f.oleh = p.nama; f.jawatan = p.jawatan; f.pasukan = p.pasukan;
    if (!f.kehadiran.some((k) => norm(k.nama) === norm(p.nama))) f.kehadiran.unshift({ nama: p.nama, peranan: perananSaya(p) });
    const i = baris.findIndex((b) => norm(b.nama) === norm(p.nama));
    const diri = i >= 0 ? baris.splice(i, 1)[0] : { nama: p.nama, peranan: perananSaya(p), pasukan: p.pasukan || '' };
    diri.lain = false;
    baris.unshift(diri);
    isiCalon();
  };
  if (!profilLengkap()) {
    sheetProfil((p) => { letakDiri(p); lukis(); ubah(); }, true);
  }

  const ambilGps = (b) => {
    const t = form.querySelector('#hb-gps-t');
    if (t) t.textContent = 'Mengambil GPS…';
    if (b) b.disabled = true;
    getLocation().then((k) => {
      f.koordinat = k;
      ubah();
    }).catch((e) => {
      if (b) toast(e.message, 'err');
    }).finally(() => {
      const tt = form.querySelector('#hb-gps-t');
      if (tt) tt.textContent = f.koordinat ? `GPS diambil sendiri: ${f.koordinat}` : 'GPS belum diambil';
      const bb = form.querySelector('[data-gps]');
      if (bb) { bb.disabled = false; bb.textContent = f.koordinat ? 'Ambil semula' : 'Ambil GPS'; }
    });
  };
  if (!f.koordinat && !f._sunting) ambilGps(null);

  const tambahGambar = async (files) => {
    if (!files) return;
    const list = (Array.isArray(files) ? files : [files]).slice(0, MAKS_GAMBAR - f.gambar.length);
    if (!list.length) return;
    tanda.textContent = 'Memproses gambar…';
    for (const file of list) {
      try {
        const blob = await compressImage(file, 1600, 0.8);
        f.gambar.push({ buf: await keBuffer(blob), type: 'image/jpeg', masaTeks: jamTempatan(file.lastModified || Date.now()) });
      } catch (e) {
        toast('Satu gambar tidak dapat dibuka.', 'err');
      }
    }
    if (Array.isArray(files) && files.length > list.length) toast(`Had ${MAKS_GAMBAR} gambar. ${files.length - list.length} gambar tidak dimasukkan.`);
    lukis();
    ubah();
  };

  form.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (k) { f[k] = e.target.value; ubah(); return; }
    if (e.target.id === 'hb-masa-i') {
      const v = dariNilaiMasa(e.target.value);
      if (v) { f.masa = v; ubah(); }
    }
  });
  form.addEventListener('change', (e) => {
    const k = e.target.dataset.k;
    if (k) { f[k] = e.target.value; ubah(); return; }
    if (e.target.id === 'hb-masa-i') { lukis(); return; }
    const per = e.target.dataset.per;
    if (per != null) {
      const b = baris[Number(per)];
      b.peranan = e.target.value;
      const ada = f.kehadiran.find((x) => norm(x.nama) === norm(b.nama));
      if (ada) { ada.peranan = e.target.value; ubah(); }
    }
  });
  form.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.sumber) {
      if (f.sumber !== b.dataset.sumber) { f.sumber = b.dataset.sumber; lukis(); ubah(); }
      return;
    }
    if (b.matches('[data-profil]')) {
      sheetProfil((p, lama) => {
        // Nama penyedia bertukar: nama lama tidak lagi ditanda (dan dibuang jika bukan dari senarai anggota).
        if (lama && norm(lama) !== norm(p.nama)) {
          f.kehadiran = f.kehadiran.filter((x) => norm(x.nama) !== norm(lama));
          const i = baris.findIndex((x) => norm(x.nama) === norm(lama));
          if (i >= 0 && !cariAnggota(lama)) baris.splice(i, 1);
        }
        letakDiri(p);
        lukis();
        ubah();
      });
      return;
    }
    if (b.matches('[data-masa]')) {
      const m = form.querySelector('#hb-masa');
      m.hidden = !m.hidden;
      if (!m.hidden) m.querySelector('input').focus();
      return;
    }
    if (b.matches('[data-gps]')) { ambilGps(b); return; }
    if (b.matches('[data-pilih]')) {
      const hasil = await pemilihKesalahan(f.kesalahan);
      if (hasil) { f.kesalahan = hasil; lukis(); ubah(); }
      return;
    }
    if (b.dataset.buangKes) {
      f.kesalahan = f.kesalahan.filter((k) => k !== b.dataset.buangKes);
      lukis();
      ubah();
      return;
    }
    if (b.dataset.tin) {
      const t = b.dataset.tin;
      if (f.tindakan.includes(t)) f.tindakan = f.tindakan.filter((x) => x !== t);
      else f.tindakan = t === TB ? [TB] : [...f.tindakan.filter((x) => x !== TB), t];
      f.tindakan.sort((a, c) => TINDAKAN.indexOf(a) - TINDAKAN.indexOf(c));
      lukis();
      ubah();
      return;
    }
    if (b.matches('[data-lain]')) { lihatLain = !lihatLain; lukisHadir(); return; }
    if (b.dataset.had != null) {
      const x = baris[Number(b.dataset.had)];
      const ada = f.kehadiran.some((y) => norm(y.nama) === norm(x.nama));
      const sel = form.querySelector(`#hb-per-${b.dataset.had}`);
      const ditanda = new Set(f.kehadiran.map((y) => norm(y.nama)));
      if (ada) ditanda.delete(norm(x.nama)); else ditanda.add(norm(x.nama));
      f.kehadiran = baris.filter((y) => ditanda.has(norm(y.nama))).map((y) => ({
        nama: y.nama,
        peranan: norm(y.nama) === norm(x.nama) ? (sel ? sel.value : y.peranan || 'Anggota') : (f.kehadiran.find((z) => norm(z.nama) === norm(y.nama)) || y).peranan || 'Anggota',
      }));
      lukisHadir();
      ubah();
      return;
    }
    if (b.matches('[data-tambah-had]')) {
      openSheet(`<h2 class="h2">Tambah kehadiran</h2>
        <div class="fld"><label class="lbl" for="th-nama">Nama atau agensi</label><input id="th-nama" class="inp" list="th-nama-l" autocomplete="off" placeholder="Contoh: Kpl. Ali (PDRM)">${senaraiPilihan('th-nama-l', senaraiAnggota().map((a) => a.nama))}</div>
        <div class="fld"><label class="lbl" for="th-per">Peranan</label><select id="th-per" class="inp">${PERANAN.map((p) => `<option${p === 'Anggota' ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
        <p class="err" id="th-err" role="alert"></p>
        <button type="button" class="btn primary big" id="th-ok">Tambah</button>`, (sheet, close) => {
        const nama = sheet.querySelector('#th-nama');
        nama.addEventListener('input', () => {
          if (/pdrm|polis|apm|bomba|jpj|kkm|jabatan|agensi/i.test(nama.value)) sheet.querySelector('#th-per').value = 'Agensi luar';
        });
        sheet.querySelector('#th-ok').addEventListener('click', () => {
          const n = nama.value.trim().replace(/\s+/g, ' ');
          if (!n) { sheet.querySelector('#th-err').textContent = 'Isi nama.'; nama.focus(); return; }
          const per = sheet.querySelector('#th-per').value;
          tambahBaris(n, per);
          const bb = baris.find((y) => norm(y.nama) === norm(n));
          if (bb) bb.lain = false;
          if (!f.kehadiran.some((y) => norm(y.nama) === norm(n))) f.kehadiran.push({ nama: n, peranan: per });
          close();
          lukis();
          ubah();
        });
      });
      return;
    }
    if (b.matches('[data-kamera]')) { tambahGambar(await pickFile({ capture: true })); return; }
    if (b.matches('[data-galeri]')) { tambahGambar(await pickFile({ capture: false, multiple: true })); return; }
    if (b.dataset.buangG != null) {
      const g = f.gambar[Number(b.dataset.buangG)];
      if (urls.has(g)) { URL.revokeObjectURL(urls.get(g)); urls.delete(g); }
      f.gambar.splice(Number(b.dataset.buangG), 1);
      lukis();
      ubah();
    }
  });

  const semak = () => {
    const salah = [];
    if (!f.oleh) salah.push(['[data-profil]', 'Isi maklumat penyedia laporan dahulu.']);
    if (f.sumber === 'AKTIVITI' && !f.jenisAktiviti.trim()) salah.push(['#hb-jenis', 'Isi jenis aktiviti.']);
    const akt = f.sumber === 'AKTIVITI';
    if (!str(f.lokasi).trim()) salah.push(['#hb-lokasi', akt ? 'Isi lokasi aktiviti.' : 'Isi lokasi pemantauan.']);
    if (!akt && !str(f.tujuan).trim()) salah.push(['#hb-tujuan', 'Isi tujuan pemantauan.']);
    if (!f.penemuan.trim()) salah.push(['#hb-pen', akt ? 'Isi butiran aktiviti.' : 'Isi keterangan pemantauan.']);
    if (f.sumber === 'PEMANTAUAN' && !f.tindakan.length) salah.push(['#hb-tin-f', 'Pilih tindakan. Pilih Tidak Berkenaan jika tiada tindakan.']);
    if (!f.kehadiran.length) salah.push(['#hb-had-f', 'Tanda sekurang-kurangnya seorang dalam Kehadiran.']);
    return salah;
  };

  el.querySelector('.hb-bawah').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-draf]')) {
      diSimpan = true;
      await simpan();
      toast('Draf disimpan dalam telefon.', 'ok');
      ctx.go('#/harian');
      return;
    }
    if (b.matches('[data-buang]')) {
      const teks = f._sunting ? 'Perubahan yang belum dihantar akan dibuang. Laporan asal tidak berubah.' : 'Draf ini akan dibuang dari telefon.';
      openSheet(`<h2 class="h2">${f._sunting ? 'Batal sunting?' : 'Buang draf?'}</h2><p class="sub2">${teks}</p>
        <div class="grid2"><button type="button" class="btn ghost" data-close>Kembali</button><button type="button" class="btn ghost danger" id="bd-ya">${f._sunting ? 'Batal sunting' : 'Buang'}</button></div>`, (sheet, close) => {
        sheet.querySelector('#bd-ya').addEventListener('click', async () => {
          semasa.delete(f.kunci);
          await buangDraf(f.kunci).catch(() => {});
          close();
          ctx.go(f._sunting ? `#/lph/${encodeURIComponent(f.kunci)}` : '#/harian');
        });
      });
      return;
    }
    if (b.matches('[data-hantar]')) {
      form.querySelectorAll('.err-f').forEach((x) => x.classList.remove('err-f'));
      const salah = semak();
      if (salah.length) {
        salah.forEach(([s]) => { const x = el.querySelector(s); if (x) x.classList.add('err-f'); });
        const x = el.querySelector(salah[0][0]);
        if (x) x.scrollIntoView({ block: 'center', behavior: 'smooth' });
        toast(salah[0][1], 'err');
        if (salah[0][0] === '[data-profil]') sheetProfil((p) => { letakDiri(p); lukis(); ubah(); }, true);
        return;
      }
      busy(b, true, 'Menyimpan…');
      try {
        f._status = 'hantar';
        f._ralat = '';
        ingatKehadiran(f.kehadiran);
        diSimpan = true;
        await simpanDraf(f);
        semasa.delete(f.kunci);
        ctx.go(`#/lph/${encodeURIComponent(f.kunci)}`);
        const x = await hantarSemua({ withAuth: ctx.withAuth });
        if (x.offline) toast('Tiada line. Laporan disimpan dalam telefon dan akan dihantar sendiri.', '');
        else if (x.gagal.some((r) => r.kunci === f.kunci)) toast((x.gagal.find((r) => r.kunci === f.kunci) || {})._ralat || 'Laporan belum dapat dihantar.', 'err');
      } catch (err) {
        busy(b, false);
        ctx.fail(err);
      }
    }
  });

  const t = setInterval(() => {
    if (document.body.contains(el)) return;
    clearInterval(t);
    urls.forEach((u) => URL.revokeObjectURL(u));
  }, 5000);
}

export default { nav: 'harian', hideNav: true, render, bind };
