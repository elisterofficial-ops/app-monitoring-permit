// Simpanan dalam telefon (IndexedDB) untuk Laporan harian:
// - 'keluar': draf dan laporan yang belum dihantar, termasuk gambar yang belum dimuat naik
// - 'gambar': salinan gambar yang sudah dimuat naik, ikut ID fail Drive, supaya paparan dan PDF tidak perlu muat turun semula
// Gambar disimpan sebagai ArrayBuffer, bukan Blob: Safari di iPhone kadang-kadang gagal membuka Blob dari IndexedDB.
const NAMA = 'amp-harian';
let dbJanji = null;

function buka() {
  if (dbJanji) return dbJanji;
  dbJanji = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('Pelayar ini tidak boleh menyimpan laporan dalam telefon.')); return; }
    const req = indexedDB.open(NAMA, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('keluar')) db.createObjectStore('keluar', { keyPath: 'kunci' });
      if (!db.objectStoreNames.contains('gambar')) db.createObjectStore('gambar', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbJanji = null; };
      resolve(db);
    };
    req.onerror = () => { dbJanji = null; reject(req.error || new Error('Simpanan telefon tidak dapat dibuka.')); };
    req.onblocked = () => { dbJanji = null; reject(new Error('Tutup tab lain app ini, kemudian cuba lagi.')); };
  });
  return dbJanji;
}

async function urus(store, mod, fn) {
  const db = await buka();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mod);
    const st = tx.objectStore(store);
    let hasil;
    const req = fn(st);
    if (req) req.onsuccess = () => { hasil = req.result; };
    tx.oncomplete = () => resolve(hasil);
    tx.onerror = () => reject(tx.error || new Error('Simpanan telefon gagal.'));
    tx.onabort = () => reject(tx.error || new Error('Simpanan telefon penuh atau gagal.'));
  });
}

export const idbAmbil = (store, kunci) => urus(store, 'readonly', (st) => st.get(kunci));
export const idbSemua = (store) => urus(store, 'readonly', (st) => st.getAll());
export const idbSimpan = (store, obj) => urus(store, 'readwrite', (st) => st.put(obj));
export const idbBuang = (store, kunci) => urus(store, 'readwrite', (st) => st.delete(kunci));

export async function keBuffer(blob) {
  if (blob.arrayBuffer) return blob.arrayBuffer();
  return new Response(blob).arrayBuffer();
}

export const keBlob = (g) => new Blob([g.buf], { type: g.type || 'image/jpeg' });

// Simpan salinan gambar yang sudah dimuat naik. Hanya 80 gambar terbaru disimpan.
export async function simpanGambar(id, blob) {
  await idbSimpan('gambar', { id, buf: await keBuffer(blob), type: blob.type || 'image/jpeg', masa: Date.now() });
  const semua = await idbSemua('gambar');
  if (semua.length <= 80) return;
  semua.sort((a, b) => a.masa - b.masa);
  for (const g of semua.slice(0, semua.length - 80)) await idbBuang('gambar', g.id);
}

export async function ambilGambar(id) {
  const g = await idbAmbil('gambar', id).catch(() => null);
  return g ? keBlob(g) : null;
}
