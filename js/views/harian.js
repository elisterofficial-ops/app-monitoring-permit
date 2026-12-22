// Laporan harian: senarai laporan pasukan (#/harian) dan paparan satu laporan (#/lph/<kunci>).
// Data dimuat bila skrin dibuka dan disemak semula setiap minit semasa skrin ini dipaparkan.
import { I } from '../icons.js';
import { state } from '../store.js';
import { header, toast, busy, openSheet, shareFile, empty } from '../ui.js';
import { hasToken, AuthError } from '../google.js';
import { esc, tcase, dayName, fmtMed, fmtJam, fmtLong, mapsUrl, timeAgo } from '../util.js';
import { siriSekarang, dariSiri } from '../tab.js';
import {
  SUMBER, TB, laporanSemua, muatLaporan, masaDimuat, sudahDimuat, senaraiKeluar, keluarSemasa, cariLaporan, milikSaya,
  hantarSemua, padamLaporan, buangDraf, janaPdf, namaFail, blobGambar, kumpulanKesalahan, seksyenPendek, lokasiTeks,
  tarikhLaporan, sediaPemilik, SkripLama,
} from '../harian.js';
import { PautanError } from '../ketua.js';

const LANGKAH = 40;
const TAPIS = [['semua', 'Semua'], ['pemantauan', 'Pemantauan'], ['aktiviti', 'Aktiviti'], ['saya', 'Laporan saya']];

// Pengendali acara pada window dibuang bila skrin bertukar.
function dengar(el, nama, fn) {
  const h = () => { if (!document.body.contains(el)) { window.removeEventListener(nama, h); return; } fn(); };
  window.addEventListener(nama, h);
}

function hariLabel(d) {
  const kini = dariSiri(siriSekarang());
  const k = Date.UTC(kini.getUTCFullYear(), kini.getUTCMonth(), kini.getUTCDate());
  const x = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const beza = Math.round((k - x) / 86400000);
  const t = fmtMed(d);
  if (beza === 0) return `Hari ini · ${t}`;
  if (beza === 1) return `Semalam · ${t}`;
  return `${dayName(d)} · ${t}`;
}

const tagSumber = (r) => `<span class="hr-tag ${r.sumber === 'AKTIVITI' ? 'a' : 'p'}">${esc(SUMBER[r.sumber])}</span>`;

function chipTindakan(t) {
  const cls = t === 'Notis Amaran' ? 'amaran' : t === 'Kompaun' ? 'kompaun' : t === 'Sitaan' ? 'sita' : 'tb';
  return `<span class="hr-c ${cls}">${esc(t)}</span>`;
}

function chipsRingkas(r) {
  const out = [];
  if (r.sumber === 'PEMANTAUAN') {
    const n = r.kesalahan.length + (r.kesalahanLain ? 1 : 0);
    if (n === 1 && r.kesalahan.length) out.push(`<span class="hr-c">${esc(r.kesalahan[0])}</span>`);
    else if (n) out.push(`<span class="hr-c">${n} kesalahan</span>`);
    (r.tindakan.length ? r.tindakan : []).forEach((t) => out.push(chipTindakan(t)));
  } else {
    out.push(chipTindakan(TB));
  }
  return out.length ? `<span class="hr-cs">${out.join('')}</span>` : '';
}

function statusLokal(r) {
  if (!r._lokal) return '';
  if (r._status === 'draf') return '<span class="badge mute">Draf</span>';
  return `<span class="badge warn">${r._ralat && !/line/i.test(r._ralat) ? 'Belum dihantar' : 'Menunggu line'}</span>`;
}

function barisLaporan(r) {
  const d = tarikhLaporan(r);
  const pertama = (r.penemuan || '').split('\n').find((x) => x.trim()) || '';
  const ringkas = (r.sumber === 'AKTIVITI' && r.jenisAktiviti ? `${r.jenisAktiviti}${pertama ? ': ' : ''}` : '') + pertama;
  const oleh = milikSaya(r) ? 'Saya' : r.oleh || '-';
  const href = r._lokal && r._status === 'draf' ? `#/lapor/${encodeURIComponent(r.kunci)}` : `#/lph/${encodeURIComponent(r.kunci)}`;
  return `<a class="hr-row pn" href="${href}">
    <span class="hr-r1">${tagSumber(r)}<span class="hr-masa">${esc(d ? fmtJam(d) : '')}</span>${r.id ? `<span class="hr-id mono">${esc(r.id)}</span>` : ''}</span>
    <span class="hr-lok">${esc(lokasiTeks(r) || 'Lokasi belum diisi')}</span>
    ${ringkas ? `<span class="hr-ring">${esc(ringkas)}</span>` : ''}
    ${chipsRingkas(r)}
    <span class="hr-r3"><span>${esc(oleh)} · ${r.gambar.length} gambar</span>${statusLokal(r)}</span>
  </a>`;
}

// Gabung laporan dari Sheet dengan salinan dalam telefon (salinan telefon lebih baharu).
function gabung() {
  const lokal = keluarSemasa();
  const k = new Set(lokal.map((r) => r.kunci));
  return [...lokal, ...laporanSemua().filter((r) => !k.has(r.kunci))];
}

function tapis(rows, f) {
  if (f === 'pemantauan') return rows.filter((r) => r.sumber === 'PEMANTAUAN');
  if (f === 'aktiviti') return rows.filter((r) => r.sumber === 'AKTIVITI');
  if (f === 'saya') return rows.filter((r) => milikSaya(r));
  return rows;
}

function bannerBelum() {
  const belum = keluarSemasa().filter((r) => r._status === 'hantar');
  if (!belum.length) return '';
  const ralat = belum.map((r) => r._ralat).find((x) => x && !/line/i.test(x));
  const n = belum.length;
  const teks = !navigator.onLine || !ralat
    ? `${n} laporan belum dihantar kerana tiada line. Ia akan dihantar sendiri bila ada line.`
    : `${n} laporan belum dihantar. ${ralat}`;
  return `<div class="hr-banner" role="status"><span>${esc(teks)}</span><button type="button" class="btn ghost sm" data-hantar>Hantar sekarang</button></div>`;
}

function isiSenarai(f, had) {
  const semua = gabung();
  const draf = semua.filter((r) => r._lokal && r._status === 'draf');
  const lain = tapis(semua.filter((r) => !(r._lokal && r._status === 'draf')), f).sort((a, b) => b.masa - a.masa || (b.dicipta || 0) - (a.dicipta || 0));
  const kump = [];
  lain.slice(0, had).forEach((r) => {
    const d = tarikhLaporan(r);
    const label = d ? hariLabel(d) : 'Tanpa tarikh';
    if (!kump.length || kump[kump.length - 1].label !== label) kump.push({ label, items: [] });
    kump[kump.length - 1].items.push(r);
  });
  let html = '';
  if (draf.length && (f === 'semua' || f === 'saya')) {
    html += `<section class="hr-g"><h2 class="hr-gl lbl-k">Draf belum dihantar · ${draf.length}</h2>${draf.map(barisLaporan).join('')}</section>`;
  }
  html += kump.map((g) => `<section class="hr-g"><h2 class="hr-gl lbl-k">${esc(g.label)}</h2>${g.items.map(barisLaporan).join('')}</section>`).join('');
  if (lain.length > had) html += `<button type="button" class="btn ghost wide" data-lagi>Papar ${Math.min(LANGKAH, lain.length - had)} lagi (${lain.length - had} berbaki)</button>`;
  if (!html) {
    if (!sudahDimuat()) return '<div class="hr-muat"><span class="spin" aria-hidden="true"></span>Memuatkan laporan…</div>';
    const t = f === 'saya' ? 'Belum ada laporan awak' : f === 'semua' ? 'Belum ada laporan' : 'Tiada laporan jenis ini';
    return empty(t, 'Tekan Baharu untuk tulis laporan pemantauan atau aktiviti hari ini.');
  }
  return html;
}

function senaraiView(ctx) {
  const f = TAPIS.some(([k]) => k === ctx.q.get('f')) ? ctx.q.get('f') : 'semua';
  return `<div class="page hr-page">
    <header class="top">
      <div class="top-t"><span class="lbl-k">Monitoring System SDC</span><h1 class="h1">Laporan harian</h1></div>
      <a class="btn primary sm hr-baru" href="#/lapor" aria-label="Laporan baharu">${I.plus}<span>Baharu</span></a>
    </header>
    <div id="hr-banner">${bannerBelum()}</div>
    <div class="chips" role="group" aria-label="Tapis laporan">
      ${TAPIS.map(([k, l]) => `<a class="chip${f === k ? ' on' : ''}" href="#/harian${k === 'semua' ? '' : `?f=${k}`}"${f === k ? ' aria-current="true"' : ''}>${l}</a>`).join('')}
    </div>
    <div id="hr-isi" class="hr-isi">${isiSenarai(f, LANGKAH)}</div>
    <p class="sub center" id="hr-segar"></p>
  </div>`;
}

function bindSenarai(el, ctx) {
  const f = TAPIS.some(([k]) => k === ctx.q.get('f')) ? ctx.q.get('f') : 'semua';
  let had = LANGKAH;
  const isi = el.querySelector('#hr-isi');
  const segar = el.querySelector('#hr-segar');
  const lukis = () => {
    el.querySelector('#hr-banner').innerHTML = bannerBelum();
    isi.innerHTML = isiSenarai(f, had);
    const m = masaDimuat();
    segar.textContent = m ? `Dikemas kini ${timeAgo(m)}` : '';
  };
  dengar(el, 'amp-harian', lukis);
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-lagi]')) { had += LANGKAH; lukis(); return; }
    const b = e.target.closest('[data-hantar]');
    if (b) {
      busy(b, true, 'Menghantar…');
      try {
        const r = await hantarSemua({ withAuth: ctx.withAuth });
        if (r.offline) toast('Tiada line. Laporan akan dihantar sendiri bila ada line.');
        else if (r.gagal.length && !r.dihantar.length) toast(r.gagal[0]._ralat || 'Laporan belum dapat dihantar.', 'err');
      } catch (err) { ctx.fail(err); }
      busy(b, false);
      lukis();
    }
  });
  const muat = async (paksa = false) => {
    if (!document.body.contains(el) || document.hidden) return;
    if (!state.demo && !state.ketua && !hasToken()) {
      segar.textContent = 'Sesi Google tamat. Senarai tidak dikemas kini.';
      return;
    }
    try {
      await muatLaporan();
    } catch (err) {
      if (err instanceof PautanError) { ctx.keluarKetua(err.message); return; }
      if (err instanceof SkripLama) { segar.textContent = 'Skrip pautan belum dikemas kini untuk Laporan harian. Minta admin kemas kini skrip.'; return; }
      if (err instanceof AuthError) { segar.textContent = 'Sesi Google tamat. Senarai tidak dikemas kini.'; return; }
      if (paksa) segar.textContent = err.offline || !navigator.onLine ? 'Tiada line. Memaparkan laporan yang disimpan.' : `Laporan tidak dapat dimuatkan: ${err.message}`;
    }
  };
  senaraiKeluar().then(lukis);
  sediaPemilik().then(lukis).catch(() => {});
  muat(true);
  const t = setInterval(() => { if (!document.body.contains(el)) { clearInterval(t); return; } muat(); }, 60000);
  if (navigator.onLine && keluarSemasa().some((r) => r._status === 'hantar')) hantarSemua().catch(() => {});
}

// ---------- Paparan satu laporan ----------

function kv(k, v) {
  return v ? `<div class="hr-kv"><span class="hr-k">${esc(k)}</span><span class="hr-v">${v}</span></div>` : '';
}

function lihatView(ctx) {
  const r = cariLaporan(ctx.arg);
  if (!r) {
    return `<div class="page">${header('Laporan harian', { back: '#/harian' })}
      <div id="hr-tiada">${sudahDimuat() ? empty('Laporan tidak dijumpai', 'Mungkin sudah dipadam.') : '<div class="hr-muat"><span class="spin" aria-hidden="true"></span>Memuatkan laporan…</div>'}</div></div>`;
  }
  const d = tarikhLaporan(r);
  const akt = r.sumber === 'AKTIVITI';
  const dihantar = r.dicipta ? dariSiri(r.dicipta) : null;
  let status = '';
  if (r._lokal && r._status === 'hantar') status = `<span class="badge warn">${esc(r._ralat && !/line/i.test(r._ralat) ? 'Belum dihantar' : 'Menunggu line')}</span>`;
  else if (r._lokal) status = '<span class="badge mute">Draf</span>';
  else if (dihantar) {
    const ubah = r.dikemaskini ? dariSiri(r.dikemaskini) : null;
    const masa = (t) => `${esc(fmtMed(t))}, ${esc(fmtJam(t))}`;
    const hariSama = ubah && fmtMed(ubah) === fmtMed(dihantar);
    status = `<span class="hr-st">${I.check}Dihantar ${masa(dihantar)}${ubah ? ` · disunting ${hariSama ? esc(fmtJam(ubah)) : masa(ubah)}` : ''}</span>`;
  }
  const kump = kumpulanKesalahan(r);
  const milik = milikSaya(r);
  const peta = mapsUrl(r.koordinat);
  return `<div class="page hr-page">
    ${header(r.id || 'Laporan belum dihantar', { back: '#/harian' })}
    <div class="hr-head">${tagSumber(r)}${status}</div>
    ${r._lokal && r._ralat && r._status === 'hantar' ? `<div class="hr-banner"><span>${esc(r._ralat)}</span><button type="button" class="btn ghost sm" data-hantar>Hantar sekarang</button></div>` : ''}
    <section class="card hr-card">
      <div class="hr-tl">${esc(tcase(r.kawasan) || r.tempat || '-')}</div>
      ${r.kawasan && r.tempat ? `<div class="sub2">${esc(r.tempat)}</div>` : ''}
      ${akt ? kv('Jenis aktiviti', esc(r.jenisAktiviti || '-')) : ''}
      ${kv('Tarikh', esc(d ? `${fmtMed(d)}, ${fmtJam(d)}` : '-'))}
      ${kv('Disediakan oleh', esc([r.oleh, r.jawatan].filter(Boolean).join(', ') || '-'))}
      ${kv('Pasukan', esc(r.pasukan))}
      ${kv('GPS', r.koordinat ? `${esc(r.koordinat)}${peta ? ` · <a href="${esc(peta)}" target="_blank" rel="noopener">Buka peta</a>` : ''}` : '')}
    </section>
    <section class="card hr-card">
      <h2 class="lbl-k">${akt ? 'Butiran aktiviti' : 'Penemuan'}</h2>
      <p class="hr-teks">${esc(r.penemuan || '-')}</p>
    </section>
    ${akt ? '' : `<section class="card hr-card">
      <h2 class="lbl-k">Kategori kesalahan</h2>
      ${kump.length || r.kesalahanLain ? `<div class="hr-kes">${kump.map((g) => g.item.map((x) => `<div class="hr-ke"><span class="hr-kh">${esc(g.label)} · ${esc(seksyenPendek(x.s))}</span>${x.t ? `<span class="hr-kt">${esc(x.t)}</span>` : ''}</div>`).join('')).join('')}
        ${r.kesalahanLain ? `<div class="hr-ke"><span class="hr-kh">Kesalahan lain</span><span class="hr-kt">${esc(r.kesalahanLain)}</span></div>` : ''}</div>` : `<p class="hr-teks">${TB}</p>`}
    </section>
    <section class="card hr-card">
      <h2 class="lbl-k">Tindakan</h2>
      <div class="hr-cs">${(r.tindakan.length ? r.tindakan : [TB]).map(chipTindakan).join('')}</div>
    </section>`}
    <section class="card hr-card">
      <h2 class="lbl-k">Kehadiran · ${r.kehadiran.length} orang</h2>
      <ol class="hr-ol">${r.kehadiran.map((k) => `<li>${esc(k.nama)}${k.peranan ? ` <span class="muted">· ${esc(k.peranan)}</span>` : ''}</li>`).join('') || '<li>-</li>'}</ol>
    </section>
    <section class="card hr-card">
      <h2 class="lbl-k">Gambar · ${r.gambar.length}</h2>
      ${r.gambar.length ? `<div class="hr-gal">${r.gambar.map((g, i) => `<button type="button" class="hr-th" data-g="${i}" aria-label="Buka gambar ${i + 1}"><span class="hr-thn">${i + 1}</span></button>`).join('')}</div>` : '<p class="hr-teks">Tiada gambar.</p>'}
    </section>
    <div class="hr-acts">
      <button type="button" class="btn primary big" data-pdf>${I.doc}<span>Jana PDF</span></button>
      <button type="button" class="btn ghost big" data-kongsi>${I.wa}<span>Kongsi PDF ke WhatsApp</span></button>
    </div>
    ${milik ? `<div class="hr-milik">
      <p class="sub">${r._lokal && r._status === 'draf' ? 'Draf ini disimpan dalam telefon awak.' : 'Laporan awak sendiri, jadi boleh disunting atau dipadam.'}</p>
      <div class="grid2">
        <a class="btn ghost" href="#/lapor/${encodeURIComponent(r.kunci)}">${I.edit}<span>Sunting</span></a>
        <button type="button" class="btn ghost danger" data-padam>${I.trash}<span>Padam</span></button>
      </div>
    </div>` : ''}
  </div>`;
}

async function pasangGambar(el, r) {
  const urls = [];
  const btns = [...el.querySelectorAll('[data-g]')];
  for (const b of btns) {
    const g = r.gambar[Number(b.dataset.g)];
    try {
      const blob = await blobGambar(g);
      if (!blob || !document.body.contains(el)) continue;
      const u = URL.createObjectURL(blob);
      urls.push(u);
      b.style.backgroundImage = `url("${u}")`;
      b.dataset.url = u;
      b.classList.add('ada');
    } catch {
      b.classList.add('gagal');
    }
  }
  const t = setInterval(() => { if (!document.body.contains(el)) { clearInterval(t); urls.forEach((u) => URL.revokeObjectURL(u)); } }, 5000);
}

function bindLihat(el, ctx) {
  const r = cariLaporan(ctx.arg);
  if (!r) {
    senaraiKeluar().then(() => { if (cariLaporan(ctx.arg)) ctx.rerender(); });
    muatLaporan().then(() => ctx.rerender()).catch(() => {
      const x = el.querySelector('#hr-tiada');
      if (x) x.innerHTML = empty('Laporan tidak dijumpai', 'Semak line, kemudian buka semula senarai laporan.');
    });
    return;
  }
  sediaPemilik().then(() => { if (!el.querySelector('.hr-milik') && milikSaya(r)) ctx.rerender(); }).catch(() => {});
  pasangGambar(el, r);
  dengar(el, 'amp-harian', () => {
    const baru = cariLaporan(ctx.arg);
    if (!baru) { ctx.go('#/harian'); return; }
    if (baru !== r && (baru._status !== r._status || baru.id !== r.id || baru._ralat !== r._ralat)) ctx.rerender();
  });
  let pdf = null;
  const sedia = async (b) => {
    if (pdf) return pdf;
    busy(b, true, 'Menyediakan PDF…');
    try {
      pdf = await janaPdf(r);
      return pdf;
    } finally {
      busy(b, false);
    }
  };
  el.addEventListener('click', async (e) => {
    const th = e.target.closest('[data-g]');
    if (th) {
      if (!th.dataset.url) { toast(th.classList.contains('gagal') ? 'Gambar tidak dapat dimuatkan.' : 'Gambar sedang dimuatkan…'); return; }
      const i = Number(th.dataset.g);
      const g = r.gambar[i];
      openSheet(`<h2 class="h2">Gambar ${i + 1}${g.masaTeks ? ` · ${esc(g.masaTeks)}` : ''}</h2><img class="hr-besar" src="${th.dataset.url}" alt="Gambar ${i + 1}"><button type="button" class="btn ghost wide" data-close>Tutup</button>`);
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    try {
      if (b.matches('[data-pdf]')) {
        const blob = await sedia(b);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = namaFail(r);
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      } else if (b.matches('[data-kongsi]')) {
        const blob = await sedia(b);
        const d = tarikhLaporan(r);
        const hasil = await shareFile(blob, namaFail(r), `${r.id || 'Laporan'} · ${SUMBER[r.sumber]} · ${d ? fmtLong(d) : ''}`);
        if (hasil === 'downloaded') toast('PDF dimuat turun. Kongsi fail itu dari WhatsApp.', '');
      } else if (b.matches('[data-hantar]')) {
        busy(b, true, 'Menghantar…');
        const x = await hantarSemua({ withAuth: ctx.withAuth });
        busy(b, false);
        if (x.offline) toast('Tiada line. Laporan akan dihantar sendiri bila ada line.');
      } else if (b.matches('[data-padam]')) {
        padamSheet(r, ctx);
      }
    } catch (err) {
      busy(b, false);
      ctx.fail(err);
    }
  });
}

function padamSheet(r, ctx) {
  const draf = r._lokal && (r._status === 'draf' || !r.id);
  openSheet(`<h2 class="h2">Padam laporan ${esc(r.id || 'ini')}?</h2>
    <p class="sub2">${draf ? 'Draf ini akan dibuang dari telefon awak.' : 'Laporan ini akan hilang dari senarai pasukan. Rekodnya masih ada dalam Sheet untuk admin.'}</p>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button type="button" class="btn ghost danger" id="hr-ya">${I.trash}<span>Padam</span></button></div>`,
  (sheet, close) => {
    const b = sheet.querySelector('#hr-ya');
    b.addEventListener('click', async () => {
      busy(b, true, 'Memadam…');
      try {
        if (draf && !laporanSemua().some((x) => x.kunci === r.kunci)) await buangDraf(r.kunci);
        else await ctx.withAuth(() => padamLaporan(r));
        close();
        toast('Laporan dipadam.', 'ok');
        ctx.go('#/harian');
      } catch (err) {
        busy(b, false);
        ctx.fail(err);
      }
    });
  });
}

export default {
  nav: 'harian',
  render: (ctx) => (ctx.name === 'lph' ? lihatView(ctx) : senaraiView(ctx)),
  bind: (el, ctx) => (ctx.name === 'lph' ? bindLihat(el, ctx) : bindSenarai(el, ctx)),
};

