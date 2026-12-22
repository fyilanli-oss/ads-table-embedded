# 03 · Performans ve ölçeklenebilirlik

AdsTable · Denetçi önerisi · scale_review
Kaynak çalışma sürümü `8c20cbab` ve yerel çalışma kopyası. Bu belge uygulama onayı veya denetim sonucu değildir.

## Denetçinin yanıtı

Fırat, mevcut kodla devam ederken ilk olarak **Google ürün işleme maliyetini düşürür, ardından 200 hedef sınırını ele alırdım.** Bunları ayrı iş paketleri halinde yürütürdüm. Böylece hangi değişikliğin hangi sorunu çözdüğünü görebilirsin.

## 1. Önce mevcut davranışı ölçerdim

Örnek mağazamızda PMax ve Shopping kampanyaları, 50 farklı ürün ve üç rolde de eşleşen 150 hedef olsun.

Bugünkü akışta sistem Google verisini okuyor, ürün kimliklerini kontrol ediyor ve her hedefin kaydı sırasında Google verisini yeniden işliyor.

İlk olarak aşağıdaki değerleri kaydederdim.

- Kaynak satırı, farklı ürün ve hedef sayısı
- Google verisinin yeniden işlenme sayısı
- Veritabanı sorgu sayısı
- Her aşamanın süresi ve bellek tüketimi
- Oluşan rapor değerleri ve kayıt sonuçları

**Kabul:** Başlangıç ölçümleri ve rapor sonuçları tekrar doğrulanabiliyor.

**Durma:** Mevcut raporda yanlış veya eksik değer tespit edilirse performans çalışmasını durdururdum.

## 2. Aynı verinin tekrar işlenmesini kaldırırdım

İlk kod müdahalem `google-daily-product-identity.server.js` ve `google-report-product-registration.server.js` dosyalarında olurdu.

Google verisini kayıt işlemi için bir kez hazırlayıp ürün, rol ve kaynak sayfası üzerinden erişilebilen bir indeks oluştururdum. Her hedef ihtiyaç duyduğu satırları bu indeksten alırdı.

Mağaza sahipliği, güncel eşleme, kaynak doğrulaması, yetki ve kayıt kontrollerini korurdum.

Bu bölüm **davranışı koruyan refactoring** kapsamındadır.

**Kabul:** Aynı girdilerle aynı rapor, kayıt ve hata sonuçları elde edilmeli. Hedef başına bütün verinin yeniden işlenmesi kaldırılmalı. Süre ve bellek ölçümleri başlangıçla karşılaştırılmalı.

**Durma:** Tek bir rapor değeri değişirse, güvenlik kontrolü zayıflarsa veya kaynak tüketimi kabul edilemez ölçüde artarsa ilerlemem.

Bu işlem hesaplama tekrarını çözer. 200 hedef sınırını ve hedef başına veritabanı işlemlerini çözmez.

## 3. Büyük mağazaların işini parçalara ayırırdım

Aynı mağazanın 67 ürüne ulaştığını düşünelim. Üç rolün tamamında eşleşme varsa 201 hedef oluşur. Mevcut kod burada duruyor.

Önerim, hedefleri sınırlı gruplar halinde işlemek, doğrulanmış ilerlemeyi kalıcı kaydetmek ve sonraki çalışmada güvenli biçimde devam etmek.

Rapor ancak bütün gerekli gruplar doğrulandığında tamamlanmış sayılır.

Bu **yeni işlev ve ürün sahibi kararı** gerektirir.

**Kabul:** 199, 200, 201 ve daha büyük hedef kümelerinde kayıp, çift kayıt veya yanlış toplam oluşmamalı. Kesinti sonrasındaki devam protokolü doğrulanmalı.

**Durma:** Yazma sonucu belirsizse otomatik tekrar yapılmamalı. Kısmi sonuç tam rapor olarak yayımlanmamalı.

## 4. Mağaza sayısı arttığında kuyruğu düzenlerdim

Önce `admission-policy.server.js` içindeki tekrar sıralama maliyetini, mevcut seçim sırasını koruyarak azaltırdım. Ardından ayrı bir kararla eşzamanlı çalışma kapasitesini değerlendirirdim.

**Kabul:** Aynı koşullarda mağaza öncelikleri korunmalı. Bekleme süresi, saatlik tamamlanan iş ve rapor güncelliği ölçülmeli.

**Durma:** Bir mağaza diğerlerini bekletiyorsa, kaynak bütçesi aşılıyorsa veya kuyruk sürekli büyüyorsa yeni mağaza kabulünü genişletmem.

## 5. Pilotun yönetimi

Her paketi ayrı PR ve bağımsız doğrulamayla teslim ederdim. Senin takip edeceğin dört gösterge olurdu.

| Gösterge | Beklentim |
|---|---|
| Rapor doğruluğu | Değişiklikten kaynaklanan fark yok |
| Tekrarlanan işlem | Ölçülmüş azalma |
| Güncellik | Kararlaştırılan sürede tamamlanma |
| Kapasite | Birikmeyen iş kuyruğu |

**Kontrollü pilot derken kastım**, doğrulanmış kapasite içinde kalmak ve her genişlemeyi ölçüme bağlamak. Bugün kaç mağaza kaldıracağını söyleyemem.

Ham kayıt ve kaynak tüketimine dokunan geliştirmeler için somut kapsam ve önceden açık onayın gerekir. Canlı pilot, sağlayıcı işlemleri ve yayın ayrıca yetkilendirilmelidir. Bu plan herhangi bir uygulama veya canlı işlem başlatmıyor.
