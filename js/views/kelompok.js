// Imbas berkelompok: pilih banyak gambar permit, teks dibaca satu demi satu di belakang,
// kemudian setiap gambar dibuka dalam borang untuk disemak dan disimpan.
import { I } from '../icons.js';
import { esc, fmtMed, scase } from '../util.js';
import { header, toast, pickFile } from '../ui.js';
import { hasToken, AuthError } from '../google.js';
import { draft, askMatch, kelompok, tambahKelompok, jalankanKelompok, buangKelompok } from './scan.js';

const STATUS = {
  menunggu: ['mute', 'Menunggu'],
  membaca: ['warn', 'Sedang membaca'],
  sedia: ['ok', 'Sedia disemak'],
  ralat: ['bad', 'Gagal dibaca'],
  disimpan: ['mute', 'Disimpan'],
};

function item(it) {
  const d = it.d;
  const f = (d && d.fields) || {};
  const [cls, label] = STATUS[it.status];
  const tajuk = f.nama || (it.status === 'sedia' ? 'Nama tidak dapat dibaca' : it.nama || 'Gambar permit');
  const sub = it.status === 'ralat' ? it.ralat
    : [f.jenis ? scase(f.jenis) : '', f.noPermit || '', f.mula ? `${fmtMed(f.mula)}${f.tamat ? ` hingga ${fmtMed(f.tamat)}` : ''}` : '', d && d.match ? `mungkin ${d.match.r.id}` : '']
      .filter(Boolean).join(' · ');
  let aksi = '';
  if (it.status === 'sedia') aksi = `<button type="button" class="btn primary sm" data-semak="${it.k}">${I.edit}Semak dan simpan</button>`;
  else if (it.status === 'disimpan') aksi = `<a class="btn ghost sm" href="#/permit/${encodeURIComponent(it.idBaru)}">Buka ${esc(it.idBaru)}</a>`;
  else if (it.status === 'ralat') aksi = `<button type="button" class="btn ghost sm" data-ulang="${it.k}">${I.refresh}Cuba lagi</button>`;
  return `<div class="kl-i${it.status === 'disimpan' ? ' dim' : ''}">
    ${d && d.thumb ? `<img class="kl-t" src="${d.thumb}" alt="" width="56" height="56">` : `<span class="kl-t kl-t0" aria-hidden="true">${I.image}</span>`}
    <div class="kl-m"><span class="kl-n">${esc(tajuk)}</span><span class="sub">${esc(sub || (it.status === 'membaca' ? 'Membaca teks permit…' : ''))}</span></div>
    <span class="pill ${cls}">${it.status === 'membaca' ? '<span class="spin" aria-hidden="true"></span> ' : ''}${label}</span>
    <div class="kl-a">${aksi}${it.status !== 'membaca' ? `<button type="button" class="link" data-buang="${it.k}" aria-label="Buang dari senarai">Buang</button>` : ''}</div>
  </div>`;
}

function senarai() {
  const L = kelompok.items;
  if (!L.length) return '<div class="rows-empty">Belum ada gambar. Pilih gambar permit dari galeri untuk mula.</div>';
  const kira = (s) => L.filter((x) => x.status === s).length;
  const ringkas = [`${L.length} gambar`, kira('sedia') ? `${kira('sedia')} sedia disemak` : '', kira('disimpan') ? `${kira('disimpan')} disimpan` : '',
    kira('menunggu') + kira('membaca') ? `${kira('menunggu') + kira('membaca')} belum dibaca` : '', kira('ralat') ? `${kira('ralat')} gagal` : '']
    .filter(Boolean).join(' · ');
  return `<div class="rows-h"><h2 class="h2">Senarai gambar</h2><span class="sub">${esc(ringkas)}</span></div>${L.map(item).join('')}
    ${kira('disimpan') ? '<button type="button" class="btn ghost wide" id="kl-bersih">Buang yang sudah disimpan dari senarai</button>' : ''}`;
}

export default {
  nav: 'tambah',
  hideNav: true,
  render() {
    return `<div class="page wide">
      ${header('Imbas berkelompok', { back: '#/tambah', sub: 'Banyak gambar permit sekaligus' })}
      <section class="card">
        <div class="row-btns">
          <button type="button" class="btn primary" id="kl-galeri">${I.image}Pilih gambar dari galeri</button>
          <button type="button" class="btn ghost" id="kl-kamera">${I.camera}Ambil gambar</button>
        </div>
        <p class="sub2" style="margin:0">Teks dibaca satu gambar pada satu masa. Gambar disimpan ke Drive sebagai permit asal selepas dibaca. Senarai ini kekal selagi app tidak ditutup.</p>
      </section>
      <section class="rows kl" id="kl-list">${senarai()}</section>
    </div>`;
  },
  bind(el, ctx) {
    const list = el.querySelector('#kl-list');
    kelompok.dengar = () => {
      if (!list.isConnected) { kelompok.dengar = null; return; }
      list.innerHTML = senarai();
    };
    const pilih = async (capture) => {
      if (!ctx.readyNow()) return;
      const files = await pickFile({ capture, multiple: !capture });
      if (!files) return;
      tambahKelompok(Array.isArray(files) ? files : [files]);
      toast(`${Array.isArray(files) ? files.length : 1} gambar ditambah. Teks sedang dibaca.`, 'ok');
    };
    el.querySelector('#kl-galeri').addEventListener('click', () => pilih(false));
    el.querySelector('#kl-kamera').addEventListener('click', () => pilih(true));
    el.addEventListener('click', async (e) => {
      const s = e.target.closest('[data-semak]');
      const u = e.target.closest('[data-ulang]');
      const b = e.target.closest('[data-buang]');
      if (e.target.closest('#kl-bersih')) {
        kelompok.items.filter((x) => x.status === 'disimpan').forEach((x) => buangKelompok(x.k));
        return;
      }
      if (b) { buangKelompok(b.dataset.buang); return; }
      if (u) {
        const it = kelompok.items.find((x) => x.k === u.dataset.ulang);
        if (!it) return;
        try {
          await ctx.withAuth(async () => { if (!hasToken()) throw new AuthError('Sesi log masuk tamat.'); });
        } catch (err) { ctx.fail(err); return; }
        kelompok.items.filter((x) => x.status === 'ralat').forEach((x) => { x.status = 'menunggu'; });
        jalankanKelompok();
        return;
      }
      if (s) {
        const it = kelompok.items.find((x) => x.k === s.dataset.semak);
        if (!it || !it.d) return;
        draft.v = it.d;
        if (it.d.match) {
          const ans = await askMatch(it.d.match);
          if (!ans) return;
          if (ans === 'lengkap') { ctx.go(`#/sunting/${encodeURIComponent(it.d.match.r.id)}?imbas=1`); return; }
        }
        ctx.go('#/tambah/imbas');
      }
    });
  },
};
