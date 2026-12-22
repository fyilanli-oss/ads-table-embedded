# 01 · Mimari ve kod kalitesi

AdsTable · Denetçi önerisi · architecture_review
Kaynak çalışma sürümü `8c20cbab` ve yerel çalışma kopyası. Bu belge uygulama onayı veya denetim sonucu değildir.

## Denetçinin yanıtı

Fırat, mevcut uygulamayı çalışır durumda tutarak ilerlerdim. **İlk müdahaleyi Contribution raporunun satırlarını oluşturan kodda yapardım.** Çünkü son 28 commit’in 10’unda aynı dosyaya tekrar müdahale edilmiş.

## 1. Önce mevcut sonucu sabitlerim

`app/lib/reporting/shopify-report-row.server.js` dosyasındaki `projectRows` fonksiyonunun mevcut davranışını kayıt altına alırım.

Özellikle şu örnekleri korurum.

- Google PMax doğrudan satış ve çapraz satış.
- Shopping reklamında satılan ürünün hedef kanalının bilinmemesi.
- Klaviyo Campaign ve Flow satışlarının gönderim tarihine bağlanması.
- TRY ve USD tutarları, yuvarlama ve eksik ürün bilgileri.
- Product ve Channel satırları, ara toplamlar ve genel toplamlar.

Bunlar özellikle takip edeceğim örnekler. Regresyon kapsamı mevcut zorunlu sağlayıcı matrisinin tamamını içermeli.

**Kabul şartım:** Değişiklik öncesindeki her çıktı karşılaştırılabilir olmalı. Mevcut bir doğruluk sorunu bulunursa onu ayrıca bildiririm ve etkilenen çalışmayı durdururum.

## 2. İlk değişiklik olarak Google kararlarını ayırırım

Bugün `projectRows` içinde Google’a özel kararlar, Klaviyo davranışları ve rapor satırı oluşturma işlemleri birlikte bulunuyor.

Örneğin Shopping reklamında müşteri A ürününe tıklayıp B ürününü satın alıyor. B ürününün hangi reklam grubuna ait olduğu doğrulanamıyor.

Mevcut kararı koruyacağım.

- A ürününün doğrulanmış reklam grubu korunacak.
- B ürününün bilinmeyen reklam grubu tahmin edilmeyecek.
- Satış tutarı ve katkı yönü değişmeyecek.

Bu kararı `shopify-report-row.server.js` içinden çıkarıp önerdiğim `google-contribution-placement.server.js` dosyasına taşırım.

Yeni fonksiyon yalnızca kaynak ve hedef yerleşimlerini belirler. Rapor satırını oluşturmaz, para hesaplamaz, diğer sağlayıcılara müdahale etmez.

**İlk teslimin başarısı:** Aynı girdilerle üretilen bütün rapor çıktıları değişiklik öncesiyle birebir aynı olmalı. Bundan sonra Google yerleşim kararı değişirse geliştirici doğrudan bu dosyaya gider.

## 3. Diğer sorumlulukları sırayla ayırırım

Her satırı ayrı bir iş paketi olarak tamamlarım.

| Sıra | Ayrılacak sorumluluk | Korunacak davranış |
|---|---|---|
| 1 | Google yerleşim kararları | PMax, Shopping, Search ve bilinmeyen hedefler |
| 2 | Klaviyo tarih ve etiket kararları | Campaign, Flow, gönderim günü ve mesaj isimleri |
| 3 | Katkı hesaplamaları | Direct, Cross Sell, satış yönü ve miktarlar |
| 4 | Parasal değer dönüşümü | TRY/USD hassasiyeti ve mevcut yuvarlama |
| 5 | Rapor çıktı biçimleri | Product, Channel, taslak ve yayın alanları |

Sonunda `projectRows` bu işlemleri sırayla çağıran, sonuçlarını birleştiren bir fonksiyon olarak kalır.

## 4. Yanlış veri kullanımını geliştirme sırasında yakalarım

Ayrıştırılan fonksiyonların girdilerini ve çıktılarını tür denetimine alırım.

Örneğin kanal kimliği, satış tutarı, para birimi ve bilinmeyen ürün durumunun hangi biçimde taşınacağı açıkça tanımlanır. `conversion-metrics.server.js` ile `shopify-report-row.server.js` içindeki farklı kanal kimliği tanımları amaçlarına uygun isimlendirilir.

Bunu önce değiştirdiğim dosyalarda uygularım.

## 5. Her teslimde sana aynı karşılaştırmayı sunarım

| Kontrol | Beklenen sonuç |
|---|---|
| Değişen rapor hücresi | 0 |
| Kaybolan veya eklenen satır | 0 |
| Ara toplam ve genel toplam farkı | 0 |
| Eksik değerin sıfıra dönüşmesi | 0 |
| Mevcut zorunlu regresyonlar | Başarılı |
| Doğrulanamayan aşamalar | Açıkça listelenmiş |

Tek bir açıklanamayan farkta dururum. Son değişikliği ayırır, önceki doğrulanmış sürüme dönüşü hazırlarım. Farkı geçirmek için beklenen sonucu değiştirmem.

## Kapsam ve sınırlar

Bu çalışma yeni rapor, yeni formül, OAuth değişikliği, yeni sağlayıcı bağlantısı, veritabanı tasarımı veya ekran yenilemesi içermez. Korunan kodlara yapılacak müdahaleler için somut kapsam ve önceden açık onay gerekir. Canlı doğrulama, merge ve yayın ayrıca değerlendirilir.

**Benim başarı ölçüm şu:** Bir sonraki Google çapraz satış düzeltmesinde Klaviyo tarih kodunu, para hesaplamasını ve Shopify çıktı biçimini yeniden açmak zorunda kalmamak. Mevcut mimariyi koruyarak ulaşmak istediğim teknik iyileştirme bu.
