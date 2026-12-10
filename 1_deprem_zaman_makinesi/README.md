# Türkiye Deprem Zaman Makinesi (1990 – 2026)

**Canlı:** https://omercankaplan.github.io/linkedin-cbs-uygulamalari/1_deprem_zaman_makinesi/

📖 **Nasıl yaptık?** Adım adım anlatım: [nasil-yaptik/](nasil-yaptik/)

🇹🇷 [Türkçe](#türkçe) · 🇬🇧 [English](#english)

---

## Türkçe

Türkiye'de 1990'dan bugüne yaşanan **M ≥ 4.0** depremleri zaman içinde oynatan interaktif bir web haritası. LinkedIn CBS mini uygulama serisinin 1. haftası.

### Özellikler
- Zaman kaydırıcısı (ay adımları), Oynat / Duraklat ve 1x · 2x · 4x hız
- İki gösterim modu: **Birikimli** (o tarihe kadarki tüm depremler) ve **Kayan pencere** (son 5 yıl, eskiler söner)
- Nokta boyutu büyüklüğe göre üstel olarak, rengi derinliğe göre değişir; yeni depremler parlayarak belirir
- Bilgi paneli: yıl, toplam deprem sayısı, yılın en büyük depremi
- M ≥ 7.0 depremlerde oynatma kısa bir süre durur ve etiket gösterir (etiketler veriden üretilir)
- Üzerine gelince tarih, büyüklük, derinlik ve konum
- **Konum sorgusu:** haritada bir yere tıkla (ya da "Konumumu kullan"): 1–500 km arasında seçilebilen çevredeki deprem sayısı, en büyüğü ve en sonuncusu
- **Büyüklük filtresi:** M4+, M5+, M6+
- **Büyük depremler listesi:** M6+ depremlere tıklayınca harita oraya uçar ve zaman o güne gider
- **3B mod:** her deprem bir sütun; yüksekliği ve rengi büyüklüğe göre (M4 sarı/kısa … M7+ mor/uzun). `?3b=1` ile doğrudan açılır
- Yıllık deprem sayısı grafiği; bir çubuğa tıklayınca o yıla gider
- Mobil uyumlu
- **Video kayıt modu:** adrese `?kayit=1` ekleyin. Kontroller gizlenir ve oynatma 4x hızla otomatik başlar (yaklaşık 30 sn). Hız `&hiz=2` gibi bir parametreyle değiştirilebilir.

### Veri
- Kaynak: [AFAD Deprem Kataloğu](https://deprem.afad.gov.tr) (enlem 34–44, boylam 24–46, M ≥ 4.0). Katalogda 1990 öncesi kayıt bulunmuyor.
- Yalnızca Türkiye: konumu bir Türkiye ilinde olan depremler ile kıyıya en fazla 30 km uzaklıktaki deniz depremleri tutulur. Komşu ülkelerdeki ve açık denizdeki depremler çıkarılır.
- Zamanlar AFAD'daki gibi Türkiye yerel saatiyle gösterilir.
- Büyüklük türleri (Mw, Md, ML…) katalogdaki gibi kullanılmıştır.

Veriyi yenilemek için AFAD'dan indirilen `.xlsx` ya da `.csv` dosyalarını `data/raw/` klasörüne koyup şu komutu çalıştırın (yalnızca Python standart kütüphanesi gerekir):

```
python scripts/prepare_data.py
```

### Yerelde çalıştırma
```
cd 1_deprem_zaman_makinesi
python -m http.server
```
Ardından tarayıcıda http://localhost:8000 adresini açın. Video modu için http://localhost:8000/?kayit=1 adresini kullanın.

### Teknoloji
Saf HTML/CSS/JS, [MapLibre GL JS](https://maplibre.org), CARTO Dark Matter altlığı. Derleme adımı yoktur.

Hazırlayan: **Ömercan Kaplan**, Coğrafya, Bakırçay Üniversitesi

---

## English

An interactive web map that replays **M ≥ 4.0** earthquakes in Turkey from 1990 to today. Week 1 of a LinkedIn GIS mini-app series.

### Features
- Time slider (monthly steps), play / pause and 1x · 2x · 4x speed
- Two display modes: **Cumulative** and **Sliding window** (last 5 years, older events fade out)
- Circle size scales exponentially with magnitude, colour shows depth; new events flash in
- Info panel: year, running total, the year's largest event
- Playback pauses briefly at M ≥ 7.0 events with a label generated from the data
- Hover tooltip with date, magnitude, depth and location
- **Location query:** click anywhere (or use your location) to see quakes within an adjustable 1–500 km radius
- **Magnitude filter:** M4+, M5+, M6+
- **Major earthquakes list:** click an M6+ event to fly there and jump to that date
- **3D mode:** every earthquake as a column, height and colour by magnitude (`?3b=1`)
- Clickable yearly bar chart
- Mobile friendly
- **Recording mode:** add `?kayit=1` to the URL. Controls are hidden and playback starts automatically at 4x (about 30 s).

### Data
Source: [AFAD Earthquake Catalogue](https://deprem.afad.gov.tr) (lat 34–44, lon 24–46, M ≥ 4.0). The catalogue has no events before 1990. Only events located in a Turkish province, or offshore within 30 km of the Turkish coast, are kept. Times are shown in Turkish local time, as published by AFAD. To rebuild the data, put AFAD `.xlsx`/`.csv` exports in `data/raw/` and run `python scripts/prepare_data.py` (standard library only).

### Run locally
```
python -m http.server
```
Then open http://localhost:8000 in your browser.

### Tech
Plain HTML/CSS/JS, MapLibre GL JS, CARTO Dark Matter basemap. No build step.

Made by **Ömercan Kaplan**, Geography, İzmir Bakırçay University
