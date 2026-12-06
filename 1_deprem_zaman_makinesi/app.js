/* Türkiye Deprem Zaman Makinesi
 * Saf JS + MapLibre GL JS. Derleme adımı yok.
 * Veri: data/earthquakes.geojson (scripts/prepare_data.py ile üretilir)
 */
(function () {
  'use strict';

  // ---------- Ayarlar ----------
  const VERI_YOLU = 'data/earthquakes.geojson';
  const ALTLIK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
  let BASLANGIC_YIL = 1976;           // veriden güncellenir (ilk kaydın yılı)
  let BASLANGIC = Date.UTC(BASLANGIC_YIL, 0, 1);
  const YIL_MS = 365.25 * 24 * 3600 * 1000;
  const YIL_PER_SN = 0.5;            // 1x hızda saniyede 0,5 yıl (50 yıl ≈ 100 sn; 4x ≈ 25 sn)
  const PENCERE_YIL = 5;             // kayan pencere genişliği
  const PARLAMA_SN = 0.9;            // yeni depremin parlama süresi (gerçek zaman)
  const BUYUK_ESIK = 7.0;            // vurgu eşiği
  const BUYUK_DURAKLAMA_MS = 1800;   // büyük depremde bekleme
  const VURGU_GOSTERIM_MS = 3200;    // etiketin ekranda kalma süresi
  const GUNCELLEME_MS = 80;          // ana katmanı en fazla bu sıklıkla güncelle

  const params = new URLSearchParams(location.search);
  const KAYIT = params.get('kayit') === '1';
  if (KAYIT) document.body.classList.add('kayit');

  const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz',
    'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const sayiBicim = new Intl.NumberFormat('tr-TR');
  // Zamanlar AFAD'daki Türkiye yerel saatiyle, UTC gibi saklanıyor; bu yüzden UTC olarak gösteriyoruz.
  const trTarih = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const trTarihSaat = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const $ = (id) => document.getElementById(id);
  const el = {
    yil: $('yil'), ay: $('ay'), sayi: $('sayi'), enb: $('yilin-enbuyugu'), vurgu: $('vurgu'),
    oynat: $('oynat'), kaydirici: $('kaydirici'), hizlar: $('hizlar'), modlar: $('modlar'),
    ipucu: $('ipucu'), hata: $('hata')
  };

  // ---------- Durum ----------
  let ozellikler = [];   // zamana göre sıralı GeoJSON feature listesi
  let zamanlar = null;   // Float64Array, ikili arama için
  let buyukler = [];     // M >= 7 depremlerin indeksleri
  let yilinEnBuyugu = {}; // yıl -> feature
  let BITIS = Date.now();
  let aySayisi = 0;

  let simdi = BASLANGIC;   // gösterilen an (veri zamanı, ms)
  let oynuyor = false;
  let hiz = 1;
  let mod = 'birikimli';
  let sonKare = 0;
  let sonGuncelleme = 0;
  let duraklamaBitis = 0;  // büyük deprem duraklaması (performance.now)
  let sonrakiBuyuk = 0;    // buyukler içindeki sıradaki vurgu indeksi
  let vurguZamanlayici = null;
  let haritaHazir = false;
  let kaydiriciSurukleniyor = false;

  const veriHizi = () => hiz * YIL_PER_SN * YIL_MS / 1000; // veri-ms / gerçek-ms

  // ---------- Yardımcılar ----------
  function sonIndeks(t) {          // t'ye kadar (dahil) kaç deprem var
    let lo = 0, hi = zamanlar.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (zamanlar[m] <= t) lo = m + 1; else hi = m; }
    return lo;
  }
  function ayIndeksi(t) {
    const d = new Date(t);
    return (d.getUTCFullYear() - BASLANGIC_YIL) * 12 + d.getUTCMonth();
  }
  function aydanZaman(m) { return Date.UTC(BASLANGIC_YIL, m, 1); }
  function kisaYer(yer) { return (yer || '').trim(); }

  // ---------- Harita ----------
  const map = new maplibregl.Map({
    container: 'map',
    style: ALTLIK,
    center: [35.2, 39.0],
    zoom: window.innerWidth < 640 ? 4.3 : 5.2,
    minZoom: 3, maxZoom: 11,
    attributionControl: { compact: window.innerWidth < 640 },
    dragRotate: false, pitchWithRotate: false
  });
  map.touchZoomRotate.disableRotation();

  const bos = { type: 'FeatureCollection', features: [] };

  // Büyüklüğe göre üstel yarıçap (lejanttaki dairelerle uyumlu)
  const yaricap = ['interpolate', ['exponential', 1.7], ['get', 'mag'],
    4, 2.5, 5, 5, 6, 9, 7, 15, 8, 24];
  // Derinliğe göre renk (sığ = sarı, derin = mor)
  const renk = ['interpolate', ['linear'], ['get', 'depth'],
    0, '#ffe066', 15, '#ff9f1c', 40, '#f25c54', 100, '#9b5de5'];

  map.on('load', () => {
    map.addSource('depremler', { type: 'geojson', data: bos });
    map.addSource('parlama', { type: 'geojson', data: bos });

    map.addLayer({ id: 'hale', type: 'circle', source: 'depremler', paint: {
      'circle-radius': ['*', yaricap, 2.2],
      'circle-color': renk,
      'circle-blur': 1,
      'circle-opacity': ['*', 0.35, ['get', 'o']]
    } });
    map.addLayer({ id: 'nokta', type: 'circle', source: 'depremler', paint: {
      'circle-radius': yaricap,
      'circle-color': renk,
      'circle-opacity': ['*', 0.85, ['get', 'o']],
      'circle-stroke-color': 'rgba(255,255,255,0.35)',
      'circle-stroke-width': ['case', ['>=', ['get', 'mag'], 6], 0.8, 0]
    } });
    map.addLayer({ id: 'parlama', type: 'circle', source: 'parlama', paint: {
      'circle-radius': ['*', yaricap, ['+', 1, ['*', 2, ['get', 'a']]]],
      'circle-color': '#fff6d5',
      'circle-blur': 0.6,
      'circle-opacity': ['*', 0.9, ['get', 'a']]
    } });

    haritaHazir = true;
    veriyiYukle();
  });

  map.on('error', (e) => { if (e && e.error) console.warn('Harita hatası:', e.error.message || e.error); });

  // ---------- Veri ----------
  async function veriyiYukle() {
    let gj;
    try {
      const yanit = await fetch(VERI_YOLU, { cache: 'no-cache' });
      if (!yanit.ok) throw new Error(yanit.status + ' ' + yanit.statusText);
      gj = await yanit.json();
    } catch (err) {
      el.hata.innerHTML = 'Veri yüklenemedi (<code>' + VERI_YOLU + '</code>).<br>' +
        'Sayfayı <code>python -m http.server</code> ile açtığından ve veri dosyasının üretildiğinden emin ol.<br><small>' +
        String(err.message || err) + '</small>';
      el.hata.classList.remove('gizli');
      return;
    }

    ozellikler = gj.features.filter(f => f && f.properties && isFinite(f.properties.t))
      .sort((a, b) => a.properties.t - b.properties.t);
    zamanlar = Float64Array.from(ozellikler, f => f.properties.t);

    buyukler = [];
    yilinEnBuyugu = {};
    ozellikler.forEach((f, i) => {
      const p = f.properties;
      if (p.mag >= BUYUK_ESIK) buyukler.push(i);
      const y = p.year;
      if (!yilinEnBuyugu[y] || p.mag > yilinEnBuyugu[y].properties.mag) yilinEnBuyugu[y] = f;
    });

    const sonT = zamanlar.length ? zamanlar[zamanlar.length - 1] : Date.now();
    BITIS = Math.max(sonT, Date.now());
    // Zaman aralığı veriden gelir: başlık ve kaydırıcı ilk kaydın yılından başlar
    if (zamanlar.length) {
      BASLANGIC_YIL = new Date(zamanlar[0]).getUTCFullYear();
      BASLANGIC = Date.UTC(BASLANGIC_YIL, 0, 1);
    }
    const aralik = '(' + BASLANGIC_YIL + ' – ' + new Date(BITIS).getUTCFullYear() + ')';
    document.getElementById('aralik').textContent = aralik;
    document.title = 'Türkiye Deprem Zaman Makinesi ' + aralik;
    aySayisi = ayIndeksi(BITIS);
    el.kaydirici.max = String(aySayisi);

    if (KAYIT) {
      zamanaGit(BASLANGIC, true);
      hiz = Number(params.get('hiz')) || 4;
      setTimeout(baslat, 1200);
    } else {
      // Normal açılışta harita dolu görünsün: en sona git
      zamanaGit(BITIS, true);
    }
  }

  // ---------- Çizim ----------
  function anaKatmaniGuncelle() {
    if (!haritaHazir || !zamanlar) return;
    const son = sonIndeks(simdi);
    let ilk = 0;
    const pencereMs = PENCERE_YIL * YIL_MS;
    if (mod === 'kayan') ilk = sonIndeks(simdi - pencereMs);

    const liste = new Array(son - ilk);
    for (let i = ilk; i < son; i++) {
      const f = ozellikler[i];
      let o = 1;
      if (mod === 'kayan') o = Math.max(0.08, 1 - (simdi - f.properties.t) / pencereMs);
      f.properties.o = o;
      liste[i - ilk] = f;
    }
    map.getSource('depremler').setData({ type: 'FeatureCollection', features: liste });
    bilgiPaneliniGuncelle(son);
  }

  function parlamayiGuncelle() {
    if (!haritaHazir || !zamanlar) return;
    if (!oynuyor && performance.now() > duraklamaBitis) {
      map.getSource('parlama').setData(bos);
      return;
    }
    const sureVeri = PARLAMA_SN * 1000 * veriHizi();
    const son = sonIndeks(simdi);
    const ilk = sonIndeks(simdi - sureVeri);
    const liste = [];
    for (let i = ilk; i < son; i++) {
      const f = ozellikler[i];
      const a = 1 - (simdi - f.properties.t) / sureVeri;
      liste.push({ type: 'Feature', geometry: f.geometry, properties: { mag: f.properties.mag, a: Math.max(0, a) } });
    }
    map.getSource('parlama').setData({ type: 'FeatureCollection', features: liste });
  }

  function bilgiPaneliniGuncelle(son) {
    const d = new Date(simdi);
    const yil = d.getUTCFullYear();
    el.yil.textContent = yil;
    el.ay.textContent = AYLAR[d.getUTCMonth()];
    el.sayi.textContent = sayiBicim.format(son);
    // O yılın, o ana kadarki en büyüğü (geleceği göstermemek için)
    let enb = null;
    const yilBas = Date.UTC(yil, 0, 1);
    for (let i = son - 1; i >= 0 && zamanlar[i] >= yilBas; i--) {
      if (!enb || ozellikler[i].properties.mag > enb.properties.mag) enb = ozellikler[i];
    }
    el.enb.innerHTML = enb
      ? 'Yılın en büyüğü: <b>M' + enb.properties.mag.toFixed(1) + '</b> · ' + kisaYer(enb.properties.place)
      : '&nbsp;';
    if (!kaydiriciSurukleniyor) el.kaydirici.value = String(ayIndeksi(simdi));
  }

  // ---------- Zaman kontrolü ----------
  function zamanaGit(t, hemen) {
    simdi = Math.min(Math.max(t, BASLANGIC), BITIS);
    // Sıradaki büyük deprem göstergesini yeniden ayarla
    sonrakiBuyuk = 0;
    while (sonrakiBuyuk < buyukler.length && zamanlar[buyukler[sonrakiBuyuk]] <= simdi) sonrakiBuyuk++;
    anaKatmaniGuncelle();
    parlamayiGuncelle();
  }

  function baslat() {
    if (!zamanlar) return;
    if (simdi >= BITIS) zamanaGit(BASLANGIC, true);
    oynuyor = true;
    el.oynat.textContent = '❚❚';
    el.oynat.setAttribute('aria-label', 'Duraklat');
    sonKare = performance.now();
    requestAnimationFrame(kare);
  }
  function durdur() {
    oynuyor = false;
    el.oynat.textContent = '▶';
    el.oynat.setAttribute('aria-label', 'Oynat');
    parlamayiGuncelle();
  }

  function kare(simdiGercek) {
    if (!oynuyor) return;
    const dt = Math.min(100, simdiGercek - sonKare); // sekme arka plandaysa sıçramayı sınırla
    sonKare = simdiGercek;

    if (simdiGercek < duraklamaBitis) {
      requestAnimationFrame(kare);
      return;
    }

    let yeni = simdi + dt * veriHizi();

    // Büyük deprem vurgusu: sınırı geçiyorsak o anda dur
    if (sonrakiBuyuk < buyukler.length) {
      const idx = buyukler[sonrakiBuyuk];
      const tB = zamanlar[idx];
      if (tB <= yeni) {
        yeni = tB;
        sonrakiBuyuk++;
        simdi = yeni;
        anaKatmaniGuncelle();
        parlamayiGuncelle();
        sonGuncelleme = simdiGercek;
        buyukDepremVurgusu(ozellikler[idx]);
        duraklamaBitis = simdiGercek + BUYUK_DURAKLAMA_MS;
        requestAnimationFrame(kare);
        return;
      }
    }

    simdi = yeni;
    if (simdi >= BITIS) {
      simdi = BITIS;
      anaKatmaniGuncelle();
      durdur();
      return;
    }

    if (simdiGercek - sonGuncelleme >= GUNCELLEME_MS) {
      anaKatmaniGuncelle();
      sonGuncelleme = simdiGercek;
    }
    parlamayiGuncelle();
    requestAnimationFrame(kare);
  }

  function buyukDepremVurgusu(f) {
    const p = f.properties;
    el.vurgu.textContent = trTarih.format(new Date(p.t)) + ', ' + kisaYer(p.place) + ', M' + p.mag.toFixed(1);
    el.vurgu.classList.remove('gizli');
    clearTimeout(vurguZamanlayici);
    vurguZamanlayici = setTimeout(() => el.vurgu.classList.add('gizli'), VURGU_GOSTERIM_MS);
  }

  // ---------- Arayüz olayları ----------
  el.oynat.addEventListener('click', () => (oynuyor ? durdur() : baslat()));

  el.kaydirici.addEventListener('input', () => {
    kaydiriciSurukleniyor = true;
    duraklamaBitis = 0;
    const m = Number(el.kaydirici.value);
    // Son ay seçildiyse en son depreme kadar göster
    zamanaGit(m >= aySayisi ? BITIS : aydanZaman(m + 1) - 1, true);
    kaydiriciSurukleniyor = false;
  });

  el.hizlar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-hiz]');
    if (!b) return;
    hiz = Number(b.dataset.hiz);
    [...el.hizlar.children].forEach(x => x.classList.toggle('secili', x === b));
  });

  el.modlar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mod]');
    if (!b) return;
    mod = b.dataset.mod;
    [...el.modlar.children].forEach(x => x.classList.toggle('secili', x === b));
    anaKatmaniGuncelle();
  });

  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); oynuyor ? durdur() : baslat(); }
  });

  // Tooltip
  function ipucuGoster(e) {
    const f = e.features && e.features[0];
    if (!f) return;
    const p = f.properties;
    map.getCanvas().style.cursor = 'pointer';
    el.ipucu.innerHTML =
      '<b>M' + Number(p.mag).toFixed(1) + '</b> · ' + kisaYer(p.place) + '<br>' +
      trTarihSaat.format(new Date(Number(p.t))) + '<br>' +
      'Derinlik: ' + Number(p.depth).toFixed(1).replace('.', ',') + ' km';
    const x = e.point.x + 14, y = e.point.y + 14;
    el.ipucu.style.left = Math.min(x, window.innerWidth - 250) + 'px';
    el.ipucu.style.top = Math.min(y, window.innerHeight - 90) + 'px';
    el.ipucu.classList.remove('gizli');
  }
  map.on('mousemove', 'nokta', ipucuGoster);
  map.on('mouseleave', 'nokta', () => {
    map.getCanvas().style.cursor = '';
    el.ipucu.classList.add('gizli');
  });
  // Dokunmatikte dokununca göster
  map.on('click', 'nokta', ipucuGoster);
  map.on('click', (e) => {
    if (!map.getLayer('nokta')) return;
    if (!map.queryRenderedFeatures(e.point, { layers: ['nokta'] }).length) el.ipucu.classList.add('gizli');
  });
})();
