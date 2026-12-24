# EO-07-A · Conversions · #525 · Search kapsamı

20 Aralık 2026 · Yerel rapor kontrolleri geçti · Yeni F01 çalıştırılmadı

[Önceki 32 kontrol](../../tools/eo07a-conversions-525-matrix.mjs) ve [sabit USD örneği](../../tests/fixtures/Conversions-525-USD-01.json) için temel sürüm `c2b13c63`. [Önceki F01](https://github.com/fyilanli-oss/ads-table-embedded/actions/runs/50528264891) yalnız o sürümün sonuçlarını gösterir. Bu belge yeni beklentileri tanımlar. Yerel rapor okuyucuları ve prova kodu güncellendi. Önceki F01 sonucu bu değişiklikleri kapsamıyor.

## Kapsam ve kanıt

20 Aralık 2026 · Net düzeltmesi sonrası 32 senaryo ve 6 ek yerel kontrol geçti. Google 12–15 Aralık izole PostgreSQL 17 provasında hazır ürün eşlemesi kullanılmadı. İki seviyede de günlük olay sayıları 8, 8, 1, 0 oldu. 13 Aralık neti günlük hesapta, grafikte ve sentetik HTTP toplamında ayrı ayrı 324 USD çıktı. Dört günlük gönderim toplamı her iki seviyede 1.051,53 USD. Google ve Shopify yanıtları sentetikti. Bu turda F01, Development başlatıcısı ve Shopify ekranı sınanmadı.

- Google Ads’te kataloglu ve katalogsuz SEARCH satırları ham kayıtta ve Dataset’te korunur. Her iki seviyede yalnız örnekteki feed’li PMax ve Shopping raporlanır. Klaviyo Campaign ve Flow değişmez.
- 11, 22 ve 23’te önce aynı mağaza, hesap, gün, kampanya ve Ad Group için kaynak ile gerçek PostgreSQL Dataset kaydını karşılaştır. Sonra rapor okumasında, Product ve Channel satırlarında, alt satırlarda, grafiklerde, toplamlarda ve Shopify olaylarında Search bulunmadığını göster. Eksik kaynağı başarılı dışlama sayma. Rapor sorgusundan önce örnek veriyi silme, testte gerçek çıktıyı sonradan süzme.
- Kimliği yalnızca ürün adına, ürün ID’sine veya Ad Group türüne göre eleme. Aynı ürünü içeren PMax ve Shopping kayıtları korunmalı. Yalnız Search olan bağımsız gün için 22 kapsamında 15 Aralık eklendi. Mevcut üç Google gününün üçü de karma. Yalnız Search gününde Dataset işi kapanmalı, iki seviyede de Google olay sayısı sıfır olmalı. Unknown veya sıfır tutarlı temsilî olay üretilmemeli.
- Her madde için beklenen ve gözlenen sonuç EO07A_525_COMPARISON kaydında ayrı gösterilir. Boyutlar Product, Platform, Campaign ve Channel. Ölçüler Click, Spend, CPC, Quantity Ordered, Sales, Sales After Spend ve ROAS. Gün, satır, ara toplam, dönem ve grafik kontrolleri iki seviyeyi de kapsar. Tutarlar USD, Shopify parasal alanları senttir. Boş, sıfır ve kapsam dışı ayrı değerlendirilir.
- Önceki kontrolün kaydı. Yerel test, izole PostgreSQL, sentetik HTTP ve gerçek Shopify ekranı ayrı ayrı işaretlenir. Aşağıdaki 32 beklenti yerel rapor testlerinde geçti. 15 Aralık için iki Search kampanyasının ham kayıtları korundu. Karma günde sentetik HTTP üzerinden iki Product ve iki Channel olayı doğrulandı. 66 migration izole PostgreSQL 17 üzerinde uygulandı ve işlem geri alındı. 20.000 geçerli Search reklamı ve bir Shopping ürününü içeren ayrı SQL sınır testinde önce 54000 hatası, sonra yalnız Shopping Product ve Channel Intent kayıtları görüldü. İki denetçi kapsamı tekrar kontrol etti. Günlük yerel Google işinde operations.load_refresh_quota_context içinde zaman aşımı oluştu. Günlük PostgreSQL Dataset ve gönderim akışı, 11 işlik F01 ve Shopify ekranı doğrulanmadı.

## 32 madde

| No | Kapsam | İşlem | Beklenen kontrol |
|---:|---|---|---|
| 1 | Klaviyo | Koru | 13 Aralık’ta açılışa atfedilen bir satış var. Mail toplamı 20 tıklama, 6 harcama, 4 adet, 180 satış ve 174 net. |
| 2 | Klaviyo | Koru | Mevcut örnekteki 80 organik satış rapora girmez. Günün Channel satışları 525. |
| 3 | Klaviyo | Koru | 17 Aralık satışı 14 Aralık gönderimiyle ilişkilidir. 17’sinde ikinci olay çıkmaz. |
| 4 | Klaviyo | Koru | Sekiz mesaj varyasyonunun her biri tür, Campaign veya Flow kimliği ve üst mesaj kimliği ile doğrulanır. Campaign ve Flow toplamları ayrı kalır. |
| 5 | Klaviyo | Koru | 30 + 21 kaynak grubu, 50 + 1 kayıt paketi, 51 ürün ve 17 Channel. İki seviyede 272 tıklama, 10 harcama, 2 adet, 90 satış ve 80 net. |
| 6 | Klaviyo | Koru | Gold Earring 4 tıklama, 1,20 harcama, 1 adet ve 60 satışla mail toplamına bir kez girer. |
| 7 | İki sağlayıcı | Koru | Ürün 1001, 13 Aralık’ta Google ve Klaviyo’da ayrı kalır. Her birinde 3 adet ve 120 satış. |
| 8 | İki sağlayıcı | Koru | Aynı adlı 1001 ve 1005 ayrılır. Aynı isimli Shopping kampanyaları ve Channel kimlikleri karışmaz. |
| 9 | İki sağlayıcı | Koru | Klaviyo satışsız ürün neti −1. Gold Earring giderleri PMax’te −3 ve Shopping’de −4 olarak her iki seviyede kendi satırına bir kez yazılır. Ayrı Channel only satırı oluşmaz. |
| 10 | Google | Koru | PMax 11 ve 12’nin 12 Aralık satışları 280 ve 230. 13 Aralık’ta 11’in satışı 120. |
| 11 | Google | Dışlama | 13 Aralık Search 16 için Dataset’te 10 tıklama, 10 harcama, doğrulanmış 0 satış korunur. Rapor satırı oluşmaz. Çok paketli sıfır ve eksik toplam ayrımını alttaki notla izle. |
| 12 | İki sağlayıcı | Uyarla | 14 Aralık Google PMax harcaması 2,469134 ve neti 17,530866 korunur. İki seviyede gönderim toplamı 2 tıklama, 247 sent, 2 adet, 2.000 sent satış ve 1.753 sent net. Klaviyo 333 + 333 + 334 sent değişmez. |
| 13 | Klaviyo | Koru | Aynı 1001 ürününün Campaign satışı 120 ve Flow satışı 40 ayrı izlenir. |
| 14 | Google | Uyarla | 14 Aralık Lotus 1006 için Search 81 ve 91’in 2 ve 3 adedi Dataset’te kalır. İki seviyede yalnız PMax 2 adet ve 20 satış kalır. İki Asset Group’a çoğaltma yapılmaz. |
| 15 | Klaviyo | Koru | Mail ve Flow harcamaları 6 ve 4. Ürün 1001’in mail payı 3,60. |
| 16 | Klaviyo | Koru | Aynı Flow’un 14 ve 15 Aralık gönderimleri ayrı. Her birinin maliyeti 10, satışları 40 ve 50. |
| 17 | Klaviyo | Koru | 1001 için 12 tıklama, 3,60 harcama, 3 adet, 120 satış ve 116,40 net. |
| 18 | Klaviyo | Koru | Ana sayfa bağlantısının 4 tıklama ve 1,20 maliyeti Unknown’da kalır. Google dışlaması bunu silmez. |
| 19 | Klaviyo | Koru | Campaign ve Flow maliyetleri 12’sinde toplam 40, 13’ünde 38. Email, SMS, MMS ve WhatsApp örnekleri korunur. MMS bu örnekte SMS altında ayrı mesaj kimliğidir. |
| 20 | Klaviyo | Koru | Ürün 1001 için 3 adet, mail toplamında 4 adet. |
| 21 | Klaviyo | Koru | 16 Aralık’ta iki seviyede 40 tıklama, 20 harcama, 0 adet, 0 satış ve −20 net. |
| 22 | Google | Dışlama | 13 Aralık Search 18 için 20 tıklama, 8 harcama, 80 satış ve bilinmeyen adet Dataset’te kalır. Satılan adet, aynı güne ve Ad Group’a bağlı ürün satışlarından okunur. Ürün satırı yoksa toplam adet null kalır. Raporlara Unknown dahil satır girmez. Yalnız Search günü ayrıca kontrol edilir. |
| 23 | Google | Dışlama | Feed’li Search 15, 12’sinde 2 ürün ve 140 satış, 13’ünde 1 ürün ve 60 satış. Feed’siz Search 16, 12’sinde iki ürün ve 180 satış. Ürün bilinse de rapora girmez. |
| 24 | Google | Koru | Shopping 13, ürün 1001 için 31 tıklama, 11 harcama, 4 adet, 160 satış ve 149 net. |
| 25 | Google | Koru | Shopping 1002 için 12 tıklama ve 4 harcama var. Adet ve satış boş kalır. Gider nete −4 olarak girer. 1001’in değerleri korunur. |
| 26 | Google | Koru | Shopping 1003 için gerçek 0 tıklama ve 0 harcama korunur. CPC ve ROAS boş kalır. |
| 27 | İki sağlayıcı | Koru | Google 1005 neti −1 ve Klaviyo WhatsApp Campaign neti −2. |
| 28 | İki sağlayıcı | Koru | Shopify ana ürün 1001 ortaktır. Google ve Klaviyo performansları ayrı kalır. |
| 29 | İki sağlayıcı | Uyarla | Günlük grafik noktaları ve dönem toplamları yalnız rapor kapsamından hesaplanır. Günlük kontroller aşağıdadır. Search tek başına grafik noktası yaratmaz. |
| 30 | İki sağlayıcı | Uyarla | CPC = Spend / Click, ROAS = Sales / Spend. Oranlar satır, gün ve dönem bazında yeniden hesaplanır. Eksik kapsam ve sıfır payda kuralları korunur. Search hariç yeni tutarlarda eski 7,469134 sabitine göre karar verilmez. |
| 31 | İki sağlayıcı | Uyarla | Gün ve seviye bazında beklenen tüm gönderim alanlarını karşılaştır. Google’da sırasıyla 8, 8, 1 Product ve 8, 8, 1 Channel olayı. Search olayı yok. Klaviyo beklentileri değişmez. |
| 32 | İki sağlayıcı | Uyarla | SQL dönem toplamları, günlük toplamlar ve iki seviyedeki olay toplamları aşağıdaki değerlerle ayrı karşılaştırılır. Eksik Product neti kısmi toplamla doldurulmaz. |

## Günlük ve dönem kontrol değerleri

Google için ilk dört ölçü iki seviyede aynıdır. Son iki sütun gönderilebilen net alanların toplamıdır. İki seviyede de olayların net toplamı, satış toplamından harcama toplamı çıkarılarak bağımsız kontrol edilir.

| Aralık 2026 | Click | Spend | Quantity Ordered | Sales | Product olay neti | Channel olay neti |
|---|---:|---:|---:|---:|---:|---:|
| 12 | 420 | 120,00 | 16 | 830,00 | 710,00 | 710,00 |
| 13 | 131 | 86,00 | 10 | 410,00 | 324,00 | 324,00 |
| 14 | 2 | 2,47 | 2 | 20,00 | 17,53 | 17,53 |
| **Google** | **553** | **208,47** | **28** | **1.260,00** | **1.051,53** | **1.051,53** |
| **Klaviyo 12–18** | **726** | **128,00** | **40** | **1.995,00** | **1.867,00** | **1.867,00** |

- 13 Aralık’ta satış toplamı 410 USD, harcama toplamı 86 USD. Her iki seviyede beklenen net 324 USD. Aynı gün ve Channel içinde satış ve harcama toplamları ürünlerle uzlaştığında, eşlemesi doğrulanmış ürünün satış satırı yoksa kendi harcaması nete gider olarak girer. Sales, Quantity Ordered ve ROAS boş kalır. Eksik tutarlı satış kaydı bu kapsama girmez. Harcama başka ürüne aktarılmaz.
- Google 12 Aralık CPC 0,285714 ve ROAS 6,916667. 13 Aralık CPC 0,656489, Channel ve Product toplam ROAS 4,767442. 14 Aralık’ta Lotus için iki Asset Group olduğundan satışı gruplara dağıtma. Channel oranları ve Channel dönem oranları boş kalır. Product satırında ve gün toplamında 2 tıklama, 2,469134 USD harcama ve 20 USD satış üzerinden CPC 1,234567 USD, ROAS 8,100006 beklenir. Google Product dönem CPC’si 208,469134 ÷ 553 = 0,376979 USD. Product dönem ROAS’ı 1.260 ÷ 208,469134 = 6,04406. Uzlaşan satışsız ürünün harcaması toplama dahildir, kendi satırındaki ROAS boştur. Klaviyo dönem CPC 0,176309 ve ROAS 15,585938.
- Önceden açık olan Search toplamının eksik olması ile doğrulanmış sıfırın tek ve çok pakette ayrımı 11’in Dataset kontrolüdür. Eksik giriş senaryolarını normal veriyle karıştırma. Satırın raporda görünmemesi bu farkı kanıtlamaz. PostgreSQL 1.000 satır ve zamanlanmış iş sonucu ayrı kaydedilir. Bu plan o sorunları kapatmaz.
