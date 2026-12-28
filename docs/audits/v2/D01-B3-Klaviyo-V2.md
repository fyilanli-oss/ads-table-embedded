# D01 · B3 Klaviyo — Kalıcı regresyon senaryoları V2

28 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · Önceki sürüm [V1](D01-B3-Klaviyo-V1.md). [G04–G05 kararı](D01-G04-G05.md) geçerlidir. Eski sonuçlar bu sürüm için kabul kanıtı değildir.

23 Aralık 2026 · B01–B10 · 110 senaryo

Bu belge beklenen davranışı tanımlar. Sonuçlar ayrı kaydedilir. Belgenin onayı test çalıştırma, kod değişikliği, canlı işlem veya yayın yetkisi vermez. [Ortak talimat §15.1](ORTAK-TALIMAT.md#151-kalıcı-regresyon-testleri-ve-sürüm-yönetimi) geçerlidir.

## Ortak düzen

- [A grubundaki](D01-A-V1.md) Silver Jewelry mağazasını, etkin aboneliği, mağaza sahibini ve iki yetkili personeli kullan. Shopify Products ve Orders, Meta ve Google Ads bağlıdır. Bu düzen yeni bir bağlantı önkoşulu getirmez.
- İlk kurulumda Klaviyo bağlı değildir. Tamamlanmış kurulumda tek Klaviyo hesabı, beş izin ve kaydedilmiş e-posta plan maliyeti vardır. Hesabı sabit kimliğiyle izle. Başlangıç durumunu her bağımsız örnekte yeniden kur. B04’te ilk kurulumu kesintisiz de çalıştır.
- [Sabit kaynak kaydı](SURUM.json), fiilen çalıştırılan kod, yerel farklar, uygulanan SQL ve senaryo sürümünü ayrı belirt. Gerçek uygulama işlevleri ve izole PostgreSQL kullan. Shopify ve Klaviyo yanıtları sentetiktir. Yerel deneme canlı izinleri, kota uygulamasını veya gerçek Shopify görünümünü doğrulamaz.
- Her D01 / B3 Klaviyo kimliği için başlangıç, işlem, beklenen ve gözlenen sonuç, fark, durum, teknik kanıt ve tekrar yöntemi kaydet. İlgili adımda istek, ekran durumu ve kalıcı kaydı karşılaştır. Erişim bilgilerini ve kişisel verileri kaydetme. Sınanamayan koşulu geçti sayma.

## B01 — İzin yeterliliği

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B01.1 | Bağlantıyı başlat. | Yetkilendirmede B02’deki beş okuma izni istenir. |
| B01.2 | Beş izinle OAuth dönüşünü tamamla. | Verilen izinler dönüşten doğrulanır. İstenen liste tek başına yeterli sayılmaz. |
| B01.3 | Seçilebilir hesabı oku. | Kimlik, ad, tercih edilen analiz dövizi ve zaman dilimi kaynakla eşleşir. |
| B01.4 | Campaign sonuçlarını oku. | Bağlı hesabın kampanya kimliği ve değerleri gelir. |
| B01.5 | Flow sonuçlarını oku. | Bağlı hesabın akış kimliği ve değerleri gelir. |
| B01.6 | Metrik listesini oku. | İlgili metriklerin kimlikleri ve adları kaynakla eşleşir. |
| B01.7 | Olayları oku. | İstenen metriğe ait olaylar doğru hesaptan gelir. |
| B01.8 | Yalnız accounts:read verilmişken kurulumu tamamlamayı dene. | Hesap okunabilse bile bağlantı Connected olmaz. |

## B02 — İzinlerin amacı

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B02.1 | İstenen kapsamları karşılaştır. | Yalnız aşağıdaki beş izin istenir. Yazma veya mesaj gönderme yetkisi istenmez. |
| B02.2 | accounts:read kullanımını izle. | Hesap bilgisi Accounts okumasından alınır. |
| B02.3 | campaigns:read kullanımını izle. | Campaign Values rapor isteği kampanya sonuçlarını okur. |
| B02.4 | flows:read kullanımını izle. | Flow Values rapor isteği akış sonuçlarını okur. |
| B02.5 | events:read kullanımını izle. | Events isteği olay kayıtlarını okur. |
| B02.6 | metrics:read kullanımını izle. | Metrics isteği metrik listesini okur. |

## B03 — Mağaza ve hesap bağı

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B03.1 | Hesabı bağla. | Bağlantı etkin Shopify kurulumuna aittir. |
| B03.2 | Kurulumdan sonra veri oku. | Yalnız bağlı Klaviyo hesabının verisi gelir. |
| B03.3 | Estimated Email Plan Cost kaydet. | Maliyet aynı mağazaya ve seçilmiş Klaviyo hesabına aittir. |
| B03.4 | Settings’i yeniden aç. | Hesap ve maliyet korunur. |
| B03.5 | Diğer yetkili personelle Settings’i aç. | Aynı hesap ve maliyet görünür. |
| B03.6 | Klaviyo kurulumundan önce ve sonra diğer bağlantıları karşılaştır. | Shopify Products ve Orders, Meta ve Google Ads değişmez. |
| B03.7 | İki yetkili bağlantı başlatır. Eski dönüş en son gelir. | Eski işlem güncel bağlantının üzerine yazmaz. |
| B03.8 | Yetkilendirme sırasında Shopify oturumu sona erer. | Dönüş yanlış kullanıcıya veya kuruluma bağlanmaz. Geçersiz oturumla kurulum tamamlanmaz. |

## B04 — Kurulum ve e-posta plan maliyeti

Varsayılan USD ve CAD faturalandırmasına uygun hesap için ayrı koşumlar kullan. Her koşumda fatura dövizi sabittir. Hesabın analiz dövizini fatura dövizinden bağımsız izle. [Faturalandırma](https://help.klaviyo.com/hc/en-us/articles/56847782906139) ve [hesap bilgileri](https://developers.klaviyo.com/en/reference/get_accounts) ayrı kaynaklardır.

Örnek akışta hesap zaman dilimi Europe/Istanbul. 1 Aralık 2026’da 90, 11 Aralık’ta sırasıyla 120 ve 150 kaydet. Tarih sınırını yerel gün ile UTC günü farklıyken de kontrol et. Düzeltmeler için bağımsız başlangıçlar kullan. FX dönüşümü, Shopify raporlama dövizi ve geçmiş Shopify kayıtlarının güncellenmesi bu grubun dışındadır.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B04.1 | Connect Klaviyo’ya bas. | Klaviyo yetkilendirmesi başlar. |
| B04.2 | Beş izinle geri dön. | Verilen beş izin doğrulanır. |
| B04.3 | Dönüşte saklanan erişim bilgilerini incele. | Kalıcı erişim bilgileri şifrelidir. |
| B04.4 | Hesap keşfi tamamlanır. | Hesap seçim penceresi açılır. |
| B04.5 | Tek hesapla seçim ekranını aç. | Hesap kendiliğinden seçilmez. |
| B04.6 | Hesabı seçip Continue’a bas. | Hesap seçim penceresi kapanır. |
| B04.7 | Kapanış olaylarını izle. | Ayrı maliyet penceresi yalnız ilk pencerenin native afterhide olayından sonra açılır. |
| B04.8 | Hesap bilgilerini karşılaştır. | Ad, kimlik ve zaman dilimi doğru görünür. |
| B04.9 | İlk 30 günlük e-posta plan tutarını gir. | USD varsayılandır. Uygun CAD koşumunda CAD seçilebilir. Analiz dövizi bu seçimi belirlemez. |
| B04.10 | İlk maliyeti sıfır girip kaydet. | Sıfır geçerlidir ve eksik tutar sayılmaz. |
| B04.11 | Hesap ve ilk maliyeti kaydet. | Hesap seçimi, tutar ve fatura dövizi tek PostgreSQL işleminde kalıcı olur. |
| B04.12 | İlk kaydı hesapta gece yarısından hemen sonra yap. | Başlangıç günü hesabın yerel tarihidir. |
| B04.13 | Settings’i yeniden aç. | Connected, doğru hesap, güncel tutar ve fatura dövizi görünür. |
| B04.14 | Update spend ile 120 kaydet. | Yeni dönem doğru tutar ve fatura döviziyle oluşur. |
| B04.15 | Yeni dönemin başlangıcını oku. | Hesap zaman diliminde güncelleme günü geçerlidir. |
| B04.16 | Önceki dönemi yeniden oku. | Önceki tutar, döviz ve başlangıç günü korunur. |
| B04.17 | Aynı gün ikinci kez Update spend ile 150 kaydet. | Settings ve gerçek Conversions SQL okuyucusu son kaydı seçer. Aynı tarihli kayıtların seçim sırasını iki okuyucuda da doğrula. |
| B04.18 | Change value ile eski dönemi 60 yap. | Yalnız seçilen geçmiş dönemin tutarı düzelir. |
| B04.19 | Change value ile güncel dönemi 180 yap. | Güncel tutar 180 olur. Yeni dönem açılmaz. |
| B04.20 | İki düzeltmenin öncesini ve sonrasını karşılaştır. | İlk geçerlilik tarihleri ve fatura dövizleri korunur. Diğer dönemler etkilenmez. |
| B04.21 | Maliyet geçmişini aç. | Her dönemin tarihi, tutarı ve fatura dövizi kalıcı kayıtla eşleşir. |
| B04.22 | Son güncellemeden 31 gün sonra tutarı oku. | Yeni güncelleme yapılana kadar son tutar geçerlidir. |
| B04.23 | Düzeltme öncesi 10 ve 11 Aralık için günlük maliyeti hesaplat. | 90/30 = 3 ve 150/30 = 5 uygulanır. Mobil harcama e-posta tutarına katılmaz. |
| B04.24 | Kurulumdan sonra Campaign ve Flow verisi oku. | Her iki okuma da kaydedilen hesaba aittir. |

## B05 — Hesap keşfi

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B05.1 | Yetkilendirmeden sonra keşfi çalıştır. | Yetkilendirilen tek hesap bulunur. |
| B05.2 | Keşif sonucunu ekranda karşılaştır. | Hesap adı ve kimliği doğru görünür. |
| B05.3 | Accounts yanıtını karşılaştır. | Analiz dövizi ve zaman dilimi doğru okunur. Analiz dövizi fatura dövizi sayılmaz. |
| B05.4 | Tek hesabı kullanıcı seçer. | Seçim açık kullanıcı işlemiyle yapılır. |
| B05.5 | Seçilen hesabı kaydet. | Kalıcı kimlik yetkilendirilen kimlikle aynıdır. |
| B05.6 | Settings’i yeniden aç. | Aynı hesap görünür. |
| B05.7 | Campaign ve Flow okumalarını izle. | İki okuma da aynı hesaba bağlıdır. |

## B06 — Hesap sorgularının sayısı ve zamanlaması

Accounts isteklerini kesintisiz izle. Her adımda çağrı sayısını ve zamanını kaydet. Yapay bekleme ekleme. Günlük veri çekiminin istek bütçesini bu ölçüme katma.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B06.1 | Tek hesap keşfi çalıştır. | Bir keşif için bir Accounts isteği çıkar. |
| B06.2 | OAuth dönüşünden hesap seçimine kadar çağrıları say. | Keşif sonucu kullanılır. Aynı işlem için gereksiz tekrar oluşmaz. |
| B06.3 | İlk maliyet kaydına kadar saymaya devam et. | Toplam çağrı sayısı ve her ek çağrının nedeni belirlenir. Aynı aşama mükerrer istek üretmez. |
| B06.4 | Bağlı hesapla Settings’i yeniden aç. | Kayıtlı hesap için gereksiz keşif yapılmaz. |
| B06.5 | Update spend işlemini izle. | Hesap çağrıları sayılır. Maliyet güncellemesi gereksiz keşif tekrarı üretmez. |
| B06.6 | Change value işlemini izle. | Geçmiş tutar düzeltmesi gereksiz hesap sorgusu üretmez. |
| B06.7 | Kesintisiz kurulumun istek zamanlarını karşılaştır. | Accounts için saniyede 1 ve dakikada 15 istek sınırları aşılmaz. Yerel zaman çizelgesi canlı kota kabulü sayılmaz. |

## B07 — Tek hesap seçimi

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B07.1 | Seçim ekranını aç. | Tek yetkili hesap görünür. |
| B07.2 | Seçim yapmadan ilk durumu incele. | Hesap işaretli değildir. |
| B07.3 | Seçmeden Continue ile ilerlemeyi dene. | Maliyet adımına geçilmez. |
| B07.4 | Hesabı seçip devam et. | Seçilen hesabın maliyet penceresi açılır. |
| B07.5 | Maliyeti kaydetmeden dur. | Connected görünmez. |
| B07.6 | Maliyeti kaydet. | Yalnız seçilen hesap bağlanır. |
| B07.7 | Kurulum adımlarını izle. | Ayrıca Reporting Account seçimi istenmez. |
| B07.8 | Bağlantı sonrası işlemleri incele. | Ayrı bir Reporting Account değiştirme işlemi sunulmaz. |
| B07.9 | Settings’i yeniden aç. | Seçilen hesap ve maliyet korunur. |
| B07.10 | Campaign ve Flow isteklerini karşılaştır. | Yalnız seçilen hesabın yetkilendirmesi kullanılır. |

## B08 — Connected durumunun doğruluğu

Her adımda arayüz durumunu sunucu ve PostgreSQL kayıtlarıyla karşılaştır.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B08.1 | İlk kurulumu aç. | Connected değildir. |
| B08.2 | Connect Klaviyo’ya bas. | Connected değildir. |
| B08.3 | Yetkilendirmeden dön. | Connected değildir. |
| B08.4 | Hesap seçimi gösterilir. | Connected değildir. |
| B08.5 | Hesabı seçip Continue’a bas. | Connected değildir. |
| B08.6 | Maliyet penceresini aç. | Connected değildir. |
| B08.7 | Tutarı gir ama kaydetme. | Connected değildir. |
| B08.8 | Beş izinle hesap ve maliyeti kaydet. | Kayıt tamamlanınca Connected olur. |
| B08.9 | Geçerli sıfır maliyetle kurulumu tamamla. | Connected olur. |
| B08.10 | Settings’i yeniden aç. | Connected kalır. |
| B08.11 | Diğer yetkili personelle aç. | Connected görünür. |
| B08.12 | Update spend ile tutarı yenile. | Connected kalır. |
| B08.13 | Change value ile eski dönemi düzelt. | Connected kalır. |
| B08.14 | Yalnız accounts:read ile hesap ve maliyet adımlarını tamamlamayı dene. | Bağlantı etkinleşmez. Eksik izinlerle Connected gösterilmez. |

## B09 — Yarım kalan kurulum ve sürdürme

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B09.1 | OAuth ekranını kapatıp yeniden başlat. | Yeni yetkilendirme başlayabilir. Önceki işlem bağlantı oluşturmaz. |
| B09.2 | Yetkilendirmeyi reddet. | Bağlantı etkinleşmez. |
| B09.3 | Yetkilendirmeden sonra ayrılıp geri dön. | Geçerli yetkiyle hesap seçiminden devam edilir. |
| B09.4 | Hesabı işaretle, Continue’a basmadan ayrıl ve dön. | Seçim kaydedilmez. Hesap yeniden seçilir. |
| B09.5 | Maliyet penceresini kapatıp aynı sayfada Resume Setup’a bas. | Maliyet adımına dönülür. |
| B09.6 | Tutarı kaydetmeden Settings’ten ayrılıp yeniden aç. | Tutar saklanmaz. Hesap seçiminden devam edilir. |
| B09.7 | Ertesi gün geçerli yetkiyle geri dön. | Tekrar izin istenmeden kurulum sürdürülebilir. |
| B09.8 | Erişim süresi dolmuş, yenileme yetkisi geçerliyken devam et. | Erişim otomatik yenilenir. Tekrar izin istenmez. |
| B09.9 | Yenileme yetkisi geçersizken devam et. | Reconnect Klaviyo sunulur. Kurulum tamamlanmış görünmez. |
| B09.10 | Bekleyen kurulumu tamamla. | Bir etkin hesap ve tek ilk maliyet kaydı oluşur. |
| B09.11 | Kurulumu yarıda bırakıp sürdürürken diğer bağlantıları karşılaştır. | Shopify, Meta ve Google Ads değişmez. |
| B09.12 | Ayrı kesinti kontrolünde erişim bilgisi kaydı, bekleyen bağlantı ve OAuth işleminin kapanışı arasındaki geçişleri ayrı ayrı durdur. Kalıcı kayıtları yeniden oku. | Sahipsiz erişim kaydı veya yanlış başarı oluşmaz. Her kesinti noktasının sonucu ayrı kaydedilir. |

## B10 — Tekrarlı işlemler ve yeniden bağlantı

Aynı isteğin ikinci kez teslimiyle kullanıcının bilinçli olarak yeni işlem yapmasını ayır. Tekrarda aynı istek içeriğini koru. B10.8 için zamanlanmış ilk çekim çalıştırılamazsa yalnız bağlantı gözleminden başarı çıkarma.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B10.1 | Erişimi otomatik yenile. | Mevcut hesap kimliği korunur. |
| B10.2 | Yenileme öncesi ve sonrası maliyet geçmişini karşılaştır. | Yeni maliyet dönemi oluşmaz. |
| B10.3 | Settings’i art arda aç. | Mükerrer bağlantı oluşmaz. |
| B10.4 | İlk maliyet kaydı isteğini iki kez teslim et. | Tek ilk maliyet kaydı oluşur. |
| B10.5 | Aynı Update spend isteğini iki kez teslim et. | Tek yeni maliyet kaydı oluşur. |
| B10.6 | Aynı gün üç ayrı kullanıcı işlemiyle 120, 150 ve 180 kaydet. | Üç güncelleme geçmişte korunur. Güncel tutar 180 olur. |
| B10.7 | Aynı Change value isteğini iki kez teslim et. | Tek düzeltme uygulanır. İkinci düzeltme veya yeni dönem oluşmaz. |
| B10.8 | 1 Aralık 2026’da iki onayla Disconnect ve silme tamamlanır. 11 Aralık’ta yeniden kurulum tamamlanır. | Güncel hesap ve yeniden girilen Email Plan Cost kullanılır. Yalnız 10 Aralık işlenir. 1–9 Aralık doldurulmaz. Daha eski AdsTable geçmişi geri yüklenmez. |
| B10.9 | Aynı hesabı kesip yeniden bağla. | Tek etkin bağlantı vardır. |
| B10.10 | Maliyet geçmişi olan hesabı Disconnect ile silip yeniden bağla ve Email Plan Cost gir. | Eski maliyet dönemleri geri gelmez. Yalnız yeni kurulumun maliyeti görünür. |
| B10.11 | Aynı gün yeniden bağlanıp yeni maliyet kaydet. | Son kaydedilen tutar geçerlidir. |
| B10.12 | Geçmişi olan Klaviyo hesabını Disconnect ile silip aynı hesabı yeniden bağla. İlk çekimden önce kontrol et. | Eski bağlantının ham kayıtları ve Dataset satırları silinmiştir. Aynı hesap seçilse de eski kayıtlar geri yüklenmez. |
| B10.13 | Klaviyo’yu kesip yeniden bağlarken diğer bağlantıları izle. | Shopify, Meta ve Google Ads bağlantıları etkilenmez. |
| B10.14 | Yeniden bağlantıdan sonra Campaign ve Flow verisi oku. | Her iki okuma güncel yetkilendirmeyi ve doğru hesabı kullanır. |

## Sürüm kaydı

23 Aralık 2026 · D01 / B3 Klaviyo · V1 · Fırat’ın onayıyla ilk kalıcı kayıt. Önceki B3 sürümü yoktur. Klaviyo izinlerini, tek hesap kurulumunu, maliyet geçmişini ve yeniden bağlantıyı tekrar doğrulamak için B01–B10 kapsamı kaydedildi. Gruplar sırasıyla 8, 6, 8, 24, 7, 7, 10, 14, 12 ve 14 senaryodan oluşur. Toplam 110 kimliğin her biri için ayrı sonuç gerekir.

## V2 değişikliği

28 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · B10.8, B10.10, B10.12 · Silmeli Disconnect sonrası eski kayıtları koruma veya eski iş üzerinden tekrar önleme beklentisi kaldırıldı. Yeni kurulum yalnız dünü işler. Yetki yenilemesi ve aynı bağlantının teknik tekrarları değişmedi. [G04–G05 kararı](D01-G04-G05.md).
