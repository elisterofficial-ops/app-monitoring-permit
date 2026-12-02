// Kadar dan jenis permit dari TETAPAN. Admin dan focal person boleh melihat; pemilik Sheet sahaja boleh mengubah.
import { I } from '../icons.js';
import { esc, fmtRM, scase, tcase, numOrNull } from '../util.js';
import { state, bolehUbahTetapan, simpanJenis, ubahTetapan, setting } from '../store.js';
import { header, toast, busy, openSheet, jenisIcon } from '../ui.js';

const ASAS = {
  SEBULAN: { label: 'Sebulan', kata: 'sebulan', rumus: 'Jumlah = kuantiti × kadar × bilangan bulan.' },
  SETAHUN: { label: 'Setahun', kata: 'setahun', rumus: 'Jumlah = kuantiti × kadar × bilangan bulan ÷ 12.' },
  SEKALI: { label: 'Sekali bayar', kata: 'sekali bayar', rumus: 'Jumlah = kuantiti × kadar, tanpa ikut tempoh.' },
  REKOD: { label: 'Rekod hasil sahaja', kata: 'rekod hasil', rumus: 'Tiada tarikh tamat dan tiada amaran. Jumlah = kuantiti × kadar.' },
};
const asasLabel = (a) => (ASAS[a] ? ASAS[a].label : a ? scase(a) : 'Asas kadar belum ditetapkan');

// Kadar tambahan dalam TETAPAN Nilai. Formula DAFTAR membaca sel ini terus, jadi barisnya tidak dialih.
const TAMBAHAN = [
  { kunci: 'khemah 10', label: 'Khemah 10x10 sehari', rm: true },
  { kunci: 'khemah 20', label: 'Khemah 20x20 sehari', rm: true },
  { kunci: 'hiburan sehari', label: 'Hiburan sehari', rm: true },
  { kunci: 'papan tanda kategori b', label: 'Papan tanda Kategori B, sekali bayar', rm: true },
  { kunci: 'amaran', label: 'Amaran akan tamat', rm: false, unit: 'hari' },
];
const adaTetapan = (k) => state.tetapan.settings.some((x) => x.label.toLowerCase().replace(/[^a-z0-9]/g, '').includes(k.replace(/[^a-z0-9]/g, '')));

const rm = (n) => (n == null ? '' : fmtRM(n, Number.isInteger(n) ? 0 : 2));
const bilRekod = (j) => state.records.filter((r) => r.jenis === j).length;

function teksKadar(x) {
  const out = [];
  const uq = x.unitKuantiti || 'unit';
  if (x.kadarStandard != null) out.push(`${rm(x.kadarStandard)} / ${uq}${ASAS[x.asasKadar] && x.asasKadar !== 'REKOD' ? ` ${ASAS[x.asasKadar].kata}` : ''}`);
  if (x.kadarHarian != null) out.push(`${rm(x.kadarHarian)} / ${uq} sehari (bermusim)`);
  return out;
}

function barisJenis(x, boleh) {
  const kadar = teksKadar(x);
  const n = bilRekod(x.jenis);
  const tag = boleh ? 'button type="button"' : 'div';
  return `<${tag} class="row-i kd-i" data-j="${esc(x.jenis)}">
    <span class="grp-ic">${jenisIcon(x.jenis)}</span>
    <span class="row-m"><span class="row-n">${esc(scase(x.jenis))}</span>
      <span class="row-s">${esc([x.kod ? `Kod ${x.kod}` : 'Tiada kod', x.asasKadar ? asasLabel(x.asasKadar) : '', `${n} rekod`].filter(Boolean).join(' · '))}</span></span>
    <span class="row-r kd-r">${kadar.length ? kadar.map((k) => `<span class="row-d">${esc(k)}</span>`).join('') : '<span class="badge mute">Jumlah ditaip</span>'}</span>${boleh ? I.chevron : ''}
  </${tag.split(' ')[0]}>`;
}

// Kumpul jenis ikut unit bahagian, ikut susunan Senarai Unit dalam TETAPAN.
function ikutUnit() {
  const units = [...state.tetapan.units];
  for (const x of state.tetapan.jenis) if (x.unit && !units.includes(x.unit)) units.push(x.unit);
  const g = units.map((u) => ({ unit: u, rows: state.tetapan.jenis.filter((x) => x.unit === u) })).filter((x) => x.rows.length);
  const tiada = state.tetapan.jenis.filter((x) => !x.unit);
  if (tiada.length) g.push({ unit: '', rows: tiada });
  return g;
}

const unitPendek = (u) => tcase(u.replace(/^UNIT\s+/i, '')) || 'Tiada unit';

function cadangKod(nama) {
  const huruf = String(nama || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!huruf) return '';
  const guna = new Set(state.tetapan.jenis.map((x) => x.kod));
  const konsonan = huruf[0] + huruf.slice(1).replace(/[AEIOU]/g, '');
  for (const c of [huruf.slice(0, 3), konsonan.slice(0, 3), huruf[0] + konsonan.slice(-2)]) if (c.length >= 2 && !guna.has(c)) return c;
  for (const a of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') { const c = huruf.slice(0, 2) + a; if (!guna.has(c)) return c; }
  return '';
}

function nombor(input, { bulat = false } = {}) {
  const v = String(input.value || '').replace(/[^\d.]/g, '');
  if (!v) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${input.dataset.nama || 'Nilai'} tidak sah.`);
  return bulat ? Math.round(n) : Math.round(n * 100) / 100;
}

function bukaJenis(ctx, x) {
  const baru = !x;
  const j = x || { jenis: '', unit: state.tetapan.units[0] || '', kod: '', asasKadar: 'SEBULAN', unitKuantiti: '', kadarStandard: null, kadarHarian: null };
  const units = [...state.tetapan.units];
  if (j.unit && !units.includes(j.unit)) units.push(j.unit);
  const n = baru ? 0 : state.records.filter((r) => r.jenis === j.jenis && r.kadarKhas == null).length;
  const uqList = [...new Set(['lot', 'unit', 'papan', 'gerai', 'permohonan', ...state.tetapan.jenis.map((y) => y.unitKuantiti).filter(Boolean)])];
  openSheet(`<h2 class="h2">${baru ? 'Tambah jenis permit' : esc(scase(j.jenis))}</h2>
    ${baru ? `<div class="fld"><label class="lbl" for="kd-n">Nama jenis permit</label><input id="kd-n" class="inp" autocomplete="off" placeholder="Contoh: AWNING" style="text-transform:uppercase">
      <p class="hint">Nama tidak boleh ditukar selepas disimpan kerana rekod dalam DAFTAR merujuk nama ini.</p></div>`
    : `<div class="sub">${bilRekod(j.jenis)} rekod dalam DAFTAR. Nama jenis tidak boleh ditukar.</div>`}
    <div class="fld"><label class="lbl" for="kd-u">Unit bahagian</label><select id="kd-u" class="inp sel">
      ${units.map((u) => `<option value="${esc(u)}"${u === j.unit ? ' selected' : ''}>${esc(unitPendek(u))}</option>`).join('')}</select></div>
    <div class="grid2">
      <div class="fld"><label class="lbl" for="kd-k">Kod ID</label><input id="kd-k" class="inp" maxlength="4" autocomplete="off" value="${esc(j.kod)}" style="text-transform:uppercase" data-nama="Kod ID"></div>
      <div class="fld"><label class="lbl" for="kd-q">Unit kuantiti</label><input id="kd-q" class="inp" list="kd-ql" autocomplete="off" value="${esc(j.unitKuantiti)}" placeholder="lot"><datalist id="kd-ql">${uqList.map((u) => `<option value="${esc(u)}">`).join('')}</datalist></div>
    </div>
    <p class="hint" id="kd-kh">Awalan ID rekod baharu, contoh ${esc(j.kod || 'PKL')}-${new Date().getFullYear()}-001. ID rekod lama tidak berubah.</p>
    <div class="fld"><label class="lbl" for="kd-a">Asas kadar (permit tahunan)</label><select id="kd-a" class="inp sel">
      ${Object.entries(ASAS).map(([k, v]) => `<option value="${k}"${k === j.asasKadar ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}
      <option value=""${!j.asasKadar ? ' selected' : ''}>Belum ditetapkan</option>
      ${j.asasKadar && !ASAS[j.asasKadar] ? `<option value="${esc(j.asasKadar)}" selected>${esc(scase(j.asasKadar))}</option>` : ''}</select>
      <p class="hint" id="kd-ah"></p></div>
    <div class="grid2">
      <div class="fld"><label class="lbl" for="kd-s">Kadar standard (RM)</label><input id="kd-s" class="inp" inputmode="decimal" autocomplete="off" value="${j.kadarStandard ?? ''}" data-nama="Kadar standard"></div>
      <div class="fld"><label class="lbl" for="kd-h">Kadar harian (RM)</label><input id="kd-h" class="inp" inputmode="decimal" autocomplete="off" value="${j.kadarHarian ?? ''}" data-nama="Kadar harian"></div>
    </div>
    <p class="hint">Kadar harian dipakai untuk permit bermusim: (kuantiti × kadar harian + khemah + hiburan) × bilangan hari. Biarkan kosong jika jumlah ditaip sendiri untuk setiap rekod.</p>
    ${n ? `<div class="note warn"><div class="sub">Bila kadar ditukar, Jumlah Keseluruhan ${n} rekod jenis ini yang tiada Kadar Khas dikira semula dengan kadar baharu. Jumlah dibayar dan hasil kutipan tidak berubah.</div></div>` : ''}
    ${baru ? '<p class="hint">Jenis baharu terus boleh dipilih semasa Tambah permit dan dalam DAFTAR. Tab pemantauan dalam Sheet tidak dibuat.</p>' : ''}
    <button type="button" class="btn primary big" id="kd-ok">${baru ? `${I.plus}Tambah jenis permit` : 'Simpan'}</button>
    <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet, close) => {
    const q = (s) => sheet.querySelector(s);
    const asas = q('#kd-a');
    const rumus = () => { q('#kd-ah').textContent = ASAS[asas.value] ? ASAS[asas.value].rumus : 'Tanpa asas kadar, jumlah tidak dikira sendiri.'; };
    asas.addEventListener('change', rumus);
    rumus();
    const kod = q('#kd-k');
    const kh = q('#kd-kh');
    const tunjukKod = () => { kh.textContent = `Awalan ID rekod baharu, contoh ${kod.value.toUpperCase() || 'PKL'}-${new Date().getFullYear()}-001. ID rekod lama tidak berubah.`; };
    kod.addEventListener('input', () => { kod.dataset.sendiri = '1'; tunjukKod(); });
    if (baru) {
      q('#kd-n').addEventListener('input', (e) => {
        if (kod.dataset.sendiri) return;
        kod.value = cadangKod(e.target.value);
        tunjukKod();
      });
    }
    const b = q('#kd-ok');
    b.addEventListener('click', async () => {
      let data;
      try {
        data = {
          jenis: baru ? q('#kd-n').value : j.jenis,
          unit: q('#kd-u').value,
          kod: kod.value,
          asasKadar: asas.value,
          unitKuantiti: q('#kd-q').value.trim(),
          kadarStandard: nombor(q('#kd-s')),
          kadarHarian: nombor(q('#kd-h')),
        };
      } catch (err) { toast(err.message, 'err'); return; }
      busy(b, true, 'Menyimpan…');
      try {
        const ok = await ctx.withAuth(() => simpanJenis(baru ? '' : j.jenis, data));
        close();
        ctx.rerender();
        toast(!ok ? 'Tiada perubahan.' : baru ? `${data.jenis.trim().toUpperCase()} ditambah.` : 'Kadar disimpan.', 'ok');
      } catch (err) { busy(b, false); ctx.fail(err); }
    });
  });
}

function bukaTambahan(ctx) {
  const ada = TAMBAHAN.filter((t) => adaTetapan(t.kunci));
  openSheet(`<h2 class="h2">Kadar tambahan</h2>
    <p class="sub">Dipakai untuk permit bermusim dan papan tanda, dan untuk amaran akan tamat.</p>
    ${ada.map((t, i) => `<div class="fld"><label class="lbl" for="kt-${i}">${esc(t.label)}${t.rm ? ' (RM)' : ` (${t.unit})`}</label>
      <input id="kt-${i}" class="inp" inputmode="${t.rm ? 'decimal' : 'numeric'}" autocomplete="off" value="${esc(numOrNull(setting(t.kunci)) ?? '')}" data-nama="${esc(t.label)}"></div>`).join('')}
    <button type="button" class="btn primary big" id="kt-ok">Simpan</button>
    <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet, close) => {
    const b = sheet.querySelector('#kt-ok');
    b.addEventListener('click', async () => {
      let list;
      try {
        list = ada.map((t, i) => {
          const n = nombor(sheet.querySelector(`#kt-${i}`), { bulat: !t.rm });
          if (!t.rm && !(n >= 1 && n <= 365)) throw new Error('Amaran akan tamat mesti antara 1 hingga 365 hari.');
          return { kunci: t.kunci, label: t.label, nilai: n };
        });
      } catch (err) { toast(err.message, 'err'); return; }
      busy(b, true, 'Menyimpan…');
      try {
        const ok = await ctx.withAuth(() => ubahTetapan(list));
        close();
        ctx.rerender();
        toast(ok ? 'Kadar tambahan disimpan.' : 'Tiada perubahan.', 'ok');
      } catch (err) { busy(b, false); ctx.fail(err); }
    });
  });
}

export default {
  nav: 'kadar',
  render() {
    const boleh = bolehUbahTetapan();
    const grp = ikutUnit();
    const tiada = state.tetapan.jenis.filter((x) => x.asasKadar !== 'REKOD' && x.kadarStandard == null && x.kadarHarian == null).length;
    const ada = TAMBAHAN.filter((t) => adaTetapan(t.kunci));
    return `<div class="page">
      ${header('Kadar dan jenis permit', { back: '#/profil', sub: `${state.tetapan.jenis.length} jenis permit${tiada ? ` · ${tiada} tanpa kadar tetap` : ''}` })}
      ${boleh ? '' : '<div class="note info"><div class="sub">Lihat sahaja. Hanya pemilik Google Sheet boleh mengubah kadar dan jenis permit.</div></div>'}
      <p class="sub2 kd-intro">Kadar dipakai untuk mengira Jumlah Keseluruhan dalam DAFTAR dan anggaran bayaran semasa Tambah permit. Kadar Khas dalam rekod mengatasi kadar di sini.</p>
      <section class="rows" aria-label="Jenis permit ikut unit">
        ${grp.map((g) => `<div class="grp-h"><span class="grp-n kd-u">${esc(unitPendek(g.unit))}</span><span class="grp-c">${g.rows.length}</span></div>${g.rows.map((x) => barisJenis(x, boleh)).join('')}`).join('')}
      </section>
      ${boleh ? `<button type="button" class="btn primary big" id="kd-tambah">${I.plus}Tambah jenis permit</button>` : ''}
      ${ada.length ? `<section class="card">
        <h2 class="h2">Kadar tambahan</h2>
        <div class="kd-t">${ada.map((t) => { const v = numOrNull(setting(t.kunci)); return `<div class="drow"><span class="dl">${esc(t.label)}</span><span class="dv">${v == null ? '-' : t.rm ? esc(rm(v)) : `${v} ${t.unit}`}</span></div>`; }).join('')}</div>
        ${boleh ? `<div class="row-btns"><button type="button" class="btn ghost sm" id="kd-ubah">${I.edit}Ubah kadar tambahan</button></div>` : ''}
      </section>` : ''}
    </div>`;
  },
  bind(el, ctx) {
    if (!bolehUbahTetapan()) return;
    el.querySelector('#kd-tambah').addEventListener('click', () => bukaJenis(ctx, null));
    const u = el.querySelector('#kd-ubah');
    if (u) u.addEventListener('click', () => bukaTambahan(ctx));
    el.addEventListener('click', (e) => {
      const r = e.target.closest('[data-j]');
      if (!r) return;
      const x = state.tetapan.jenis.find((y) => y.jenis === r.dataset.j);
      if (x) bukaJenis(ctx, x);
    });
  },
};
