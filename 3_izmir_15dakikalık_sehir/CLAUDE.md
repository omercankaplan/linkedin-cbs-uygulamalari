# İzmir 15 Dakikalık Şehir

## Proje özeti
İzmir'de haritada bir noktaya tıklandığında, o noktadan **15 dakikalık yürüme mesafesinde** temel hizmetlere (eczane, okul, park, toplu taşıma, market, sağlık) erişilip erişilemediğini gösteren interaktif bir web haritası.
Uygulama yürünebilen alanı haritada çizer, bulunan hizmetleri listeler ve noktaya 0-100 arası bir "15 Dakika Puanı" verir.

"15 dakikalık şehir" fikri, günlük ihtiyaçların evden yürüyerek veya bisikletle 15 dakikada karşılanabildiği kentleri anlatan bir şehir planlama kavramıdır.

Bu proje bir LinkedIn mini uygulama serisinin üçüncü haftası ve serinin en kapsamlı uygulaması. Hedefler:
- Kullanıcılar kendi evini ya da mahallesini deneyebilsin.
- GitHub Pages'te ücretsiz yayınlanacak.

Geliştirici: Ömercan Kaplan, Coğrafya 4. sınıf öğrencisi, Bakırçay Üniversitesi.

## ⏰ Son tarih
**LinkedIn paylaşımı: en geç 22 Aralık 2026 Salı.**
- Seri sırası: 3/3, serinin finali. Önceki uygulamalar: Türkiye Deprem Zaman Makinesi (8 Aralık), Uydudan Tanı (15 Aralık).
- Paylaşım için gerekenler: GitHub Pages canlı linki, uygulamanın kullanımını gösteren 20-30 saniyelik ekran videosu, kısa post metni.
- En zor uygulama bu. Ağ analizi yetişmezse "Plan B"ye geç (aşağıda anlatılıyor). Tarihi kaçırmaktansa sade bir sürüm yayınlamak daha iyi.

## Teknik kurallar
- **Derleme adımı yok.** Saf HTML, CSS ve JavaScript kullan: `index.html`, `style.css`, `app.js`.
- **Harita kütüphanesi:** MapLibre GL JS, CDN üzerinden. Serinin diğer uygulamalarıyla aynı kütüphane.
- **Altlık:** açık tonlu, API anahtarı gerektirmeyen bir stil. Örnek: `https://basemaps.cartocdn.com/gl/positron-gl-style/style.json`.
- **Sunucu ya da ücretli API yok.** Bütün hesaplama tarayıcıda yapılacak, veri önceden hazırlanacak. API anahtarı GitHub'da açıkta kalacağı için OpenRouteService gibi anahtarlı servisler kullanılmayacak.
- **Veri hazırlığı:** Python ile yapılacak. Kullanılacak kütüphaneleri önce bana sor (osmnx, geopandas kurulu olmayabilir).
- Arayüz dili Türkçe olacak. README Türkçe ve İngilizce.
- Bütün yollar göreli olmalı.

## Çalışma alanı
- Bütün İzmir'i kapsamak tarayıcı için fazla ağır olur. Merkez ilçelerle sınırlı kal: **Konak, Karşıyaka, Bornova, Bayraklı, Buca**. Gerekirse ilk sürümde daha da küçült.
- Kullanıcı çalışma alanının dışına tıklarsa "Bu bölge henüz kapsam dışında" mesajı çıksın. Haritada çalışma alanının sınırı da görünsün.

## Veri (OpenStreetMap)
`scripts/` klasöründeki Python scriptleri veriyi Overpass API'den çekip `data/` klasörüne yazsın.

### Hizmet noktaları (POI)
| Kategori | OSM etiketleri |
|---|---|
| Eczane | `amenity=pharmacy` |
| Okul | `amenity=school`, `amenity=kindergarten` |
| Park / yeşil alan | `leisure=park`, `leisure=playground` |
| Toplu taşıma | `highway=bus_stop`, `railway=station`, `railway=tram_stop`, `railway=subway_entrance`, `amenity=ferry_terminal` |
| Market | `shop=supermarket`, `shop=convenience` |
| Sağlık | `amenity=hospital`, `amenity=clinic`, `amenity=doctors`, `healthcare=*` |

- Alan şeklindeki öğeleri (parklar, okul bahçeleri) merkez noktaya veya giriş noktasına çevir.
- Çıktı: `data/poi.geojson` dosyası, her kayıt için `cat` ve `name` alanlarıyla.

### Yaya yolu ağı
- Yürünebilen yollar alınsın: `highway` etiketinin `footway`, `pedestrian`, `residential`, `living_street`, `service`, `tertiary`, `secondary`, `primary`, `unclassified`, `steps`, `path` değerleri. `motorway` ve `trunk` dışarıda kalsın.
- Ağı sadeleştir: düğümleri birleştir, koordinatları kısalt. Hedef dosya boyutu birkaç MB'ı geçmemeli.
- Çıktı: `data/graph.json`. Tarayıcıda hızlı okunacak kompakt bir yapı olsun, örneğin düğüm dizisi ve komşuluk listesi, kenar uzunlukları metre cinsinden.
- Hazırlık scripti sonunda düğüm sayısını, kenar sayısını, dosya boyutunu ve kategori başına POI sayısını yazdırsın.

## Hesaplama
- **Yürüme hızı:** 4,8 km/sa, yani dakikada 80 m. 15 dakika yaklaşık 1200 m eder. Bu değerler ayarlanabilir sabitler olarak dursun.
- Tıklanan noktaya en yakın ağ düğümünü bul. Oradan **Dijkstra** ile 15 dakika sınırına kadar ulaşılan bütün düğümleri hesapla. Öncelik kuyruğu (binary heap) kullan.
- **Yürünebilen alanın gösterimi:** ulaşılan yol parçalarını vurgulu çizgiler olarak çiz. Bu hem en doğru hem de en etkileyici görünüm. İsteğe bağlı olarak ulaşılan düğümlerin dış sınırından bir alan (concave hull) da çizilebilir.
- **Hizmet kontrolü:** her POI'yi en yakın ağ düğümüne bağla (hazırlık aşamasında). Düğümü ulaşılan kümedeyse o POI 15 dakika içinde demektir. Kategori başına en yakın POI'nin yürüme süresini (dakika) hesapla.
- **15 Dakika Puanı (0-100):** altı kategorinin her biri ulaşılabiliyorsa puan kazandırır. Daha yakın olan daha çok puan getirir. Örnek: kategori başına en fazla ~16,7 puan; 5 dakikada ulaşılıyorsa tam puan, 15 dakikaya doğru azalıyor. Formül sabitlerini kolay değiştirilebilir yaz.
- Hesaplama yarım saniyenin altında bitmeli. Gerekirse Web Worker kullan.

## Arayüz
- Haritaya tıkla, yürünebilen yollar animasyonla yayılsın. Bu, videonun en güzel anı olur.
- **Sonuç paneli:**
  - Büyük puntoyla "15 Dakika Puanı: 78/100".
  - Her kategori için bir satır: ✅ Eczane, 4 dk (isim) veya ❌ Market, 15 dk içinde yok.
- Bulunan POI'ler haritada kategori ikonlarıyla ya da renkli noktalarla gösterilsin.
- "Konumumu kullan" düğmesi olsun (tarayıcı konum izni). Kullanıcı reddederse uygulama sorunsuz devam etsin.
- **Kısa bir uyarı notu:** "Veri OpenStreetMap'ten alınmıştır, eksik veya güncel olmayan kayıtlar olabilir. Yürüme süresi düz zemin varsayımıyla hesaplanmıştır."

## Video kayıt modu
- URL'ye `?kayit=1` eklenince uygulama önceden belirlenmiş 3-4 noktaya sırayla "tıklasın". Örnek noktalar: Alsancak, Bornova Küçükpark, Karşıyaka Çarşı ve puanı düşük çıkan çevredeki bir nokta. Her sonuç 3 saniye ekranda kalsın. Puanları farklı çıkan noktalar seç ki karşılaştırma ilginç olsun.

## Plan B (zaman yetmezse)
- Ağ analizi yerine kuş uçuşu 1000 m yarıçaplı bir daire kullan.
- Panelde bunu açıkça yaz: "Yaklaşık hesap: kuş uçuşu 1 km".
- Arayüzün ve puanlamanın geri kalanı aynı kalsın. Sonradan ağ analizine yükseltilebilir.

## Tasarım
- Açık ve temiz bir tema. Ulaşılan yollar canlı bir renkle (turuncu veya mor) vurgulansın.
- Kategori renkleri tutarlı ve kolay ayırt edilebilir olsun, kategorilerin küçük bir lejantı bulunsun.
- Küçük bir altbilgi olsun. İçeriği: "Veri: © OpenStreetMap katkıcıları · Hazırlayan: Ömercan Kaplan" ve GitHub linki.
- Mobil uyumlu olmalı.

## Çalışma şekli
1. Çalışma alanının sınırını ve kullanılacak Python kütüphanelerini önce benimle netleştir.
2. POI scriptini yaz ve çalıştır, kategori sayılarını göster.
3. Ağ scriptini yaz ve çalıştır, ağ boyutunu göster. Dosya çok büyükse alanı küçültmeyi öner.
4. Haritayı kur: altlık, çalışma alanı sınırı, POI'ler.
5. Dijkstra ile yürüme hesabını ekle ve yürünebilen yolları çiz.
6. Puanlamayı ve sonuç panelini ekle.
7. Kayıt modunu ekle.
8. README dosyasını yaz: proje açıklaması, 15 dakikalık şehir kavramı, yöntem, veri kaynağı, kısıtlar, yerelde açma (`python -m http.server`).
9. Her adımdan sonra yerelde nasıl test edeceğimi söyle.

Bir adım belirsizse tahmin etmek yerine bana sor.
