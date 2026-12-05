# Uydudan Tanı: Türkiye Uydu Görüntüsü Tahmin Oyunu

## Proje özeti
Türkiye'den seçilmiş yerlerin uydu görüntülerini gösteren, tarayıcıda çalışan bir tahmin oyunu.
Oyuncu her turda bir uydu görüntüsü görür ve bu yerin Türkiye haritasında nerede olduğunu tahmin eder.
Oyun tahminin kaç km saptığını gösterir ve puan verir. GeoGuessr benzeri ama uydudan bakılan bir oyun.

Bu proje bir LinkedIn mini uygulama serisinin ikinci haftası. Hedefler:
- Sade olmalı ve kısa sürede bitmeli.
- GitHub Pages'te ücretsiz yayınlanacak.
- Takipçiler oynayıp skorlarını yorumlara yazabilmeli.

Geliştirici: Ömercan Kaplan, Coğrafya 4. sınıf öğrencisi, Bakırçay Üniversitesi.

## ⏰ Son tarih
**LinkedIn paylaşımı: en geç 15 Aralık 2026 Salı.**
- Seri sırası: 2/3. Önceki uygulama: Türkiye Deprem Zaman Makinesi (8 Aralık). Sonraki uygulama: İzmir 15 Dakikalık Şehir (en geç 22 Aralık).
- Paylaşım için gerekenler: GitHub Pages canlı linki, oyunun oynanışını gösteren 20-30 saniyelik ekran videosu, kısa post metni.
- Zaman daralırsa "İsteğe bağlı" özellikleri atla.

## Teknik kurallar
- **Derleme adımı yok.** Saf HTML, CSS ve JavaScript kullan: `index.html`, `style.css`, `app.js`.
- **Harita kütüphanesi:** MapLibre GL JS, CDN üzerinden. Birinci haftadaki deprem projesiyle aynı kütüphane.
- **Uydu altlığı:** Esri World Imagery raster karoları. API anahtarı gerekmiyor.
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`
  Atıf metni ("Esri, Maxar, Earthstar Geographics…") görünür kalmalı.
- **Tahmin haritası:** üzerinde yer adı ve etiket olmayan sade bir altlık kullan. Örneğin `https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json` ya da benzer bir etiketsiz stil.
- Arayüz dili Türkçe olacak. README Türkçe ve İngilizce.
- Bütün yollar göreli olmalı (GitHub Pages uyumu).

## Klasör yapısı
```
2_uydudan_tanı/
├── CLAUDE.md
├── README.md
├── index.html
├── style.css
├── app.js
└── data/
    └── locations.json
```

## Konum verisi (`data/locations.json`)
- 20-25 konumdan oluşsun. Türkiye'nin farklı bölgelerine dağılsın ve coğrafi olarak ilginç yerler seçilsin.
- Örnek konumlar: Tuz Gölü, Pamukkale travertenleri, Kapadokya peribacaları, Atatürk Barajı, Van Gölü, İstanbul Boğazı, Ağrı Dağı, Kızılırmak Deltası, Gediz Deltası, Bafa Gölü, Eğirdir Gölü, Çukurova, Nemrut Dağı, Salda Gölü, Uzungöl, Ölüdeniz, Karapınar obrukları, Göksu Deltası, Munzur Vadisi, Keban Barajı.
- Her kayıt şu alanları taşısın:
  - `id`, `name`
  - `lat`, `lng`
  - `zoom`: görüntünün açılacağı yakınlaştırma düzeyi. Yer tanınabilir olsun ama çok kolay da olmasın.
  - `difficulty`: kolay, orta veya zor.
  - `region`: coğrafi bölge.
  - `fact`: tek cümlelik coğrafi bilgi. Cevaptan sonra gösterilecek. Örnek: "Tuz Gölü, Türkiye'nin ikinci büyük gölüdür ve ülkenin tuz ihtiyacının büyük kısmını karşılar."
- **ÖNEMLİ:** Koordinatları ezbere yazma. Her konumu ekledikten sonra uydu görüntüsünde gerçekten o yerin göründüğünü kontrol etmem için bana listele. `fact` cümlelerinin doğruluğunu da kontrol edeceğim. Emin olmadığın bilgiyi yazma.

## Oyun akışı
1. **Başlangıç ekranı:** oyunun adı, kısa açıklama ve "Başla" düğmesi.
2. **Tur:** bir oyun 5 turdan oluşur. Konumlar rastgele seçilir ve aynı oyunda tekrar etmez.
   - Sol tarafta (mobilde üstte) uydu görüntüsü durur. Kullanıcı biraz yakınlaştırıp uzaklaştırabilir ama uzaklaştırma sınırlıdır (`minZoom` = konum zoom'u − 2). Böylece çevredeki şehirlere bakıp hile yapamaz. Kaydırma da konumun çevresiyle sınırlı tutulur (`maxBounds`).
   - Sağ tarafta (mobilde altta) etiketsiz Türkiye haritası durur. Kullanıcı tıklayınca tahmin işareti konur, "Tahmin Et" düğmesiyle onaylar.
3. **Sonuç:** gerçek konum ile tahmin arasına bir çizgi çizilir. Mesafe km olarak gösterilir (haversine formülüyle), ardından yerin adı, puan ve `fact` cümlesi gelir.
4. **Puanlama:** tur başına en fazla 5000 puan, mesafeye göre azalır. Önerilen formül: `5000 * exp(-mesafe_km / 150)`. 0 km'de 5000 puan, yaklaşık 100 km'de 2500 civarı.
5. **Oyun sonu:** toplam puan (en fazla 25.000), tur tur özet ve tüm tahminlerin harita üzerinde topluca gösterimi.
6. **Paylaş düğmesi:** panoya şuna benzer bir metin kopyalasın: "Uydudan Tanı'da 18.420 / 25.000 puan aldım 🛰️ Sen kaç alırsın? [link]". Böylece insanlar skorlarını LinkedIn yorumlarına yazabilir.

## Video kayıt modu
- URL'ye `?kayit=1` eklenince oyun önceden belirlenmiş 5 konumla otomatik oynansın. Tahminler de önceden belirlenmiş olsun ve gerçek konuma yakın düşsün. Her tur sonucu 2-3 saniye ekranda kalsın.
- Bu modu LinkedIn videosunu kaydetmek için kullanacağım.

## İsteğe bağlı (zaman kalırsa)
- Zorluk seçimi: kolay, orta veya zor konumlar.
- Tur başına süre sınırı (örneğin 30 saniye).
- En iyi skoru tarayıcıda saklama. `localStorage` erişimini try/catch içine al.

## Tasarım
- Koyu ve modern bir tema, yeşil-turkuaz vurgu rengi. Uydu görüntüsü ekranın ana parçası olsun.
- Puan ve mesafe büyük, okunaklı puntoyla gösterilsin.
- Küçük bir altbilgi olsun. İçeriği: "Uydu görüntüsü: Esri World Imagery · Hazırlayan: Ömercan Kaplan" ve GitHub linki.
- Mobil uyumlu olmalı. İnsanlar LinkedIn'den telefonla açacak.

## Çalışma şekli
1. Önce `locations.json` dosyasını hazırla ve konum listesini kontrol etmem için bana göster.
2. İki haritalı ekran düzenini kur.
3. Tur mantığını, mesafe hesabını ve puanlamayı ekle.
4. Sonuç ve oyun sonu ekranlarını ekle, paylaş düğmesini yap.
5. Kayıt modunu ekle.
6. README dosyasını yaz: proje açıklaması, oynanış, yerelde açma (`python -m http.server`), canlı link için yer tutucu.
7. Her adımdan sonra yerelde nasıl test edeceğimi söyle.

Bir adım belirsizse tahmin etmek yerine bana sor.
