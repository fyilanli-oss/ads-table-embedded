# AdsTable · 17 müdahale ile 199 ölçümün ilişkisi

Bu değerlendirme 08 kararları ve 09 ölçüm planı üzerinden yapıldı. Sıralama önerisidir. Mevcut testler dosya ve ilgili satırlar üzerinden incelendi. Testler çalıştırılmadı. 64 çalışma grubunun tamamının test kapsamı doğrulanmış sayılmaz.

**Önce** mevcut davranışın referansını al. **Sonra** doğru sınıflandırılmış verilerle karar ver. **Kullanılırsa** bağımsız okuyucu için geçerlidir. **Aynı altyapı** ortak hazırlıkla gözlenebilir ama müdahaleyi doğrulamaz.

- Önce · 6
- Sonra · 5
- Kullanılırsa · 2
- Aynı altyapı · 2
- Doğrudan bağ saptanmadı · 184

Önceki 199 kaydın 13’ü için doğrudan bağ önerildi. Diğer kayıtlarda dolaylı süre ve yük etkileri olabilir. Bu sayı yeni test sayısı değildir.

## Google hesap keşfi

**Müdahale**　D01-03 O01-05

- **Sonra**　D01-04

Eksik listeyle hesap kapasitesi ölçülemez. Önce devam sayfası ve başarısız köklerin durumu açık olsun. Sonra yalnız tam listede tekil hesapları say.

**Mevcut test**　`tests/google-unavailable-account-discovery.test.js:22–40`

Kök hesap hataları için mevcut örnekler var. Devam sayfasının tamlık kararı ve geçerli tekil hesap kapasitesi ayrıca doğrulanmalı.

## Google okuma ve saklama

**Müdahale**　R05-09

- **Önce**　R05-15 R05-17

Önce aynı veri setinde okunan kayıt, her paketin sayfa + referans + diğer kayıt sayısı ve şifreli boyutunu çıkar. Sonra aynı girdide eksiksiz geri okumayı karşılaştır. 2.000 toplam okuma ile 1.000 yazım birimi eşitlenmemeli.

**Mevcut test**　`tests/google-raw-datasets-permission.test.js:23–50` · `tests/google-daily-packages.test.js:105–115,132,172`

Plan değerleri ve tam sayfaları koruyan paketleme örnekleri var. Beş pakette 1.000 rapor satırı, tek sayfada 1.000 ham kaydın sığdığını göstermez.

## Klaviyo çalışma süreleri

**Müdahale**　R07-05

- **Önce**　R07-04 R07-25

Planın 120 saniye üst sınırını, günlük akıştaki 90 saniyeyi ve fiilen kalan zamanı ayır. Zorunlu çağrı, bekleme ve kapanış sürelerini aynı işte kaydet. Sadece açıklama düzeliyorsa performans ölçümünü tekrarlamak gerekmez.

**Mevcut test**　`tests/klaviyo-raw-datasets-permission.test.js:146,317`

Denetimli saatle bekleme ve günlük sınır kontrolü var. Gerçek ağ gecikmesi veya günlük işin yeterli zamana sahip olduğu bu testten çıkarılamaz.

## Meta katalog tamlığı

**Müdahale**　D03-04

- **Sonra**　R06-04 R06-15 R06-17

Önce ana raporun tamamlanmasıyla katalog taramasının tamamlanmasını ayır. Tam ve eksik taramaları aynı örneklemde karıştırmadan süre ve paket boyutunu değerlendir. Mevcut sayaçlar saklanabilir.

**Mevcut test**　`tests/meta-raw-datasets-permission.test.js:15–39`

Katalog seçeneği açık ve kapalı durumlar için örnek var. Taramanın erken bitmesiyle ana raporun tamlığı ayrı ayrı izlenmeli.

## Klaviyo bağımsız toplulaştırma

**Müdahale**　D04-10

- **Kullanılırsa**　D04-01 D04-09

Günlük akıştan ayrı yardımcı okuyucu. Kullanıma alınacaksa önce yanıtı okurken bayt sayma davranışını doğrula. Ardından sayfa büyüklüğü ve çağrı süresini değerlendir. Canlıya bağlandığı varsayılmadı.

**Mevcut test**　`tests/eo-06a-klaviyo-email-click-aggregate.test.js:91,127`

İki sayfalı okuma örneği var. Akış sırasında boyut denetimi ve gerçek yanıt süresi ayrı konular.

## Google ürün kimliği işlemleri

**Müdahale**　D05-09

- **Önce**　D05-05 G01-08

Önce aynı kaynak için ürün, rol, projeksiyon çağrısı, onay adedi ve son kayıt süresini al. Değişiklikten sonra aynı girdide kimlikler, roller ve makbuzlar değişmeden tekrar sayısı azaldı mı karşılaştır.

**Mevcut test**　`tests/google-daily-packages.test.js:21,50`

Ortak kaynak okuması ve rol eşleme kontrolü var. Bir kez okumak, bellekte ürün listesini bir kez oluşturmak anlamına gelmiyor. İkinci işlem ayrıca sayılmalı.

## Shopify gönderim sonucu

**Müdahale**　K07-11 K07-12 K07-13

- **Sonra**　Q10-02

Önce 404, 413 ve 422 için kesin ret güvencesini doğrula. Yoksa denetçi sonucu doğrulanamadı olarak ayırmayı öneriyor. Eski durum kodları korunmuşsa geçmiş veriyi yeniden sınıflandır. Başarılı istek süreleri kullanılabilir. Teslim belirsizliği oranını eski ve yeni tanımla karıştırma.

**Mevcut test**　`tests/shopify-report-event.test.js:60–83`

Yanıt sınıflandırması ve tekrarsız davranış için örnekler var. İncelenen vaka listesinde üç kod birlikte yok. Simülasyondan gerçek 15 saniye yeterliliği çıkarılamaz.

## Klaviyo SQL rapor okuması

**Müdahale**　Q09-02 Q09-03 Q09-05 Q09-06 Q09-08 Q09-09 Q09-11

- **Aynı altyapı**　Q08-02 Q08-04

199 kayıtta yedi durumu birebir sınayan kayıt yok. Aynı SQL çalışmasında ana veri ve Channel Intent sayıları alınabilir. Dört Klaviyo dizisinin dış satır ve üç iç toplam kontrolü ayrıca doğrulanmalı. Gerçek boş sonuçla kapasite nedeniyle boş dönen sonuç ayrılmalı.

**Mevcut test**　`tests/shopify-report-dataset-loader.test.js:629–690`

İzole PostgreSQL örneği Search satırlarının rapor bütçesini tüketmemesini denetliyor. Bu, yedi Klaviyo koşulunu karşılamıyor. Yeni ölçüm kaydı açılmadı.
