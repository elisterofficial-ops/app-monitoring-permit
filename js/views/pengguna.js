// Pengguna app (admin sahaja): senarai dalam TETAPAN, tambah, tukar peranan, buang, dan semak akses Sheet.
import { I } from '../icons.js';
import { esc, tcase } from '../util.js';
import { state, bolehUbahTetapan } from '../store.js';
import { header, toast, busy, openSheet, initials } from '../ui.js';
import {
  PERANAN, perananInfo, AKSES_LABEL, semakAkses, isuAkses, semakKunci, tambahPengguna, ubahPengguna, betulkanAkses, buangPengguna,
  kunciSemulaLog, pautanApp, GCLOUD_AUDIENCE,
} from '../akses.js';

let semak = null; // keputusan semakAkses terakhir (dikekalkan antara lukisan semula)
let kunci = null;
let masaSemak = 0; // disemak semula bila halaman dibuka selepas 30 saat, supaya perkongsian yang diubah di Drive turut kelihatan

const namaPapar = (u) => (u.nama ? tcase(u.nama) : u.email);
// Emel panjang dipecah selepas @ di skrin sempit, bukan di tengah perkataan.
const emelPapar = (e) => esc(e).replace('@', '@<wbr>');

function barisPengguna(u, boleh) {
  const info = perananInfo(u.peranan);
  const isu = isuAkses(u, semak);
  // Pil sudah menunjukkan peranan, jadi baris ketiga hanya untuk masalah akses.
  const s = isu.length ? isu[0] + (isu.length > 1 ? ` (+${isu.length - 1})` : '') : '';
  const tag = boleh ? 'button type="button"' : 'div';
  return `<${tag} class="row-i pg-i" data-u="${esc(u.email)}">
    <span class="avatar" aria-hidden="true">${esc(initials(u.nama, u.email))}</span>
    <span class="row-m"><span class="row-n">${esc(namaPapar(u))}</span><span class="row-s">${emelPapar(u.email)}</span>
      ${s ? `<span class="row-s amber">${esc(s)}</span>` : ''}</span>
    <span class="row-r"><span class="pill${u.peranan === 'KETUA' ? '' : ' ok'}">${esc(info.label)}</span></span>${boleh ? I.chevron : ''}
  </${tag.split(' ')[0]}>`;
}

function kadKunci() {
  let isi;
  if (!kunci) isi = '<p class="sub2">Menyemak kunci Sheet…</p>';
  else if (kunci.ralat) isi = `<p class="sub2">${esc(kunci.ralat)}</p>`;
  else if (!kunci.longgar.length) isi = `<div class="drow"><span class="dl">Status</span><span class="dv"><span class="pill ok">Dikunci kepada pemilik</span></span></div>`;
  else {
    isi = `<div class="drow"><span class="dl">Status</span><span class="dv"><span class="pill warn">${kunci.longgar.length} kunci terbuka</span></span></div>
      <p class="sub2">Google menambah setiap editor baharu ke semua kunci. Kunci semula supaya hanya pemilik boleh ubah TETAPAN dan lajur automatik.</p>
      <div class="row-btns"><button type="button" class="btn primary sm" id="pg-kunci">${I.check}Kunci semula</button></div>`;
  }
  return `<section class="card" id="pg-kad-kunci"><h2 class="h2">Kunci Sheet</h2>
    <p class="sub2">TETAPAN, DASHBOARD, CARI serta tajuk dan lajur automatik DAFTAR hanya boleh diubah oleh pemilik Sheet.</p>${isi}</section>`;
}

function kadPanduan() {
  return `<section class="card">
    <h2 class="h2">Cara pengguna baharu mula guna app</h2>
    <ol class="pg-ol">
      <li><b>Tambah pengguna di sini.</b> App menyenaraikan emelnya dalam TETAPAN dan berkongsi Google Sheet serta folder gambar dengannya.</li>
      <li><b>Tambah emelnya sebagai test user di Google Cloud.</b> Google Auth Platform, kemudian Audience, kemudian Add users. Langkah ini perlu dibuat sendiri kerana Google tidak membenarkan app melakukannya.</li>
      <li><b>Hantar pautan app kepadanya.</b> Pautan ini terus membuka Sheet permit selepas dia log masuk.</li>
    </ol>
    <div class="row-btns">
      <a class="btn ghost sm" href="${GCLOUD_AUDIENCE}" target="_blank" rel="noopener">${I.ext}Buka Google Cloud</a>
      <button type="button" class="btn ghost sm" id="pg-pautan">${I.copy}Salin pautan app</button>
    </div>
  </section>`;
}

async function salin(teks, mesej) {
  try { await navigator.clipboard.writeText(teks); toast(mesej, 'ok'); } catch { window.prompt('Salin:', teks); }
}

function pilihPeranan(nilai) {
  return Object.entries(PERANAN).map(([k, v]) => `<label class="pg-opt"><input type="radio" name="pg-p" value="${k}"${k === nilai ? ' checked' : ''}>
    <span><b>${esc(v.label)}</b><span class="sub">${esc(v.sub)}</span></span></label>`).join('');
}

// Ringkasan selepas tambah: apa yang app sudah buat, dan langkah Google Cloud yang tinggal.
function bukaSiap(h) {
  const u = h.u;
  const info = perananInfo(u.peranan);
  openSheet(`<h2 class="h2">${esc(namaPapar(u))} ditambah</h2>
    <div class="note ok"><div class="note-t">${I.check}Siap dibuat oleh app</div>
      <div class="sub">Disenaraikan dalam TETAPAN sebagai ${esc(info.label.toLowerCase())}.${h.kongsi.length ? ` ${esc(h.kongsi.join(' dan '))} dikongsi.` : ''}${h.kunci ? ` ${h.kunci} kunci Sheet dikembalikan kepada pemilik sahaja.` : ''}</div></div>
    ${h.gagal ? `<div class="note warn"><div class="note-t">${I.alert}Perkongsian belum berjaya</div><div class="sub">${esc(h.gagal)} Buka pengguna ini dan tekan Betulkan akses.</div></div>` : ''}
    <div class="note warn"><div class="note-t">${I.alert}Langkah terakhir, perlu dibuat sendiri</div>
      <div class="sub">Tambah ${esc(u.email)} sebagai test user di Google Cloud: Google Auth Platform, kemudian Audience, kemudian Add users. Tanpa langkah ini dia tidak dapat log masuk.</div>
      <div class="row-btns">
        <button type="button" class="btn ghost sm" id="sp-emel">${I.copy}Salin emel</button>
        <a class="btn ghost sm" href="${GCLOUD_AUDIENCE}" target="_blank" rel="noopener">${I.ext}Buka Google Cloud</a>
      </div></div>
    <button type="button" class="btn ghost sm" id="sp-pautan">${I.copy}Salin pautan app untuk dihantar</button>
    <button type="button" class="btn primary big" data-close>Selesai</button>`, (sheet) => {
    sheet.querySelector('#sp-emel').addEventListener('click', () => salin(u.email, 'Emel disalin.'));
    sheet.querySelector('#sp-pautan').addEventListener('click', () => salin(pautanApp(), 'Pautan app disalin.'));
  });
}

function bukaTambah(ctx) {
  openSheet(`<h2 class="h2">Tambah pengguna</h2>
    <div class="fld"><label class="lbl" for="pg-e">Emel Google</label><input id="pg-e" class="inp" type="email" inputmode="email" autocomplete="off" placeholder="nama@gmail.com"></div>
    <div class="fld"><label class="lbl" for="pg-n">Nama</label><input id="pg-n" class="inp" autocomplete="off" placeholder="Nama penuh"></div>
    <div class="fld"><span class="lbl">Peranan</span><div class="pg-opts">${pilihPeranan('FOCAL PERSON')}</div></div>
    <label class="ck"><input type="checkbox" id="pg-j" checked><span>Hantar emel jemputan Google bersama pautan app</span></label>
    <p class="hint">App akan menyenaraikan emel ini dalam TETAPAN dan berkongsi Google Sheet serta folder gambar. Satu langkah di Google Cloud perlu dibuat sendiri selepas itu.</p>
    <button type="button" class="btn primary big" id="pg-ok">${I.plus}Tambah pengguna</button>
    <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet, close) => {
    const b = sheet.querySelector('#pg-ok');
    b.addEventListener('click', async () => {
      const email = sheet.querySelector('#pg-e').value.trim();
      const nama = sheet.querySelector('#pg-n').value.trim();
      const peranan = sheet.querySelector('input[name="pg-p"]:checked').value;
      if (!email) { toast('Isi emel Google pengguna.', 'err'); return; }
      busy(b, true, 'Menambah dan berkongsi…');
      try {
        const h = await ctx.withAuth(() => tambahPengguna({ email, nama, peranan }, { notify: sheet.querySelector('#pg-j').checked }));
        close();
        semak = null; kunci = null;
        ctx.rerender();
        bukaSiap(h);
      } catch (err) { busy(b, false); ctx.fail(err); }
    });
  });
}

function bukaUbah(ctx, u) {
  const info = perananInfo(u.peranan);
  const isu = isuAkses(u, semak);
  const a = semak ? semak.akses.get(u.email) || {} : null;
  const aksesRow = (key, nama) => (semak && semak.fail.includes(key)
    ? `<div class="drow"><span class="dl">${nama}</span><span class="dv">${a[key] ? esc(AKSES_LABEL[a[key]] || a[key]) : '<span class="pill warn">Tiada akses</span>'}</span></div>` : '');
  openSheet(`<h2 class="h2">${esc(namaPapar(u))}</h2>
    <div class="sub">${esc(u.email)} · ${esc(info.label)}</div>
    ${semak ? `<div>${aksesRow('sheet', 'Google Sheet')}${aksesRow('gambar', 'Folder gambar')}</div>` : ''}
    ${isu.length ? `<div class="note warn"><div class="note-t">${I.alert}Akses belum betul</div><div class="sub">${esc(isu.join('. '))}.</div>
      <div class="row-btns"><button type="button" class="btn primary sm" id="pu-betul">${I.check}Betulkan akses</button></div></div>` : ''}
    <div class="fld"><label class="lbl" for="pu-n">Nama</label><input id="pu-n" class="inp" autocomplete="off" value="${esc(u.nama)}"></div>
    <div class="fld"><span class="lbl">Peranan</span><div class="pg-opts">${pilihPeranan(PERANAN[u.peranan] ? u.peranan : 'FOCAL PERSON')}</div></div>
    <button type="button" class="btn primary big" id="pu-ok">Simpan</button>
    <button type="button" class="btn ghost wide danger" id="pu-buang">${I.trash}Buang pengguna</button>
    <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet, close) => {
    const jalan = async (btn, teks, fn, msg) => {
      busy(btn, true, teks);
      try {
        const h = await ctx.withAuth(fn);
        close();
        semak = null; kunci = null;
        ctx.rerender();
        if (h && h.gagal) toast(`Disimpan, tetapi ${h.gagal}`, 'err'); else toast(msg, 'ok');
      } catch (err) { busy(btn, false); ctx.fail(err); }
    };
    const bt = sheet.querySelector('#pu-betul');
    if (bt) bt.addEventListener('click', () => jalan(bt, 'Berkongsi…', () => betulkanAkses(u), 'Akses dibetulkan.'));
    const ok = sheet.querySelector('#pu-ok');
    ok.addEventListener('click', () => {
      const nama = sheet.querySelector('#pu-n').value.trim();
      const peranan = sheet.querySelector('input[name="pg-p"]:checked').value;
      if (nama.toUpperCase() === u.nama && peranan === u.peranan) { close(); return; }
      jalan(ok, 'Menyimpan…', () => ubahPengguna(u.email, { nama, peranan }), 'Pengguna dikemas kini.');
    });
    const bb = sheet.querySelector('#pu-buang');
    bb.addEventListener('click', () => {
      if (bb.dataset.sah !== '1') {
        bb.dataset.sah = '1';
        bb.innerHTML = `${I.trash}Tekan sekali lagi untuk buang`;
        const p = document.createElement('p');
        p.className = 'hint';
        p.textContent = `${namaPapar(u)} akan dibuang dari TETAPAN dan akses Google Sheet serta folder dikeluarkan. Dia tidak lagi boleh log masuk app. Emel test user di Google Cloud boleh dibuang sendiri jika mahu.`;
        bb.after(p);
        return;
      }
      jalan(bb, 'Membuang…', () => buangPengguna(u), `${namaPapar(u)} dibuang.`);
    });
  });
}

export default {
  nav: 'pengguna',
  render() {
    const boleh = bolehUbahTetapan();
    const users = [...state.tetapan.users].sort((a, b) => (a.peranan === 'KETUA') - (b.peranan === 'KETUA') || namaPapar(a).localeCompare(namaPapar(b)));
    const fp = users.filter((u) => u.peranan !== 'KETUA').length;
    return `<div class="page">
      ${header('Pengguna', { back: '#/profil', sub: `${users.length + 1} orang boleh log masuk · ${fp} focal person` })}
      ${boleh ? '' : '<div class="note info"><div class="sub">Hanya pemilik Google Sheet boleh tambah, ubah atau buang pengguna.</div></div>'}
      <section class="rows" aria-labelledby="pg-h">
        <div class="rows-h"><h2 class="h2" id="pg-h">Pengguna app</h2><span class="sub">${users.length + 1}</span></div>
        <div class="row-i pg-i"><span class="avatar" aria-hidden="true">${esc(initials('', state.ownerEmail))}</span>
          <span class="row-m"><span class="row-n">Pemilik Sheet</span><span class="row-s">${emelPapar(state.ownerEmail || '-')}</span></span>
          <span class="row-r"><span class="pill cyan">Admin</span></span></div>
        ${users.map((u) => barisPengguna(u, boleh)).join('')}
      </section>
      ${boleh ? `<button type="button" class="btn primary big" id="pg-tambah">${I.plus}Tambah pengguna</button>` : ''}
      ${boleh ? kadKunci() : ''}
      ${kadPanduan()}
    </div>`;
  },
  bind(el, ctx) {
    const boleh = bolehUbahTetapan();
    el.querySelector('#pg-pautan').addEventListener('click', () => salin(pautanApp(), 'Pautan app disalin.'));
    if (!boleh) return;
    el.querySelector('#pg-tambah').addEventListener('click', () => bukaTambah(ctx));
    el.addEventListener('click', async (e) => {
      const r = e.target.closest('[data-u]');
      if (r) {
        const u = state.tetapan.users.find((x) => x.email === r.dataset.u);
        if (u) bukaUbah(ctx, u);
        return;
      }
      const k = e.target.closest('#pg-kunci');
      if (k) {
        busy(k, true, 'Mengunci…');
        try {
          const n = await ctx.withAuth(kunciSemulaLog);
          kunci = null;
          toast(n ? `${n} kunci dikembalikan kepada pemilik sahaja.` : 'Semua kunci sudah betul.', 'ok');
          ctx.rerender();
        } catch (err) { busy(k, false); ctx.fail(err); }
      }
    });
    // Semak akses dan kunci di belakang, kemudian lukis semula sekali.
    if (!semak || !kunci || Date.now() - masaSemak > 30000) {
      masaSemak = Date.now();
      Promise.all([
        ctx.withAuth(semakAkses),
        ctx.withAuth(semakKunci).catch((err) => ({ ralat: err.message || 'Kunci Sheet tidak dapat disemak.', longgar: [] })),
      ]).then(([s, k]) => {
        semak = s; kunci = k; masaSemak = Date.now();
        if (el.isConnected && !document.querySelector('#sheet-root.open')) ctx.rerender();
      }).catch((err) => { if (el.isConnected) ctx.fail(err); });
    }
  },
};
