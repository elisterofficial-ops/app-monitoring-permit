// Permit baharu: rekod yang ditambah atau diimport melalui app dalam beberapa hari lepas, ikut LOG AKTIVITI.
// Rekod yang ditaip terus dalam Google Sheet tiada dalam log, jadi tidak dikira baharu.
import { state } from './store.js';
import { bacaLog, siriSekarang } from './tab.js';

export const HARI_BAHARU = 7;

let peta = null; // Map ID rekod -> { bila, oleh }
let janji = null;
let dibuatPada = 0;

// Senarai semasa (null jika log belum dibaca).
export const baharu = () => peta;
export const isBaharu = (r) => !!(peta && peta.has(r.id));
export const infoBaharu = (r) => (peta && peta.get(r.id)) || null;

// Log dibaca semula bila data permit dimuat selepas senarai ini dibuat (rekod baharu dari peranti lain atau dari awak).
export function muatBaharu() {
  if (state.ketua) return Promise.resolve(null);
  if (janji && dibuatPada >= state.loadedAt) return janji;
  dibuatPada = Date.now();
  janji = bacaLog({ segar: true }).then((rows) => {
    const had = siriSekarang() - HARI_BAHARU;
    const m = new Map();
    for (const r of rows) {
      if ((r.tindakan === 'TAMBAH' || r.tindakan === 'IMPORT') && r.id && typeof r.masa === 'number' && r.masa >= had && !m.has(r.id)) {
        m.set(r.id, { bila: r.bila, oleh: String(r.nama || r.emel || '').trim() });
      }
    }
    peta = m;
    return m;
  }).catch((e) => {
    console.warn('Log aktiviti tidak dapat dibaca untuk senarai permit baharu', e);
    janji = null;
    if (!peta) peta = new Map();
    return peta;
  });
  return janji;
}
