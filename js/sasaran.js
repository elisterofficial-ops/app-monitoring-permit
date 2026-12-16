// Sasaran kutipan setahun bagi setiap unit. Disimpan dalam TETAPAN, satu baris satu unit:
// "Sasaran kutipan 2026: UNIT ..." di lajur Tetapan dan jumlah RM di lajur Nilai.
import { I } from './icons.js';
import { esc, fmtRM, numOrNull, today } from './util.js';
import { state, bolehUbahTetapan, simpanSasaran, labelSasaran } from './store.js';
import { openSheet, toast, busy } from './ui.js';
import { hasilUnit, senaraiUnit, unitPendek } from './unit.js';

// Ruang tidak putus supaya "RM" tidak terpisah daripada angkanya di skrin kecil.
const rm0 = (n) => fmtRM(n, 0).replace(/ /g, '\u00a0');

export function sasaranUnit(y, u) {
  const label = labelSasaran(y, u).toUpperCase();
  const s = state.tetapan.settings.find((x) => x.label.toUpperCase() === label);
  const n = s ? numOrNull(s.value) : null;
  return n > 0 ? n : null;
}

// Pencapaian satu unit, atau semua unit bila u kosong. Semua unit: hanya unit yang ada sasaran dikira di kedua-dua belah.
// null jika tiada sasaran untuk tahun itu.
export function capaian(y, u = null) {
  const units = (u ? [u] : senaraiUnit()).filter((x) => sasaranUnit(y, x));
  if (!units.length) return null;
  const sasaran = units.reduce((t, x) => t + sasaranUnit(y, x), 0);
  const kutip = units.reduce((t, x) => t + (hasilUnit(y, x).total || 0), 0);
  // Dibundar ke bawah supaya 99.6% tidak ditulis sebagai sudah capai.
  return { sasaran, kutip, peratus: Math.floor((kutip / sasaran) * 100), capai: kutip >= sasaran, baki: Math.max(0, sasaran - kutip), lebih: Math.max(0, kutip - sasaran) };
}

export const barCapaian = (c) => `<span class="ss-b${c.capai ? ' ok' : ''}" aria-hidden="true"><i style="width:${Math.min(100, c.peratus)}%"></i></span>`;
export const teksCapaian = (c) => `${c.peratus}% sasaran ${rm0(c.sasaran)}`;

// Kad dalam Hasil.
export function kadSasaran(y, u = null) {
  const boleh = bolehUbahTetapan();
  const t = today();
  const semua = capaian(y, u);
  if (!semua) {
    if (!boleh || y < t.getUTCFullYear()) return '';
    return `<section class="card"><div><h2 class="h2">Sasaran ${y}</h2><div class="sub">Belum ditetapkan. Isi sasaran setiap unit untuk lihat peratus pencapaian di sini dan di Utama.</div></div>
      <button type="button" class="btn ghost wide" data-sasaran>Tetapkan sasaran</button></section>`;
  }
  const bulanLagi = t.getUTCFullYear() === y ? 12 - t.getUTCMonth() : 0;
  const ket = (c) => (c.capai ? `<span class="ok-t">Sasaran dicapai${c.lebih ? `, lebih ${esc(rm0(c.lebih))}` : ''}</span>`
    : `Baki ${esc(rm0(c.baki))}${bulanLagi > 1 ? `, kira-kira ${esc(rm0(c.baki / bulanLagi))} sebulan` : ''}`);
  const baris = (nama, c) => `<div class="ss-r">
      <div class="urow"><span class="b">${esc(nama)}</span><b class="mono${c && c.capai ? ' ok-t' : ''}">${c ? `${c.peratus}%` : '-'}</b></div>
      ${c ? `${barCapaian(c)}<div class="ss-k sub"><span>${esc(rm0(c.kutip))} daripada ${esc(rm0(c.sasaran))}</span><span>${ket(c)}</span></div>` : '<div class="sub">Tiada sasaran</div>'}
    </div>`;
  const rows = u ? baris(unitPendek(u), semua) : senaraiUnit().map((x) => baris(unitPendek(x), capaian(y, x))).join('') + baris('Jumlah', semua);
  return `<section class="card" aria-labelledby="ss-h"><div class="card-h"><h2 class="h2" id="ss-h">Sasaran ${y}</h2>${boleh ? `<button type="button" class="btn ghost sm" data-sasaran>${I.edit}Ubah</button>` : ''}</div>
      <div class="ss-l">${rows}</div></section>`;
}

// Borang sasaran: tahun ini atau tahun depan. Kosongkan kotak untuk unit tanpa sasaran.
export function bukaSasaran(ctx, tahun) {
  const ini = today().getUTCFullYear();
  const ys = [...new Set([tahun, ini, ini + 1])].sort((a, b) => a - b);
  const units = senaraiUnit();
  const medan = (y) => units.map((u, i) => {
    const v = sasaranUnit(y, u);
    const rujuk = [`Kutipan ${y - 1}: ${rm0(hasilUnit(y - 1, u).total || 0)}`, sasaranUnit(y - 1, u) ? `sasaran ${y - 1}: ${rm0(sasaranUnit(y - 1, u))}` : ''].filter(Boolean).join(' · ');
    return `<div class="fld"><label class="lbl" for="ss-${i}">${esc(unitPendek(u))} (RM)</label>
      <input id="ss-${i}" class="inp" inputmode="decimal" autocomplete="off" placeholder="Tiada sasaran" value="${v ?? ''}"><p class="hint">${esc(rujuk)}</p></div>`;
  }).join('');
  openSheet(`<h2 class="h2">Sasaran kutipan</h2>
    <p class="sub">Jumlah setahun bagi setiap unit. Kosongkan jika unit itu tiada sasaran.</p>
    <div class="fld"><label class="lbl" for="ss-y">Tahun</label><select id="ss-y" class="inp sel">${ys.map((y) => `<option${y === tahun ? ' selected' : ''}>${y}</option>`).join('')}</select></div>
    <div id="ss-m" class="ss-m">${medan(tahun)}</div>
    <button type="button" class="btn primary big" id="ss-ok">Simpan</button>
    <button type="button" class="btn ghost wide" data-close>Batal</button>`, (sheet, close) => {
    const sel = sheet.querySelector('#ss-y');
    sel.addEventListener('change', () => { sheet.querySelector('#ss-m').innerHTML = medan(Number(sel.value)); });
    const b = sheet.querySelector('#ss-ok');
    b.addEventListener('click', async () => {
      const y = Number(sel.value);
      const list = [];
      for (const [i, u] of units.entries()) {
        const teks = sheet.querySelector(`#ss-${i}`).value.replace(/rm|[\s,]/gi, '');
        const n = teks === '' ? null : Number(teks);
        if (n != null && !(Number.isFinite(n) && n >= 0)) { toast(`Sasaran ${unitPendek(u)} tidak sah.`, 'err'); sheet.querySelector(`#ss-${i}`).focus(); return; }
        list.push({ unit: u, nilai: n ? Math.round(n * 100) / 100 : null });
      }
      busy(b, true, 'Menyimpan…');
      try {
        const ok = await ctx.withAuth(() => simpanSasaran(y, list));
        close();
        ctx.rerender();
        toast(!ok ? 'Tiada perubahan.' : y > ini ? `Sasaran ${y} disimpan. Ia dikira mulai 1 Januari ${y}.` : `Sasaran ${y} disimpan.`, 'ok');
      } catch (err) { busy(b, false); ctx.fail(err); }
    });
  });
}
