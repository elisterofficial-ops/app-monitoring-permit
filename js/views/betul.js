// Perlu dibetulkan: senarai automatik bayaran pelik, rekod yang mungkin berganda dan tarikh yang tidak masuk akal.
// Dikira dari DAFTAR setiap kali data dimuat. Isu yang betul boleh ditanda "Bukan masalah" (disimpan dalam tab SEMAKAN).
import { I } from '../icons.js';
import { esc, fmtMed, fmtRM, scase, tcase } from '../util.js';
import { tandaSemakan } from '../store.js';
import { header, empty, toast, busy, badge, jenisIcon } from '../ui.js';
import { senaraiIsu, belumLengkap } from '../semak.js';

const KUMP = [
  ['BAYARAN', 'Bayaran jauh berbeza dengan kadar', 'Kurang satu perlima atau lebih lima kali ganda daripada kiraan kadar. Selalunya salah taip, contohnya 1.80 bagi 1,800.'],
  ['SEPARUH', 'Bayaran diisi separuh', 'Ada tarikh bayar atau no. resit tanpa jumlah, atau ada jumlah tanpa tarikh bayar.'],
  ['BERGANDA', 'Mungkin rekod berganda', 'Jenis sama, nama hampir sama dan tempoh hampir sama. Mungkin permit yang sama dimasukkan dua kali.'],
  ['TARIKH', 'Tarikh tak masuk akal', 'Tarikh tamat sebelum tarikh mula, tempoh terlalu pendek atau panjang, tarikh mula terlalu jauh, atau tarikh bayar belum tiba.'],
  ['TEMPOH', 'Permit setahun ditanda Bermusim', 'Permit bermusim tidak diingatkan untuk pembaharuan. Tukar kepada Tahunan jika ia perlu dibaharui setiap tahun.'],
];

const buka = (id) => `#/permit/${encodeURIComponent(id)}`;

function rekodMini(r, label = '') {
  const tempoh = r.mula && r.tamat ? `${fmtMed(r.mula)} hingga ${fmtMed(r.tamat)}` : fmtMed(r.mula);
  const sub = [r.id, r.kawasan ? tcase(r.kawasan) : '', tempoh, r.dibayar != null ? fmtRM(r.dibayar) : ''].filter(Boolean).join(' · ');
  return `<a class="isu-r" href="${buka(r.id)}">
    ${label ? `<span class="isu-l">${esc(label)}</span>` : ''}
    <span class="isu-rm"><span class="isu-n">${esc(r.nama)}</span><span class="sub">${esc(sub)}</span></span>${badge(r.status)}</a>`;
}

function kad(isu) {
  const r = isu.r;
  const head = `<div class="isu-h"><span class="isu-ic">${jenisIcon(r.jenis)}</span><span class="isu-j">${esc(scase(r.jenis))}</span></div>`;
  if (isu.jenis === 'BERGANDA') {
    return `<div class="isu">
      ${head}
      ${rekodMini(isu.r, 'Rekod 1')}${rekodMini(isu.r2, 'Rekod 2')}
      <p class="sub2">Sama: ${esc(isu.teks)} Jika sama, padam salah satu dari butirannya. Jika permit berlainan, tanda bukan berganda.</p>
      <div class="row-btns"><button type="button" class="btn ghost sm" data-abai="${esc(isu.key)}">${I.check}Bukan berganda</button></div>
    </div>`;
  }
  return `<div class="isu">
    ${head}
    ${rekodMini(r)}
    <p class="sub2 isu-t">${I.alert}<span>${esc(isu.teks)}</span></p>
    <div class="row-btns">
      <a class="btn primary sm" href="#/sunting/${encodeURIComponent(r.id)}">${I.edit}Betulkan</a>
      <button type="button" class="btn ghost sm" data-abai="${esc(isu.key)}">${I.check}Bukan masalah</button>
    </div>
  </div>`;
}

export default {
  nav: 'betul',
  render() {
    const { aktif, diabai } = senaraiIsu();
    const bl = belumLengkap();
    const bahagian = KUMP.map(([k, tajuk, terang]) => {
      const list = aktif.filter((x) => x.jenis === k);
      if (!list.length) return '';
      return `<section class="isu-g">
        <h2 class="h2">${esc(tajuk)} <span class="count">${list.length}</span></h2>
        <p class="sub" style="margin:0">${esc(terang)}</p>
        <div class="isu-list">${list.map(kad).join('')}</div>
      </section>`;
    }).join('');
    const lengkap = bl.aktif ? `<section class="card">
        <h2 class="h2">Maklumat belum lengkap</h2>
        <p class="sub2" style="margin:0">Daripada ${bl.aktif} permit yang masih berjalan, ${bl.resit} belum ada no. resit dan ${bl.noPermit} belum ada no. permit${bl.kawasan ? `, dan ${bl.kawasan} tiada kawasan atau lokasi` : ''}. Ini bukan kesilapan, cuma boleh dilengkapkan bila ada masa (contohnya dengan Imbas permit).</p>
      </section>` : '';
    const abai = diabai.length ? `<details class="more-card card">
        <summary>Ditanda bukan masalah (${diabai.length})</summary>
        ${diabai.map((x) => `<div class="isu-x"><span><b>${esc(x.ids.join(' dan '))}</b> · ${esc(x.teks)}</span>
          <button type="button" class="link" data-batal="${esc(x.key)}">Semak semula</button></div>`).join('')}
      </details>` : '';
    return `<div class="page wide">
      ${header('Perlu dibetulkan', { back: '#/utama', sub: aktif.length ? `${aktif.length} perkara · disemak automatik dari DAFTAR` : 'Disemak automatik dari DAFTAR' })}
      ${aktif.length ? `<div class="note info"><div class="sub2">Amaran tidak menghalang apa-apa. Betulkan rekod jika salah, atau tekan "Bukan masalah" jika ia memang betul supaya tidak muncul lagi.</div></div>${bahagian}`
    : empty('Tiada yang perlu dibetulkan', 'Tiada bayaran pelik, rekod berganda atau tarikh yang salah ditemui.')}
      ${lengkap}
      ${abai}
    </div>`;
  },
  bind(el, ctx) {
    el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-abai]');
      const b = e.target.closest('[data-batal]');
      if (!a && !b) return;
      const key = (a || b).dataset[a ? 'abai' : 'batal'];
      const { aktif, diabai } = senaraiIsu();
      const isu = (a ? aktif : diabai).find((x) => x.key === key);
      if (!isu) return;
      busy(a || b, true, 'Menyimpan…');
      try {
        await ctx.withAuth(() => tandaSemakan(isu, !!a));
        ctx.rerender();
        toast(a ? 'Ditanda bukan masalah.' : 'Dikembalikan ke senarai.', 'ok');
      } catch (err) {
        busy(a || b, false);
        ctx.fail(err);
      }
    });
  },
};

