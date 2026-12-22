// Service worker: simpan kod app supaya boleh dibuka tanpa internet.
// Kod sentiasa diambil dari rangkaian dahulu (versi terbaru), simpanan hanya bila luar talian.
// Data permit (Google API) tidak pernah disimpan di sini.
const VERSION = 'amp-1.18.0';
const FONTS = 'amp-fonts';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/tema.js', 'js/config.js', 'js/util.js', 'js/icons.js', 'js/google.js', 'js/store.js', 'js/ui.js', 'js/install.js', 'js/imbas.js', 'js/ketua.js',
  'js/tab.js', 'js/semak.js', 'js/pemilik.js', 'js/xlsx.js', 'js/akses.js', 'js/baharu.js',
  'js/views/login.js', 'js/views/utama.js', 'js/views/cari.js', 'js/views/jadual.js', 'js/views/butiran.js', 'js/views/borang.js',
  'js/views/hasil.js', 'js/views/profil.js', 'js/views/scan.js', 'js/views/padam.js', 'js/views/tong.js', 'js/views/log.js', 'js/views/betul.js',
  'js/views/pemilik.js', 'js/views/importx.js', 'js/views/kelompok.js', 'js/views/pengguna.js', 'js/views/kadar.js',
  'js/unjuran.js', 'js/views/unjuran-v.js', 'js/views/peta.js', 'js/views/laporan.js',
  'js/unit.js', 'js/sasaran.js', 'js/petakecil.js', 'js/views/menu.js',
  'js/kesalahan.js', 'js/idb.js', 'js/pdf.js', 'js/harian-pdf.js', 'js/harian.js', 'js/views/harian.js', 'js/views/harian-borang.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-32.png', 'icons/icon-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.includes('/__demo/')) return;
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./'))),
    );
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(FONTS).then((c) => c.put(req, copy));
        return res;
      })),
    );
  }
});
