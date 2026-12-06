# Türkiye Deprem Zaman Makinesi

## Proje özeti
Türkiye ve çevresindeki depremleri zaman içinde oynatan, interaktif ve tek sayfalık bir web haritası.
Kullanıcı bir zaman kaydırıcısıyla yıllar arasında gezinebilir ya da "Oynat" düğmesine basıp 1990'dan bugüne depremlerin haritada belirişini izleyebilir.

Bu proje bir LinkedIn mini uygulama serisinin ilk haftası. Hedefler:
- Bir-iki oturumda bitecek kadar sade olmalı.
- GitHub Pages'te ücretsiz yayınlanacak.
- 20-30 saniyelik bir ekran kaydında etkileyici görünmeli.

Geliştirici: Ömercan Kaplan, Coğrafya 4. sınıf öğrencisi, Bakırçay Üniversitesi.

## ⏰ Son tarih
**LinkedIn paylaşımı: en geç 8 Aralık 2026 Salı.**
- Seri sırası: 1/3. Sonraki uygulamalar: Uydudan Tanı (en geç 15 Aralık), İzmir 15 Dakikalık Şehir (en geç 22 Aralık).
- Paylaşım için gerekenler: GitHub Pages canlı linki, kayıt modunda alınmış 20-30 saniyelik ekran videosu, kısa post metni.
- Zaman daralırsa "İsteğe bağlı" özellikleri atla. Önce zorunlu özellikler çalışır hale gelsin.

## Teknik kurallar
- **Derleme adımı yok.** Saf HTML, CSS ve JavaScript kullan. Tek bir `index.html` dosyası olsun, gerekirse yanında `style.css` ve `app.js` dursun.
- **Harita kütüphanesi:** MapLibre GL JS, CDN üzerinden (unpkg veya jsdelivr).
- **Altlık harita:** API anahtarı gerektirmeyen bir stil. Varsayılan olarak koyu tema kullan:
  `https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json`
  Atıf (attribution) metni haritada görünür kalmalı.
- **Veri hazırlığı:** Python ile yapılacak. Script yalnızca standart kütüphaneyi kullanmalı (csv, json). Pandas gerekmiyorsa kullanma.
- **Arayüz dili:** Türkçe. README Türkçe ve İngilizce olacak.
- GitHub Pages ile uyumlu olması için bütün yollar göreli olmalı.

## Klasör yapısı
```
deprem-zaman-makinesi/
├── CLAUDE.md
├── README.md
├── index.html
├── style.css
├── app.js
├── data/
│   ├── raw/            # AFAD'dan indirilen ham CSV (git'e eklenebilir, küçükse)
│   └── earthquakes.geojson
└── scripts/
    └── prepare_data.py
```

## Veri
- **Kaynak:** AFAD Deprem Kataloğu (deprem.afad.gov.tr). Ömer CSV'yi elle indirip `data/raw/` klasörüne koyacak.
- **Filtre:** 1990'dan bugüne (AFAD kataloğunda 1990 öncesi M≥4 kaydı yok), büyüklüğü M ≥ 4.0 olan depremler, yalnızca Türkiye (komşu ülkeler ve kıyıdan 30 km'den uzak deniz depremleri çıkarılır).
- **ÖNEMLİ:** CSV'nin sütun adlarını ve biçimini varsayma. Script yazmadan önce dosyanın ilk satırlarını oku, sütunları bana göster. Tarih biçimini, ondalık ayracını (nokta mı virgül mü) ve kodlamayı (UTF-8 mi, başka bir şey mi) kontrol et.
- `prepare_data.py` şunları yapsın:
  - CSV'yi okuyup GeoJSON Point FeatureCollection'a çevirsin.
  - Her özellik (feature) şu alanları taşısın: `t` (Unix zaman damgası, milisaniye), `year`, `mag`, `depth` (km), `place` (konum adı).
  - Ondalıkları kısaltsın (koordinatlarda 3 hane, mag'de 1 hane), dosya küçük kalsın.
  - Kayıtları zamana göre sıralasın.
  - Toplam kayıt sayısını, en eski ve en yeni tarihi, en büyük 5 depremi ekrana yazdırsın. Bu çıktıyla veriyi kontrol edeceğim.

## Özellikler

### Zorunlu
1. **Zaman kaydırıcısı:** 1990'dan bugüne (başlangıç yılı veriden alınır). Yıl ya da ay adımlarıyla ilerlesin.
2. **Oynat / Duraklat düğmesi** ve hız seçimi (1x, 2x, 4x).
3. **Gösterim modu:**
   - *Birikimli:* o tarihe kadarki tüm depremler görünür.
   - *Kayan pencere:* yalnızca son birkaç yılın depremleri görünür, eskiler sönerek kaybolur.
   Varsayılan mod birikimli olsun.
4. **Nokta stili:**
   - Yarıçap büyüklüğe göre üstel artsın; M4 küçük, M7+ belirgin şekilde büyük görünsün.
   - Renk derinliğe göre belirlensin (sığdan derine). Renk ölçeğinin küçük bir lejantı olsun.
   - Yeni eklenen depremler kısa bir "parlama" efektiyle belirsin.
5. **Bilgi paneli:** ekranın köşesinde büyük puntoyla o anki yıl, o ana kadarki toplam deprem sayısı ve o yılın en büyük depremi görünsün.
6. **Büyük depremlerde vurgu:** M ≥ 7.0 olan bir depreme gelindiğinde oynatma 1-2 saniye dursun ve kısa bir etiket görünsün. Örnek: "17 Ağustos 1999, Gölcük, M7.4". Etiketler verideki gerçek değerlerden üretilmeli, elle girilmemeli.
7. **Tooltip:** noktanın üzerine gelince tarih, büyüklük, derinlik ve konum görünsün.
8. **Mobil uyum:** telefonda da kontroller kullanılabilir olmalı.

### Video kayıt modu
- URL'ye `?kayit=1` eklenince arayüz sadeleşsin: kontroller gizlensin, yalnızca harita, yıl sayacı ve küçük bir başlık kalsın. Oynatma da otomatik başlasın.
- Bu modu LinkedIn videosunu kaydetmek için kullanacağım.

### İsteğe bağlı (zaman kalırsa)
- Yıllık deprem sayısını gösteren küçük bir çubuk grafik. Kaydırıcının hemen üstünde dursun.
- Altlığı koyu ve uydu görünümü arasında değiştiren bir düğme.

## Tasarım
- Koyu tema. Depremler koyu zemin üzerinde parlayan noktalar gibi görünsün.
- Başlık: "Türkiye Deprem Zaman Makinesi (1990 – 2026)".
- Küçük ve okunaklı bir altbilgi olsun. İçeriği: "Veri: AFAD Deprem Kataloğu · Hazırlayan: Ömercan Kaplan" ve GitHub linki.
- Sade ve temiz bir görünüm olsun. Gereksiz panel veya efekt ekleme.

## Performans
- Binlerce nokta olacak. Her karede DOM üretme. MapLibre'nin GeoJSON kaynağını ve `filter` ya da `setData` mekanizmasını kullan.
- Oynatma `requestAnimationFrame` ile yapılsın.

## Çalışma şekli
1. Önce CSV'yi incele, sütunları bana göster ve onayımı al.
2. `prepare_data.py` dosyasını yaz ve çalıştır, özet çıktıyı göster.
3. Haritanın iskeletini kur: altlık ve noktalar.
4. Zaman kaydırıcısını ve oynatmayı ekle.
5. Stili, bilgi panelini ve büyük deprem vurgusunu ekle.
6. Kayıt modunu ekle.
7. README dosyasını yaz: proje açıklaması, veri kaynağı, yerelde nasıl açılacağı (`python -m http.server`), canlı link için yer tutucu.
8. Her adımdan sonra yerel sunucuda kontrol etmem için bana nasıl açacağımı söyle.

Bir adım belirsizse tahmin etmek yerine bana sor.
