# Nasıl yaptık? Türkiye Deprem Zaman Makinesi

Bu klasör, [Türkiye Deprem Zaman Makinesi](https://omercankaplan.github.io/linkedin-cbs-uygulamalari/1_deprem_zaman_makinesi/) uygulamasının veriden yayına kadar nasıl hazırlandığını anlatıyor. Amaç, bir CBS öğrencisinin elindeki açık veriyle sunucusuz, derleme adımı olmayan bir web haritasını nasıl üretebileceğini adım adım göstermek.

🎬 [30 saniyelik tanıtım videosu (3B mod)](video_3b.mp4)

![2023 Kahramanmaraş depremi anı](03_pazarcik_2023.jpg)

---

## 1. Fikir ve kurallar

Uygulama, LinkedIn'de başlattığım 3 haftalık CBS mini uygulama serisinin ilki. Baştan şu kuralları koyduk:

- Yalnızca HTML, CSS ve JavaScript. Sunucu yok, derleme adımı yok.
- Harita kütüphanesi olarak açık kaynaklı **MapLibre GL JS**.
- Arayüz Türkçe, yayın **GitHub Pages** üzerinden.
- LinkedIn videosu için kontrollerin gizlendiği bir **kayıt modu** (`?kayit=1`).

## 2. Veriyi indirmek (AFAD)

Veri [AFAD Deprem Kataloğu](https://deprem.afad.gov.tr) sorgu ekranından alındı:

| Alan | Değer |
|---|---|
| Tarih | 1990 – bugün (katalogda 1990 öncesi kayıt yok) |
| Büyüklük | M ≥ 4.0 |
| Alan | Enlem 34–44, boylam 24–46 |
| Derinlik, yer | Boş (tüm Türkiye) |

AFAD sonucu `.xlsx` olarak veriyor. Sütunlar: `Date, Longitude, Latitude, Depth, Rms, Type, Magnitude, Location, EventID`.

## 3. Veriyi temizlemek (Python)

[`scripts/prepare_data.py`](../scripts/prepare_data.py) yalnızca Python'un standart kütüphanesiyle çalışıyor (pandas bile gerekmiyor). `.xlsx` dosyası aslında bir zip arşivi olduğu için içindeki XML doğrudan okunuyor.

Betiğin yaptıkları:

1. `data/raw/` içindeki tüm `.xlsx` ve `.csv` dosyalarını okur.
2. Aynı depremi iki kez saymamak için `EventID` ile tekilleştirir.
3. **Yalnızca Türkiye** filtresi uygular. Dikdörtgen bir alan Yunanistan, Kıbrıs, İran ve Kafkasya'yı da içine aldığı için AFAD'ın `Location` alanı kullanıldı:
   - `Pazarcık (Kahramanmaraş)` gibi karadaki kayıtlarda parantezdeki ad 81 ilden biri olmalı.
   - `Ege Denizi - [12.40 km] Seferihisar (İzmir)` gibi deniz kayıtlarında kıyıya uzaklık **30 km**'yi geçmemeli.
   - `Girit Adası (Kriti) - [...]` gibi başka ülkedeki yerler atılır.
4. Sonucu `data/earthquakes.geojson` olarak yazar.

Sonuç: **1990 – 2026 arasında 3.303 deprem.**

## 4. Haritayı kurmak

- Altlık: CARTO Dark Matter (koyu tema, depremler öne çıksın diye).
- Depremler bir GeoJSON kaynağı olarak eklenip üç daire katmanıyla çiziliyor: dış hale, nokta ve yeni depremler için parlama.
- **Boyut büyüklüğe göre üstel** büyüyor (M7 bir depremin M4'ten çok daha büyük görünmesi için), **renk derinliğe göre** değişiyor.

## 5. Zamanı oynatmak

- Animasyon tarayıcının `requestAnimationFrame` döngüsüyle çalışıyor. Her karede "şimdiki tarih" biraz ilerliyor ve o tarihe kadarki depremler süzülüyor.
- Harita verisi en fazla 80 ms'de bir güncelleniyor, böylece eski bilgisayarlarda da akıcı kalıyor.
- **M ≥ 7.0** bir depreme gelince oynatma 1,8 saniye duruyor ve başlıkta tarih, yer ve büyüklük gösteriliyor. Bu başlıklar elle yazılmadı, veriden üretiliyor.
- İki mod var: **Birikimli** (tüm depremler kalır) ve **Kayan pencere** (son 5 yıl, eskiler söner).

![1992 Erzincan depremi](02_erzincan_1992.jpg)

## 6. Etkileşim eklemek

İlk sürüm yalnızca oynayan bir animasyondu. Daha etkileşimli olsun diye şunları ekledik:

- **Konum sorgusu:** haritaya tıklayınca o noktanın çevresindeki depremler **haversine** formülüyle (küre üzerinde iki nokta arası mesafe) bulunuyor. Sayı, en büyük ve en son deprem gösteriliyor.
- **1–500 km yarıçap kaydırıcısı:** kaydırıcı logaritmik çalışıyor (`km = 500^(v/1000)`). Böylece hem 1–50 km arası hassas seçilebiliyor hem de 500 km'ye kadar çıkılabiliyor.
- **Büyüklük filtresi** (M4+, M5+, M6+), **yıllık grafik** (çubuğa tıklayınca o yıla gider) ve **büyük depremler listesi** (M6+, tıklayınca harita oraya uçar).
- Ölçek çubuğu ve "Konumumu kullan" düğmesi.

## 7. 3B mod

`?3b=1` ile ya da 3B düğmesiyle açılıyor. Her deprem MapLibre'nin `fill-extrusion` katmanıyla bir sütuna dönüşüyor:

| Büyüklük | Renk | Yaklaşık yükseklik |
|---|---|---|
| M4 | Sarı | 4 km |
| M5 | Turuncu | 10 km |
| M6 | Kırmızı | 27 km |
| M7+ | Mor | 70 km ve üstü |

Yükseklik formülü `4000 × 2,6^(M − 4)` metre. Büyüklük ölçeği logaritmik olduğu için yükseklik de üstel büyüyor ve büyük depremler gerçekten "boy gösteriyor". Kamera 58° eğim ve -18° dönüşle bakıyor.

![Oynatmanın sonu](04_son_durum.jpg)

## 8. Yayınlamak

- Kod GitHub Desktop ile bu depoya gönderiliyor, GitHub Pages `main` dalından otomatik yayınlıyor.
- Tarayıcıların eski dosyayı önbellekten getirmemesi için `index.html` içinde `app.js?v=12` gibi bir sürüm numarası var. Her değişiklikte bu numara artırılıyor.

## 9. Video

Adrese `?kayit=1&3b=1` eklenince kontroller gizleniyor ve oynatma 4x hızla kendiliğinden başlıyor (yaklaşık 30 saniye). Bu klasördeki video, sayfa kare kare (saniyede 30 kare) görüntülenip `ffmpeg` ile birleştirilerek hazırlandı.

## 10. Karşılaştığımız sorunlar

- **Veri 1976'dan değil 1990'dan başlıyor:** AFAD kataloğunda daha eski kayıt çıkmadı. Başlangıç yılı artık koda yazılmıyor, veriden okunuyor.
- **Komşu ülke depremleri:** dikdörtgen alan yetmedi, yukarıdaki il ve kıyı mesafesi filtresi yazıldı.
- **GitHub Pages güncellenmedi:** GitHub Actions'ta takılan yayınlar oldu. Ayarlar > Pages'te kaynağı kapatıp yeniden açmak ve sürüm numarasını artırmak çözdü.
- **Yerelde açılmama:** bir tarayıcı eklentisi (VPN) `localhost`'u engelliyordu.
- **Görünmeyen düğmeler:** koyu temada düğmeler fark edilmiyordu, renkleri açıldı.

## Kullanılanlar

MapLibre GL JS · CARTO Dark Matter · Python (standart kütüphane) · AFAD açık verisi · GitHub Pages · Kodlama sürecinde yapay zekâ asistanı (Claude) ile birlikte çalışıldı.

Hazırlayan: **Ömercan Kaplan**, Coğrafya, Bakırçay Üniversitesi
