"""AFAD deprem kataloğunu GeoJSON'a çevirir.

Kullanım (proje klasöründen):
    python scripts/prepare_data.py

data/raw/ içindeki tüm .xlsx ve .csv dosyalarını okur, EventID'ye göre
yinelenenleri atar, filtreler ve data/earthquakes.geojson dosyasını yazar.
Yalnızca standart kütüphane kullanılır.

AFAD sütunları: Date, Longitude, Latitude, Depth, Rms, Type, Magnitude, Location, EventID
Date biçimi: GG/AA/YYYY SS:DD:ss (Türkiye yerel saati). Saat dilimi çevrimi
yapılmaz: yerel saat olduğu gibi "UTC" gibi saklanır, arayüz de UTC olarak
gösterir. Böylece ekranda AFAD'daki saatin aynısı görünür.
"""
import csv
import json
import re
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as ET

KOK = Path(__file__).resolve().parent.parent
HAM = KOK / "data" / "raw"
CIKTI = KOK / "data" / "earthquakes.geojson"

MIN_MAG = 4.0
MIN_YIL = 1976
ENLEM = (34.0, 44.0)
BOYLAM = (24.0, 46.0)

# Yalnızca Türkiye. AFAD "Location" alanı iki biçimde gelir:
#   "Pazarcık (Kahramanmaraş)"                         -> karada; parantez bir Türkiye ili olmalı
#   "<yer> - [27.20 km] Seferihisar (İzmir)"            -> deprem <yer>'de, en yakın Türkiye noktası km kadar uzakta
# İkinci biçimde <yer> parantez içeriyorsa (ör. "Girit Adası (Kriti)", "Khoy (İran)") başka ülkededir ve atılır.
# Yalnızca deniz adıysa ("Ege Denizi", "Akdeniz") kıyıya en fazla DENIZ_MAX_KM uzaklıktakiler tutulur.
DENIZ_MAX_KM = 30
ILLER = set("""Adana Adıyaman Afyonkarahisar Ağrı Aksaray Amasya Ankara Antalya Ardahan Artvin Aydın
Balıkesir Bartın Batman Bayburt Bilecik Bingöl Bitlis Bolu Burdur Bursa Çanakkale Çankırı Çorum
Denizli Diyarbakır Düzce Edirne Elazığ Erzincan Erzurum Eskişehir Gaziantep Giresun Gümüşhane
Hakkari Hatay Iğdır Isparta İstanbul İzmir Kahramanmaraş Karabük Karaman Kars Kastamonu Kayseri
Kilis Kırıkkale Kırklareli Kırşehir Kocaeli Konya Kütahya Malatya Manisa Mardin Mersin Muğla Muş
Nevşehir Niğde Ordu Osmaniye Rize Sakarya Samsun Şanlıurfa Siirt Sinop Şırnak Sivas Tekirdağ Tokat
Trabzon Tunceli Uşak Van Yalova Yozgat Zonguldak""".split())
assert len(ILLER) == 81


def turkiyede_mi(yer):
    yer = str(yer).strip()
    m = re.match(r"^(.*?)\s*-\s*\[([\d.,]+)\s*km\]\s*(.*)$", yer)
    if m:
        bas, km, son = m.group(1), float(m.group(2).replace(",", ".")), m.group(3)
        if "(" in bas or km > DENIZ_MAX_KM:
            return False
        yer = son
    il = re.search(r"\(([^()]*)\)\s*$", yer)
    return bool(il) and il.group(1).strip() in ILLER


NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def xlsx_oku(yol):
    """İlk çalışma sayfasını sözlük listesi olarak döndürür (openpyxl gerekmez)."""
    with zipfile.ZipFile(yol) as z:
        adlar = z.namelist()
        paylasilan = []
        if "xl/sharedStrings.xml" in adlar:
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).iter(NS + "si"):
                paylasilan.append("".join(t.text or "" for t in si.iter(NS + "t")))
        sayfa = sorted(a for a in adlar if a.startswith("xl/worksheets/sheet"))[0]
        kok = ET.fromstring(z.read(sayfa))

    def hucre(c):
        tur = c.get("t")
        if tur == "inlineStr":
            return "".join(t.text or "" for t in c.iter(NS + "t"))
        v = c.find(NS + "v")
        if v is None:
            return ""
        return paylasilan[int(v.text)] if tur == "s" else v.text

    def sutun(ref):
        harf = re.match(r"[A-Z]+", ref).group(0)
        n = 0
        for ch in harf:
            n = n * 26 + ord(ch) - 64
        return n - 1

    satirlar = []
    for r in kok.iter(NS + "row"):
        satir = {}
        for c in r.iter(NS + "c"):
            satir[sutun(c.get("r"))] = hucre(c)
        if satir:
            satirlar.append([satir.get(i, "") for i in range(max(satir) + 1)])
    baslik = [b.strip() for b in satirlar[0]]
    return [dict(zip(baslik, s)) for s in satirlar[1:]]


def csv_oku(yol):
    ham = yol.read_bytes()
    for kod in ("utf-8-sig", "cp1254", "latin-1"):
        try:
            metin = ham.decode(kod)
            break
        except UnicodeDecodeError:
            continue
    ayrac = ";" if metin.splitlines()[0].count(";") > metin.splitlines()[0].count(",") else ","
    return list(csv.DictReader(metin.splitlines(), delimiter=ayrac))


def sayi(s):
    return float(str(s).strip().replace(",", "."))


def tarih(s):
    s = str(s).strip()
    for bicim in ("%d/%m/%Y %H:%M:%S", "%d.%m.%Y %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(s, bicim).replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    raise ValueError("Tarih okunamadı: " + s)


def yer_sadelestir(s):
    # "Ege Denizi - [45.60 km] Seferihisar (İzmir)" -> "Ege Denizi, Seferihisar (İzmir)"
    s = re.sub(r"\s*-\s*\[[\d.,]+\s*km\]\s*", ", ", str(s).strip())
    return re.sub(r"\s+", " ", s)


def main():
    dosyalar = sorted(list(HAM.glob("*.xlsx")) + list(HAM.glob("*.csv")))
    if not dosyalar:
        sys.exit("data/raw/ içinde .xlsx ya da .csv bulunamadı.")

    kayitlar = {}
    atlanan = 0
    disarida = 0
    for d in dosyalar:
        satirlar = xlsx_oku(d) if d.suffix.lower() == ".xlsx" else csv_oku(d)
        print(f"{d.name}: {len(satirlar)} satır")
        for r in satirlar:
            try:
                zt = tarih(r["Date"])
                lon, lat = sayi(r["Longitude"]), sayi(r["Latitude"])
                mag, derinlik = sayi(r["Magnitude"]), sayi(r["Depth"])
            except (KeyError, ValueError):
                atlanan += 1
                continue
            if mag < MIN_MAG or zt.year < MIN_YIL:
                continue
            if not (ENLEM[0] <= lat <= ENLEM[1] and BOYLAM[0] <= lon <= BOYLAM[1]):
                continue
            if not turkiyede_mi(r.get("Location", "")):
                disarida += 1
                continue
            anahtar = str(r.get("EventID") or "").strip() or f"{zt.isoformat()}|{lat}|{lon}"
            kayitlar[anahtar] = {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(lon, 3), round(lat, 3)]},
                "properties": {
                    "t": int(zt.timestamp() * 1000),
                    "year": zt.year,
                    "mag": round(mag, 1),
                    "depth": round(derinlik, 1),
                    "place": yer_sadelestir(r.get("Location", "")),
                },
            }

    ozellikler = sorted(kayitlar.values(), key=lambda f: f["properties"]["t"])
    CIKTI.write_text(
        json.dumps({"type": "FeatureCollection", "features": ozellikler}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    def goster(f):
        p = f["properties"]
        z = datetime.fromtimestamp(p["t"] / 1000, timezone.utc).strftime("%d.%m.%Y %H:%M")
        return f"M{p['mag']:.1f}  {z}  {p['depth']:>5.1f} km  {p['place']}"

    print()
    print(f"Toplam kayıt: {len(ozellikler)}  (Türkiye dışı atılan: {disarida}, okunamayan satır: {atlanan})")
    if ozellikler:
        print("En eski:", goster(ozellikler[0]))
        print("En yeni:", goster(ozellikler[-1]))
        print("En büyük 5 deprem:")
        for f in sorted(ozellikler, key=lambda f: -f["properties"]["mag"])[:5]:
            print("  " + goster(f))
        yillar = {}
        for f in ozellikler:
            yillar[f["properties"]["year"]] = yillar.get(f["properties"]["year"], 0) + 1
        bos = [y for y in range(min(yillar), max(yillar) + 1) if y not in yillar]
        if bos:
            print("Kaydı olmayan yıllar:", ", ".join(map(str, bos)))
    print(f"\nYazıldı: {CIKTI.relative_to(KOK)} ({CIKTI.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
