# Ham kaynaktan Dataset’e bağımsız teknik inceleme

**Aşama 1 · 8c20cbab7b20f9c4295b2bce9202b38de6983b15 ve yerel çalışma kopyası**

Bu çalışma yalnız statik incelemedir. Örnekler kodun koşullarını açıklar, çalıştırılmış veri değildir. Üretim kaybı, gerçek API desteği veya rapor ekranındaki toplamlar hakkında canlı sonuç yoktur. Fiziksel veritabanı tasarımı, son rapor formülleri ve Shopify gönderimi bu çalışmanın dışında. Harici platform davranışı hakkında bağımsız bir iddia kurmadım. API kısıtı diye görünen yerlerde yalnız uygulamanın sorgu ve kabul sınırını kaydettim. Kaynak yolları aksi yazılmadıkça app/lib altındadır, kısaltılmış yollara .server.js eklenir. Oklar veri bağı veya karşılaştırma sırasıdır.

**Öncelik.** Önce K01 ve G02 ile eksik bilginin tam görünmesini önlerdim. G03 ve M02 ile hangi gözlemin niçin taşınmadığını görünür kılardım. K02 ve K03 için ilk gün, düzeltme ve paketli günü aynı kapsam denetimine bağlardım. K04 ve G04 gerçek olay hassasiyeti ve satır düzeyi doğrulamasını beklemeli. G01 bir kapsam sorusudur. Kimlik ile satış anlamı doğrulanmadan M01 açılmamalı. K05–K07 ile S01 için geriye uyumlu kanıt alanları ve ortak kontroller yeterli olabilir. G05 ölçülmeden toplu bir yeniden yazım önermem. C01’i korurdum.

## İzlenen yollar ve sınırlar

**Ortak.** PD, günlük reklam veya mesaj ölçümlerini, CPD ise ürün performansı ve satışları ayrı tutar. Kaynak zarfı izinli seçkidir. Kimlik ve alan adı üzerinden tahmin edilmez. database/dataset-source-reader:21–88 mağaza/hesap, bağlantı sürümü, iş, tarih, sayfa sırası, şifreli içerik ve makbuzu kontrol eder. 300 sayfa, 20.000 kayıt ve 16 MiB üst sınırlar. Okuyucunun tanıdığı paketler dışında projeksiyon yok. providers/stored-dataset-projection:554–559 bağlantıdan önce başlayan günü engeller. database/dataset-storage:69–101 günlük anahtara tarih, saat dilimi, para birimi ve raporlama kapsamını alır. Ordered Product olayı aynı sahip ve hesapta event_id ile tanınır. Günlük kırılım veya dil sürümü değiştiğinde yeni anahtar oluşabilir. Geçmiş düzeltmede eski satırın kaldırıldığını yalnız JS’den ispatlayamam. Aynı işlem yeniden gönderilmemeli.

database/dataset-source-values:4–46 parasal belirteçleri metin ve BigInt ile işler, micros için ölçeğe altı ekler. 1.250000 ile 1.25 aynı sayıdır. Negatif sıfır dışındaki negatifler ve aşırı uzun değerler reddedilir. database/dataset-fx-resolver:71–94 kuru ve sürümünü bağlar, kaynak para değerini değiştirmez. database/dataset-reconciliation:49–55 olay zamanını altı kesir hanesine koruyarak standartlaştırır. Klaviyo tıklama geçmişinde Date.parse milisaniye hassasiyetindedir. Bunların aynı hassasiyette olduğu varsayılmamalı.

**Google.** refresh/google-raw-datasets:92–126 her aile için sayfa imlecini, tekrarı, tarih ve beyan edilmiş toplamı denetler. Merchant bağlantısı ayrı gözlemdir. refresh/google-raw-server:140–155 hesap ve ürün paketlerini devreder, Merchant kanıtını kimlik için ayrıca kullanır. Bağlantı yokluğu sıfır ürün değildir. providers/stored-dataset-projection:41–92 eski ve genişletilmiş sorguları sürümle karşılaştırır. Shopping Ad Group, PMax Asset Group, Search reklam ve üst Ad Group kimliğini korur. Search satış için Ad Group ve Merchant kanıtı aranır. Search sorgusu satılan teklifi içerir, reklam ürünü alanı seçilmez. Buradan lead veya çapraz satış varsayılmamalı. Search kapsam içindedir. Katalog kanıtı çakışırsa katalog etiketi geri çekilir. 340–352 açık iki toplam sıfır ve tam sayfalarda yalnız purchase_value sıfırlanır, purchase adedi eksik kalabilir. Bu dar karar tüm dönüşüm türlerine yayılmamalı.

Shopping ve PMax satışta satılan ve reklamı yapılan teklif, normal ve all ölçüleri farklıdır. CPD satış normal adet ve geliri kullanır, diğerleri native_sales_metrics içinde kalır. Reklam ürününün harcaması satılan ürüne taşınmamalı. PMax bugünkü ağaç geçmiş günü kanıtlamaz. 144–248 ve 449–503 tarihli satış ve ölçü bağlantılarını ayırır. Bir metrikte adayın tutması bütün kanal eşlemesi anlamına gelmez. SKU veya başlık eşlemesi yok. Merchant, feed ve dil olmadan Google günlük eşlemesi atlanır. Genel cart_data_product_sales_daily ve dönüşüm yardımcı satırlarıyla özel aileler ikinci kez toplanmamalı.

**Klaviyo.** refresh/klaviyo-raw-collection:56–78,108–207 metric keşfi, Campaign ve Flow değerlerini imleç döngüsü denetimiyle alır. Hesap ve metric kanıtları birden çok zarfa kopyalanır. Hesap tekrar okuması bağlam değişimini denetler. Kaynak tekrarını azaltmadan önce bağımsız geri okuma ve saklama bağı korunmalı. Placed Order mesaj dönüşümü, Ordered Product ürün olayıdır. Aynı sipariş için bir ürün ve mesaj içinde tek sayım yapılır, farklı ürünlerdeki satın almalar benzersiz sipariş toplamı değildir. Added to Cart ve Checkout Started plan ve metric durumuna bağlıdır. Ürün niyetinde product_views açıkça atlanır. Ham niyet olayları yerine ürün/mesaj/sayı ve varsa sendDays saklanır. Böylece sonradan olay kimliğine göre yeniden atıf yalnız bu özetten yapılamaz.

Campaign ve Flow için email, sms, whatsapp tanınır. Ayrı mms etiketi providers/klaviyo-reporting:26–32,390 ve providers/stored-klaviyo-dataset:60–70 listelerinde yok. SMS altında MMS ayrımını kanıtlayan alan da bu yolda yok. Sağlayıcının MMS’i nasıl döndürdüğü ve bağımsız maliyeti doğrulanmadı. Açılış ve tekil tıklama istatistikleri ham seçkide var, PD temel ölçülerine yazılmıyor. Açılış üzerinden mesaj doğrulaması bunların toplamından farklıdır. Tıklama olayları gönderim günüyle ayrıca toplanır, daha eski click_event_date e-posta sayfası yeni kanıt yerine geçmez. refresh/klaviyo-raw-datasets:20–52 geçmiş gönderimler için bir sorguda tek şifreli sayfa alır ve aynı çalışmada önbellek tutar. Eksik ID geniş geçmiş taraması yaratabilir. providers/stored-klaviyo-dataset:199–202 her satışta tüm mesajları birkaç kez süzer. Mesaj/kök/varyasyon dizini ile aynı çelişki kontrolleri korunarak bu tekrar azaltılabilir. E-posta tahmini doğrudan CPD maliyeti değildir. reporting/meta-klaviyo-conversions:125–158,218–229 ürün tıklama paylarını ve ortamı ayrı ele alır.

**Meta ve Shopify.** refresh/meta-raw-datasets:55–96 sabit sorguya imleci yeniden bağlar, yerel next URL’sini çalıştırmaz. Ürün dökümü katalog envanteri sayılmaz. Pozitif gösterim ve doğrulanmış yapılandırma çelişirse etiket çıkmaz. Dört converted alanının saklanması bağımsız satılan ürün veya adet kanıtı değildir. API’nin ek kimlik sunup sunamayacağı açık. Shopify doğrulaması Product ve ProductVariant GID, legacyResourceId, mağaza ve ana ürün bağını denetler. Klaviyo ürün satış adayı ve tıklama hedefi farklı doğrulanır. database/klaviyo-click-product-binding:26–63 tam taranmamış katalogda kesin eşleme kurmaz. Meta gözden geçirilmiş kimlik türü ister. Google sold, advertised ve performance mapping alanları ayrıdır.

## Kabul tasarımlarının ortak şartı

Her kayıt altındaki örnek yalnız odak noktasıdır. Gelecek doğrulamada sağlayıcı başına tüm kampanya ve alt kırılımlar, her üç raporda Product ve Channel, tüm hücreler, satır/ara/dip toplamı, beklenen yokluk ve gerçek sıfır karşılaştırılmalı. Ham cevap, saklama, Dataset geri okuma, Shopify yükü, sonucu ve ekranı ayrı kanıt gerektirir. Çelişkili girdiler için ayrıca açık talep gerekir. Bu çalışmada bu adımların hiçbiri çalıştırılmadı.

## Bulgu kayıtları

### 12-K01 · Atıf eksikliği kalıcı kapsam bilgisinden düşüyor

**Düzelt** · Doğrulanmış aktarım açığı

**Sağlayıcı ve kampanya**  Klaviyo Campaign ve Flow, açılış/etkileşim

**Kod yeri**  app/lib/refresh/klaviyo-raw-collection.server.js:82–106,168–178,205–207 collectKlaviyoRawDatasets → app/lib/refresh/klaviyo-raw-datasets.server.js:107–120 createKlaviyoRawDatasetReader → app/lib/refresh/klaviyo-raw-server.server.js:121–138 execute

```js
return {intentAttributionPartial:openReader?.partial===true||campaignVerificationMissing};
```

**Davranış ve teknik neden**  Kampanya doğrulanamadığında eksiklik dönüş nesnesinde kalıyor. Devir, stored ve bağlantı saatine bakıyor. Zarfı doğrulamak atfı tamamlamıyor.

**Örnek**  Bayram e-postası açıldıktan sonra ürün sepete eklenmiş. Mesaj sahipliği doğrulanamazsa gönderim gününe neden bağlanamadığı Dataset’te yok. Ham niyet olayları da yalnız toplulaştırılarak tutuluyor. Sonradan aynı gerekçe kesin çıkarılamaz.

**Dataset ve rapor etkisi**  PD metric_extensions.rows.sendDays, CPD klaviyo_open_sale ve klaviyo_intent_send_date. Funnel ve Contribution Product/Channel ile Conversion atıf kanıtı.

**Kod önerisi**  Her ilgili zarf kapanmadan kapsamı kaydet. account_performance sonrasında öğrenilen satış eksikliğini product_performance içine koy. `coverage.intent = {state, reason, unresolvedCount}`. Yalnız etkilenen hesaplamayı beklet.

**Yan etki**  Kapsam sürümü ve okuyucular birlikte değişir. Eski günler belirsiz kalır.

**Kabul tasarımı**  Açılış okuma bütçesi tükenmiş bir günde satış ve niyet kanıtını ayrı geri oku. Açıklanamayan kısmı sıfır veya tam sayma.

**Önceki denetim eşleşmesi**


### 12-K02 · İlk devirde 200 satır sınırı düzeltmeden farklı

**Yeniden tasarla** · Doğrulanmış kapasite sınırı

**Sağlayıcı ve kampanya**  Klaviyo Campaign ve Flow, tüm ortamlar

**Kod yeri**  app/lib/refresh/klaviyo-raw-datasets.server.js:108–118 createKlaviyoRawDatasetReader → app/lib/refresh/klaviyo-raw-server.server.js:130–135 execute → app/lib/database/dataset-reconciliation.server.js:132–147,181–195 reconcileStoredDatasetSources

```js
if (!metaPackaged && !dailyPackages && !googleDaily && !klaviyoRevision && projection.rows.length > 200) fail("ROW_LIMIT");
```

**Davranış ve teknik neden**  Uygulama her veri kümesine tek ordinal 0 geçiriyor. Çoklu paket yazıcısı araçlarda var. İlk tek-zarflı gün 201 satırda hata verirken expectedRevision > 0 paketlemeyi seçiyor. Bu açık duruş, sessiz kayıp yok.

**Örnek**  Tek ham zarfa sığan 190 sipariş ürünü ve 11 mesaj satırında ilk Dataset kurulamaz. Aynı toplam mevcut bir günün düzeltmesinde paketlenebilir.

**Dataset ve rapor etkisi**  Üç rapor, PD ve CPD tüm gün. Satırlar hamdan geri kazanılabilir, yazım otomatik tekrarlanamaz.

**Kod önerisi**  Ham ve hedef paketleme kararlarını ayır. `needsStaging = scheduled && (revision > 0 || multipart || exceedsWriteLimits(rows))`. İlk gün için tek ham zarfa dayanan çoklu hedefi sunucu da doğrulasın.

**Yan etki**  Geçici paket alanı ve transaction süresi artar. İlk yazıma özgü kontrol korunmalı.

**Kabul tasarımı**  199/200/201 satır ve bayt sınırında ilk gün ve düzeltme için aynı tekil anahtarları, paket toplamını ve tek makbuzu doğrula.

**Önceki denetim eşleşmesi**


### 12-K03 · Çok parçalı satışın mantıksal tamlığı kimlik adımına ulaşmıyor

**Yeniden tasarla** · Doğrulanmış koşullu ayrım, uygulama girişinde etkinliği sınırlı

**Sağlayıcı ve kampanya**  Klaviyo Campaign ve Flow, Ordered Product

**Kod yeri**  app/lib/database/klaviyo-dataset-source-store.server.js:58–65 storeKlaviyoRawProductPackages → app/lib/database/dataset-source-reader.server.js:110–130 readStoredDatasetSources → app/lib/providers/stored-klaviyo-dataset.server.js:34–53,203–224 projectStoredKlaviyoDataset → app/lib/database/klaviyo-click-product-binding.server.js:80–86 bindKlaviyoSaleShopifyProducts

```js
if (sales.packageReceipts) r.source_batch_id = page.ref.batch_id;
```

**Davranış ve teknik neden**  Parçalar partial oluşturuluyor. Okuyucu tüm olayları ve sayıları denetliyor. baseStoredFact fiziksel durumu kopyalıyor. Yalnız batch değiştiğinden tamlık arayan sipariş sayımı, açılış ve Shopify doğrulaması atlanıyor.

**Örnek**  İki parçadaki iki ayrı sipariş satırı birlikte tam olsa bile klaviyo_purchase_event_count eklenmez. Fiziksel parçalar geri okunabilir. SQL sonradan durumu değiştirirse bile önceden atlanan Shopify sorgusu çalışmış olmaz.

**Dataset ve rapor etkisi**  Conversion, Funnel ve Contribution Product. CPD shopify_sale_product, klaviyo_open_sale, klaviyo_purchase_event_count.

**Kod önerisi**  `dayEligible = verifiedGroup && pdComplete && scheduledAtomicHandoff`. Ayrı mantıksal kapsam kullan, fiziksel makbuzları değiştirme. Tamlığı yalnız sunucunun tüm parçaları kabul ettiği işlemde kesinleştir.

**Yan etki**  Eksik grubu yanlışlıkla tam sayma riski var. Tek paket uygulama yolu ile araç yolu ayırt edilmeli.

**Kabul tasarımı**  Aynı siparişler için tek ve iki parçanın ürün kanıtı ve sipariş sayımı eşit olmalı. Son parça eksikse işleme girilmemeli.

**Önceki denetim eşleşmesi**


### 12-K04 · Gün sonu saniyesinin kesirleri olay penceresinde dışarıda

**Düzelt** · Doğrulanmış aralık farkı, sağlayıcı zaman hassasiyetine bağlı risk

**Sağlayıcı ve kampanya**  Klaviyo Campaign ve Flow, sipariş ve niyet

**Kod yeri**  app/lib/providers/klaviyo-reporting.server.js:138–147,340–349 klaviyoBusinessDayTimeframe ve buildKlaviyoOrderedProductEventsRequest → app/lib/refresh/klaviyo-raw-collection.server.js:164–168,181–184 collectKlaviyoRawDatasets → app/lib/providers/stored-klaviyo-dataset.server.js:190–194 projectStoredKlaviyoDataset

```js
`less-or-equal(datetime,${timeframe.end})`
```

**Davranış ve teknik neden**  Üst sınır 23:59:59. Tıklama okuyucusu ise sonraki gece yarısını hariç tutuyor (providers/klaviyo-click-events:69–75). Kesirli olaylar sorgu dışı veya tarih kontrolünde ret. Sağlayıcının bu kesirde olay ürettiği doğrulanmadı.

**Örnek**  23:59:59.500 siparişi iki güne de girmez. Sonraki günün başlangıcı da bu olayı kurtaramaz.

**Dataset ve rapor etkisi**  CPD occurred_at, sales_quantity/value, PD ürün niyeti. Üç rapor Product ve Channel.

**Kod önerisi**  `start <= instant && instant < nextLocalMidnight` koşulunu olay isteklerinde ve tüm doğrulayıcılarda paylaş. Rapor değer çağrısının ayrı tarih anlamını koru.

**Yan etki**  Saat geçişleri ve eski sorgu sürümleri dikkate alınmalı.

**Kabul tasarımı**  23 ve 25 saatlik günlerde son mikrosaniye ile ertesi gün ilk olayı birer kez say.

**Önceki denetim eşleşmesi**


### 12-K05 · Mesaj varyasyonu ve ortam satış satırında korunmuyor

**Yeniden tasarla** · Doğrulanmış ayrıntı farkı, mevcut mesaj düzeyinde hata kanıtı yok

**Sağlayıcı ve kampanya**  Klaviyo Flow varyasyonları ve Campaign mesajları

**Kod yeri**  app/lib/providers/klaviyo-attribution-resolution.server.js:195–209 resolveEvent → app/lib/providers/stored-klaviyo-dataset.server.js:148–154,199–216 projectStoredKlaviyoDataset

```js
channel_id: resolved.channel_id, channel_resolution: "verified"
```

**Davranış ve teknik neden**  Çözücü medium, variation_id, variation_name döndürüyor. PD kırılımında ortam ve varyasyon ID var. CPD yalnız mesaj ve üst kimliği alıyor. Tek ortam PD’den bulunabilir. Birden çok varyasyon arasında kesin seçim için ham attribution gerekir.

**Örnek**  A ve B e-postalarından B’ye atfedilen satış aynı mesajın iki PD satırından hangisine ait olduğunu CPD’de göstermez. Tıklama toplamı mesaj düzeyindedir.

**Dataset ve rapor etkisi**  CPD reporting_scope, PD native_breakdowns, Conversion ve Funnel Channel, Contribution ürün atfı. reporting/meta-klaviyo-conversions:218–227 mesaj başına tek tıklama arıyor.

**Kod önerisi**  `proof = {medium, variationId, resolution}` değerini yalnız doğrulanmış kanıt olarak CPD’ye ekle. Olay anahtarı event_id kalsın. Mesaj toplamını varyasyonlara dağıtma.

**Yan etki**  Ek veri ve sürüm maliyeti. Etiket değişimi olay kimliğini değiştirmemeli.

**Kabul tasarımı**  A ve B için iki PD, tek B satış olayı ve tek mesaj tıklama toplamı bekle. PD’de ortam belirsizken tahmin yapma.

**Önceki denetim eşleşmesi**


### 12-K06 · Mobil maliyet hesap para birimine bağlı olarak dışarıda kalıyor

**Yeniden tasarla** · Bilinçli koruma, eksik işlev

**Sağlayıcı ve kampanya**  Klaviyo Campaign ve Flow, SMS ve WhatsApp

**Kod yeri**  app/lib/providers/klaviyo-source-capture.server.js:101–105 projection → app/lib/providers/stored-klaviyo-dataset.server.js:164–176 projectStoredKlaviyoDataset

```js
if (group.row.source_currency === "USD") {
```

**Davranış ve teknik neden**  Kod text_message_spend alanını USD sayıyor. Diğer hesaplarda unknown bırakıyor. Tutar ham sayfadan geri alınabilir. Haricî para birimi davranışını doğrulamadım.

**Örnek**  EUR satış hesabındaki ham 2.50 mobil maliyet PD spend_value olmaz. E-posta tahmini ile doldurulamaz.

**Dataset ve rapor etkisi**  PD spend_value, observation_state, Conversion Channel ve Product maliyet/CPC/ROAS girdileri.

**Kod önerisi**  Birim doğrulanırsa `cost = {amount, currency, source, rateId}` olarak satış tutarından bağımsız bağla. Kur yokken unknown koru.

**Yan etki**  İkinci FX bağı ve geçmiş gün kur sürümü gerekir.

**Kabul tasarımı**  USD ve EUR satış hesaplarında 0, eksik ve 2.50 maliyeti ayır. Dönüşümü bir kez uygula ve ham tutarı denetle.

**Önceki denetim eşleşmesi**


### 12-G01 · Merchant kimliği olmayan PMax için Channel ölçümleri sorgu dışında

**Yeniden tasarla** · Doğrulanmış sorgu kapsamı, ürün kararı gerekli

**Sağlayıcı ve kampanya**  Google Ads PMax, Merchant ID yok

**Kod yeri**  app/lib/providers/google-reporting.server.js:180–191,214–249 buildGoogleReportingQueries → app/lib/providers/stored-dataset-projection.server.js:381–386 googleSource

```js
campaign.advertising_channel_type = 'PERFORMANCE_MAX' AND campaign.shopping_setting.merchant_id IS NOT NULL
```

**Davranış ve teknik neden**  Hem Asset Group tabanı hem eylem kırılımı aynı filtrede. Kampanya bağlamı ve genel conversion_action_daily auxiliary. Aile tamlığı bu kapsam boşluğunu saptayamaz.

**Örnek**  Bir kampanyanın Merchant ID’si boş, bir grubun 40 tıklaması var varsayılırsa o grup için sıfır veya 40 gösteren PD yok. Kampanya eyleminden tıklama geri kurulamaz.

**Dataset ve rapor etkisi**  Üç rapor Channel. PD impression, ad_click, spend_value, purchase ve niyet. Product yokluğunu sıfıra çevirmemeli.

**Kod önerisi**  Kapsam onaylanırsa yeni sorgu sürümünde Asset Group ölçüm planını Merchant koşulundan ayır. `catalog = merchantEvidence ? true : unknown`. Yokluk için bağımsız kanıt iste.

**Yan etki**  Yeni sorgu kapsamı ve hacim. Önce API uyumluluğu ve tarihsel karşılaştırma doğrulanmalı.

**Kabul tasarımı**  Aynı hesapta Merchant bulunan ve bulunmayan iki kampanyanın PD toplamlarını bağımsız karşılaştır. İkincisinde ürün satırı uydurma.

**Önceki denetim eşleşmesi**


### 12-G02 · Eksik eylem değeri tam görünen kısmi toplam üretebilir

**Düzelt** · Doğrulanmış hesap kuralı, eksik alan gelişine bağlı risk

**Sağlayıcı ve kampanya**  Google Ads Shopping, Search, PMax

**Kod yeri**  app/lib/providers/google-raw-projection.server.js:33–42 projectGoogleRawPage → app/lib/providers/stored-dataset-projection.server.js:13–15,418–426 googleSource → app/lib/database/dataset-source-values.server.js:36–43 addSourceDecimals

```js
if (a === null) return b; if (b === null) return a;
```

**Davranış ve teknik neden**  Olmayan alan seçkiden çıkar, sourceDecimal null döndürür. Toplama başlangıcıyla eksik terim aynı muameleyi alır. metric kalan değeri present işaretler.

**Örnek**  İki ayrı PURCHASE eyleminden birinin değeri 80, diğerinin tutarı yoksa sıradan bağımsız 80 present olur. İkinci tutarın sıfır olduğu kanıtlanmadı. Ham eylem bazında eksiklik görülebilir.

**Dataset ve rapor etkisi**  PD purchase_value, add_to_cart_value, checkout_value ve adetleri. Üç rapor Channel. Nihai hücre etkisi ölçülmedi.

**Kod önerisi**  `if (n === null) missing.add(field)` ile her kategori ve ölçüde eksiklik tut. Sonuçta null ve missing ata. Geçerli sıfırı koru.

**Yan etki**  Daha az dolu hücre beklenir. Başka toplayıcılar için ortak toplama yordamının anlamını küresel değiştirme.

**Kabul tasarımı**  80 + eksik, eksik + 80, 80 + 0, iki kesirli eylem ve tek eylem durumlarını karşılaştır.

**Önceki denetim eşleşmesi**


### 12-G03 · Ürün niyeti tek performans satırına bağlanamazsa sessizce çıkıyor

**Düzelt** · Doğrulanmış koşullu projeksiyon kaybı

**Sağlayıcı ve kampanya**  Google Ads Shopping ve PMax

**Kod yeri**  app/lib/providers/google-reporting.server.js:42–51,157–168 buildGoogleProductIntentQueries ve buildGoogleReportingQueries → app/lib/providers/stored-dataset-projection.server.js:300–324,474–478,521–527 googleIntentByProduct ve googleSource

```js
for (const key of intent.keys()) if (performanceCounts.get(key) !== 1) intent.delete(key);
```

**Davranış ve teknik neden**  Niyet daha az boyut içeriyor. Performanstaki kategori veya özel alan farklılığı ikinci satır yaratabilir. Eşleşme yoksa veya çoğulsa silinen grup için holds oluşmuyor. Ham sayfalarda tutulur.

**Örnek**  Bir teklifin iki farklı etiket kırılımına karşılık tek 3 sepete ekleme varsa iki CPD performans satırında da sayı yok. İkisine 3 yazmak da yanlış.

**Dataset ve rapor etkisi**  CPD metric_extensions ve pmax_intent_asset_group, Funnel Product ve Channel. Satış tutarının silindiği çıkarılamaz.

**Kod önerisi**  `unbound.push({native, counts, reason, refs})` ile kendi düzeyinde sakla. Yalnız tekil bağda alt kırılıma geçir.

**Yan etki**  Yeni kapsam ve sorgu ihtiyacı. Üst toplam ile alt satırlar birlikte toplanmamalı.

**Kabul tasarımı**  0/1/2 eşleşme ve aynı sayfanın tekrarı için tek 3’ün hangi düzeyde elde kaldığını kontrol et.

**Önceki denetim eşleşmesi**


### 12-G04 · Satış başlığı farkı tekilleştirme sırasında görünmüyor

**Ölç** · Olası risk, sağlayıcının böyle ayrı satırlar verdiği kanıtlanmadı

**Sağlayıcı ve kampanya**  Google Ads Shopping, Search ve PMax satış ürünü

**Kod yeri**  app/lib/providers/google-reporting.server.js:147–154,256–269 buildGoogleReportingQueries → app/lib/providers/stored-dataset-projection.server.js:86–92,467–469,531–547,561–570 googleProductIdentity ve finalizeStoredProjection

```js
const semantic = canonicalSourceJson({...item.row, provenance: null});
```

**Davranış ve teknik neden**  segments.product_sold_title hamda var, satış kırılımı boş. Başlık dışındaki alanları aynı satırlar tekilleşir. Farklı tutarda çakışma oluşur. Shopify adı bu kaynağın tarihsel eşdeğeri değildir.

**Örnek**  Bir günde eski ve yeni adla birer adet aynı fiyatlı satış ayrı kayıt olarak gelirse Dataset bir adet gösterebilir. Ham sayfalar farkı korur.

**Dataset ve rapor etkisi**  CPD sales_quantity, sales_value, sold_product_id ve advertised_product_id, Conversion ve Contribution Product.

**Kod önerisi**  `if (sameKey && rawDimensionsDiffer) hold(reason)` kontrolünü tekilleştirmeden önce yap. Adı kimlik yapma. Yalnız bağımsız kırılım kanıtıyla topla.

**Yan etki**  Ad değişikliğini gereksiz hata saymamak için gerçek satır yapısı gözlenmeli.

**Kabul tasarımı**  Aynı ham satır tekrarını, yalnız başlık değişen iki satırı ve ayrı reklam ürünlerini ayır. İkincisi sessiz birleşmemeli.

**Önceki denetim eşleşmesi**


### 12-G05 · Eşleme başına tekil okuma ve tekrar eden Asset Group taramaları

**Ölç** · Doğrulanmış işlem yapısı, süre ölçülmedi

**Sağlayıcı ve kampanya**  Google Ads Merchant, Shopping, Search ve PMax

**Kod yeri**  app/lib/database/google-daily-product-mapping.server.js:32–65 bindGoogleDailyProductMappings → app/lib/providers/stored-dataset-projection.server.js:199–246,449–459 datedPmaxPerformanceLinks ve googleSource

```js
const result = await database.query(GOOGLE_DAILY_PRODUCT_MAPPING_SQL, [...args, link.mappingId]);
```

**Davranış ve teknik neden**  250’lik bağlantı sorgularından sonra farklı her mapping için ayrı sıralı kanıt sorgusu var. Aynı ID önbellekte. PMax ürün dizisi farklı ölçüler için ikişer geçişle yeniden okunuyor.

**Örnek**  500 benzersiz eşleme için iki bağlantı sorgusu ve 500 kanıt sorgusu olabilir. Gecikme doğrudan işlem süresine eklenir.

**Dataset ve rapor etkisi**  Üç rapor Product kimlik, ad ve Channel kanıtı. Zaman sınırında tüm iş durabilir.

**Kod önerisi**  `readEvidenceBatch(uniqueIds, scope)` ile sınırlı okuma, eşleme başına doğrulama. Gün ve teklif dizinini bir kez oluştur, ölçüye bağlı sıfır ve engel kümelerini ayır.

**Yan etki**  Bellek artışı ve eski kanıt riski. Ön belleği işlem dışına taşıma.

**Kabul tasarımı**  1/250/500 eşlemede sorgu sayısı, bayt, süre ve kimlik eşitliği ölç. Aynı teklifi farklı language/feed ile ayır.

**Önceki denetim eşleşmesi**


### 12-M01 · Kataloglu satışın doğrulama yolu günlük yazıcıda bağlı değil

**Yeniden tasarla** · Doğrulanmış güvenli bekleme

**Sağlayıcı ve kampanya**  Meta kataloglu reklam, satın alma

**Kod yeri**  app/lib/providers/stored-meta-dataset.server.js:58–110,181–185,205–214 purchaseSales ve projectStoredMetaDataset → app/lib/database/dataset-reconciliation.server.js:30–44,124–131,146–149 reconcileStoredDatasetSources

```js
? projectStoredMetaDataset(source, {observeProductPurchases: true})
```

**Davranış ve teknik neden**  Satış ekleme için saleEvidence gerekir. Günlük çağrı yalnız gözlem açıyor. Pozitif çözülemeyen satış bütün günü bekletir. Dört converted alanı görünürse ayrıca anlam beklemesi var.

**Örnek**  PD ve ürün toplamı 1 alışveriş ve 75 olsa bile ürün kimliği kanıtı sağlanmadan CPD satış çıkmaz. Aynı gündeki başka reklamlar da devredilmez. Ham gözlem durur.

**Dataset ve rapor etkisi**  PD ve CPD tüm gün, üç rapor. product_id satış ürünü kimliği veya satılan adet kanıtı değildir.

**Kod önerisi**  `proof = await trustedSaleEvidence(owner, day, observations)` yalnız onaylı ilişki ve satış anlamı doğrulandıktan sonra bağlanmalı. Açık nedeni görünür kıl. O zamana kadar beklemeyi koru.

**Yan etki**  İzin, veri anlamı ve eşleme kanıtı bağımsız kapılar. Kısmi yayın önerilmez.

**Kabul tasarımı**  Kataloglu satış, sıfır satış, güvenilir katalogsuz ve eşlemesi eksik reklamları aynı günde sınayarak gerekçeyi ve makbuzu doğrula.

**Önceki denetim eşleşmesi**


### 12-M02 · Reklam yapılandırma taramasının nerede durduğu saklanmıyor

**Düzelt** · Doğrulanmış kapsam ayrımı

**Sağlayıcı ve kampanya**  Meta katalogsuz ve katalog durumu belirsiz reklam

**Kod yeri**  app/lib/refresh/meta-raw-datasets.server.js:70–96 createMetaRawDatasetReader → app/lib/providers/stored-meta-dataset.server.js:193–202 projectStoredMetaDataset

```js
if(requests>=l.maxRequests-1||rows>=l.maxRows)break;
```

**Davranış ve teknik neden**  Ek okuma bütçede kesiliyor. Hesap performansı complete kalabiliyor. Yapılandırması kanıtlanmayan reklam katalogsuz ilan edilmiyor. Ancak sorgulanmadı ile sorgulandı ve yeterli kanıt yok ayrımı kayboluyor.

**Örnek**  Son iki reklam için bütçe kalmadığında reklam sayfası var, yapılandırma yok. Ham çıktı nedenini yeniden kuramaz.

**Dataset ve rapor etkisi**  PD provenance.catalog_evidence ve M01 bekleme nedeni. Conversion ve Funnel Channel, Contribution ürün bağı.

**Kod önerisi**  `catalogCoverage = {eligible, inspected, proven, stopReason}` kaydet. Performans ve katalog durumlarını bağımsız tut.

**Yan etki**  Maliyet artırmadan açıklanabilirlik sağlar. Sorgu sırası ve kimlik listesi gizliliği korunmalı.

**Kabul tasarımı**  Son reklam bütçe dışında kaldığında ve sorgu sonuçsuz olduğunda iki gerekçe farklı, katalog değeri ikisinde de belirsiz olmalı.

**Önceki denetim eşleşmesi**


### 12-S01 · Doğrulanan Shopify ürün adı her sağlayıcıda aynı biçimde korunmuyor

**Sadeleştir** · Doğrulanmış alan farkı, nihai etiket kaybı kanıtlanmadı

**Sağlayıcı ve kampanya**  Shopify ana ürün ve varyant, Meta, Klaviyo, Google Ads

**Kod yeri**  app/lib/shopify/product-identity-verification.server.js:98–128 verifyShopifyProductCandidate → app/lib/database/meta-intent-product-binding.server.js:78–89 bindMetaIntentShopifyProducts → app/lib/database/klaviyo-click-product-binding.server.js:101–119 bindKlaviyoSaleShopifyProducts → app/lib/database/google-daily-product-mapping.server.js:70–76 bindGoogleDailyProductMappings

```js
sku: reference(match.product_sku) ? match.product_sku : null,
```

**Davranış ve teknik neden**  Shopify doğrulayıcısı üst ürün ile varyantı bağlar. 128 UTF-8 bayt üstü veya uyuşmayan başlık elenir. Meta intent nesnesinde SKU var, başlık yok. Klaviyo satış ve Google satılan ürün başlığı koşullu. Yeniden sorgulanan güncel ad geçmiş adı kanıtlamaz.

**Örnek**  Varyant 21 ürün 10’a bağlı. Doğrulanan Kışlık Mont adı Meta kanıt nesnesinde tutulmaz. 65 adet iki baytlı harf de sınırı aşar.

**Dataset ve rapor etkisi**  Üç rapor Product görünen adı ve ID. SKU eşleme anahtarı değildir.

**Kod önerisi**  `labelProof = {productId, variantId, title, observedAt, state}` ortaklaştır. Anlık adı tarihsel ad gibi sunma. Uzunlukta sessiz kesme yapma.

**Yan etki**  Depolama ve gizlilik kapsamı genişleyebilir. Sağlayıcı kimlik kuralları ayrı kalsın.

**Kabul tasarımı**  Ana ürün, varyant, ebeveyn uyuşmazlığı, değişen ad, 128/129 bayt ve boş ad için ID ile ad durumunu ayrı doğrula.

**Önceki denetim eşleşmesi**


### 12-K07 · Aynı mesajın toplamı ve varyasyonları iki yolda farklı kabul ediliyor

**Sadeleştir** · Koşullu risk, sağlayıcıda gözlenmedi

**Sağlayıcı ve kampanya**  Klaviyo Campaign ve Flow, mesaj varyasyonu

**Kod yeri**  app/lib/providers/klaviyo-pd-composition.server.js:90–98 composeKlaviyoPdMessage → app/lib/providers/stored-klaviyo-dataset.server.js:145–164 projectStoredKlaviyoDataset → app/lib/database/dataset-storage.server.js:91–100 datasetNativeKey

```js
if (kinds.size > 1) return reject("mixed_message_and_variation_grain");
```

**Davranış ve teknik neden**  Bağımsız birleştirici karma düzeyi reddediyor. Dataset mesaj anahtarına variation_id ekliyor, null ve dolu varyasyon farklı anahtarlar. Bu ayrı işlevler birbirini çağırmıyor.

**Örnek**  Toplam 100 teslim ve A 40 B 60 birlikte gelirse üç satır saklanabilir. Düz toplama 200 olur. Mevcut raporda 200 görüldüğü iddia edilmiyor.

**Dataset ve rapor etkisi**  PD impression, ad_click, purchase ve spend_value. Üç raporun Channel toplamı.

**Kod önerisi**  `validateMessageGrain(source, root, message, medium, metric, variations)` ortak saf kontrolü kullan. Ayrı rapor ailelerini birbiriyle karıştırma.

**Yan etki**  Toplamı ayrı tutan geçerli bir kaynak biçimi varsa kapsam sürümü gerekir.

**Kabul tasarımı**  Yalnız toplam, yalnız A/B ve iki düzeyli giriş için sırasıyla tek toplam, iki detay, açık ayrım veya bekleme bekle.

**Önceki denetim eşleşmesi**


### 12-C01 · Kaynak makbuzu ile gerçek tüketimi ayıran kontroller

**Koru** · Doğrulanmış koruma

**Sağlayıcı ve kampanya**  Ortak, bütün kampanyalar

**Kod yeri**  app/lib/database/dataset-source-reader.server.js:31–88,133–140 readStoredDatasetSources → app/lib/database/dataset-reconciliation.server.js:202–225,262–272 reconcileStoredDatasetSources ve commitScheduledKlaviyoDailyReport

```js
if (canonicalSourceJson(readback) !== canonicalSourceJson(receipt)) fail("READBACK_UNCONFIRMED");
```

**Davranış ve teknik neden**  Kaynağı yazarken okumak ile devir için yeniden sahiplik, bütünlük ve gün denetlemek farklı kararları korur. Kayıp yazım cevabı otomatik okumayı ve tekrarı tetiklemez. Sonuçta revision ve consumerReceipt ayrı denetlenir.

**Örnek**  Akşam aynı gün için gecikmiş iki sipariş gelirse yeni beklenen revizyon gerekir. Yazım cevabı kaybolduğunda iş ikinci kez gönderilmemeli.

**Dataset ve rapor etkisi**  Üç rapor, bütün anahtarlar, batchIds, checkpointAdvanced, sourceVerified. Makbuz eşitliği hücre düzeyinde rapor doğrulaması değildir.

**Kod önerisi**  `if (!knownCommit) return unconfirmed` davranışını ve mevcut açık uzlaştırmayı koru. İşlem içi tekrarları ölç, bağımsız yeniden doğrulamayı kaldırma.

**Yan etki**  Ek okuma maliyeti var. Kör tekrar kayıp veya çoğalma yaratabilir.

**Kabul tasarımı**  Aynı işlem, farklı içerik, eski fence, kayıp yanıt ve düzeltilen geçmiş gün için tek revizyon ve sıfır otomatik yeniden yazım doğrula.

**Önceki denetim eşleşmesi**
