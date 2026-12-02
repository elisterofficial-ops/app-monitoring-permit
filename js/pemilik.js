// Pemilik: ejaan nama yang berlainan dalam DAFTAR dipaut kepada satu nama utama (tab PEMILIK).
// DAFTAR tidak diubah; pautan hanya menentukan rekod mana dikira milik pemilik yang sama.
// Baris GABUNG: Ejaan Dalam DAFTAR -> Nama Utama. Baris BUKAN SAMA: kunci kumpulan cadangan yang ditolak.
import { state, muatSemula } from './store.js';
import { tambahBaris, buangBaris, catat, siriSekarang } from './tab.js';
import { namaMirip } from './semak.js';
import { str } from './util.js';

export const ejaan = (n) => str(n).toUpperCase().replace(/\s+/g, ' ');

let cache = null;

function bina() {
  if (cache && cache.records === state.records && cache.pemilik === state.pemilik) return cache;
  const peta = new Map();
  const bukan = new Set();
  for (const p of state.pemilik) {
    if (p.keputusan === 'GABUNG' && p.ejaan && p.utama) peta.set(ejaan(p.ejaan), ejaan(p.utama));
    else if (p.keputusan === 'BUKAN SAMA' && p.ejaan) bukan.add(str(p.ejaan));
  }
  const utamaDari = (sp) => {
    let u = sp;
    const dilihat = new Set();
    while (peta.has(u) && !dilihat.has(u)) { dilihat.add(u); u = peta.get(u); }
    return u;
  };
  const kumpulan = new Map();
  for (const r of state.records) {
    const sp = ejaan(r.nama);
    if (!sp) continue;
    const u = utamaDari(sp);
    let g = kumpulan.get(u);
    if (!g) { g = { utama: u, ejaan: new Map(), rekod: [] }; kumpulan.set(u, g); }
    g.ejaan.set(sp, (g.ejaan.get(sp) || 0) + 1);
    g.rekod.push(r);
  }
  cache = { records: state.records, pemilik: state.pemilik, peta, bukan, utamaDari, kumpulan, cadangan: null };
  return cache;
}

export const pemilikBagi = (nama) => bina().utamaDari(ejaan(nama));
export const kumpulanPemilik = (utama) => bina().kumpulan.get(ejaan(utama)) || null;
export const semuaPemilik = () => [...bina().kumpulan.values()];
export const pautanPemilik = (utama) => `#/pemilik/${encodeURIComponent(ejaan(utama))}`;

// Ejaan yang paling kerap dipakai (seri: yang lebih panjang) sebagai cadangan nama utama.
export function cadanganUtama(list) {
  return [...list].sort((a, b) => b.n - a.n || b.nama.length - a.nama.length)[0].nama;
}

// Kumpulan pemilik yang namanya mirip antara satu sama lain tetapi belum digabung atau ditolak.
// Setiap kumpulan: { kunci, ahli: [{ nama, n, ejaan: [..] }], n }.
export function cadangan() {
  const c = bina();
  if (c.cadangan) return c.cadangan;
  const g = semuaPemilik();
  const ejaanG = g.map((x) => [...x.ejaan.keys()]);
  const induk = g.map((_, i) => i);
  const cari = (i) => (induk[i] === i ? i : (induk[i] = cari(induk[i])));
  // Huruf pertama sebagai penapis awal supaya tidak semua pasangan dibandingkan dengan jarak edit.
  const awal = ejaanG.map((list) => new Set(list.map((s) => s.replace(/[^A-Z0-9]/g, '').slice(0, 1))));
  for (let i = 0; i < g.length; i++) {
    for (let j = i + 1; j < g.length; j++) {
      if (cari(i) === cari(j)) continue;
      if (![...awal[i]].some((a) => awal[j].has(a))) continue;
      if (ejaanG[i].some((a) => ejaanG[j].some((b) => namaMirip(a, b)))) induk[cari(i)] = cari(j);
    }
  }
  const set = new Map();
  g.forEach((x, i) => {
    const k = cari(i);
    if (!set.has(k)) set.set(k, []);
    set.get(k).push({ nama: x.utama, n: x.rekod.length, ejaan: ejaanG[i] });
  });
  const semua = [...set.values()].filter((a) => a.length > 1).map((ahli) => {
    ahli.sort((a, b) => b.n - a.n || a.nama.localeCompare(b.nama));
    return { kunci: ahli.map((a) => a.nama).sort().join(' | '), ahli, n: ahli.reduce((s, a) => s + a.n, 0) };
  }).sort((a, b) => b.n - a.n || a.kunci.localeCompare(b.kunci));
  c.cadangan = { aktif: semua.filter((x) => !c.bukan.has(x.kunci)), ditolak: semua.filter((x) => c.bukan.has(x.kunci)) };
  return c.cadangan;
}

// Semua ejaan yang kini milik pemilik dalam senarai (termasuk nama utama mereka).
function ahliSemasa(utamaList) {
  const c = bina();
  const out = new Set();
  for (const u of utamaList) {
    const k = c.utamaDari(ejaan(u));
    out.add(k);
    const g = c.kumpulan.get(k);
    if (g) for (const sp of g.ejaan.keys()) out.add(sp);
    for (const [sp, ke] of c.peta) if (c.utamaDari(ke) === k) out.add(sp);
  }
  return out;
}

async function tulisKumpulan(ahli, utama) {
  const u = state.user || {};
  const masa = siriSekarang();
  await buangBaris('pemilik', (x) => str(x.keputusan).toUpperCase() === 'GABUNG' && ahli.has(ejaan(x.ejaan)));
  const baris = [...ahli].filter((sp) => sp !== utama).map((sp) => ({ ejaan: sp, utama, keputusan: 'GABUNG', emel: u.email || '', masa }));
  await tambahBaris('pemilik', baris);
}

// Gabung beberapa pemilik di bawah satu nama utama.
export async function gabungNama(namaList, utama) {
  const u = ejaan(utama);
  const ahli = ahliSemasa([...namaList, u]);
  await tulisKumpulan(ahli, u);
  await catat([{ tindakan: 'GABUNG NAMA', butiran: `${[...ahli].filter((x) => x !== u).join(', ')} digabung di bawah ${u}` }]);
  await muatSemula();
}

// Keluarkan satu ejaan dari pemiliknya: ejaan itu menjadi pemilik sendiri semula.
export async function asingkanNama(sp) {
  const e = ejaan(sp);
  const c = bina();
  const lama = c.utamaDari(e);
  // Ejaan lain yang dipaut melalui ejaan ini dipaut terus ke nama utama.
  const ikut = [...c.peta].filter(([, ke]) => ke === e).map(([s]) => s);
  await buangBaris('pemilik', (x) => str(x.keputusan).toUpperCase() === 'GABUNG' && (ejaan(x.ejaan) === e || ikut.includes(ejaan(x.ejaan))));
  if (ikut.length && lama !== e) {
    const u = state.user || {};
    await tambahBaris('pemilik', ikut.map((s) => ({ ejaan: s, utama: lama, keputusan: 'GABUNG', emel: u.email || '', masa: siriSekarang() })));
  }
  await catat([{ tindakan: 'ASINGKAN NAMA', butiran: `${e} diasingkan dari ${lama}` }]);
  await muatSemula();
}

export async function tukarNamaUtama(lama, baru) {
  const b = ejaan(baru);
  const ahli = ahliSemasa([lama]);
  ahli.add(b);
  await tulisKumpulan(ahli, b);
  await catat([{ tindakan: 'NAMA UTAMA', butiran: `Nama utama ${ejaan(lama)} ditukar kepada ${b}` }]);
  await muatSemula();
}

// Tanda kumpulan cadangan sebagai bukan pemilik yang sama (ya = true), atau batalkan tanda itu.
export async function tandaBukanSama(kunci, ya = true) {
  const u = state.user || {};
  if (ya) await tambahBaris('pemilik', [{ ejaan: kunci, utama: '', keputusan: 'BUKAN SAMA', emel: u.email || '', masa: siriSekarang() }]);
  else await buangBaris('pemilik', (x) => str(x.keputusan).toUpperCase() === 'BUKAN SAMA' && str(x.ejaan) === kunci);
  await catat([{ tindakan: ya ? 'BUKAN SAMA' : 'SEMAK SEMULA', butiran: ya ? `Bukan pemilik sama: ${kunci}` : `Tanda bukan sama dibatalkan: ${kunci}` }]);
  await muatSemula();
}
