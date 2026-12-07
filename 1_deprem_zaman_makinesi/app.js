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
  let tumOzellikler = []; // tüm kayıtlar (zamana göre sıralı)
  let ozellikler = [];   // büyüklük filtresinden geçenler
  let minMag = 4;
  let sonKonum = null;   // son sorgulanan [lon, lat]
  let ucBoyut = params.get('3b') === '1'; // 3B enerji sütunları
  let zamanlar = null;   // Float64Array, ikili arama için
  let buyukler = [];     // M >= 7 depremlerin indeksleri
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
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-right');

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

    // 3B enerji sütunları (yalnızca 3B modunda görünür)
    map.addSource('sutunlar', { type: 'geojson', data: bos });
    map.addLayer({ id: 'sutun', type: 'fill-extrusion', source: 'sutunlar', layout: { visibility: 'none' }, paint: {
      'fill-extrusion-height': ['get', 'h'],
      'fill-extrusion-base': 0,
      'fill-extrusion-color': ['step', ['get', 'm'], '#ffe066', 5, '#ff9f1c', 6, '#f25c54', 7, '#9b5de5'],
      'fill-extrusion-opacity': 0.88
    } });

    // Konum sorgusu: 50 km'lik daire ve merkez
    map.addSource('konum', { type: 'geojson', data: bos });
    map.addLayer({ id: 'konum-alan', type: 'fill', source: 'konum', filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': '#ff9f1c', 'fill-opacity': 0.06 } }, 'hale');
    map.addLayer({ id: 'konum-cizgi', type: 'line', source: 'konum', filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'line-color': '#ff9f1c', 'line-width': 1.5, 'line-dasharray': [2, 2], 'line-opacity': 0.9 } });
    map.addLayer({ id: 'konum-merkez', type: 'circle', source: 'konum', filter: ['==', ['geometry-type'], 'Point'],
      paint: { 'circle-radius': 5, 'circle-color': '#fff', 'circle-stroke-color': '#ff9f1c', 'circle-stroke-width': 2 } });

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

    tumOzellikler = gj.features.filter(f => f && f.properties && isFinite(f.properties.t))
      .sort((a, b) => a.properties.t - b.properties.t);
    esigiUygula();

    const sonT = tumOzellikler.length ? tumOzellikler[tumOzellikler.length - 1].properties.t : Date.now();
    BITIS = Math.max(sonT, Date.now());
    // Zaman aralığı veriden gelir: başlık ve kaydırıcı ilk kaydın yılından başlar
    if (tumOzellikler.length) {
      BASLANGIC_YIL = new Date(tumOzellikler[0].properties.t).getUTCFullYear();
      BASLANGIC = Date.UTC(BASLANGIC_YIL, 0, 1);
    }
    const aralik = '(' + BASLANGIC_YIL + ' – ' + new Date(BITIS).getUTCFullYear() + ')';
    document.getElementById('aralik').textContent = aralik;
    document.title = 'Türkiye Deprem Zaman Makinesi ' + aralik;
    aySayisi = ayIndeksi(BITIS);
    el.kaydirici.max = String(aySayisi);

    grafigiKur();
    listeyiKur();
    if (ucBoyut) ucBoyutAyarla(true, false);

    if (KAYIT) {
      zamanaGit(BASLANGIC, true);
      hiz = Number(params.get('hiz')) || 4;
      setTimeout(baslat, 1200);
    } else {
      // Normal açılışta harita dolu görünsün: en sona git
      zamanaGit(BITIS, true);
    }
  }

  // Büyüklük filtresi: ozellikler / zamanlar / buyukler listelerini yeniden kurar
  function esigiUygula() {
    ozellikler = tumOzellikler.filter(f => f.properties.mag >= minMag);
    zamanlar = Float64Array.from(ozellikler, f => f.properties.t);
    buyukler = [];
    ozellikler.forEach((f, i) => { if (f.properties.mag >= BUYUK_ESIK) buyukler.push(i); });
    document.getElementById('esik-etiket').textContent = '(M ≥ ' + minMag.toFixed(1).replace('.', ',') + ')';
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
    if (ucBoyut) sutunlariGuncelle(liste);
    bilgiPaneliniGuncelle(son);
  }

  // ---------- 3B sütunlar ----------
  // Her deprem kendi sütunudur. Yükseklik ve renk büyüklük sınıfına göre:
  // M4 sarı/kısa, M5 turuncu, M6 kırmızı, M7+ mor/çok uzun.
  function sutunlariGuncelle(liste) {
    const ozl = new Array(liste.length);
    for (let i = 0; i < liste.length; i++) {
      const f = liste[i];
      const [lon, lat] = f.geometry.coordinates;
      const m = f.properties.mag;
      const yari = 0.03 + (m - 4) * 0.022;                 // kare yarı kenarı (derece)
      const yariX = yari / Math.cos(lat * Math.PI / 180);
      ozl[i] = { type: 'Feature', properties: { m, o: f.properties.o || 1,
          h: 4000 * Math.pow(2.6, m - 4) },               // M4 ≈ 4 km, M5 ≈ 10, M6 ≈ 27, M7 ≈ 70, M7.7 ≈ 140 km
        geometry: { type: 'Polygon', coordinates: [[[lon - yariX, lat - yari], [lon + yariX, lat - yari],
          [lon + yariX, lat + yari], [lon - yariX, lat + yari], [lon - yariX, lat - yari]]] } };
    }
    map.getSource('sutunlar').setData({ type: 'FeatureCollection', features: ozl });
  }

  function ucBoyutAyarla(acik, animasyonlu) {
    ucBoyut = acik;
    document.getElementById('uc-boyut').classList.toggle('secili', acik);
    document.body.classList.toggle('uc-boyut', acik);
    map.setLayoutProperty('sutun', 'visibility', acik ? 'visible' : 'none');
    ['hale', 'nokta'].forEach(id => map.setPaintProperty(id, 'circle-opacity',
      acik ? ['*', 0.12, ['get', 'o']] : (id === 'hale' ? ['*', 0.35, ['get', 'o']] : ['*', 0.85, ['get', 'o']])));
    if (acik) { map.dragRotate.enable(); map.touchZoomRotate.enableRotation(); }
    else { map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); }
    const kamera = acik ? { pitch: 58, bearing: -18 } : { pitch: 0, bearing: 0 };
    animasyonlu ? map.easeTo({ ...kamera, duration: 1200 }) : map.jumpTo(kamera);
    if (!acik) map.getSource('sutunlar').setData(bos);
    anaKatmaniGuncelle();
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
    grafigiBoya(yil);
  }

  // ---------- Yıllık grafik ----------
  const grafikEl = document.getElementById('grafik');
  let cubuklar = [];
  let boyananYil = null;
  function grafigiKur() {
    const sayilar = {};
    ozellikler.forEach(f => { sayilar[f.properties.year] = (sayilar[f.properties.year] || 0) + 1; });
    const sonYil = new Date(BITIS).getUTCFullYear();
    let enCok = 1;
    for (let y = BASLANGIC_YIL; y <= sonYil; y++) enCok = Math.max(enCok, sayilar[y] || 0);
    grafikEl.innerHTML = '';
    cubuklar = [];
    const etiket = document.createElement('div');
    etiket.id = 'grafik-etiket';
    etiket.style.display = 'none';
    for (let y = BASLANGIC_YIL; y <= sonYil; y++) {
      const n = sayilar[y] || 0;
      const c = document.createElement('div');
      c.className = 'cubuk';
      c.style.height = Math.max(2, Math.sqrt(n / enCok) * 100) + '%';
      c.dataset.yil = y;
      c.addEventListener('mouseenter', () => {
        etiket.textContent = y + ': ' + sayiBicim.format(n) + ' deprem';
        etiket.style.display = 'block';
        etiket.style.left = (c.offsetLeft + c.offsetWidth / 2) + 'px';
        etiket.style.top = (c.offsetTop - 4) + 'px';
      });
      c.addEventListener('mouseleave', () => { etiket.style.display = 'none'; });
      c.addEventListener('click', () => {
        duraklamaBitis = 0;
        zamanaGit(y === sonYil ? BITIS : Date.UTC(y + 1, 0, 1) - 1, true);
      });
      grafikEl.appendChild(c);
      cubuklar.push(c);
    }
    grafikEl.parentNode.appendChild(etiket);
    boyananYil = null;
  }
  function grafigiBoya(yil) {
    if (yil === boyananYil || !cubuklar.length) return;
    boyananYil = yil;
    cubuklar.forEach((c, i) => {
      const y = BASLANGIC_YIL + i;
      c.classList.toggle('gecmis', y < yil);
      c.classList.toggle('simdi', y === yil);
    });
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

  document.getElementById('uc-boyut').addEventListener('click', () => ucBoyutAyarla(!ucBoyut, true));

  document.getElementById('esikler').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-esik]');
    if (!b || !tumOzellikler.length) return;
    minMag = Number(b.dataset.esik);
    [...b.parentNode.children].forEach(x => x.classList.toggle('secili', x === b));
    esigiUygula();
    grafigiKur();
    zamanaGit(simdi, true);
    if (sonKonum && !konumEl.classList.contains('gizli')) konumSorgula(sonKonum[0], sonKonum[1]);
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
    if (!KAYIT) konumSorgula(e.lngLat.lng, e.lngLat.lat);
  });

  // ---------- Büyük depremler listesi ----------
  const listePanel = document.getElementById('buyuk-liste');
  const listeEl = document.getElementById('liste');
  const listeAc = document.getElementById('liste-ac');
  function listeyiKur() {
    const secilen = tumOzellikler.filter(f => f.properties.mag >= 6)
      .sort((a, b) => b.properties.t - a.properties.t);
    listeEl.innerHTML = '';
    secilen.forEach(f => {
      const p = f.properties;
      const li = document.createElement('li');
      li.innerHTML = '<span class="m">' + p.mag.toFixed(1) + '</span><span>' + kisaYer(p.place) +
        '</span><span class="tarih">' + trTarih.format(new Date(p.t)) + ' · ' + p.depth.toFixed(0) + ' km derinlik</span>';
      li.addEventListener('click', () => depremeGit(f, li));
      listeEl.appendChild(li);
    });
  }
  function depremeGit(f, li) {
    durdur();
    duraklamaBitis = 0;
    [...listeEl.children].forEach(x => x.classList.toggle('aktif', x === li));
    const [lon, lat] = f.geometry.coordinates;
    // Zamanı depremden bir gün sonrasına al: deprem ve ilk artçılar görünsün
    zamanaGit(f.properties.t + 24 * 3600 * 1000, true);
    map.flyTo({ center: [lon, lat], zoom: Math.max(7, map.getZoom()), speed: 1.4 });
    buyukDepremVurgusu(f);
    konumSorgula(lon, lat);
    if (window.innerWidth < 640) listeyiKapat();
  }
  function listeyiKapat() { listePanel.classList.add('gizli'); listeAc.classList.remove('secili'); }
  listeAc.addEventListener('click', () => {
    const acik = listePanel.classList.toggle('gizli') === false;
    listeAc.classList.toggle('secili', acik);
  });
  document.getElementById('liste-kapat').addEventListener('click', listeyiKapat);

  // ---------- Konum sorgusu ----------
  let YARICAP_KM = 50;
  const konumEl = document.getElementById('konum');
  const konumIcerik = document.getElementById('konum-icerik');
  const konumIpucu = document.getElementById('konum-ipucu');

  function mesafeKm(lon1, lat1, lon2, lat2) {
    const R = 6371, r = Math.PI / 180;
    const dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function daire(lon, lat, km) {
    const k = [];
    for (let i = 0; i <= 64; i++) {
      const aci = (i / 64) * 2 * Math.PI;
      const dLat = (km / 111.32) * Math.sin(aci);
      const dLon = (km / (111.32 * Math.cos(lat * Math.PI / 180))) * Math.cos(aci);
      k.push([lon + dLon, lat + dLat]);
    }
    return k;
  }
  function depremYazisi(f) {
    const p = f.properties;
    return '<b>M' + p.mag.toFixed(1) + '</b> · ' + kisaYer(p.place) + '<br>' + trTarih.format(new Date(p.t));
  }

  function konumSorgula(lon, lat) {
    if (!zamanlar) return;
    sonKonum = [lon, lat];
    const icinde = ozellikler.filter(f => mesafeKm(lon, lat, f.geometry.coordinates[0], f.geometry.coordinates[1]) <= YARICAP_KM);
    map.getSource('konum').setData({ type: 'FeatureCollection', features: [
      { type: 'Feature', geometry: { type: 'Polygon', coordinates: [daire(lon, lat, YARICAP_KM)] }, properties: {} },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: {} }
    ] });

    if (!icinde.length) {
      konumIcerik.innerHTML = '<div class="konum-sayi">0</div><div class="sifir">' + BASLANGIC_YIL +
        '\'dan bu yana burada M' + minMag + '+ deprem kaydı yok.</div>';
    } else {
      const enBuyuk = icinde.reduce((a, b) => (b.properties.mag > a.properties.mag ? b : a));
      const enSon = icinde[icinde.length - 1];
      const ustEsik = minMag + 1;
      const m5 = icinde.filter(f => f.properties.mag >= ustEsik).length;
      const yillar = new Date(BITIS).getUTCFullYear() - BASLANGIC_YIL + 1;
      konumIcerik.innerHTML =
        '<div class="konum-sayi">' + sayiBicim.format(icinde.length) + ' <small>deprem (M ≥ ' + minMag + ', ' + BASLANGIC_YIL + '–bugün)</small></div>' +
        '<div class="satir">Yılda ortalama <b>' + (icinde.length / yillar).toFixed(1).replace('.', ',') + '</b> · M' + ustEsik + ' ve üstü: <b>' + m5 + '</b></div>' +
        '<div class="satir"><span class="etiket">En büyüğü</span>' + depremYazisi(enBuyuk) + '</div>' +
        '<div class="satir"><span class="etiket">En sonuncusu</span>' + depremYazisi(enSon) + '</div>';
    }
    konumEl.classList.remove('gizli');
    konumIpucu.classList.add('gizli');
  }

  // Yarıçap kaydırıcısı: 1–500 km, logaritmik (küçük değerlerde ince ayar yapılabilsin)
  const yaricapEl = document.getElementById('yaricap');
  const kaydiricidanKm = (v) => Math.max(1, Math.round(Math.pow(500, v / 1000)));
  const kmdenKaydirici = (km) => Math.round(1000 * Math.log(km) / Math.log(500));
  yaricapEl.value = String(kmdenKaydirici(YARICAP_KM));
  yaricapEl.addEventListener('input', () => {
    YARICAP_KM = kaydiricidanKm(Number(yaricapEl.value));
    document.getElementById('yaricap-yazi').textContent = YARICAP_KM + ' km';
    if (sonKonum) konumSorgula(sonKonum[0], sonKonum[1]);
  });

  document.getElementById('konum-kapat').addEventListener('click', () => {
    konumEl.classList.add('gizli');
    konumIpucu.classList.remove('gizli');
    map.getSource('konum').setData(bos);
  });

  const konumumBtn = document.getElementById('konumum');
  if (!navigator.geolocation) konumumBtn.style.display = 'none';
  konumumBtn.addEventListener('click', () => {
    konumumBtn.textContent = 'Konum alınıyor…';
    navigator.geolocation.getCurrentPosition((poz) => {
      const { longitude: lon, latitude: lat } = poz.coords;
      konumumBtn.textContent = 'Konumumu kullan';
      map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 7) });
      konumSorgula(lon, lat);
    }, () => {
      konumumBtn.textContent = 'Konum alınamadı';
      setTimeout(() => { konumumBtn.textContent = 'Konumumu kullan'; }, 2500);
    }, { timeout: 10000 });
  });
})();
