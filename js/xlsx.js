// Baca fail Excel (.xlsx) dan CSV terus dalam pelayar. Fail tidak dihantar ke mana-mana.
// Fail .xlsx ialah arkib zip berisi XML: dibuka dengan DecompressionStream, dibaca dengan DOMParser.
import { ymd, DAY } from './util.js';

const td = new TextDecoder();

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Pelayar ini terlalu lama untuk membaca fail Excel. Simpan fail sebagai CSV dan cuba lagi.');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function unzip(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Fail ini bukan fail Excel .xlsx yang sah.');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map();
  for (let k = 0; k < n && p + 46 <= u8.length; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    files.set(td.decode(u8.subarray(p + 46, p + 46 + nlen)), { method, csize, off });
    p += 46 + nlen + xlen + clen;
  }
  return async (name) => {
    const f = files.get(name);
    if (!f) return null;
    const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
    const data = u8.subarray(start, start + f.csize);
    if (f.method === 0) return td.decode(data);
    if (f.method === 8) return td.decode(await inflate(data));
    throw new Error('Format mampatan fail Excel ini tidak disokong. Simpan semula sebagai .xlsx atau CSV.');
  };
}

const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const tag = (el, name) => Array.from(el.getElementsByTagName(name));

// Format nombor yang mewakili tarikh: format terbina 14 hingga 22 dan 45 hingga 47, atau format sendiri berhuruf d, m, y.
function formatTarikh(stylesXml) {
  const tarikh = new Set();
  if (!stylesXml) return tarikh;
  const doc = xml(stylesXml);
  const sendiri = new Map(tag(doc, 'numFmt').map((n) => [Number(n.getAttribute('numFmtId')), n.getAttribute('formatCode') || '']));
  const xfs = doc.getElementsByTagName('cellXfs')[0];
  if (!xfs) return tarikh;
  tag(xfs, 'xf').forEach((xf, i) => {
    const id = Number(xf.getAttribute('numFmtId') || 0);
    let date = (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58);
    if (sendiri.has(id)) {
      const kod = sendiri.get(id).replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
      date = /[dy]/i.test(kod) || (/m/i.test(kod) && !/[#0]/.test(kod));
    }
    if (date) tarikh.add(i);
  });
  return tarikh;
}

const lajur = (ref) => {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

// Nombor siri Excel ke tarikh UTC tengah malam (sistem 1900, atau 1904 jika ditanda dalam workbook).
const dariSiri = (v, asas1904) => {
  const d = new Date(Math.round((v + (asas1904 ? 1462 : 0) - 25569) * DAY));
  return ymd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

// Pulangkan [{ nama, rows }] untuk setiap helaian. rows: tatasusunan baris, setiap sel teks, nombor, Date atau ''.
export async function bacaXlsx(buf) {
  const baca = unzip(buf);
  const wb = await baca('xl/workbook.xml');
  if (!wb) throw new Error('Fail ini bukan fail Excel .xlsx yang sah.');
  const wbDoc = xml(wb);
  const pr = wbDoc.getElementsByTagName('workbookPr')[0];
  const asas1904 = !!pr && /^(1|true)$/i.test(pr.getAttribute('date1904') || '');
  const relsDoc = xml((await baca('xl/_rels/workbook.xml.rels')) || '<r/>');
  const sasaran = new Map(tag(relsDoc, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') || '']));
  const ssXml = await baca('xl/sharedStrings.xml');
  const ss = ssXml ? tag(xml(ssXml), 'si').map((si) => tag(si, 't').filter((t) => t.parentNode.nodeName !== 'rPh').map((t) => t.textContent).join('')) : [];
  const tarikh = formatTarikh(await baca('xl/styles.xml'));
  const out = [];
  for (const sh of tag(wbDoc, 'sheet')) {
    let t = sasaran.get(sh.getAttribute('r:id')) || '';
    t = t.startsWith('/') ? t.slice(1) : `xl/${t.replace(/^\.\//, '')}`;
    const s = await baca(t);
    if (!s) continue;
    const rows = [];
    for (const row of tag(xml(s), 'row')) {
      const r = Number(row.getAttribute('r')) - 1;
      const cells = [];
      tag(row, 'c').forEach((c, j) => {
        const ref = c.getAttribute('r');
        const k = ref ? lajur(ref) : j;
        const jenis = c.getAttribute('t') || 'n';
        const vEl = c.getElementsByTagName('v')[0];
        const v = vEl ? vEl.textContent : '';
        let val = '';
        if (jenis === 's') val = ss[Number(v)] ?? '';
        else if (jenis === 'inlineStr') val = tag(c, 't').map((x) => x.textContent).join('');
        else if (jenis === 'str') val = v;
        else if (jenis === 'b') val = v === '1' ? 'YA' : 'TIDAK';
        else if (jenis === 'e') val = '';
        else if (v !== '') {
          const num = Number(v);
          val = tarikh.has(Number(c.getAttribute('s') || 0)) && num > 0 ? dariSiri(num, asas1904) : num;
        }
        while (cells.length < k) cells.push('');
        cells[k] = val;
      });
      while (rows.length < r) rows.push([]);
      rows[r >= 0 ? r : rows.length] = cells;
    }
    out.push({ nama: sh.getAttribute('name') || `Helaian ${out.length + 1}`, rows });
  }
  return out;
}

// CSV: koma atau koma bertitik (ikut baris pertama), petikan berganda, baris baru dalam petikan.
export function bacaCsv(text) {
  const s = String(text || '').replace(/^﻿/, '');
  const awal = s.split(/\r?\n/, 1)[0];
  const pemisah = (awal.match(/;/g) || []).length > (awal.match(/,/g) || []).length ? ';' : (awal.includes('\t') && !awal.includes(',') ? '\t' : ',');
  const rows = [];
  let row = [];
  let cell = '';
  let quote = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else quote = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quote = true;
    else if (ch === pemisah) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return [{ nama: 'CSV', rows }];
}

export async function bacaFail(file) {
  const nama = String(file.name || '').toLowerCase();
  if (nama.endsWith('.csv') || nama.endsWith('.txt') || file.type === 'text/csv') return bacaCsv(await file.text());
  if (nama.endsWith('.xls') && !nama.endsWith('.xlsx')) throw new Error('Fail .xls (Excel lama) tidak dapat dibaca. Buka dalam Excel dan simpan sebagai .xlsx atau CSV.');
  return bacaXlsx(await file.arrayBuffer());
}
