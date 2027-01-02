# D01 · B2 Google Ads — Kalıcı regresyon senaryoları V3

28 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · Önceki sürüm [V2](D01-B2-Google-V2.md). [G04–G05 kararı](D01-G04-G05.md) geçerlidir. Eski sonuçlar bu sürüm için kabul kanıtı değildir.

27 Aralık 2026 · B01–B10 · 84 senaryo

Bu belge beklenen davranışı tanımlar. Sonuçlar ayrı kaydedilir. Belgenin onayı test çalıştırma, kod değişikliği, canlı işlem veya yayın yetkisi vermez. [Ortak talimat §15.1](ORTAK-TALIMAT.md#151-kalıcı-regresyon-testleri-ve-sürüm-yönetimi) geçerlidir.

## Ortak düzen

- [A grubundaki](D01-A-V1.md) Silver Jewelry mağazasını, etkin aboneliği, mağaza sahibini ve iki yetkili personeli kullan. Shopify Products ve Orders, Meta ve Klaviyo bağlıdır. Bu düzen yeni bir bağlantı önkoşulu getirmez.
- İlk kurulumda Google Ads bağlı değildir. Tamamlanmış kurulumda aksi belirtilmedikçe Google Türkiye, Google Europe ve Google US bağlıdır. Google Türkiye tek etkin Reporting Account’tur. Hesapları sabit Google müşteri kimliğiyle karşılaştır.
- En fazla üç reklam hesabı bağlanır. Yönetici hesabı (MCC) yalnızca erişim yoludur. Doğrudan erişilen MCC’nin bir alt seviyesi kapsamdadır. İç içe MCC’leri ayrıca tarama beklentisi yoktur.
- Her bağımsız başlangıcı yeniden kur. Ardışık adımlar aynı koşumu paylaşabilir. Tek, iki ve üç hesaplı alternatifleri ayrı başlat. Her kimlik için kendi gözlemini kaydet. B1 ile karışmaması için sonuçlarda grup adını da kullan (örneğin D01 / B2 Google / B09.8).
- [Sabit kaynak kaydı](SURUM.json), fiilen çalıştırılan kod, yerel farklar, uygulanan SQL ve senaryo sürümünü ayrı belirt. Gerçek uygulama işlevleri ve izole PostgreSQL kullan. Google ve Shopify yanıtları yerelde sentetiktir. Gerçek hesap, kullanıcı izin ekranı veya gerçek Shopify görünümü yerel sonuçtan çıkarılamaz.
- Başlangıç, işlem, beklenen ve gözlenen sonuç, fark, durum, teknik kanıt ve tekrar yöntemi her satırda bulunur. İstek, ekran durumu ve kalıcı kaydı ilgili adımda karşılaştır. Erişim bilgilerini ve kişisel verileri kanıtlara koyma. Doğrulanamayan alt koşulu geçti sayma.

## B01 — İzin yeterliliği

Ürün eşlemeli kurulumda Google Türkiye ve bu hesaba bağlı erişilebilir Merchant Center hesabı kullan. Google Ads geliştirici erişimi ve kullanıcının Merchant rolü ayrı koşullardır. Yerel deneme bu dış erişimleri doğrulamaz.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B01.1 | Kullanıcı Google Ads bağlantısını başlatır. | Reklam ve Merchant ürün okumaları için B02.1’deki iki kapsam istenir. |
| B01.2 | Kullanıcı iki izni verir. | Google’ın döndürdüğü kapsamlar doğrulanır. İstenen liste tek başına onay sayılmaz. |
| B01.3 | Google Türkiye seçilir ve reklam verisi okunur. | Erişilebilir hesap, kampanya, tıklama, harcama ve dönüşüm verileri kaynak kayıtlarıyla eşleşir. |
| B01.4 | Google Türkiye’ye bağlı Merchant Center ürünleri okunur. | Ürün kimlikleri doğru Merchant hesabından alınır. Ads okumasının başarısı tek başına Merchant erişimi sayılmaz. |

## B02 — İstenen izinlerin gerekliliği

Ürün eşlemeli bağlantının gerçek isteklerini incele. Kullanıcıya gösterilen canlı izin ekranının kabulünü ayrı kaydet.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B02.1 | Google’a giden yetkilendirme isteği incelenir. | Kapsam kümesi tam olarak `https://www.googleapis.com/auth/adwords` ve `https://www.googleapis.com/auth/content` değerlerinden oluşur. |
| B02.2 | Reklam hesabı ve performans okumasının hangi servise gittiği izlenir. | `adwords` kapsamının karşılığı olan Google Ads sorguları çalışır. |
| B02.3 | Ürün doğrulamasının hangi servise gittiği izlenir. | `content` kapsamının karşılığı olan Merchant API ürün okuması çalışır. |

## B03 — Mağaza ve bağlantı güvenliği

Tek mağaza kullan. B03.7 ve B03.8’de işlemlerin gerçekleşme sırasını ayrıca kaydet.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B03.1 | Üç Google reklam hesabı bağlanır. | Üçü de Silver Jewelry’nin etkin kurulumuna Google Ads hesabı olarak yazılır. |
| B03.2 | Google Türkiye seçilir ve reklam verisi okunur. | Yalnız Google Türkiye’den reklam verisi alınır. |
| B03.3 | Reporting Account Google Europe olarak değiştirilir. | Sonraki reklam verisi yalnız Google Europe’dan alınır. |
| B03.4 | Settings yeniden açılır. | Üç hesap ve Google Europe seçimi korunur. |
| B03.5 | Başka bir yetkili personel Settings’i açar. | Aynı üç hesabı ve aynı Reporting Account’u görür. |
| B03.6 | Google bağlantısı tamamlanır. | Shopify, Meta ve Klaviyo bağlantıları değişmez. |
| B03.7 | İki personel bağlantı başlatır. Eski işlem güncel kayıt sonrasında döner. | Eski işlem güncel bağlantının üzerine yazamaz. |
| B03.8 | Google yetkilendirmesi sırasında Shopify oturumu sona erer. | Bağlantı yanlış mağaza veya kullanıcı adına tamamlanmaz. |

## B04 — Bağlantının tamamlanması

İlk kurulumdan başla. B04.5 tek hesaplı yoldur. B04.6–7 üç hesaplı yoldur. B04.8–9’da iki yolun sonuçlarını ayrı gözle.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B04.1 | Connect Google Ads başlatılır. | Google yetkilendirmesi açılır. |
| B04.2 | Kullanıcı gerekli iki izni verir. | Dönen izinler doğrulanır. |
| B04.3 | Yetkilendirme tamamlanır. | Erişim bilgileri şifreli kaydedilir. |
| B04.4 | Reklam hesapları keşfedilir. | Hesap seçim ekranı açılır. |
| B04.5 | Kullanıcı tek reklam hesabı seçip kaydeder. | Bu hesap ikinci seçim gerektirmeden Reporting Account olur. |
| B04.6 | Kullanıcı üç reklam hesabı seçip kaydeder. | Reporting Account seçimi istenir. |
| B04.7 | Reporting Account seçilip kaydedilir. | Seçilen hesap ve bağlantı ilişkisi veritabanından doğrulanır. |
| B04.8 | Settings yeniden açılır. | Connected ve doğru hesap bilgileri görünür. |
| B04.9 | İlk reklam verisi sorgulanır. | Seçilen Reporting Account’tan veri okunur. |
| B04.10 | Bağlı Merchant Center’dan ürünler sorgulanır. | Ürün kimlikleri doğru Merchant hesabından okunur. Connected etiketi tek başına yeterli değildir. |
| B04.11 | Doğrudan erişilen MCC altındaki reklam hesabı üzerinden veri okunur. | Sorgu seçilen reklam hesabını hedefler. Yönetici kimliği yalnız erişim yolunda kullanılır. |

## B05 — Reklam hesaplarının keşfi

Hesap listesini kaynak kimlikleriyle karşılaştır. B05.8’de ara MCC’ye ayrıca doğrudan erişim yoktur.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B05.1 | Tek reklam hesabı vardır. | Bir hesap listelenir. |
| B05.2 | 15 reklam hesabı vardır. | 15 hesabın tamamı listelenir. |
| B05.3 | Reklam hesapları farklı doğrudan erişilebilir MCC’lerin hemen altındadır. | Bu reklam hesaplarının tamamı listelenir. |
| B05.4 | İki hesabın adı aynı, kimlikleri farklıdır. | İki ayrı hesap gösterilir. |
| B05.5 | Aynı reklam hesabına birden fazla erişim yolu vardır. | Hesap kimliği listede bir kez görünür. |
| B05.6 | Kullanıcı 15 hesaptan üçünü seçer. | Yalnız seçilen üç hesap bağlanır. |
| B05.7 | Kaydedilen hesaplar yeniden okunur. | Her hesabın kimliği, adı, dövizi ve zaman dilimi korunur. |
| B05.8 | Üst MCC altında bir reklam hesabı ve bir ara MCC vardır. Başka bir reklam hesabı yalnız ara MCC altındadır. | Üst MCC’nin doğrudan altındaki reklam hesabı görünür. Ara MCC ayrıca taranmaz. Yalnız onun üzerinden ulaşılabilen hesap listelenmez. |
| B05.9 | Yönetici ve reklam hesapları birlikte döner. | MCC, bağlanabilir reklam hesabı veya Reporting Account olarak sunulmaz. |

## B06 — Hesap listesinin büyüklüğü ve seçim

Sıra numaralarını sabit kaynak kimliklerine bağla. B06.4–6 için 150 hesaplık liste kullan. Google’a Meta’nın 100 satırlık sayfa düzenini uygulama. B06.7’de 1.000 hesabın tamamı doğrudan erişilebilir reklam hesabıdır. Ek MCC yoktur.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B06.1 | 100 reklam hesabı bulunur. | 100 hesap eksiksiz listelenir. |
| B06.2 | 101 reklam hesabı bulunur. | 101 hesap eksiksiz listelenir. |
| B06.3 | 150 reklam hesabı bulunur. | 150 hesap eksiksiz listelenir. |
| B06.4 | 15., 85. ve 125. hesaplar seçilir. | Yalnız bu üç hesap doğru kimliklerle kaydedilir. |
| B06.5 | 125. hesap Reporting Account seçilir. | Yalnız bu hesap etkin raporlama hesabı olur. |
| B06.6 | Settings yeniden açılır. | Üç hesap ve 125. hesabın raporlama seçimi korunur. |
| B06.7 | 1.000 doğrudan erişilebilir reklam hesabı bulunur. | 1.000 hesabın tamamı eksiksiz listelenir. |

## B07 — Üç reklam hesabı ve Reporting Account yönetimi

Seçim sınırını kullanıcı arayüzünde, sunucuda ve PostgreSQL’de ayrı doğrula. B07.5’te gerçek ekrandaki dördüncü işaretleme görsel kabulde doğrulanır. Sunucunun kaydı reddetmesi bu kontrolü karşılamaz. Dördüncü hesap kontrolünde en az dört erişilebilir hesap kullan. Kayıt sayısının yanında seçilen kimlikleri de kontrol et.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B07.1 | Kullanıcının erişebildiği tek hesap bulunur. | Hesap seçimi kullanıcıya açıkça sunulur. |
| B07.2 | Kullanıcı bir hesabı seçip kaydeder. | Seçilen hesap ikinci seçim gerektirmeden Reporting Account olur. |
| B07.3 | Kullanıcı iki hesabı seçip kaydeder. | Bu iki hesaptan birini Reporting Account seçmesi istenir. |
| B07.4 | Kullanıcı üç hesabı seçip kaydeder. | Bu üç hesaptan birini Reporting Account seçmesi istenir. |
| B07.5 | Üç hesap seçiliyken dördüncü hesap seçilmek istenir. | Dördüncü seçim engellenir. Sunucu ve veritabanı dördüncü bağlı hesabı kabul etmez. |
| B07.6 | Kullanıcı üç seçimden birini kaldırır. | Kaldırdığı hesabın yerine başka bir hesap seçebilir. |
| B07.7 | Reporting Account seçim ekranı açılır. | Yalnızca seçilen hesaplar listelenir. |
| B07.8 | Üç hesaptan Google Türkiye Reporting Account seçilir. | Yalnız Google Türkiye etkin raporlama hesabıdır. |
| B07.9 | Reporting Account Google Europe olarak değiştirilir. | Üç bağlı hesap korunur. Yalnız Google Europe etkin raporlama hesabıdır. |
| B07.10 | Settings yeniden açılır. | Üç hesap ve son Reporting Account seçimi korunur. |
| B07.11 | Değişiklikten sonra reklam verisi çekilir. | Yalnızca güncel Reporting Account kullanılır. |

## B08 — Connected statüsünün doğru zamanda verilmesi

[C07.1–10](D01-C-V2.md) uyarınca ilk bağlantıda Reporting Account ile Merchant bağı, ürün okuma erişimi ve seçimin kalıcı kaydı doğrulanır. B04.10 ürün okumasını ayrıca sınar. Her adımda Settings durumunu kalıcı bağlantı ve etkin raporlama kaydıyla karşılaştır. B08.1–B08.8 ilk bağlantı içindir. B08.11’de geçerli seçimi olan mevcut bağlantıyla başla.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B08.1 | Google Ads bağlı değilken Settings ilk kez açılır. | Connected gösterilmez. |
| B08.2 | Connect Google Ads başlatılır. | Connected gösterilmez. |
| B08.3 | Google Ads yetkilendirmesi tamamlanır, hesap henüz seçilmemiştir. | Connected gösterilmez. |
| B08.4 | Reklam hesapları listelenir. | Connected gösterilmez. |
| B08.5 | Tek reklam hesabını seçip kaydet. Bu hesaba bağlı tek Merchant vardır. | Reklam hesabının kaydı tek başına Connected göstermez. Merchant bağı ve ürün okuma erişimi doğrulanıp seçim otomatik kaydedildiğinde Connected görünür. |
| B08.6 | İki hesap kaydedilir, Reporting Account henüz seçilmez. | Connected gösterilmez. |
| B08.7 | Üç hesap kaydedilir, Reporting Account henüz seçilmez. | Connected gösterilmez. |
| B08.8 | Birden fazla reklam hesabından Reporting Account seçip kaydet. Bu hesaba bağlı birden fazla Merchant arasından birini seç. | Reporting Account kaydedildiğinde Connected görünmez. Seçim yarıda kalırsa Resume setup sunulur. Seçilen Merchant bağı ve ürün okuma erişimi doğrulanıp seçim kaydedildiğinde Connected görünür. |
| B08.9 | Tamamlanan bağlantıdan sonra Settings yeniden açılır. | Connected gösterilir. |
| B08.10 | Başka bir yetkili personel aynı mağazada Settings’i açar. | Connected gösterilir. |
| B08.11 | Mevcut bağlantı aynı hesaplarla başarıyla yeniden yetkilendirilir. | Connected gösterilir. |

## B09 — Yarım kalan bağlantılar

**B09.8 · Öncelikli kontrol.** Mevcut kod incelemesinde yarım kalan kurulumda erişim yenilemesi gerektiğinde izin ekranına dönüşün kesilebildiği görüldü. Bu bir test sonucu değildir. Hesap seçilmeden çıkış ile üç hesap kaydedilip Reporting Account seçilmeden çıkışı ayrı kur. Her iki durumda Resume Setup’tan başlayarak izin açıklamasının hangi adımda sunulduğunu ve kalıcı kayıtları ayrı kaydet. Yalnız hatanın üretilmesi başarı sayılmaz. İki yol da doğrulanmadan B09.8’i geçti sayma.

Her kesintiyi ayrı kur. Çıkıştan önce ve dönüşte kaydedilmiş durumu karşılaştır. Yetkilendirme geçerliyse yeniden Google’a yönlendirmeden son başarıyla kaydedilen aşamadan devam et. Yetkilendirme geçersizse yeniden yetkilendirme iste.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B09.1 | Kullanıcı Google Ads yetkilendirme ekranını kapatır. | Connect Google Ads işlemini yeniden başlatabilir. |
| B09.2 | Kullanıcı ilk Google Ads yetkilendirmesini iptal eder. | Not Connected görünür. |
| B09.3 | Yetkilendirme tamamlanır, kullanıcı hesap seçmeden çıkar. | Resume Setup ile hesap seçimine döner. |
| B09.4 | Kullanıcı hesapları işaretler, kaydetmeden çıkar. | Hesap seçimini yeniden yapabilir. Kaydedilmemiş seçim bağlanmış sayılmaz. |
| B09.5 | Kullanıcı üç hesabı kaydeder, Reporting Account seçmeden çıkar. | Resume Setup ile kayıtlı üç hesap arasından Reporting Account seçimine döner. |
| B09.6 | Kullanıcı Reporting Account işaretler, kaydetmeden çıkar. | Reporting Account seçimi tekrar sunulur. |
| B09.7 | Kullanıcı ertesi gün geçerli yetkilendirmeyle geri gelir. | Google’a tekrar gönderilmeden son kayıtlı aşamadan devam eder. |
| B09.8 | Kullanıcı yetkilendirme geçerliliğini kaybettikten sonra geri gelir. | Yeniden yetkilendirme istenir. |
| B09.9 | Kullanıcı yarım kalan bağlantıyı tamamlar. | Tek bağlantı ve tek etkin Reporting Account oluşur. |
| B09.10 | Google Ads bağlantısı yarımken kullanıcı diğer bağlantıları kullanır. | Shopify, Meta ve Klaviyo bağlantıları çalışmaya devam eder. |

## B10 — Yeniden bağlantı ve mükerrer kayıtlar

Geçerli hesapları, etkin raporlama kaydını, önceki ham kayıtları ve Dataset kayıtlarını işlem öncesinde kaydet. Yetkilendirme yenilemesi ile bağlantıyı kesip yeniden kurmayı ayrı çalıştır. Erişim bilgilerini karşılaştırırken gizli değeri yazmadan kayıt kimliği veya sürümünü kullan.

**B10.8 · Günlük refresh aşamasında doğrulanacak.** Bağlantı 1 Aralık 2026’da kesilir, 11 Aralık’ta yeniden kurulur. İlk günlük çekim yalnızca 10 Aralık içindir. 1–9 Aralık için geriye dönük iş, veri isteği veya sonradan doldurma yapılmaz. 1 Aralık öncesindeki kayıtlar korunur. Aynı raporlama takvimini kullanarak talep edilen tarihleri ve yazılan kayıtları birlikte kontrol et. Bu politika değişirse B10.8 kimliği korunarak yeni beklenti ayrıca onaylanır.

| Test ID | Senaryo | Beklenen sonuç |
|---|---|---|
| B10.1 | Tek bağlı hesapla yeniden yetkilendirme yapılır. | Aynı tek hesap korunur. |
| B10.2 | Üç bağlı hesapla yeniden yetkilendirme yapılır. | Aynı üç hesap korunur. Mükerrer hesap oluşmaz. |
| B10.3 | Yeniden yetkilendirmede mevcut Reporting Account erişilebilir durumdadır. | Mevcut Reporting Account korunur. |
| B10.4 | Yeniden yetkilendirme tamamlanır. | Sonraki erişimde yeni yetkilendirme bilgileri kullanılır. |
| B10.5 | Settings arka arkaya açılır. | Mükerrer bağlantı oluşmaz. |
| B10.6 | Kullanıcı bağlantıyı kaldırıp aynı hesaplarla yeniden kurar. | Tek etkin Google Ads bağlantısı oluşur. |
| B10.7 | Geçmişi olan hesabı iki onayla silip aynı hesabı yeniden bağla. İlk çekimden önce kontrol et. | Eski bağlantının ham kayıtları ve Dataset satırları silinmiştir. Aynı hesap seçilse de eski kayıtlar geri yüklenmez. |
| B10.8 | 1 Aralık 2026’da iki onayla Disconnect ve silme tamamlanır. 11 Aralık’ta yeniden kurulum tamamlanır. | Güncel Reporting Account ve geçerli Merchant seçimi kullanılır. Yalnız 10 Aralık işlenir. 1–9 Aralık doldurulmaz. Daha eski AdsTable geçmişi geri yüklenmez. |
| B10.9 | Google Ads bağlantısı yeniden kurulur. | Shopify, Meta ve Klaviyo bağlantıları etkilenmez. |
| B10.10 | MCC üzerinden bağlı reklam hesapları aynı yetkilerle yeniden yetkilendirilir. | Reklam hesabı kimlikleri, Reporting Account ve doğru yönetici erişim yolu korunur. Sonraki sorguda hedef hesap ile `login-customer-id` ayrı doğrulanır. |

## Sürüm kaydı

23 Aralık 2026 · D01 / B2 Google Ads · V1 · Fırat’ın onayıyla ilk kalıcı kayıt. Önceki B2 sürümü yoktur. Google’a özgü izinler, MCC erişimi ve yeniden bağlantı davranışını tekrar doğrulamak için B01–B10 kapsamı kaydedildi. Gruplar sırasıyla 4, 3, 8, 11, 9, 7, 11, 11, 10 ve 10 senaryodan oluşur. Toplam 84 kimliğin her biri için ayrı sonuç gerekir.

27 Aralık 2026 · D01 / B2 Google Ads · V2 · #529 · Fırat’ın onayıyla [V1](D01-B2-Google-V1.md) beklentileri C07 ile uyumlandırıldı. B08.5 tek reklam hesabının, B08.8 Reporting Account seçiminin kaydını yeterli sayıyordu. Artık ikisinde de doğrulanmış Merchant seçiminin kaydı gerekir. B08.5 otomatik, B08.8 kullanıcı seçimini sınar. 84 kimlik korunur. V1 sonuçları V2 için geçerli sayılmaz.

## V3 değişikliği

28 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · B10.7, B10.8 · Silmeli Disconnect sonrası eski kayıtları koruma veya eski iş üzerinden tekrar önleme beklentisi kaldırıldı. Yeni kurulum yalnız dünü işler. Yetki yenilemesi ve aynı bağlantının teknik tekrarları değişmedi. [G04–G05 kararı](D01-G04-G05.md).
