# D01 · B1 Meta — Kalıcı regresyon senaryoları V2

28 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · Önceki sürüm [V1](D01-B1-Meta-V1.md). [G04–G05 kararı](D01-G04-G05.md) geçerlidir. Eski sonuçlar bu sürüm için kabul kanıtı değildir.

23 Aralık 2026 · B01–B10 · 96 senaryo · Fırat’ın onayladığı ilk kapsam

Bu belge beklenen davranışı tanımlar. Test sonuçları ayrı kaydedilir. Bu kayıt test çalıştırma, ürün değişikliği, canlı işlem veya yayın yetkisi vermez. [Ortak talimatın 15.1 bölümü](ORTAK-TALIMAT.md#151-kalıcı-regresyon-testleri-ve-sürüm-yönetimi) geçerlidir.

## Ortak düzen

- Tek Shopify mağazası Silver Jewelry, aktif abonelik, mağaza sahibi ve iki yetkili personel kullan. En fazla üç Meta reklam hesabı bağlanır. Bağlantı tamamlandığında tek etkin Reporting Account vardır. Hesapları isimle değil, sağlayıcı kimliğiyle karşılaştır.
- İlk bağlantıda Meta bağlı değildir. Bağlı başlangıçta Meta Türkiye, Meta Europe ve Meta US kayıtlıdır. Aksi belirtilmedikçe Reporting Account Meta Türkiye’dir. Shopify Products ve Orders, Google Ads ve Klaviyo bağlantılarını [A grubundaki](D01-A-V1.md) bağlı mağaza düzeniyle kur. Bu kurgu yeni bir Shopify Products önkoşulu getirmez.
- Her bağımsız senaryonun başlangıcını yeniden kur. Birbirini izleyen adımlar aynı koşumu paylaşabilir. Tek, iki ve üç hesaplı alternatifleri ayrı başlat. Her satır için ayrı gözlem ve kanıt kaydet. Başka bir satırın sonucunu devralma.
- [Sabit kaynak kaydını](SURUM.json) esas al. Kaynak sürümünü, yerel değişiklikleri, uygulanan SQL sürümünü ve senaryo sürümünü ayrı belirt. B02’deki üç izin, önceki beş izinli kaydın yenilenmesi ve B10.8’deki günlük politika bu sürümün beklentileridir. Önceki sürümlerin bu değişiklikleri içerdiğini varsayma.
- Gerçek uygulama işlevleri ve izole PostgreSQL kullan. Shopify ve Meta yanıtları yerelde sentetiktir. Giden istekleri, kullanıcıya gösterilen durumu ve kalıcı kayıtları ayrı doğrula. Canlı Meta erişimi, App Review ve gerçek mağaza ekranı kabulünü yerel sonuçlardan çıkarma. B02.10 için canlı kabulü ayrıca kaydet. Gizli anahtar, belirteç veya kişisel veri kaydetme.
- Her Test ID için başlangıç, işlem, beklenen ve gerçekleşen sonuç, fark, durum, teknik kanıt ve tekrar yöntemi bulunmalı. Yerel test ile dış doğrulama sınırını belirt. Onaylı beklentiyi uygulama sonucuna uydurma.

## B01 — İzin yeterliliği

İlk bağlantıdan başla. Okumalar için Meta Türkiye’yi seç ve erişilebilir işletme, reklam hesabı ve katalog kullan. Burada satılan ürün istatistiklerinin doğruluğu değil, izinlerin veri okumalarına yeterliliği sınanır.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B01.1 | Kullanıcı Meta bağlantısını başlatır. | Katalog eşlemesi içeren bağlantı yalnızca B02.1’deki üç izni ister. |
| B01.2 | Kullanıcı üç izni verir. | Uygulama istenen listeyi varsaymak yerine Meta’nın döndürdüğü izinleri doğrular. |
| B01.3 | Reklam hesapları sorgulanır. | Kullanıcının erişebildiği reklam hesapları alınır. |
| B01.4 | Reporting Account bilgileri sorgulanır. | Hesap ID’si, adı, durumu, dövizi ve zaman dilimi seçilen hesapla eşleşir. |
| B01.5 | Kampanyalar sorgulanır. | Kampanya kimlikleri ve isimleri alınır. |
| B01.6 | Reklam setleri (Channel) sorgulanır. | Reklam setleri ve bağlı oldukları kampanyalar doğru belirlenir. |
| B01.7 | Reklamlar sorgulanır. | Reklam kimlikleri ve bağlı oldukları reklam setleri alınır. |
| B01.8 | Standart performans sorguları çalıştırılır. | İzin kapsamındaki metrikler okunur. Okunan alanlar kaynak yanıtıyla eşleşir. |
| B01.9 | İşletme ve reklam hesabı ilişkisi sorgulanır. | Seçilen reklam hesabının yetkili işletmeyle ilişkisi doğrulanır. |
| B01.10 | İşletme ve katalog ilişkisi sorgulanır. | Yetkili kataloğun işletmeyle ilişkisi doğrulanır. |
| B01.11 | Katalog ürünleri sorgulanır. | Kaynakta bulunan ürün, retailer ve ürün grubu kimlikleri korunur. |
| B01.12 | Settings yeniden açılır. | İzinler korunur. Gereksiz yetkilendirme başlatılmaz. |

## B02 — Gereksiz izinlerin kaldırılması

Yeni bağlantıda yalnızca üç izin verilir. B02.9 için daha önce iki Page iznini de vermiş geçerli bir hesabı kullan. Yeniden yetkilendirme B10.10’da ayrıca sınanır.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B02.1 | Meta ürün kimliği bağlantısının izin listesi kontrol edilir. | Liste tam olarak `ads_read`, `catalog_management` ve `business_management` izinlerinden oluşur. |
| B02.2 | Meta’ya gönderilen yetkilendirme isteği incelenir. | `pages_read_engagement` istenmez. |
| B02.3 | Meta’ya gönderilen yetkilendirme isteği incelenir. | `pages_show_list` istenmez. |
| B02.4 | Kullanıcı AdsTable izin açıklamasını açar. | Metin Facebook Page erişimi talep edileceğini söylemez. |
| B02.5 | Kullanıcı üç izinle yeni bağlantıyı tamamlar. | Bağlantı başarıyla kaydedilir. |
| B02.6 | Kaydedilen bağlantının izinleri PostgreSQL’den yeniden okunur. | Verilen üç izin eksiksiz kaydedilmiştir. Verilmeyen izin eklenmemiştir. |
| B02.7 | Ürün eşleme işlemi başlatılır. | Ürün eşleme kontrolü iki Page iznini aramaz. |
| B02.8 | Kaynak doğrulama işlemi başlatılır. | Kaynak kuralı kontrolü iki Page iznini aramaz. |
| B02.9 | Eski beş izinli kullanıcı Settings’i açar. | Mevcut bağlantı ve hesap seçimi korunur. |
| B02.10 | Yalnız üç izinle reklam ve katalog verileri okunur. | İki veri grubu da Page izni olmadan okunur. Canlı Meta sonucu ayrı doğrulanır. |
| B02.11 | Meta bağlantısı öncesi ve sonrası diğer izinler karşılaştırılır. | Shopify, Google Ads ve Klaviyo izinleri değişmez. |

## B03 — Mağaza ve bağlantı güvenliği

Aynı mağazada çalış. B03.7 ve B03.8’de onaylı eşzamanlı işlem ve oturum süresi koşullarını ayrıca kaydet.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B03.1 | Üç Meta reklam hesabı bağlanır. | Üçü de Silver Jewelry mağazasının etkin kurulumuna kaydedilir. |
| B03.2 | Meta Türkiye Reporting Account seçilir ve reklam verisi okunur. | Yalnız Meta Türkiye’den reklam verisi okunur. |
| B03.3 | Reporting Account Meta Europe olarak değiştirilir. | Yeni reklam verisi yalnız Meta Europe’dan okunur. |
| B03.4 | Değişiklikten sonra Settings yeniden açılır. | Üç hesap ve son seçim olan Meta Europe korunur. |
| B03.5 | Başka bir yetkili personel Settings’i açar. | Aynı üç hesabı ve aynı Reporting Account’u görür. |
| B03.6 | Meta bağlantısı tamamlanır. | Shopify, Google Ads ve Klaviyo bağlantıları korunur. |
| B03.7 | İki yetkili personel aynı anda Meta bağlantısı başlatır. Eski işlem güncel kayıt sonrasında döner. | Eski işlem güncel bağlantının üzerine yazamaz. |
| B03.8 | Meta yetkilendirmesi sırasında Shopify oturumunun süresi dolar. | Bağlantı yanlış mağaza veya kullanıcı adına tamamlanmaz. |

## B04 — Bağlantının tamamlanması

İlk bağlantıyı Connect Meta’dan ilk veri okumasına kadar izle. Seçilen hesabın kimliğini kayıttan ve giden istekten karşılaştır.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B04.1 | Kullanıcı Connect Meta işlemini başlatır. | Meta yetkilendirmesi açılır. |
| B04.2 | Kullanıcı gerekli üç izni verir. | Dönen izinler doğrulanır. |
| B04.3 | Meta yetkilendirmesi tamamlanır. | Erişim bilgileri şifreli kaydedilir. |
| B04.4 | Reklam hesapları keşfedilir. | Hesap seçim ekranı açılır. |
| B04.5 | Üç reklam hesabı seçilip kaydedilir. | Reporting Account seçimi istenir. |
| B04.6 | Reporting Account seçilip kaydedilir. | Bağlantı ve seçilen hesap ilişkisi kalıcı olarak kaydedilir. |
| B04.7 | Settings yeniden açılır. | Connected ve doğru hesap bilgileri görünür. |
| B04.8 | İlk reklam verisi sorgulanır. | Seçilen Reporting Account’tan veri okunur. |
| B04.9 | Katalog verisi sorgulanır. | Yetkili katalogdan ürün kimlikleri okunur. |

## B05 — Reklam hesaplarının eksiksiz keşfi

Keşif listesini kullanıcının erişebildiği hesapların kimlikleriyle karşılaştır. Listeleme sayısı ile bağlanabilecek hesap sayısını ayrı değerlendir.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B05.1 | Kullanıcının tek reklam hesabı vardır. | Bir hesap listelenir. |
| B05.2 | Kullanıcının 15 reklam hesabı vardır. | 15 hesabın tamamı listelenir. |
| B05.3 | Hesaplar farklı Business Manager’lara aittir. | Erişilebilir hesapların tamamı listelenir. |
| B05.4 | İki hesabın isimleri aynı, kimlikleri farklıdır. | İki ayrı hesap gösterilir. |
| B05.5 | Aynı hesap kimliği birden fazla kez döner. | Hesap listede bir kez görünür. |
| B05.6 | Kullanıcı 15 hesaptan üçünü seçer. | Yalnızca seçilen üç hesap bağlanır. |
| B05.7 | Seçilen hesaplar kaydedilip yeniden okunur. | Her hesabın ID’si, adı, dövizi ve zaman dilimi doğru korunur. |

## B06 — Hesap keşfinde sayfalama ve sınırlar

Sayfa başına 100 hesap kullan. Sıra numaralarını kaynak listesindeki sabit hesap kimliklerine bağla. B06.4–B06.6 için 150 hesaplık listeyi kullan.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B06.1 | 100 reklam hesabı bulunur. | 100 hesap eksiksiz listelenir. |
| B06.2 | 101 reklam hesabı bulunur. | İkinci sayfa okunur ve 101 hesap listelenir. |
| B06.3 | 150 reklam hesabı bulunur. | 150 hesap eksiksiz listelenir. |
| B06.4 | Kullanıcı 15., 85. ve 125. hesapları seçer. | İki sayfadan seçilen üç hesap doğru kimliklerle kaydedilir. |
| B06.5 | Kullanıcı 125. hesabı Reporting Account seçer. | İkinci sayfadaki 125. hesap tek etkin raporlama hesabı olur. |
| B06.6 | Settings yeniden açılır. | 15., 85. ve 125. hesaplar ile 125. hesabın raporlama seçimi korunur. |
| B06.7 | 1.000 benzersiz reklam hesabı bulunur. | 1.000 hesabın tamamı eksiksiz listelenir. |

## B07 — Üç reklam hesabı ve Reporting Account yönetimi

Seçim sınırını kullanıcı arayüzünde, sunucuda ve PostgreSQL’de ayrı doğrula. Dördüncü hesap kontrolünde en az dört erişilebilir hesap kullan. Kayıt sayısının yanında seçilen kimlikleri de kontrol et.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B07.1 | Kullanıcının erişebildiği tek hesap bulunur. | Hesap seçimi kullanıcıya açıkça sunulur. |
| B07.2 | Kullanıcı bir hesabı seçip kaydeder. | Seçilen hesap ikinci seçim gerektirmeden Reporting Account olur. |
| B07.3 | Kullanıcı iki hesabı seçip kaydeder. | Bu iki hesaptan birini Reporting Account seçmesi istenir. |
| B07.4 | Kullanıcı üç hesabı seçip kaydeder. | Bu üç hesaptan birini Reporting Account seçmesi istenir. |
| B07.5 | Üç hesap seçiliyken dördüncü hesap seçilmek istenir. | Dördüncü seçim engellenir. Sunucu ve veritabanı dördüncü bağlı hesabı kabul etmez. |
| B07.6 | Kullanıcı üç seçimden birini kaldırır. | Kaldırdığı hesabın yerine başka bir hesap seçebilir. |
| B07.7 | Reporting Account seçim ekranı açılır. | Yalnızca seçilen hesaplar listelenir. |
| B07.8 | Üç hesaptan Meta Türkiye Reporting Account seçilir. | Yalnız Meta Türkiye etkin raporlama hesabıdır. |
| B07.9 | Reporting Account Meta Europe olarak değiştirilir. | Üç bağlı hesap korunur. Yalnız Meta Europe etkin raporlama hesabıdır. |
| B07.10 | Settings yeniden açılır. | Üç hesap ve son Reporting Account seçimi korunur. |
| B07.11 | Değişiklikten sonra reklam verisi çekilir. | Yalnızca güncel Reporting Account kullanılır. |

## B08 — Connected statüsünün doğru zamanda verilmesi

Her adımda Settings durumunu kalıcı bağlantı ve etkin raporlama kaydıyla karşılaştır. B08.1–B08.8 ilk bağlantı içindir. B08.11’de geçerli seçimi olan mevcut bağlantıyla başla.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B08.1 | Meta bağlı değilken Settings ilk kez açılır. | Connected gösterilmez. |
| B08.2 | Connect Meta başlatılır. | Connected gösterilmez. |
| B08.3 | Meta yetkilendirmesi tamamlanır, hesap henüz seçilmemiştir. | Connected gösterilmez. |
| B08.4 | Reklam hesapları listelenir. | Connected gösterilmez. |
| B08.5 | Tek hesap seçilir ve başarıyla kaydedilir. | Connected gösterilir. |
| B08.6 | İki hesap kaydedilir, Reporting Account henüz seçilmez. | Connected gösterilmez. |
| B08.7 | Üç hesap kaydedilir, Reporting Account henüz seçilmez. | Connected gösterilmez. |
| B08.8 | Reporting Account seçilip başarıyla kaydedilir. | Connected gösterilir. |
| B08.9 | Tamamlanan bağlantıdan sonra Settings yeniden açılır. | Connected gösterilir. |
| B08.10 | Başka bir yetkili personel aynı mağazada Settings’i açar. | Connected gösterilir. |
| B08.11 | Mevcut bağlantı aynı hesaplarla başarıyla yeniden yetkilendirilir. | Connected gösterilir. |

## B09 — Yarım kalan bağlantılar

Her kesintiyi ayrı kur. Çıkıştan önce ve dönüşte kaydedilmiş durumu karşılaştır. Yetkilendirme geçerliyse yeniden Meta’ya yönlendirmeden son başarıyla kaydedilen aşamadan devam et. Yetkilendirme geçersizse yeniden yetkilendirme iste.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B09.1 | Kullanıcı Meta yetkilendirme ekranını kapatır. | Connect Meta işlemini yeniden başlatabilir. |
| B09.2 | Kullanıcı ilk Meta yetkilendirmesini iptal eder. | Not Connected görünür. |
| B09.3 | Yetkilendirme tamamlanır, kullanıcı hesap seçmeden çıkar. | Resume Setup ile hesap seçimine döner. |
| B09.4 | Kullanıcı hesapları işaretler, kaydetmeden çıkar. | Hesap seçimini yeniden yapabilir. Kaydedilmemiş seçim bağlanmış sayılmaz. |
| B09.5 | Kullanıcı üç hesabı kaydeder, Reporting Account seçmeden çıkar. | Resume Setup ile kayıtlı üç hesap arasından Reporting Account seçimine döner. |
| B09.6 | Kullanıcı Reporting Account işaretler, kaydetmeden çıkar. | Reporting Account seçimi tekrar sunulur. |
| B09.7 | Kullanıcı ertesi gün geçerli yetkilendirmeyle geri gelir. | Meta’ya tekrar gönderilmeden son kayıtlı aşamadan devam eder. |
| B09.8 | Kullanıcı yetkilendirme geçerliliğini kaybettikten sonra geri gelir. | Yeniden yetkilendirme istenir. |
| B09.9 | Kullanıcı yarım kalan bağlantıyı tamamlar. | Tek bağlantı ve tek etkin Reporting Account oluşur. |
| B09.10 | Meta bağlantısı yarımken kullanıcı diğer bağlantıları kullanır. | Shopify, Google Ads ve Klaviyo bağlantıları çalışmaya devam eder. |

## B10 — Yeniden bağlantı ve mükerrer kayıtlar

Geçerli hesapları, etkin raporlama kaydını, önceki ham kayıtları ve Dataset kayıtlarını işlem öncesinde kaydet. Yetkilendirme yenilemesi ile bağlantıyı kesip yeniden kurmayı ayrı çalıştır. Erişim bilgilerini karşılaştırırken gizli değeri yazmadan kayıt kimliği veya sürümünü kullan.

**B10.8 · Mevcut günlük refresh politikası.** Bağlantı 1 Aralık 2026’da kesilir, 11 Aralık’ta yeniden kurulur. İlk günlük çekim yalnızca 10 Aralık içindir. 1–9 Aralık için geriye dönük iş, veri isteği veya sonradan doldurma yapılmaz. 1 Aralık öncesindeki kayıtlar korunur. Aynı raporlama takvimini kullanarak talep edilen tarihleri ve yazılan kayıtları birlikte kontrol et. Bu politika değişirse B10.8 kimliği korunarak yeni beklenti ayrıca onaylanır.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B10.1 | Tek bağlı hesapla yeniden yetkilendirme yapılır. | Aynı tek hesap korunur. |
| B10.2 | Üç bağlı hesapla yeniden yetkilendirme yapılır. | Aynı üç hesap korunur. Mükerrer hesap oluşmaz. |
| B10.3 | Yeniden yetkilendirmede mevcut Reporting Account erişilebilir durumdadır. | Mevcut Reporting Account korunur. |
| B10.4 | Yeniden yetkilendirme tamamlanır. | Sonraki erişimde yeni yetkilendirme bilgileri kullanılır. |
| B10.5 | Settings arka arkaya açılır. | Mükerrer bağlantı oluşmaz. |
| B10.6 | Kullanıcı bağlantıyı kaldırıp aynı hesaplarla yeniden kurar. | Tek etkin Meta bağlantısı oluşur. |
| B10.7 | Geçmişi olan hesabı iki onayla silip aynı hesabı yeniden bağla. İlk çekimden önce kontrol et. | Eski bağlantının ham kayıtları ve Dataset satırları silinmiştir. Aynı hesap seçilse de eski kayıtlar geri yüklenmez. |
| B10.8 | 1 Aralık 2026’da iki onayla Disconnect ve silme tamamlanır. 11 Aralık’ta yeniden kurulum tamamlanır. | Güncel Reporting Account kullanılır. Yalnız 10 Aralık işlenir. 1–9 Aralık doldurulmaz. Daha eski AdsTable geçmişi geri yüklenmez. |
| B10.9 | Meta bağlantısı yeniden kurulur. | Shopify, Google Ads ve Klaviyo bağlantıları etkilenmez. |
| B10.10 | Eski beş izinli Meta bağlantısı B02.1’deki üç izinle yenilenir. | Hesaplar ve mevcut Reporting Account korunur. |

## Sürüm kaydı

23 Aralık 2026 · D01 / B1 Meta · V1 · Fırat’ın onayıyla ilk kalıcı kayıt. Önceki B1 sürümü yoktur. B01–B10 için sırasıyla 12, 11, 8, 9, 7, 7, 11, 11, 10 ve 10 senaryo bulunur. Toplam 96 kimliğin her biri için ayrı sonuç gerekir.

## V2 değişikliği

28 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · B10.7, B10.8 · Silmeli Disconnect sonrası eski kayıtları koruma veya eski iş üzerinden tekrar önleme beklentisi kaldırıldı. Yeni kurulum yalnız dünü işler. Yetki yenilemesi ve aynı bağlantının teknik tekrarları değişmedi. [G04–G05 kararı](D01-G04-G05.md).
