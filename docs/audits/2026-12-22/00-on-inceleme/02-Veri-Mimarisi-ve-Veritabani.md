# 02 · Veri mimarisi ve veritabanı

AdsTable · Denetçi önerisi · data_review
Kaynak çalışma sürümü `8c20cbab` ve yerel çalışma kopyası. Bu belge uygulama onayı veya denetim sonucu değildir.

## Denetçinin yanıtı

Fırat, ben bu işi mevcut sistemi çalışır durumda tutarak, **beş ayrı iş paketiyle** yapardım. Her paketi tek geliştirici tamamlar. Sonuçlarını denetlerim, kabul edilirse sonraki pakete geçerim.

İlk müdahalem Google Conversions raporunun veritabanından aldığı veriye olurdu. Çünkü bugün uygulama ile veritabanı farklı sürümlerde çalışırsa bir düzeltme sessizce etkisiz kalabilir.

## 1. Uygulama ile veritabanının aynı dili konuşmasını sağlamak

**Türü — İşlev değişikliği, hata önleme**

İlk olarak `google-product-conversions.server.js` içindeki `salePlacements()` fonksiyonunun girişini ve `analytics.read_conversions_facts` SQL fonksiyonunun döndürdüğü alanları ele alırdım.

Örneğin müşteri A ürününün reklamına tıklıyor, B ürününü satın alıyor.

| Bilgi | Beklenen değer |
|---|---|
| Reklamı gösterilen ürün | A |
| Satılan ürün | B |
| Tıklama ve harcama | A |
| Satışın yerleşimi | Onaylı çapraz satış kuralına göre B |

Uygulamanın bu ayrımı yapabilmesi için reklamı gösterilen ürünün kimliğini alması gerekiyor. Eski SQL okuyucusu bu alanı hiç göndermediğinde mevcut yerel düzeltme eski davranışa dönebiliyor.

Ben üç durumu ayırırdım.

- Alan mevcut ve değeri doluysa ilgili satış kuralı uygulanır.
- Alan mevcut ancak değeri boşsa onaylı eksik veri kuralı uygulanır.
- Alan SQL sonucunda hiç bulunmuyorsa sürüm uyumsuzluğu bildirilir ve etkilenen raporun gönderimi durdurulur.

**Kabul kriteri:** PMax ve Shopping için aynı ürün satışı, çapraz satış ve eksik kimlik durumları ayrı doğrulanır. Eski SQL sürümüyle sessiz başarı oluşmaz. Tıklama, harcama ve toplam satış tutarlarının korunması kanıtlanır.

**Durma koşulu:** Eksik kimliğin nasıl yorumlanacağı konusunda mevcut ürün kararı yetersizse senden karar isterim.

## 2. Rapor okuyucularındaki tekrarı azaltmak

**Türü — Mevcut davranışı koruyan mimari düzenleme**

İncelediğim görev dalında 16 yeni SQL migration’ın 12’si mevcut fonksiyonun metnini okuyarak işlem yapıyor. Bu yöntem değişikliklerin birbirine bağımlılığını artırıyor.

Şu okuyuculardan başlardım.

- `analytics.read_conversions_facts`
- `analytics.read_product_funnel_facts`

Her iki okuyucunun ortak mağaza, hesap, kaynak geçerliliği, saklama süresi ve ürün kimliği kontrollerini belirlerdim. Gerçekten aynı olan bölümleri sürümlü ortak SQL fonksiyonlarına taşırdım.

Conversions ve Funnel’a özgü satış, tarih, kampanya ve hesaplama kurallarını ayrı bırakırdım. Geçmiş migration dosyalarını değiştirmezdim.

**Kabul kriteri:** Eski ve yeni okuyucular aynı girdilerle aynı satırları, değerleri, eksiklik durumlarını ve toplamları üretir. Yetki ve veri izolasyonu korunur. Herhangi bir fark açıklanmadan paket kabul edilmez.

**Risk:** Ortaklaştırma yanlış yapılırsa bir rapordaki değişiklik diğerini etkileyebilir. Bu nedenle önce iki okuyucuyla sınırlı ilerlerdim.

## 3. Veritabanının yeniden kurulabilirliğini güvenceye almak

**Türü — Mevcut davranışı koruyan altyapı düzenlemesi**

İki ayrı izole veritabanı üzerinde doğrulama tasarlardım.

- Birincisi bütün migration’lar kullanılarak sıfırdan kurulur.
- İkincisi önceki kabul edilmiş sürümden yeni sürüme yükseltilir.

Sonrasında tabloları, sütunları, fonksiyonları, erişim yetkilerini, RLS politikalarını, indeksleri ve rapor sonuçlarını karşılaştırırdım.

**Kabul kriteri:** Her iki kurulum aynı hedef şemaya ve aynı veri davranışına ulaşır. Açıklanamayan fark sayısı sıfırdır. Yükseltme sırasında mevcut kayıtlar ve makbuzlar korunur.

**Durma koşulu:** Şema farkı, veri kaybı veya yetki genişlemesi görülürse ilerlemem. Önce hangi migration’ın farkı oluşturduğunu bulurum.

Bu aşama ayrıca izole PostgreSQL ve gerekiyorsa F01 çalıştırma izni gerektirir.

## 4. Yarım kalan Shopify gönderimlerini yönetmek

**Türü — İşlev değişikliği**

`shopify-initial-report-dispatch.server.js`, `closed-dataset-delivery.server.js` ve mevcut gönderim kayıtlarını birlikte ele alırdım.

Örneğin 100 satırlık bir gönderimin 40. satırında bağlantı kesildiğinde aşağıdaki ayrımı korurdum.

| Durum | Satır sayısı |
|---|---:|
| Alındığı doğrulanan | 39 |
| Sonucu belirsiz | 1 |
| Henüz gönderilmemiş | 60 |

Mevcut mükerrer gönderim korumasını korurdum. Belirsiz satırı otomatik tekrar göndermezdim. Bekleyen kayıtları, hata nedenini ve hangi aşamada durulduğunu sorgulanabilir hale getirirdim.

Kalan 60 satırın bağımsız gönderilip gönderilemeyeceğini Shopify teslim kuralları doğrulandıktan ve ürün kararı alındıktan sonra belirlerdim.

**Kabul kriteri:** Bağlantı kesilmesi kaynak verisinin yeniden toplanmasına yol açmaz. Doğrulanmış satırlar tekrar gönderilmez. Belirsiz kayıtlar kaybolmaz. Her satırın durumu denetlenebilir.

## 5. Raporun gerçekten tamamlandığını kanıtlamak

**Türü — İşlev ve kabul süreci değişikliği**

`shopify-initial-report-snapshot-writer.server.js` ve mevcut teslim kayıtları üzerinden şu aşamaları ayrı takip ederdim.

1. Ham kayıt doğrulandı.
2. Dataset yazıldı ve geri okundu.
3. Rapor satırları oluşturuldu.
4. Shopify gönderimi kabul etti.
5. Shopify Analizler ekranında beklenen sonuç doğrulandı.

HTTP 202 yanıtı dördüncü aşamayı kanıtlar. Beşinci aşama için ayrıca görünürlük kanıtı gerekir.

**Kabul kriteri:** Sağlayıcı, kampanya tipi, alt kırılım, Product ve Channel bazında bütün rapor sütunları izlenebilir. Satırlar, ara toplamlar ve dip toplamları karşılaştırılır. Eksik veri gerçek sıfıra çevrilmez. Görülemeyen ekran açık iş olarak kalır.

## Sen ilerlemeyi nasıl takip edeceksin?

Her paketin sonunda sana aynı formatta bir teslim tablosu sunardım.

| Kontrol | Beklenen kanıt |
|---|---|
| Değişen kapsam | Dosya ve fonksiyon listesi |
| Korunan davranış | Önceki ve sonraki sonuç karşılaştırması |
| Düzeltilen sorun | Beklenen ve gözlenen sonuç |
| Veri bütünlüğü | Satır, tutar ve makbuz karşılaştırması |
| Geri dönüş | Önceki uyumlu sürüme dönüş yöntemi |
| Açık işler | Doğrulanamayan durumlar |
| Bağımsız denetim | Tekrar uygulanabilir kontrol adımları |

Bir paket başarısız olursa sonraki pakete geçmem. Veritabanı değişikliklerinde veri kaybettirebilecek otomatik geri alma uygulamam. Önce uyumlu uygulama sürümüne dönüşü veya ileri düzeltme migration’ını değerlendiririm.

## Neleri değiştirmeyeceğim?

- Ham kayıt deposunun temel mimarisini
- Şifreleme ve sahiplik kontrollerini
- Dataset tüketim makbuzu ve geri okuma mekanizmasını
- Mevcut mükerrer gönderim korumasını
- Onaylanmış rapor formüllerini
- OAuth akışlarını

Canlı veritabanı, sağlayıcı işlemleri, Shopify gönderimi, merge ve yayın ayrıca yetkilendirilir. İşlev değişikliklerinin her biri için uygulamadan önce somut kapsam onayı alınır.

**Benim önceliğim ilk üç pakettir.** Bunlar tamamlandığında yeni bir rapor alanı eklemek veya mevcut bir hesaplamayı düzeltmek daha öngörülebilir hale gelir. Son iki paket ise doğru üretilen verinin kullanıcıya eksiksiz ulaştığını güvenceye almak içindir.

Bu plan mevcut statik incelememe dayanıyor. Henüz hiçbir uygulama, test veya veritabanı değişikliği yapmadım.
