// Tema paparan: gelap ("Bilik operasi") atau terang ("Rasmi").
// Fail ini dimuat sebelum CSS dilukis supaya skrin tidak berkelip dari gelap ke terang.
// Pilihan disimpan di peranti ini sahaja: 'auto' ikut tetapan telefon atau komputer, 'gelap', atau 'terang'.
(function () {
  var KUNCI = 'amp-tema';
  var WARNA = { gelap: '#0a0b0c', terang: '#f6f2e9' };
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  var dengar = [];

  function pilihan() {
    try {
      var v = localStorage.getItem(KUNCI);
      return v === 'gelap' || v === 'terang' ? v : 'auto';
    } catch (e) {
      return 'auto';
    }
  }

  function berkesan() {
    var p = pilihan();
    if (p !== 'auto') return p;
    return mq && mq.matches ? 'terang' : 'gelap';
  }

  function guna() {
    var t = berkesan();
    var root = document.documentElement;
    root.setAttribute('data-tema', t);
    root.style.colorScheme = t === 'terang' ? 'light' : 'dark';
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', WARNA[t]);
    for (var i = 0; i < dengar.length; i++) {
      try { dengar[i](t); } catch (e) { /* abaikan */ }
    }
  }

  function tetap(v) {
    try {
      if (v === 'gelap' || v === 'terang') localStorage.setItem(KUNCI, v);
      else localStorage.removeItem(KUNCI);
    } catch (e) { /* simpanan disekat: tema kekal untuk sesi ini sahaja */ }
    guna();
  }

  if (mq) {
    var ubah = function () { if (pilihan() === 'auto') guna(); };
    if (mq.addEventListener) mq.addEventListener('change', ubah);
    else if (mq.addListener) mq.addListener(ubah);
  }

  window.ampTema = {
    pilihan: pilihan,
    berkesan: berkesan,
    tetap: tetap,
    // Tukar antara gelap dan terang (butang matahari/bulan).
    togol: function () { tetap(berkesan() === 'gelap' ? 'terang' : 'gelap'); },
    dengar: function (fn) { dengar.push(fn); },
  };
  guna();
}());
