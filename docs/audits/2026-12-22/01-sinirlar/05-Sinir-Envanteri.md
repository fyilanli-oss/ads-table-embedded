# 05 · Sınır envanteri

**İlk karar.** Sağlayıcı kotası olduğu kanıtlanmayan hiçbir sayıyı bu gerekçeyle yükseltmeyin. Google hesap listesi devam belirtecini atlıyor (D01). Merchant ürün okuması ikinci bağlantı kontrolünü bütçeye ayırmıyor (D02). Meta katalog durumu yalnız açık isteğe bağlı dalda (D03), Klaviyo metin okuma sorunu ayrı test okuyucusunda (D04). Google 200 hedef içinde tekrar projeksiyon D05 kapsamında inceleniyor. Bu beş noktanın gerçek kodu ve önerilen blokları [teknik dosyada](05-Teknik-Duzeltmeler.md). Hiçbiri canlı veri kaybının gözlendiği anlamına gelmez.

## Kapsam ve kanıt düzeyi

- Koordinatörün doğruladığı eo07a-product-funnel çalışma kopyası, 8c20cbab üzerine yerel değişiklikler. Uzak main 39fc8e39 ile aynı içerik varsayılmadı. İnceleme yerel metinler üzerinde. Uygulama, DB, CI veya sağlayıcı çalıştırılmadı. Kota konsolu, gerçek trafik, hosting ayarları, etkin DB nesneleri ve canlı kabul gözlenmedi.
- Dosya listesinde app 374, supabase 156, tools 101, .github 3, tests 294. Testler yalnız seçilmiş çapraz referanslar. Ana arama uygulama, SQL, araçlar, üç workflow ve kök Shopify, Vite ve React Router yapılandırmalarında süre, kapasite, sayfalama, tekrar, kesme, zaman aralığı ve sayısal doğrulama ifadeleri üzerinden yapıldı. F01 işlemleri, gerçek gizli değerler, bağımlılıklar, kanıt verisi, fixture ve testlerdeki örnek sayıların tamamı kapsam dışı. Geçmiş SQL'in tüm yeniden tanımlamaları yeniden oynatılmadı. Anayasalar, sözleşmeler ve plan tam metin olarak okuma aracından geçirildi, büyük revizyonların incelenmesi bölüm ve kural bazında yapıldı.
- **Ana tablolar** çağrı ve kural düzeyinde değerlendirmedir. **Ek** 446 dosyadan 2.242 eşleşme satırı (uygulama 1.149, SQL 842, araç 248, CI 3), aynı işlev çevresinde birebir tekrarlar birleştirilince 2.208 kayıt. Bunlar bağımsız limit veya hata sayısı değildir. İndeks başka denetimlere de yarayacak sayısal koşulları içerir. Dinamik değerler, ayrık çok satırlı koşullar, arama dışı uzun ifadeler ve sağlayıcı tarafında uygulanan sınırlar için tamlık iddiası yoktur.
- **Türler** U uygulama kararı, A altyapı, G güvenlik ve bütünlük, S sağlayıcı yanıtından gelen veri, ? kesin sayının dayanağı koddan çıkarılamıyor, E tarihsel veya yalnız prova. S, sağlayıcının küresel tarifesini ifade etmez. “Koru” mevcut kontrolü kaldırmama önerisidir. İlgili rakamın ideal olduğu kanıtlanmış sayılmaz.
- Yollar depo köküne göredir. Tablolarda R = app/lib/refresh/, P = app/lib/providers/, O = app/lib/oauth/, D = app/lib/database/, Y = app/lib/reporting/, M = supabase/migrations/. Bu dizinlerde açıkça uzantı verilmemiş modüllere .server.js, M dosyalarına .sql eklenir. Süreler aksi yazılmadıkça ms. 1 MiB = 1.048.576 bayt. Kaynak kodundaki JS length dize için UTF-16 kod birimi sayar.

## 1 · Keşif, yetki ve kullanıcı arayüzü

|Kimlik ve kanıt|Değer, tür, gerekçe ve karar|Kaldırırsak|Korursak hangi durumda sorun çıkar|Altında başka hata var mı|
|---|---|---|---|---|
|D01 · P/google-account-discovery:7,19,80–153 discoverGoogleAdsAccounts → P/google-ads-rest:439–482 search. O/google-oauth-runtime:138–169,293–320|U/G. Seviye 0–1, kök başına 1 search, toplam en çok 1.000 benzersiz hesap. Sayı ve derinliği koru, devamı doğrula.|Kapsam ve hesap belleği denetimsiz büyür.|Derin ağaçta torunlar kapsam dışı. Dolu devam belirteci ile ilk sayfa tam sanılabilir.|Evet. D01 tüm keşfi durdurur. Mevcutta seçilebilir ilk sayfa da bu denemede kullanılamaz.|
|O01 · Aynı keşif :85,99–122 ve O/google-oauth-runtime:138–169,298|G. strict true olduğunda ilk diğer hata durdurur. İzinli iki Google dışlama hatası kökü eler. strict false dalında diğer köklere devam edilebilir. 401 taşıyan hata için :154–169 bir yenileme ve yeniden keşif. Koru.|İzin hatası ile çalışır hesap ayırt edilemez.|Bütün kökler reddedilirse seçim yapılamaz. Gevşek dalda başarılı kök diğer hataları örtebilir.|Profiller farklı. Her akışın otomatik tekrar yaptığı söylenemez.|
|O02 · P/meta-graph:10–11,306–350 discoverMetaAdAccounts|U/G. 20 sayfa, istek başına 100, en çok 1.000 hesap, cursor 1–4.096 ve tekrar yok. Koru.|Döngü veya aşırı bellek.|1.001 hesap veya 20. sayfada devam keşfi durdurur.|Hayır. 20×100 farklı hesap garantisi yok.|
|O03 · O/google-oauth-runtime:33,61–65 ve O/meta-oauth-runtime:33,55, O/combined-setup-accounts:87–90,134, app/components/permission-setup-selection.tsx:35 confirm|U/G. Çoklu seçim 1–3, tekli 1. Koru. UI ve sunucu birlikte doğruluyor.|Bağlantı ve raporlama hesabı beklentileri ayrışır.|Dördüncü reklam hesabı aynı seçime alınamaz.|Bu ürün kararı. 1.000 keşif ile aynı işlem değil.|
|O04 · P/klaviyo-api:258–318 discoverKlaviyoAccount, app/routes/_admin.settings.tsx:1335,1464,1527|U/G. Tam 1 Klaviyo hesabı, tutar alanı başına en çok 99.999.999,99 para birimi. Koru.|Belirsiz hesap ve geçersiz tutar kabulü riski.|Çoklu yanıt ya da daha büyük maliyet girişi durur.|Tek sonuç seçimi otomatikleştirmez. Bu JSX üst sınırı DB kapasitesi sayılmaz.|
|O05 · O/provider-account-authority:9–10, O/provider-connection-lifecycle:12, O/identity-permission-preflight:16 ve M/20261009091622_eo03a_oauth_transaction_boundary:34,111,147|G. Kanıt 10 dk, hesap 1.000, SQL işlem 10 dk ve gelecek tarih toleransı 1 dk. Koru.|Eski yetki ile bağlama riski.|Uzun izin ekranı veya saat kayması.|Ayrı kayıt türleri. Süreler toplanmaz.|
|O06 · O/google-oauth-runtime:516, O/meta-oauth-runtime:441, O/klaviyo-oauth-runtime:546, app/components/use-permission-settings.tsx:155,209|G/U. expiresAt +60 sn, istemci dönüş işareti en çok 600 sn. Koru.|Eski dönüş ile yeni bağlam karışabilir.|Yavaş geri dönüş. İstemci işareti kalsa da sunucu kaydı bitebilir.|Aynı güvenlik nesnesi oldukları kanıtlanmadı.|
|O07 · app/routes/_admin.settings.tsx:480,494,925,953,1048,1106–1110|U/G. Kodlanmış kapsam 512, hesap 1.024, durum kodu deseninde 1–100 karakter. 720 px üstü iki sütun, Meta test günü 2026-10-01. Koru.|Form ve hata iletisinin taşıdığı içerik büyür, örnek test tekrarlanamaz.|Uzun seçimde ret. Sabit gün güncel veri göstermez.|Tarih örnek çalışma. Üretim rapor penceresi olduğu çıkarılamaz.|

## 2 · Ham okuma ve süre bileşimi

Standart zincir app/routes/internal.{google,meta,klaviyo}.raw-capture.ts → R/{sağlayıcı}-raw-request handle…RawCaptureRequest → özel istek → raw-server create…RawCaptureExecution → raw-datasets create…RawDatasetReader → kaynak deposu ve geri okuma. Dataset yazma anahtarı açıkken yönlendirme ayrıdır (örnek R/google-raw-request:9–20). Canlı anahtarlar bilinmiyor. Plan üst sınırları birbiriyle çarpılıp kullanılabilir hacim bulunamaz. En erken dolan sayaç veya süre belirleyicidir.

|Kimlik ve kanıt|Değer, tür, gerekçe ve karar|Kaldırırsak|Korursak hangi durumda sorun çıkar|Altında başka hata var mı|
|---|---|---|---|---|
|R01 · R/google-private-request:5–26, R/meta-private-request ve R/klaviyo-private-request:6–27 read…PrivateRequest|G. POST, production ve etkinlik kontrolü, 32–256 karakter yetki kalıbı, tek operationId, gövde ≤1.024 bayt ve 5 sn. Koru.|İstek kapsamı ve akış maliyeti genişler.|Yavaş istemci veya ek alan reddedilir.|Dar komut sözleşmesi kasıtlı.|
|R02 · app/routes/internal.google.raw-capture.ts:6, internal.meta.raw-capture.ts:6, internal.klaviyo.raw-capture.ts:6, internal.google.merchant-links.ts:3, internal.privacy.source-worker.ts:3 (aynı dizin)|A. maxDuration sırasıyla 120,120,180,60,60 sn. Ham rotalar fra1. Koru.|Altyapı varsayımına bağımlılık artar.|Çalışma üst süreyi aşarsa sonuç belirsizleşebilir.|Bunlar rota beyanı. Platformun uyguladığı gerçek süre gözlenmedi.|
|R03 · R/google-raw-server:55,70,108,116,123,135–137 ve R/meta-raw-server:41,56,94,102,107,114 execute|A/G. DB yapılandırma eşiği 5 sn. En çok 90 sn ya da daha yakın plan sonu. Aşamalarda kalan en az 80,70,10 sn. İstek ve bitiş payı 10'ar sn. Koru.|Son doğrulama ve yazım için zaman kalmaz.|İlk adımlar 10 sn'yi aşarsa 120 sn rota açık olsa da erken durabilir.|Rota ile iç süre farkı tek başına hata sayılmaz.|
|R04 · R/klaviyo-raw-server:42,57,95,103,108,115 execute|A/G. DB 5 sn, en çok 150 sn, aşama eşikleri 140/130/10 sn, istek ve bitiş 10'ar sn. Koru.|Yanıtı alınamayacak iş başlayabilir.|Planın ömrü 140 sn altındaysa başlangıç yapılamaz.|Planın 15 dk üst süresi kalan zaman garantisi vermez.|
|R05 · R/google-raw-dataset-plan:6–20 readGoogleRawDatasetPlan, R/google-raw-datasets:49–55,94–110 run|U/?. Plan ömrü ≤900 sn, 40–60 sn, 18–80 istek, aile başına ≤10 sayfa, tek bağlantı sayfası ve ≤1.000 bağlantı. 2.000 toplam satır ve 1 MiB okuma. Yazım bütçesi 1.000 satır ve 2 MiB. Koru.|Çok aileli yükün süre ve maliyet üst sınırı kaybolur.|Tek geniş aile toplam baytı veya yazım hakkını tüketebilir.|D02 dışında sayılar tek başına sağlayıcı sınırı kanıtı değil.|
|D02 · R/google-raw-datasets:116–136 links ve run, P/google-product-identity-reader:57–62,99|G/U. links öncesi ve sonrası aynı satırlar iki kez sayılır. Alt okuyucu en az 1 ister. Bütçeyi koru, son okuma için pay ayır.|Bağlantı değişikliği kaçırılır.|2.000/2.000 sonrası ek istek gidebilir.|Evet. Math.max(1, kalan) son kontrol için yer ayırmıyor.|
|R06 · R/meta-raw-dataset-plan:6–20 readMetaRawDatasetPlan ve R/meta-raw-datasets:26–67|U/?. ≤900 sn plan, 40–60 sn, 3–21 istek, aile başına ≤10 sayfa. Okuma ve yazım bütçesi 1.000 satır, 1 MiB. Tek kullanımlı. Koru.|Tekrarlı işlem ve sınırsız sayfalama.|İzin kontrolü de istek harcar. 3 hakkın tamamı iki tek sayfa ve izinle bitebilir.|D03 yalnız opsiyonel dal.|
|D03 · R/meta-raw-server:35,109–110 ve R/meta-raw-datasets:70–98 run|U/G. collectCatalogUsage varsayılan false. true iken 1 istek ayrılır, satır veya istek biterse break. Tam katalog şartsa değiştir.|Ürün sorgusuna hak kalmaz.|Atlanan ilanlara rağmen tam yazım görülebilir.|İsteğe bağlı taramanın kapsamı belirtilmiyor. Standart rotada etkinliği bulunmadı.|
|R07 · R/klaviyo-raw-dataset-plan:6–20, R/klaviyo-raw-datasets:18,65–91,106–115|U/G. ≤900 sn plan, 90–120 sn kabul, fiilen min(plan,90 sn), credential > bu süre +60 sn. 11–21 istek, 10 sayfa, 2.000 satır, 1 MiB. Depolama 1.000 satır, 1 MiB. Koru.|Sona ermiş yetki veya aşırı okuma.|120 sn plan 91. saniyeyi sağlamaz. 150 sn veya daha az token ömrü yetersiz.|Üst sınır iç daraltması açık. Sürenin tümünü kullanma taahhüdü yok.|
|R08 · R/klaviyo-raw-collection:17–19,38,58–80,153–170 createKlaviyoRawPacer ve collectKlaviyoRawDatasets, R/klaviyo-raw-datasets:108|U/?. Aynı tür için campaign/flow 31.000, accounts 4.100, metrics 410, events 20 ms aralık. Açılışlar için requests+reserved < min(20,plan), ilk rezerv maxPages+2. Koru.|Aynı türde yığılma ve zorunlu okumalara hak kalmaması.|Aynı türde 4 kez 31 sn aralık gerektiren çağrı dizisi en az 93 sn alır. 90 sn içine sığmaz.|Yalnız bu dizinin gerçekten gerektiği durumda. Bekleme yeniden deneme sayılmaz.|
|R09 · P/klaviyo-click-events:50,56–107 readKlaviyoClickEvents|U/G. 200 olay/sayfa, 4.096 cursor, 16.384 erişim metni, gelen pozitif sayfa, satır ve bayt bütçeleri. Koru.|Sınırsız devam veya tanımsız yük.|Yoğun olay gününde bütçe dolabilir.|R07 üst taşıyıcı ayrıca akışı sınırlar.|
|D04 · P/klaviyo-email-click-aggregate:5–7,106,113–177 readKlaviyoEmailClickAggregate|E/U. 500 grup/sayfa, 10 sn/istek, 2.000.000 bayt toplam, cursor 4.096. Sınırı koru, ölçümü akışa al.|Gövde ve sayfalama büyür.|Büyük yanıt daha kontrol edilmeden alınır.|Evet. Yalnız test ithalatı görüldü. Günlük okuyucu ile karıştırılmamalı.|

## 3 · Hedef, paket ve depolama katmanları

|Kimlik ve kanıt|Değer, tür, gerekçe ve karar|Kaldırırsak|Korursak hangi durumda sorun çıkar|Altında başka hata var mı|
|---|---|---|---|---|
|D05 · R/google-raw-server:143–161 → R/google-daily-product-identity:11–50,55–119 dailyTargets, prepareGoogleDailyProductIdentity → D/google-report-product-registration:20–72 registerReviewedGoogleReportProduct|U/G/?. Merchant saklanmışken PMax ve Shopping için performans, satılan, tanıtılan rolleri × hesap ve ürün bağlamında tekilleştirilmiş 200 hedef. Sayı kalsın. Değişmez projeksiyonu ortaklaştır.|200 üzeri rol kaydı ve inceleme maliyeti artar. Farklı eksik kimlik sayısı da 200'ü aşarsa plan ayrıca durur.|67 teklif üçer rolle 201 eder. Teklif sayısı 200'ün altındayken bile TARGET_LIMIT, dışarıda validation_failed_after_request görülebilir.|Evet. 200 hedefte hedef çıkarımı ve kayıt toplam 201 tam projeksiyon yapabilir. Aynı source nesnesi :67 satırında bir kez okunur ve :114–117 boyunca refreshClaim=true ile kullanılır. İlk mapping okuması kimlik bazında zaten tekilleşir. 200 sayısı ölçülmüş optimum değildir. Hepsi farklı ve eksik olursa G01 kapasitesi de 200 olur. Her kayıt ayrı onay ve SQL yükü getirdiği için ölçüm olmadan sınırı yükseltmeyin. Güncel mapping, sayfa ve merchant bağlamı, onay özeti, süre, SQL ve makbuz her hedefte kalır.|
|G01 · R/google-source-mapping-flow:18–33 createGoogleSourceMappingFlow, R/google-source-server:17–42 createGoogleSourceServerExecution|G/U. 1+199 plan, nativeId ≤1.024 karakter, identity ≤8.192 bayt, plan deadline en çok 600 sn. Ayrı okuyucu 16 MiB, 120 sn ve satır, sayfa, bağlantı, bağlantı sayfası başına üst eşik 1.000. Koru.|Kimlik ve kanıt boyutu sınırı kaybolur.|201 farklı eksik kimlik bir çalışmaya sığmaz.|D05 rol sayısı ile farklı kimlik sayısı eşit olmak zorunda değil.|
|G02 · R/google-raw-server:150 ve R/klaviyo-raw-server:135 execute → R/daily-refresh:19–31 dailyDatasetHandoff|G/U. Önceden saklanan kaynak için 300 sayfa, 20.000 satır, 16 MiB, üst işin bitiş saati. Koru.|Geri okumada süre ve bellek sınırı kaybolur.|Çok paket birikirse dönüşümden önce tükenir.|Bu değer sağlayıcıdan alınabilecek satır sayısı değildir.|
|G03 · D/dataset-reconciliation:61–89 prepareDailyDatasetPackages, :140–141,181–195. D/dataset-storage:281, M/20261119112554_eo05_google_daily_packages:513|G/U. 1–20 paket. Başlangıç 200 satır ve write+context 1 MiB. Yalnız iki büyüklük hatasında yerel parçayı yarıla. Google/Klaviyo ilgili dal 20, paketli Meta 5, diğer dal 1. Koru.|Atomik yazım ve SQL doğrulaması uyuşmaz.|Teorik 4.000/1.000/200 satır, geniş satırda daha az. Tek büyük satır bölünemez.|Yerel boyut ayarı sağlayıcıya tekrar gönderim yapmaz. 200 rol ile doğrudan bağlantı yok.|
|G04 · R/dataset-request:29–37 handleDatasetWriteRequest, D/dataset-source-binding:39,62|G. Tek yazım yanıtı rowCount veya rowsStored 0–200. Koru.|Hatalı büyüklük doğrulanabilir.|Çok paketli toplam bu arayüze verilirse doğrulanmamış sayılır.|G03 ile aynı yol olduğu gösterilmedi. Toplam çelişkisi ilan edilemez.|
|G05 · D/klaviyo-dataset-source-store:18–26,53–62,92 prepareKlaviyoRawDatasetPackages ve storeKlaviyoRawProductPackages|U/G. Hazırlama 1–100 paket. Çoklu ürün yazarı 2–20, readback çağrısı ≤100 sayfa. Koru.|Geri okuma bir kerede büyür.|21 paket gerekirse çoklu yazar reddeder.|Yardımcı işlevin üst sınırı etkin kapasite değildir. R07 doğrudan storeKlaviyoRawDataset kullanıyor.|
|G06 · D/source-evidence-store:14,26–43,77–104 canonicalSourceJson ve şifreleme zarfı|G. 100.000 düğüm, derinlik 32, toplam 16.777.216 karakter, açık metin dizesi ≤65.536, alan adı 512. Şifrelenecek veri ≤8 MiB, sürüm 1–32.767, anahtar 32 bayt, nonce 12 bayt, etiket 32 hex. Koru.|Kaynak temsil ve doğrulama güvenliği bozulur.|Çok geniş veya derin belge zarf öncesi reddedilir.|UTF-16 uzunluğu ve UTF-8 baytları farklı ölçülerdir.|
|G07 · D/customer-source-privacy:8–17 bound ve prepareCustomerSourceRun|G. Kapsam 1.000 sipariş, 1.000 sayfa ve parti, 10.000 bağ, referans/sipariş/satır/yolculuk/talep dizisi başına 5.000, 16 MiB. Koru.|Eksik kapsamın tamamlandığı sanılabilir, bellek büyür.|Büyük müşteri geçmişi tek işe sığmayabilir.|Kapsam ve snapshot farklı sayılır. Durma, silmenin tamamlandığı anlamına gelmez.|
|G08 · M/20261104213905_eo05_source_retention_policy:18,57,66 ve M/20261108133633_eo05b_synchronized_report_retention:12,285|G/E. Geçmiş SQL 2.160/8.760 saat yani 90/365 gün. Bağlı rapor ve kanıt için 3 takvim yılı sonrasının ertesi gün başı. İş deadline ≤10 dk. Koru.|Erken silme veya süresiz saklama.|Eski ilişkilerin korunması maliyeti artırır.|Sözleşmedeki dataset_retention_decision.runtime_activated=false. SQL dosyası canlı aktivasyon kanıtı değildir. Zorunlu silme öncelikli.|
|G09 · M/20261102155324_eo05b_source_retention:42,100,131|G/E. LIMIT 1001 ilişki taraması, en çok 10 dk işlem ufku. Koru.|Bağımlılık taraması genişler.|Yoğun bağlantıda üst eşik denetimi devreye girer.|LIMIT 1001 silme yetkisi vermez.|
|G10 · R/maturity-policy:22–63 deriveMaturityPolicy ve maturityBoundary|U/G. En çok 20.000 ayar. Google tıklama ≤90, görüntüleme ≤30 gün. Meta 1/7/28 gün ve 1d_ev. Ufuk 0–365, sonraki tarih +ufuk+2. Koru.|Kesinleşmemiş veri erken kapanabilir.|Yeni etiket veya uzun pencere doğrulanamaz.|Bu tanıma davranışı bütün sağlayıcı ayarlarının kataloğu değildir.|

## 4 · Kota, diğer okumalar, Shopify ve altyapı

|Kimlik ve kanıt|Değer, tür, gerekçe ve karar|Kaldırırsak|Korursak hangi durumda sorun çıkar|Altında başka hata var mı|
|---|---|---|---|---|
|K01 · R/shared-quota:15–49 createSharedQuotaGuard ve R/quota-work-wait:7–17 refreshQuotaWait|G/A. Pozitif dinamik dispatchBudgetMs, elapsed bütçeden küçük olmalı. İş beklemesi yalnız priorBoundaryAttempts=0. Koru.|Süresi geçen izinle istek veya tekrar riski.|Kuyruk gecikmesi izni tüketir.|Sabit istek/dk değeri buradan çıkmaz.|
|K02 · R/quota-response-feedback:3–15 quotaResponseFeedback, M/20261020164124_eo05a_quota_response_feedback:20–55 record_shared_api_quota_feedback|S/G. 429 Retry-After tamsayı 0–2.147.483.647 sn. Diğer geri bildirimde limit≥1, kalan≤limit, reset≤60 sn. 2xx ve kalan 0 için SQL bekleme hesabı. Koru.|Hatalı veya taşan değer planlamayı etkiler.|Uzun reset veya tarih biçimi invalid olur.|Bu ayrıştırma otomatik retry kararı değildir.|
|K03 · P/identity-read-deadline:8–18 runIdentityReadDeadline|A. Varsayılan 120 sn, 1–600.000 ms. Koru.|Çağıran bekleme süresini sınırlayamaz.|Yavaş zincir iptal edilir.|Alt sistemde tamamlanmış yazının geri alındığı kanıtlanmaz.|
|K04 · P/google-live-evidence:15–16,208–269 readCompleteFamily. P/meta-reporting-authority:16–17,157–189 collectPages. P/klaviyo-reporting-authority:34–35,304–355 collect|U/?. Google aile başına 20 sayfa ve 50.000 satır. Meta 20 ve 20.000. Klaviyo varsayılan 100 ve 100.000, PD girişinde 100 ve 20.000. Koru.|Kanıt üretimi sınırsız büyür.|Yüksek kardinalite sayfalama ya da satır sınırına çarpar.|Settings kanıt yolları günlük ham yakalama sınırını yükseltmez.|
|K05 · app/lib/shopify/order-collection.server.js:36, R/shopify-order-admin-reader:20, R/shopify-order-background-dispatcher:33–39,60–78, R/shopify-order-range-plan:26–32 policySnapshot|U/A. 1.000 aralık, 100 aday ve iş, 600 sn, 10.000 istek, 1.000.000 satır, 128 MiB, 100/sayfa. İstek+rezerv iş zamanından küçük olmalı. Koru.|Rezervasyondan fazla iş veya kaynak tüketimi.|Yüksek satır genişliğinde bayt önce tükenir.|Bağımsız üst sınırların aynı anda sağlanması garanti değil.|
|K06 · R/shopify-admin-sdk-quota-bridge:31–69 wrap (kesin dizin için ek)|G. Tek dış HTTP, tries=1, varsayılan 120 sn, üst 600 sn. Koru.|Kota koruması dışında otomatik ikinci istek olabilir.|Geçici kesinti ilk istekte durur.|Ayrı SDK iyileşmesi bilinçli olarak engellenmiş.|
|K07 · Y/shopify-report-publication-snapshot:5,65,109–117 prepareShopifyReportPublicationSnapshot, Y/shopify-report-event:11,26–49,76–90 sendShopifyReportEvent|U/G. 1.000 satır/sayfa. Metin 128 UTF-8 bayt, iki anahtar 512 karakter. 202 ve success=true kabul. 400,401,403,404,413,422,429 ret kümesi. Koru.|Belirsiz yanıt kabul veya tekrar riski.|Uzun Unicode metni, beklenmeyen yanıt.|Gönderimin kabulü Analizler ekranında görüntülenme ispatı değildir.|
|K08 · Y/compare-calendar:3,34–69 resolveComparisonCalendar|U. Summary/table 90, daily 31 gün, karşılaştırma aynı gün sayısı. Koru.|Eşit olmayan dönem kıyası ve maliyet artışı.|Uzun günlük aralık reddedilir.|Saklama yılı ile sorgu penceresi ayrıdır.|
|K09 · D/runtime-postgres:43,67–77 createRuntimePostgresClient, D/development-conversions-postgres:28, R/google-server-runtime:8|A. Runtime port 6543, boşta 10 sn, bağlantı 5 sn. Development havuzu 1, bağlantı ve sorgu 5 sn. Google query_timeout 5 sn. Koru.|Yavaş bağlantı işleri bekletebilir.|Kilit beklemeleri süreyi aşabilir.|İstemci timeout DB işleminin geri alındığını göstermez.|
|K10 · .github/workflows/repository-governance.yml:18, database-integrity.yml:171, shopify-app-deploy.yml:23|A. İş başına 10/45/15 dk. Koru.|Takılan iş uzar.|Yavaş CI iptal olabilir.|Bunlar uygulama zaman aşımı değildir.|
|K11 · tools/queue-observer/service.mjs:9–11,84–126 queueCanaryTick ve :144–152 openTestDatabase|A/E. 5 sn timeout, 24 saat saklama, kalan ≤7×5 sn ise canary_expired. Test DB havuzu 1, bağlantı ve sorgu 2 sn. Koru.|Gözlemci süresi taşar veya iz süresiz kalır.|Son 35 sn yeni gözlem başlayamaz.|Gözetim süresi ham veri saklama süresiyle ilişkili değil.|

## 5 · Zamanlayıcı, kuyruklar, çalışanlar ve teslim

|Kimlik ve kanıt|Değer, tür, gerekçe ve karar|Kaldırırsak|Korursak hangi durumda sorun çıkar|Altında başka hata var mı|
|---|---|---|---|---|
|Q01 · app/routes/internal.refresh.queue-check.ts:2 → R/queue-cron-entry:13–51 handleQueueCronRequest → R/scheduled-queue-check:8–19 runScheduledRefreshCheck|G/A. GET, 32–256 karakter yetki kalıbı, geçerli nesil ve tam rota, sorgu parametresi yok. Tekrar 200 duplicate, eski nesil 409, belirsiz sonuçta yeniden gönderim yok. Koru.|Eski nesil yanlış işi tetikleyebilir.|Nesil değişimi veya belirsiz DB sonucu işi durdurur.|:41 yalnız store ve generation gönderiyor. Bu yoldan sağlayıcı refresh çalıştığı çıkarılamaz.|
|Q02 · contracts/eo-05a-refresh-queue-cron-entry-v1.json:17,29 ve contracts/eo-05a-refresh-scheduled-queue-check-v1.json:10, R/queue-check:50–57 refreshQueueSilence|E/A. Dakikada bir planı, sözleşmede cron_registered=false. Sessizlik >120.000 ms kritik. Koru.|Gözlemci gecikmeyi kaçırır.|120.000 tam değerinde kritik yok. İkinci dakikadaki gecikmiş tekrar yeni uyanış olabilir.|Yerel sözleşme canlı takvim veya tam bir kez teslim kanıtı değil.|
|Q03 · D/refresh-queue-postgres:12–21,28–39 createQueuePostgresClient|A. Bağlantı ve transaction içi lock/statement 1–30.000 ms, havuz 1, idle 10.000 ms. Koru.|Takılan kilit bütün çevrimi etkileyebilir.|Tek bağlantı doluysa bekleme oluşur.|Ayrı sorgu sınırları birleştirilmiş iş deadline sağlamaz.|
|Q04 · R/admission-policy:3,50,53–68,89–126,174–178,209–239 planAdmissions|U/G. Hesap yayma ofseti 0–3.599.999 ms. Ön kabulde en çok 1. Diğer kabulde maxAdmissions, toplam iç+dış claim maxClaims. Aday ve mağaza sayısı maxCandidates ve maxWorkspaces. Beklemeler en çok maxCandidates+maxClaims. Koru.|Tek mağaza veya fazla iş kapasiteyi tüketir.|Düşük yapılandırmada dispatch_limit. Eşleşen kilit sürümü olmadan otomatik serbest bırakma yok.|Bu işlevde geçerli sayılar girdiden gelir. Saatlik ofset cron sıklığı değildir.|
|Q05 · R/daily-refresh:19–31 → R/dataset-write-queue:14–67 createDatasetWriteQueue, dispatch, enqueue|A/G. Varsayılan modül kuyruğu örneğinde aynı anda 1 aktif yazım. Kimlik+fence başına 1 kabul. FIFO bekleme süresi deadlineAt−now. Sayısal bekleyen sayısı üst sınırı görünmüyor. Koru.|Veritabanında eşzamanlı yazma basıncı artar.|Ön iş uzarsa sıradaki süreler dolabilir. Bekleme zamanlayıcısı aktif yazımı kesmez.|Süreçler arası kilit değil. SQL yetkisi ayrıca gerekli. Bekleyen sayısının canlıda büyüdüğü kanıtlanmadı.|
|Q06 · R/chunk-worker:5–28,65–88,108–129 runRefreshChunk|G/A. Pozitif dinamik bütçeler, requestTimeoutMs ≤2.147.483.647. Çağrıdan önce en az istek süresi + finishReserveMs, sonrası en az rezerv. Eksik yanıt veya satır ve bayt taşması geçmez. Timeout unknown. Koru.|Kısmi okuma ve sonucun yanlış kabulü.|Kalan zaman dar ise çağrı gönderilmez. Gönderim sonrası belirsizlikte otomatik tekrar yok.|Süre dolması karşı tarafın hiç işlem yapmadığını kanıtlamaz.|
|Q07 · app/lib/privacy/customer-source-private-request.server.js:6–32 ve app/lib/privacy/customer-source-worker.server.js:8–58 handleCustomerSourceWorkerRequest|G/A. 5 sn ve 1.024 bayt giriş. run için gelecek en çok 45 sn. inspect aynı run deadline alanını almaz. unknown 202. Rota 60 sn. Koru.|Yetkisiz ya da yarım kalmış işlem riski.|Kapsamlı talepler süreye sığmayabilir.|202 tamamlanma kanıtı sayılmamalı.|
|Q08 · M/20261218150000_eo07a_klaviyo_conversion_attribution:262–294 analytics.read_conversions_facts ve M/20261220110000_eo07a_google_search_before_report_limit:9–21|G/U. Her ilişkide LIMIT 20001, 20.000 üstü taşma saptama. facts aşımında SQL 54000, channel intent için channel_intent_range_too_wide. Google SEARCH ilk iki ilişkide limit öncesi ayrılır. Koru.|Bellek büyür. 20.000 ile kesilirse taşma saklanır.|20.001 uygun fact bütün sorguyu durdurur. Y/channel-intent:8 işareti tanır.|20.001 kullanıcıya izinli satır sayısı değil. SEARCH kaynakta kalabilir.|
|Q09 · Aynı M/20261218150000_eo07a_klaviyo_conversion_attribution:275–292, Y/product-funnel:151|G/U. Klaviyo clicks, product intent, intent clicks dizileri veya iç satır toplamı >20.000 ise ilgili dizi boşaltılıyor. Open purchases için dış dizi eşiği 20.000. Koru. İstenen bütünlük eksik veriyi sıfır saymamaktır.|Yalnız ilk 20.001 satır tam sonuç sanılabilir.|SQL düzeyinde taşma ile boşluk bu alanlarda aynı diziye düşebilir.|Somut ayrım kaybı riski var. Raporun gerçek sıfır gösterdiği kanıtlanmadı. Kapsam işaretleri ve sonradan DDL dönüştüren M/20261220140000_eo07a_product_funnel:10–15, M/20261222180000_eo07a_klaviyo_email_click_day:8 ve M/20261222200000_eo07a_google_conversion_advertised_id:10 nedeniyle canlı sonuç ayrıca doğrulanmalı.|
|Q10 · Y/shopify-conversions-delivery:23–36 appEventsSubmit → Y/shopify-initial-report-dispatch:62–116 dispatch → Y/shopify-report-event:76–90 sendShopifyReportEvent|U/G. İstek başına min(kalan,15.000 ms), satırlar sıralı. Yeni claim başına 1 submit, otomatik retry 0. received kaydı atlanır. Eksik önceki kayıt held, makbuz kaybı unconfirmed, ilk received dışı sonuçta durur. Koru.|Aynı satır yeniden gidebilir.|İlk belirsiz satır sonraki satırları bekletir.|Idempotent-Replay yanıt başlığı istemcinin otomatik denediğini göstermez. Tüm teslim yollarına genellenemez.|
|Q11 · R/shopify-order-background-dispatcher:65–87 ve M/20261028201729_eo05a_shopify_order_pending_queue:140–141|G/A. İlk sağlayıcı veya unknown sonucunda aynı partide tekrar ve başka mağazaya geçiş yok. Bekleyen iş kabulünde max_pending_total ve max_pending_per_installation eşikleri dahil durur. Koru.|Bir hata sonrası başka mağazalarda devam ve taşma olabilir.|Erken hata diğer işleri geciktirir.|Bekleyen sayısı sabitlerini canlı konfigürasyon olmadan çıkaramayız.|
|Q12 · M/20261125170837_eo06d_verified_reread_queue:63–68,96|E/U. 7 gün sonrasına yerel takvimle yeniden okuma, uygun tarihe göre tek kayıt LIMIT 1. Koru.|Erken yeniden okuma veya çoklu seçim.|Yoğunlukta gecikme olabilir.|Planlı tekrar okuma ile hatalı yazımı tekrar etme farklı işlemler.|


## Ek · Sayısal konum dizini

Dosya başlığının altındaki :satır kaynak konumunu tamamlar. Önündeki işlev adı en yakın metinsel bildirimdir, iç içe işlevlerde veya modül sabitlerinde kesin çağıran sayılmaz. — modül veya yakalanmamış bildirim. Kategori ilk eşleşmeye göre otomatik verilir. Kod satırındaki değişken adı ve karşılaştırma işareti esas alınır. Kapsam dışında kalan başka kurallar, HTTP durumları ve biçim kontrolleri yanlış pozitif olabilir. SQL dosyaları tarihsel tanım, probe ve test araçları örnek yürütme sınırları olarak yorumlanmalıdır. Bu ekte bağımsız değişiklik kararı yok. Ana tablodaki özel değerlendirme önceliklidir.

|Kod ve varsayılan karar|İşlev|Kaldırma riski|Korumada sorun|Başka hata|
|---|---|---|---|---|
|T · Koru|Zaman, bitiş payı, bekleme|Takılan iş|Yavaş işlem durur|Üst ve alt süre farkı tek başına hata değil|
|Z · Koru|Geçerlilik ve takvim|Eski yetki veya erken silme|Uzun akış süresi dolar|Canlı politika doğrulanmadı|
|B · Koru|Bayt ve zarf|Bellek büyür|Geniş metin reddedilir|D04 dışında giriş öncesi ölçüm her satırda kanıtlanmadı|
|P · Koru|Sayfa ve paket|Kısmi okuma veya taşma|Geniş liste sığmaz|D01–03 özel durumları ayrıca incele|
|K · Koru|İstek, kapasite, tekrar|Yinelenen işlem|Yoğunlukta durur|Sabit sağlayıcı kotası çıkarılamaz|
|V · Koru|Alan, uzunluk, veri tipi|Geçersiz veri|Yeni biçim reddedilir|Şema değişimi ayrıca doğrulanmalı|
|D · Değişiklik yok|Diğer sayısal koşullar|Yerel önkoşul kaybolabilir|Dar kapsam|Tek başına bağımsız sınır kanıtı değildir|

### .github/workflows/database-integrity.yml

```text
—
:171 T timeout-minutes: 45
```

### .github/workflows/repository-governance.yml

```text
—
:18 T timeout-minutes: 10
```

### .github/workflows/shopify-app-deploy.yml

```text
—
:23 T timeout-minutes: 15
```

### app/components/permission-setup-selection.tsx

```text
confirm
:35 V if (accountIds.length < 1 || accountIds.length > (multiple ? 3 : 1)
:46 V const empty = visible.length === 0;
```

### app/components/use-permission-settings.tsx

```text
failed
:155 D try { sessionStorage.setItem("adstable-permission-return", JSON.stringify({feature, owner: requestOwner, until: Date.now() + 600000})); } catch { /* Resume remains available if storage is disabled. */ }
open
:209 D if (!marker || availability[marker.feature as PermissionFeature] !== true || (callbacks.current.externalBusy || callbacks.current.externalLock?.current) || marker.owner !== productOwner || !Number.isSafeInteger(marker.until) || marker.until < Date.now() || marker.until > Date.now() + 600000 || !["google_ads", "meta"].includes(marker.feature)) return;
resumeProvider
:359 V if (uncertain && reply.stage === "select_account" && reply.selection.accounts.length === 0) {
```

### app/entry.server.tsx

```text
—
:11 T const STREAM_TIMEOUT_MS = 5000;
```

### app/lib/database/customer-source-privacy.server.js

```text
bound
:10 V ||snapshot.scope.orders.length>1000||snapshot.scope.orders.some(x=>orderId(x)!==x)||!snapshot.digest?.match(/^[a-f0-9]{64}$/))fail("SNAPSHOT_INVALID");
:11 P for(const [k,n]of [['pages',1000],['references',5000],['links',10000],['orders',5000],['lines',5000],['journeys',5000],['claims',5000],['batches',1000]])if(!Array.isArray(snapshot[k])||snapshot[k].length>n)fail("SNAPSHOT_BOUNDS");
:12 B if(snapshot.pages.reduce((n,p)=>n+p.plainBytes,0)>16777216)fail("SNAPSHOT_BOUNDS");
prepareCustomerSourceRun
:20 P if(response.rows?.length!==1)fail("SNAPSHOT_INVALID");
add
:64 B if(Object.keys(payload).sort().join()!=='records,redacted'||!Array.isArray(payload.records)||payload.records.length!==0||refs.length!==0)fail('REDACTED_PROOF_INVALID');
at
:117 P const noCustomerData=Object.values(artifact).every(rows=>rows.length===0);
completeCustomerSourceRun
:129 P if(r.rows?.length!==1||r.rows[0].result?.status!=='completed')fail("RESULT_INVALID");return freeze(r.rows[0].result);
```

### app/lib/database/dataset-fx-policy.server.js

```text
datasetFxPublicationDate
:9 D if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== day || date.getUTCFullYear() < 1900 || date.getUTCFullYear() > 9995) throw Error("DATASET_FX_DATE_INVALID");
```

### app/lib/database/dataset-fx-resolver.server.js

```text
lookup
:39 P if (result.rows?.length !== 1) fail("READ_INVALID");
fetchRate
:46 T signal?.addEventListener("abort", stop, {once: true}); const timer = setTimeout(stop, Math.max(1, deadlineAt - state.now()));
:50 T if (controller.signal.aborted || state.now() >= deadlineAt || response.status !== 200 || response.redirected || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "")) fail("PROVIDER_UNAVAILABLE");
:56 B bytes += part.value.byteLength; if (bytes > 16384) fail("RESPONSE_BOUNDS"); chunks.push(Buffer.from(part.value));
```

### app/lib/database/dataset-postgres.server.js

```text
createScheduledDatasetPostgresClient
:58 T || typeof timeout !== "string" || !/^\d{1,5}$/.test(timeout) || Number(timeout) < 1 || Number(timeout) > 30000) throw failure();
:60 T config = {connectionString: url.toString(), timeoutMs: Number(timeout), ssl: {ca: SUPABASE_ROOT_CA_2021, rejectUnauthorized: true}};
createGoogleReportLinkPostgresClient
:84 T || typeof timeout !== "string" || !/^\d{1,5}$/.test(timeout) || Number(timeout) < 1 || Number(timeout) > 30000) throw failure();
:86 T config = {connectionString: url.toString(), timeoutMs: Number(timeout), ssl: {ca: SUPABASE_ROOT_CA_2021, rejectUnauthorized: true}};
createBoundedDatasetClient
:105 D const queries = new Map(rpc.map(([sql]) => [sql, Math.max(...[...sql.matchAll(/\$(\d+)/g)].map(x => Number(x[1])))]));
:106 T const pool = poolFactory({...config, max: 1, query_timeout: config.timeoutMs, connectionTimeoutMillis: Math.min(config.timeoutMs, deadlineAt - now()),
:107 T idleTimeoutMillis: 10000, allowExitOnIdle: true, application_name: "adstable-dataset-storage"});
transact
:122 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)", [Math.max(1, Math.min(config.timeoutMs,deadlineAt-now()))+"ms"]);
:124 V if(identity?.length!==1 || identity[0].role!==role || identity[0].profile_ready!==true) throw failure();
```

### app/lib/database/dataset-reconciliation.server.js

```text
prepareDailyDatasetPackages
:61 P export function prepareDailyDatasetPackages({owner,rows,policy,operationId,now,context,maxPackages=1}) {
:62 D if (!Number.isSafeInteger(maxPackages) || maxPackages<1 || maxPackages>20) fail("PACKAGE_LIMIT");
:66 B if (Buffer.byteLength(canonicalSourceJson({write,context}))>1048576) fail("BYTE_LIMIT");
:69 P if (maxPackages===1 || rows.length===0) return [prepare(rows)];
:70 P if (!["klaviyo","google_ads","meta"].includes(owner.provider) || rows.length>maxPackages*200) fail("PACKAGE_LIMIT");
reconcileStoredDatasetSources
:103 D if (!uuid(operationId) || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision > 999999999
stop
:140 P const metaPackaged=scheduled && bound.provider==="meta" && (expectedRevision>0 || projection.rows.length>200);
:141 P if (!metaPackaged && !dailyPackages && !googleDaily && !klaviyoRevision && projection.rows.length > 200) fail("ROW_LIMIT");
:147 P || dailyPackages && !googleDaily && !klaviyoRevision && projection.rows.length===0) return freezeMaturity({status: "held", holds: projection.holds,
:183 D now:new Date(now()).toISOString(),context,maxPackages:20});
:194 D now:new Date(now()).toISOString(),context,maxPackages:metaPackaged?5:1});
:226 V reportValuesChanged: metaPackaged ? receipt.rowCount>0 || receipt.removed>0 : receipt.changes?.length>0,
commitScheduledKlaviyoDailyReport
:244 T contextJson,deadline,ordinal,packages.length])).rows?.[0]?.result;
commitScheduledGoogleDailyReport
:310 T contextJson,deadline,ordinal,packages.length])).rows?.[0]?.result;
```

### app/lib/database/dataset-retention.server.js

```text
prepareDatasetRetentionSweep
:13 T || !(after === "0" || id(after)) || !Number.isInteger(limit) || limit < 1 || limit > 200 || !instant(deadlineAt)
:15 V || typeof auditPolicy.version !== "string" || !auditPolicy.version || auditPolicy.version.length > 128
:17 D || !Number.isInteger(auditPolicy.maxReceipts) || auditPolicy.maxReceipts < 1 || auditPolicy.maxReceipts > 1000) fail("INPUT_INVALID");
createDatasetRetentionRepository
:30 P const r = result.rows?.length === 1 ? result.rows[0].result : null;
```

### app/lib/database/dataset-source-binding.server.js

```text
stop
:39,62 T if (projection.rows.length > 200 || signal?.aborted || now() >= limits.deadlineAt) throw Error("DATASET_BINDING_LIMIT_OR_STOP");
:53 Z try {receipt = (await database.query("select analytics.commit_dataset_empty_retention($1::jsonb,$2::jsonb) as result", [JSON.stringify(source.owner), JSON.stringify(p)])).rows?.[0]?.result;
:58 Z try {readback = (await database.query("select analytics.inspect_dataset_empty_retention($1::jsonb,$2::bigint,$3::uuid) as result", [JSON.stringify(source.owner), p.sources[0].batch_id, p.operationId])).rows?.[0]?.result;} catch {throw Error("DATASET_EMPTY_RETENTION_READ_UNCONFIRMED");}
:67 P const readback = await repository.inspect({owner: source.owner, sourceBatchId: write.body.rows[0].row.source_batch_id, operationId: write.body.operationId});
```

### app/lib/database/dataset-source-reader.server.js

```text
readStoredDatasetSources
:25 P || batches.length < 1 || batches.length > (bound.provider === "klaviyo" ? 22 : bound.provider === "google_ads" ? 41 : 3)
:26 P || !limits || !Number.isInteger(limits.maxPages) || limits.maxPages < 1 || limits.maxPages > 300
:27 P || !Number.isInteger(limits.maxRows) || limits.maxRows < 1 || limits.maxRows > 20000
:28 B || !Number.isInteger(limits.maxBytes) || limits.maxBytes < 1 || limits.maxBytes > 16777216
assertOwner
:49 D || receipt.manifest.counts.pages < 1) fail("RECEIPT_INVALID");
:54 D || receipt.sourceState !== "partial" || !Number.isInteger(read.packageCount) || read.packageCount < 2 || read.packageCount > 20)
:60 P if (context?.rows?.length !== 1 || !hash.test(context.rows[0].snapshot_hash)) fail("CONTEXT_UNAVAILABLE");
:68 V stop(); const stored = await repository.readPages({owner: bound, ...input, after, limit: Math.min(100, receipt.manifest.counts.pages - pages.length)}); stop();
:85 V if ((await repository.readPages({owner: bound, ...input, after, limit: 1})).length) fail("EXTRA_PAGE"); stop();
:128 V if (read.coverage?.length !== 1 || expected?.family !== "ordered_product_events" || expected.state !== "present"
```

### app/lib/database/dataset-source-values.server.js

```text
sourceScalar
:6 V && Object.keys(value).length === 1 && typeof value.jsonNumber === "string") return value.jsonNumber;
sourceText
:10 D export function sourceText(value, {nullable = false, max = 512} = {}) {
:13 V if (typeof v !== "string" || !v.length || v.length > max || /[\x00-\x1f]/.test(v)) fail();
parts
:18 V if (typeof v !== "string" || v.length > 1024) fail();
render
:33 V if (s.length > 128) fail();
```

### app/lib/database/dataset-storage.server.js

```text
text
:57 V function text(value, nullable = false) {return nullable && value === null || typeof value === "string" && value.length > 0 && value.length <= 512 && !/[\x00-\x1f]/.test(value);}
datasetDecimal
:65 V if (typeof value !== "string" || value.length > 128 || !/^(?:0|[1-9][0-9]*)(?:\.[0-9]*[1-9])?$/.test(value)) fail("DECIMAL_INVALID");
validateIdentity
:77 V || !Object.keys(identity.native).length || Object.keys(identity.native).length > 16
:81 V if (table !== "cpd_product_sales_facts" || identity.namespace !== "ordered_product" || Object.keys(identity.native).length !== 1
validateRow
:116 B if (!object(extensions) || Buffer.byteLength(canonicalSourceJson(extensions)) > 16384) fail("EXTENSION_UNREGISTERED");
:137 P || !Array.isArray(extensions.rows) || extensions.rows.length < 1 || extensions.rows.length > KLAVIYO_CLICK_BATCH_SIZE
:148 B || typeof title !== "string" || !title.trim() || Buffer.byteLength(title,"utf8") > 128
:180 V || row.provenance.sources.length > 32) fail("PROVENANCE_INVALID");
:273 B if (Buffer.byteLength(json) > 65536) fail("ROW_TOO_LARGE");
prepareDatasetWrite
:281 P if (bound.provider === "shopify" || !uuid.test(operationId) || !Array.isArray(rows) || rows.length < 1 || rows.length > 200
:295 B if (Buffer.byteLength(canonicalSourceJson(body)) > 1048576) fail("WRITE_TOO_LARGE");
createDatasetStorageRepository
:308 P const row = result?.rows?.length === 1 ? result.rows[0].result : null;
:320 P const receipt = result?.rows?.length === 1 ? result.rows[0].result : null;
:332 P if (result?.rows?.length !== 1) fail("RESULT_INVALID");
prepareDatasetFx
:346 B || !Object.keys(rate.source_reference).length || Buffer.byteLength(canonicalSourceJson(rate.source_reference)) > 16384) fail("FX_INVALID");
```

### app/lib/database/development-conversions-postgres.server.js

```text
openDevelopmentConversionsDatabase
:28 T max: 1, connectionTimeoutMillis: 5_000, query_timeout: 5_000, allowExitOnIdle: true,
```

### app/lib/database/google-acceptance-coordinator-postgres.server.js

```text
—
:76 D const queries=new Map(GOOGLE_ACCEPTANCE_COORDINATOR_RPC.map(([sql])=>[sql,Math.max(0,...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))]));
readGoogleAcceptanceCoordinatorDatabaseConfig
:99 T ||typeof timeout!=="string"||!/^\d{1,5}$/.test(timeout)||Number(timeout)<1||Number(timeout)>30000)throw Error();
:100 T url.search="";return {connectionString:url.toString(),timeoutMs:Number(timeout),ssl:{ca:SUPABASE_ROOT_CA_2021,rejectUnauthorized:true}};
createGoogleAcceptanceCoordinatorPostgresClient
:110 T try{pool=poolFactory({connectionString:c.connectionString,ssl:c.ssl,max:1,query_timeout:c.timeoutMs,
:111 T connectionTimeoutMillis:c.timeoutMs,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:"adstable-google-acceptance-coordinator"});}
:123 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",[`${c.timeoutMs}ms`]);
:125 V if(stopped||closed||identity?.length!==1||identity[0].role!==GOOGLE_ACCEPTANCE_COORDINATOR_ROLE||identity[0].profile_ready!==true)throw failure();
```

### app/lib/database/google-account-selection-repository.server.js

```text
one
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
optional
:16 P if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
```

### app/lib/database/google-daily-product-mapping.server.js

```text
bindGoogleDailyProductMappings
:40 P if (response.rows?.length !== 1 || !Array.isArray(links) || links.length > chunk.length) fail();
:53 P if (result.rows?.length !== 1 || !Object.hasOwn(result.rows[0], "result")) fail();
```

### app/lib/database/google-dataset-source-store.server.js

```text
prepareGooglePackage
:6 K function prepareGooglePackage({owner,attemptId,pages,complete,cipher,policy,limits,now,ordinal=0}) {
prepareGoogleRawDatasetPackages
:18 V if(!Array.isArray(options.pages)||options.pages.length===0)throw Error("GOOGLE_DATASET_PACKAGE_INVALID");
:24 V if(writes.length===20)throw Error("SOURCE_STORE_BOUNDS");
storeGoogleRawDataset
:38 P const binding={...read,dataset,...writes.length>1?{packageCount:writes.length,pageCount:pages.length,
:45 V return writes.length===1?receipts[0]:Object.freeze({...receipts[0],packageReceipts:Object.freeze(receipts)});
storeGooglePackage
:61 P const stored=await repository.readPages({owner,attemptId,ordinal,after:cursor,limit:Math.min(100,write.body.pages.length-seen)});
:75 P const extra=await repository.readPages({owner,attemptId,ordinal,after:cursor,limit:1});if(extra.length)fail();
```

### app/lib/database/google-pmax-history.server.js

```text
—
:7 P export const GOOGLE_PMAX_HISTORY_FIND_SQL="select evidence.find_google_pmax_source_batches($1::jsonb,$2::date,$3::integer) as result";
createGooglePmaxHistoryLoader
:21 P ||Object.values(limits).some(v=>!Number.isSafeInteger(v)||v<1)||limits.maxBatches>10||limits.maxPages>100
:22 T ||limits.maxRows>20000||limits.maxBytes>8388608||limits.maxElapsedMs>120000)fail("INPUT_INVALID");
:34 D ||Object.values(readLimits).some(v=>!Number.isSafeInteger(v)||v<1)))fail("INPUT_INVALID");
check
:43 P try{found=await query(GOOGLE_PMAX_HISTORY_FIND_SQL,[JSON.stringify(bound),businessDate,bounds.maxBatches+1]);}catch{fail("READ_FAILED");}check();
:44 P const result=found?.rows?.length===1?found.rows[0].result:null;
:50 P if(!id(batch?.batchId)||!uuid(batch.attemptId)||batch.ordinal!==0||batchIds.has(batch.batchId)||attempts.has(batch.attemptId)
:53 P const ref={owner:bound,attemptId:batch.attemptId,ordinal:0};
:56 P if(receipt?.batchId!==batch.batchId||! /^[a-f0-9]{64}$/.test(receipt.digest??"")
:59 D ||!Number.isSafeInteger(manifest.counts?.pages)||manifest.counts.pages<1||manifest.counts.pages>100)fail("RECEIPT_INVALID");
:68 P check();const stored=await repository.readPages({...ref,after:cursor,limit:Math.min(100,manifest.counts.pages-seen)});check();
:91 P check();if((await repository.readPages({...ref,after:cursor,limit:1})).length)fail("PAGE_SET_INVALID");check();
```

### app/lib/database/google-report-product-registration.server.js

```text
registerReviewedGoogleReportProduct
:27 T || signal?.aborted || deadlineAt<=now() || deadlineAt>now()+600000) fail("INPUT_INVALID");
:68 P if (response.rows?.length!==1 || receipt?.status!=="registered" || receipt.mappingId!==body.mappingId
googleMappingReader
:77 P if (result.rows?.length === 1 && result.rows[0].result?.status === "not_verified") throw Error("MAPPING_NOT_VERIFIED");
```

### app/lib/database/google-source-postgres.server.js

```text
—
:37 D and pg_catalog.obj_description(p.oid,'pg_proc')='eo07a-pmax-intent-asset-group-v1') as pmax_intent_group_enabled`;
:38 D const queries=new Map(GOOGLE_SOURCE_RPC.map(([sql])=>[sql,Math.max(...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))]));
:61 P and p.oid<>coalesce(to_regprocedure('evidence.find_google_pmax_source_batches(jsonb,date,integer)')::oid,0)
readGoogleSourceDatabaseConfig
:72 T ||typeof timeout!=="string"||!/^\d{1,5}$/.test(timeout)||Number(timeout)<1||Number(timeout)>30000)throw Error();
:73 T url.search="";return {connectionString:url.toString(),timeoutMs:Number(timeout),ssl:{ca:SUPABASE_ROOT_CA_2021,rejectUnauthorized:true}};
createGoogleSourcePostgresClient
:83 D const allowedQueries=datasetMode||historyMode?new Map(rpc.map(([sql])=>[sql,Math.max(...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))])):queries;
:85 D const requiredSignatures=historyMode?[...new Set([...GOOGLE_DATASET_SOURCE_RPC,...GOOGLE_PMAX_HISTORY_RPC].map(x=>x[1]))]
:92 T try{pool=poolFactory({connectionString:c.connectionString,ssl:c.ssl,max:1,query_timeout:c.timeoutMs,
:93 T connectionTimeoutMillis:c.timeoutMs,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:"adstable-google-source"});}
:109 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",[`${c.timeoutMs}ms`]);
:112 V if(stopped||closed||identity?.length!==1||identity[0].role!==GOOGLE_SOURCE_ROLE||identity[0].profile_ready!==true)throw failure();
```

### app/lib/database/identity-authority-repository.server.js

```text
createIdentityAuthorityRepository
:8 P if(!Array.isArray(result?.rows)||result.rows.length>1)throw Error();
```

### app/lib/database/klaviyo-click-product-binding.server.js

```text
bindKlaviyoClickShopifyProducts
:13 P || !Number.isSafeInteger(input.maxPages) || input.maxPages < 1) fail("SCOPE_INVALID");
:36 V || !Array.isArray(products?.nodes) || products.nodes.length > 100
:48 B if (typeof title === "string" && title.trim() && Buffer.byteLength(title, "utf8") <= 128
```

### app/lib/database/klaviyo-dataset-source-store.server.js

```text
prepareKlaviyoRawDatasetPackages
:18 D export function prepareKlaviyoRawDatasetPackages({pages,limits,maxPackages=1,...options}) {
:19 V if (!Array.isArray(pages) || pages.length === 0 ||
:20 D !Number.isInteger(maxPackages) || maxPackages < 1 || maxPackages > 100) throw Error("KLAVIYO_SOURCE_PACKAGE_INVALID");
:21 D if (maxPackages === 1) return [prepareKlaviyoSourcePackage({...options,limits,pages,ordinal:0})];
storeKlaviyoRawProductPackages
:59 D if (typeof guard !== "function" || !Number.isInteger(maxPackages) || maxPackages<2 || maxPackages>20) {
:63 V if (writes.length<2) throw Error("KLAVIYO_SOURCE_PACKAGE_INVALID");
storeKlaviyoSourcePackage
:92 P const stored=await repository.readPages({owner,attemptId,ordinal,after:cursor,limit:Math.min(100,write.body.pages.length-seen)});
:106 P const extra=await repository.readPages({owner,attemptId,ordinal,after:cursor,limit:1});if(extra.length)fail();
```

### app/lib/database/klaviyo-raw-coordinator-postgres.server.js

```text
—
:76 D const queries=new Map(KLAVIYO_RAW_COORDINATOR_RPC.map(([sql])=>[sql,Math.max(0,...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))]));
readKlaviyoRawCoordinatorDatabaseConfig
:99 T ||typeof timeout!=="string"||!/^\d{1,5}$/.test(timeout)||Number(timeout)<1||Number(timeout)>30000)throw Error();
:100 T url.search="";return {connectionString:url.toString(),timeoutMs:Number(timeout),ssl:{ca:SUPABASE_ROOT_CA_2021,rejectUnauthorized:true}};
createKlaviyoRawCoordinatorPostgresClient
:110 T try{pool=poolFactory({connectionString:c.connectionString,ssl:c.ssl,max:1,query_timeout:c.timeoutMs,
:111 T connectionTimeoutMillis:c.timeoutMs,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:"adstable-klaviyo-raw-coordinator"});}
:123 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",[`${c.timeoutMs}ms`]);
:125 V if(stopped||closed||identity?.length!==1||identity[0].role!==KLAVIYO_RAW_COORDINATOR_ROLE||identity[0].profile_ready!==true)throw failure();
```

### app/lib/database/klaviyo-setup-repository.server.js

```text
one
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
optional
:16 P if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
```

### app/lib/database/klaviyo-source-postgres.server.js

```text
—
:58 D const queries=new Map(KLAVIYO_SOURCE_RPC.map(([sql])=>[sql,Math.max(...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))]));
readKlaviyoSourceDatabaseConfig
:86 T ||typeof timeout!=="string"||!/^\d{1,5}$/.test(timeout)||Number(timeout)<1||Number(timeout)>30000)throw Error();
:87 T url.search="";return {connectionString:url.toString(),timeoutMs:Number(timeout),ssl:{ca:SUPABASE_ROOT_CA_2021,rejectUnauthorized:true}};
createKlaviyoSourcePostgresClient
:96 D const allowedQueries=datasetMode?new Map(rpc.map(([sql])=>[sql,Math.max(...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))])):queries;
:103 T try{pool=poolFactory({connectionString:c.connectionString,ssl:c.ssl,max:1,query_timeout:c.timeoutMs,
:104 T connectionTimeoutMillis:c.timeoutMs,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:"adstable-klaviyo-source"});}
:116 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",[`${c.timeoutMs}ms`]);
:118 V if(stopped||closed||identity?.length!==1||identity[0].role!==KLAVIYO_SOURCE_ROLE||identity[0].profile_ready!==true)throw failure();
```

### app/lib/database/klaviyo-spend-repository.server.js

```text
one
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
optional
:16 P if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
configuration
:43 V if (!Array.isArray(raw) || raw.length < 1) {
```

### app/lib/database/maturity-store.server.js

```text
storeMaturityConfiguration
:45 D || !Number.isSafeInteger(limits.maxObservationAgeMs) || limits.maxObservationAgeMs < 1 || limits.maxObservationAgeMs > 60000) fail("OBSERVATION_REQUIRED");
stop
:70 T [JSON.stringify(bound), attemptId, JSON.stringify(payload), new Date(limits.deadlineAt).toISOString()])).rows?.[0]?.result;
:88 K const pages = await repository.readPages({owner: bound, attemptId, ordinal: 0, limit: 2}); stop();
:90 V if (pages.length !== 1 || !id(page.id) || page.family !== family || page.origin !== bound.provider || page.ordinal !== 0
:116 B if (Date.parse(configuration.payload.observedAt) > now() || now() - Date.parse(configuration.payload.observedAt) > 60000) fail("CONFIGURATION_STALE");
:131 V const complete = compatible && projection.holds.length === 0 && source.datasets.every(d => d.receipt.sourceState === "complete");
:145 T [JSON.stringify(bound), JSON.stringify(request), new Date(limits.deadlineAt).toISOString()])).rows?.[0]?.result;
readMaturityConfiguration
:83 B || !Number.isSafeInteger(limits.maxBytes) || limits.maxBytes < 1 || limits.maxBytes > 16777216) fail("INPUT_INVALID");
```

### app/lib/database/meta-account-selection-repository.server.js

```text
one
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
optional
:16 P if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
```

### app/lib/database/meta-dataset-source-store.server.js

```text
storeMetaRawDataset
:25 P const stored=await repository.readPages({owner,attemptId,ordinal:0,after:cursor,limit:Math.min(100,write.body.pages.length-seen)});
:39 P const extra=await repository.readPages({owner,attemptId,ordinal:0,after:cursor,limit:1});if(extra.length)fail();
```

### app/lib/database/meta-intent-product-binding.server.js

```text
—
:8 V const reference = value => typeof value === "string" && value.trim().length > 0 && value.length <= 256
bindMetaIntentShopifyProducts
:36 D || !Array.isArray(input.reviews) || !Number.isSafeInteger(input.maxLookups) || input.maxLookups < 1
```

### app/lib/database/meta-raw-coordinator-postgres.server.js

```text
—
:76 D const queries=new Map(META_RAW_COORDINATOR_RPC.map(([sql])=>[sql,Math.max(0,...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))]));
readMetaRawCoordinatorDatabaseConfig
:99 T ||typeof timeout!=="string"||!/^\d{1,5}$/.test(timeout)||Number(timeout)<1||Number(timeout)>30000)throw Error();
:100 T url.search="";return {connectionString:url.toString(),timeoutMs:Number(timeout),ssl:{ca:SUPABASE_ROOT_CA_2021,rejectUnauthorized:true}};
createMetaRawCoordinatorPostgresClient
:110 T try{pool=poolFactory({connectionString:c.connectionString,ssl:c.ssl,max:1,query_timeout:c.timeoutMs,
:111 T connectionTimeoutMillis:c.timeoutMs,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:"adstable-meta-raw-coordinator"});}
:123 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",[`${c.timeoutMs}ms`]);
:125 V if(stopped||closed||identity?.length!==1||identity[0].role!==META_RAW_COORDINATOR_ROLE||identity[0].profile_ready!==true)throw failure();
```

### app/lib/database/meta-source-postgres.server.js

```text
—
:55 D const queries=new Map(META_SOURCE_RPC.map(([sql])=>[sql,Math.max(...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))]));
readMetaSourceDatabaseConfig
:83 T ||typeof timeout!=="string"||!/^\d{1,5}$/.test(timeout)||Number(timeout)<1||Number(timeout)>30000)throw Error();
:84 T url.search="";return {connectionString:url.toString(),timeoutMs:Number(timeout),ssl:{ca:SUPABASE_ROOT_CA_2021,rejectUnauthorized:true}};
createMetaSourcePostgresClient
:93 D const allowedQueries=datasetMode?new Map(rpc.map(([sql])=>[sql,Math.max(...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))])):queries;
:96 T try{pool=poolFactory({connectionString:c.connectionString,ssl:c.ssl,max:1,query_timeout:c.timeoutMs,
:97 T connectionTimeoutMillis:c.timeoutMs,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:"adstable-meta-source"});}
:109 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",[`${c.timeoutMs}ms`]);
:111 V if(stopped||closed||identity?.length!==1||identity[0].role!==META_SOURCE_ROLE||identity[0].profile_ready!==true)throw failure();
```

### app/lib/database/oauth-transaction-repository.server.js

```text
exactlyOneRow
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
```

### app/lib/database/privacy-lifecycle-repository.server.js

```text
exactlyOneRow
:10 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
```

### app/lib/database/privacy-source-postgres.server.js

```text
—
:26 D const queries=new Map(PRIVACY_SOURCE_RPC.map(([sql])=>[sql,Math.max(...[...sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1])))]));
:30 D (r.rolconnlimit=1 and not r.rolsuper and not r.rolinherit and not r.rolbypassrls and not r.rolcreatedb and not r.rolcreaterole and not r.rolreplication
readPrivacySourceDatabaseConfig
:54 T ||typeof timeout!=="string"||!/^\d{1,5}$/.test(timeout)||Number(timeout)<1||Number(timeout)>30000)throw Error();
:55 T url.search="";return {connectionString:url.toString(),timeoutMs:Number(timeout),ssl:{ca:SUPABASE_ROOT_CA_2021,rejectUnauthorized:true}};
createPrivacySourcePostgresClient
:67 T try{pool=poolFactory({connectionString:c.connectionString,ssl:c.ssl,max:1,query_timeout:c.timeoutMs,
:68 T connectionTimeoutMillis:c.timeoutMs,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:"adstable-privacy-source"});}
:80 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",[`${c.timeoutMs}ms`]);
:82 V if(stopped||closed||identity?.length!==1||identity[0].role!==PRIVACY_SOURCE_ROLE||identity[0].profile_ready!==true)throw failure();
```

### app/lib/database/provider-account-authority-repository.server.js

```text
exactlyOneRow
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
optionalOneRow
:16 P if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
```

### app/lib/database/provider-connection-lifecycle-repository.server.js

```text
one
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
createProviderConnectionLifecycleRepository
:41,57 P if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
```

### app/lib/database/refresh-queue-postgres.server.js

```text
readQueueDatabaseConfig
:19 T || typeof timeout!=="string"||!/^\d{1,5}$/.test(timeout)||Number(timeout)<1||Number(timeout)>30000) throw invalid();
:21 T return {connectionString:url.toString(),timeoutMs:Number(timeout),ssl:{ca:SUPABASE_ROOT_CA_2021,rejectUnauthorized:true}};
createQueuePostgresClient
:28 D const pool=poolFactory({connectionString:config.connectionString,ssl:config.ssl,max:1,
:29 T connectionTimeoutMillis:config.timeoutMs,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:"adstable-refresh-queue"});
:39 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",[`${config.timeoutMs}ms`]);
```

### app/lib/database/refresh-work-repository.server.js

```text
result
:11 P if (!Array.isArray(response?.rows) || response.rows.length !== 1 || !Object.hasOwn(response.rows[0], "result")) throw new Error();
readAdmissionSnapshot
:49 T if(![expectedRevision,queueRevision].every(n=>Number.isSafeInteger(n)&&n>=0)||!Number.isSafeInteger(deadlineAt)||deadlineAt<1||!nextState||!source||!window||typeof partitionId!=="string") throw new Error("REFRESH_WORK_INPUT_INVALID");
:50 T return await result("select operations.commit_refresh_preflight_with_deadline($1::bigint,$2::bigint,$3::jsonb,$4::jsonb,$5::jsonb,$6::text,$7::bigint) as result",
:54,61 T if(![expectedRevision,queueRevision].every(n=>Number.isSafeInteger(n)&&n>=0)||!Number.isSafeInteger(deadlineAt)||deadlineAt<1||!nextState
:57 T return await result("select operations.commit_meta_raw_preflight_with_deadline($1::bigint,$2::bigint,$3::jsonb,$4::jsonb,$5::jsonb,$6::uuid,$7::bigint) as result",
:64 T return await result("select operations.commit_klaviyo_raw_preflight_with_deadline($1::bigint,$2::bigint,$3::jsonb,$4::jsonb,$5::jsonb,$6::uuid,$7::bigint) as result",
:101 B || !Number.isSafeInteger(rows)||rows<0||!Number.isSafeInteger(bytes)||bytes<0
```

### app/lib/database/report-retention-policy.server.js

```text
resolveReportRetentionPolicy
:18 D if (year < 1900 || year > 9995) fail();
:20 D const nextDay = new Date(Date.UTC(year + 3, month - 1, Math.min(day, lastDay)) + 86400000).toISOString().slice(0, 10);
```

### app/lib/database/reporting-currency.server.js

```text
read
:33 P if (r.rows?.length !== 1) fail("READ_INVALID");
:44 P if (r.rows?.length !== 1) fail("RESULT_INVALID");
```

### app/lib/database/runtime-postgres.server.js

```text
readRuntimeDatabaseConfig
:21 V if (typeof raw !== "string" || raw.length === 0) throw invalidConfiguration();
createRuntimePostgresClient
:75 D max: 1,
:76 T idleTimeoutMillis: 10_000,
:77 T connectionTimeoutMillis: 5_000,
```

### app/lib/database/shared-quota-repository.server.js

```text
result
:8 P if(r?.rows?.length!==1||!Object.hasOwn(r.rows[0],"result")) throw Error();
:22 D ||(observed||partial?(!Number.isSafeInteger(feedback.requestedQueryCost)||feedback.requestedQueryCost<0
:23 D ||(observed?(!Number.isSafeInteger(feedback.actualQueryCost)||feedback.actualQueryCost<0||feedback.actualQueryCost>feedback.requestedQueryCost):feedback.actualQueryCost!==null)
:32 K ||[feedback.limit,feedback.remaining,feedback.resetSeconds,feedback.retryAfterSeconds].some(v=>v!==null&&(!Number.isSafeInteger(v)||v<0))) throw new Error("SHARED_QUOTA_INPUT_INVALID");
:65 K if(!Number.isSafeInteger(limit)||limit<1||limit>1000) throw new Error("SHARED_QUOTA_INPUT_INVALID");
```

### app/lib/database/shopify-installation-owner-repository.server.js

```text
createShopifyInstallationOwnerRepository
:10 P if(!Array.isArray(result?.rows)||result.rows.length>1)throw Error();
```

### app/lib/database/shopify-order-queue-repository.server.js

```text
one
:5 P if(!Array.isArray(result?.rows)||result.rows.length!==1)throw Error("SHOPIFY_ORDER_QUEUE_RESULT_INVALID");
```

### app/lib/database/shopify-runtime-repositories.server.js

```text
exactlyOneRow
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
```

### app/lib/database/shopify-session-repository.server.js

```text
booleanResult
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
createShopifySessionRepository
:61 P if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
:64 P return result.rows.length === 0 ? undefined : mapEnvelope(result.rows[0]);
:94 P if (!result || !Array.isArray(result.rows) || result.rows.length > 25) {
```

### app/lib/database/source-evidence-config.server.js

```text
createConfiguredSourceEvidenceCipher
:13 V if(typeof active!=="string"||! /^[1-9][0-9]{0,4}$/.test(active)||Number(active)>32767)fail();
:17 V if(!/^[1-9][0-9]{0,4}$/.test(version)||Number(version)>32767||keys.size>=16
:19 B const key=Buffer.from(value,"base64url");owned.push(key);if(key.length!==32||key.toString("base64url")!==value)fail();keys.set(Number(version),key);
readSourceStoragePolicy
:34 V if(!row||Object.keys(row).sort().join()!=="until,version"||typeof row.version!=="string"||row.version.length<1||row.version.length>128
```

### app/lib/database/source-evidence-store.server.js

```text
canonicalJson
:26 V const take = s => {characters += s.length; if (characters > 16777216) fail("JSON_BOUNDS"); return s;};
visit
:28 D if (++nodes > 100000 || depth > 32) fail("JSON_BOUNDS");
:31 V if (v.length > (encrypted ? 16777216 : 65536) || v.includes("\0")) fail("JSON_BOUNDS");
:43 V if (k.length > 512) fail("JSON_BOUNDS");
createSourceEvidenceCipher
:77 D if (!(keys instanceof Map) || !Number.isInteger(activeVersion) || activeVersion < 1 || activeVersion > 32767
:81 B if (!Number.isInteger(version) || version < 1 || version > 32767 || !Buffer.isBuffer(key) || key.length !== 32) fail("KEYRING_INVALID");
:83 B if (fingerprints.has(fingerprint) || forbiddenKeys.some(v => Buffer.isBuffer(v) && v.length === 32 && timingSafeEqual(v, key))) fail("KEY_REUSE");
:89 B if (bytes.length > 8388608) {bytes.fill(0); fail("JSON_BOUNDS");}
:104 V || page.ciphertext.length > 16777216 || !/^[a-f0-9]{24}$/.test(page.nonce ?? "") || !/^[a-f0-9]{32}$/.test(page.authTag ?? "")) fail("ENVELOPE_INVALID");
:111 B if (bytes.length !== page.plainBytes || createHash("sha256").update(bytes).digest("hex") !== page.payloadHash) fail("ENVELOPE_INVALID");
prepareSourceWrite
:148 K if (!uuid.test(attemptId) || !Number.isSafeInteger(ordinal) || ordinal < 0 || !["complete", "partial", "failed"].includes(sourceState)
:149 B || !instant(now) || !Number.isSafeInteger(limits.maxBytes) || limits.maxBytes < 1 || limits.maxBytes > 16777216
:150 P || !Number.isSafeInteger(limits.maxRows) || limits.maxRows < 1 || limits.maxRows > 1000
single
:227 P if (result?.rows?.length !== 1 || !object(result.rows[0].result)) fail("RESULT_INVALID");
commit
:250 D ||(multipart&&(!Number.isInteger(read.packageCount)||read.packageCount<2||read.packageCount>20||write.ordinal>=read.packageCount
:251 P ||!Number.isInteger(read.pageCount)||read.pageCount<1||read.pageCount>300||!Number.isInteger(read.recordCount)||read.recordCount<0||read.recordCount>20000
:262 D ||(multipart&&(!Number.isInteger(read.packageCount)||read.packageCount<2||read.packageCount>20
:292 P ?"select evidence.commit_source_batch($1::jsonb,$2::uuid,$3::integer,$4::jsonb) as result"
:318 K if (!uuid.test(attemptId) || !Number.isSafeInteger(ordinal) || ordinal < 0) fail("INPUT_INVALID");
:324 K if (!uuid.test(attemptId) || !Number.isSafeInteger(ordinal) || ordinal < 0 || !(after === "0" || id(after))
:325 D || !Number.isInteger(limit) || limit < 1 || limit > 100) fail("INPUT_INVALID");
:329 P if (result?.rows?.length !== 1 || !Array.isArray(result.rows[0].result) || result.rows[0].result.length > limit) fail("RESULT_INVALID");
```

### app/lib/database/source-retention-policy.server.js

```text
—
:3 Z export const SOURCE_RETENTION_DAYS = Object.freeze({claim:90,identity:90,metadata:365,order:90,raw:90});
resolveSourceRetentionDurationPolicy
:17 D try{return Object.freeze(Object.fromEntries(Object.entries(p.days).map(([kind,days])=>[kind,Object.freeze({version:p.version,until:new Date(Date.parse(recordedAt)+days*86400000).toISOString()})])));}catch{fail();}
```

### app/lib/database/source-retention.server.js

```text
prepareSourceRetentionSweep
:15 T ||!(after==='0'||id(after))||!Number.isInteger(limit)||limit<1||limit>1000||!instant(deadlineAt)
:17 V ||typeof auditPolicy.version!=='string'||auditPolicy.version.length<1||auditPolicy.version.length>128
:19 D ||auditPolicy.maxReceipts<1||auditPolicy.maxReceipts>1000)fail('INPUT_INVALID');
createSourceRetentionRepository
:32 P const r=result.rows?.length===1?result.rows[0].result:null;
:36 D ||r.scanned>plan.limit||r.held+r.deleted!==r.scanned||r.linksDeleted>1000||typeof r.digest!=='string'||!/^[a-f0-9]{64}$/.test(r.digest)
:46 P const r=response.rows?.length===1?response.rows[0].result:null;
```

### app/lib/database/source-rule-store.server.js

```text
single
:12 P function single(result){if(result?.rows?.length!==1||!result.rows[0].result)fail("RESULT_INVALID");return result.rows[0].result;}
proposalInput
:17 D ||!Number.isSafeInteger(p.maxObservationAgeMs)||p.maxObservationAgeMs<1||p.maxObservationAgeMs>86400000)fail("PROPOSAL_INVALID");
createSourceRuleRepository
:46 V ||!Array.isArray(snapshot.references)||snapshot.references.length>32||!Array.isArray(snapshot.pages)
:47 B ||snapshot.pages.reduce((n,p)=>n+p.plainBytes,0)>16711680
:59 T if(!instant(deadlineAt)||Date.parse(deadlineAt)<=time||Date.parse(deadlineAt)>time+600000
:60 V ||!policy||Object.keys(policy).sort().join()!=="until,version"||typeof policy.version!=="string"||policy.version.length<1||policy.version.length>128
```

### app/lib/database/token-vault-repository.server.js

```text
exactlyOneRow
:9 P if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
optionalOneRow
:16 P if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
```

### app/lib/database/verified-mapping-store.server.js

```text
single
:14 P function single(result){if(result?.rows?.length!==1||!result.rows[0].result)fail("RESULT_INVALID");return result.rows[0].result;}
validate
:52 P ||!id(snapshot.sourceBatchId)||!uuid(snapshot.sourceCommitId)||!hash(snapshot.sourceDigest)||!Array.isArray(snapshot.references)||snapshot.references.length<2||snapshot.references.length>100
:53 V ||!Array.isArray(snapshot.pages)||snapshot.pages.length<1||snapshot.pages.length>100
:54 B ||Buffer.byteLength(JSON.stringify(snapshot))>34000000)fail("SNAPSHOT_INVALID");
:63 D ||!Number.isSafeInteger(age)||age<1||age>86400000||now-completed>=age)fail("STALE");
:66 P if(!id(page.id)||pages.has(page.id)||!uuid(page.attemptId)||!Number.isSafeInteger(page.batchOrdinal)||page.batchOrdinal<0
:67 B ||!Number.isSafeInteger(page.plainBytes)||(bytes+=page.plainBytes)>16777216||page.plainBytes<1||!future(page.retainUntil,now))fail("EVIDENCE_BOUNDS");
load
:119 B ||Object.keys(input.identity).sort().join()!=="accountId,context,nativeId,provider"||Buffer.byteLength(canonicalSourceJson(input.identity))>8192)fail("INPUT_INVALID");}
:130 T const end=Date.parse(deadlineAt),until=Date.parse(policy?.until);if(!Number.isFinite(end)||end<=time||end>time+600000||!Number.isFinite(until)||until<=time||until>s.expiresAt
:131 V ||typeof policy?.version!=="string"||!policy.version.length||policy.version.length>128||Object.keys(policy).sort().join()!=="until,version")fail("POLICY_INVALID");
```

### app/lib/oauth/combined-setup-accounts.server.js

```text
reconcile
:87 V if (before.status === "connected" && (accounts.length < 1 || accounts.length > 3
select
:109 V : input.selectedAccountIds.length === 1 ? input.selectedAccountIds[0] : null;
:122 D if (after.status === "pending_account_selection" && !(receipt.connectedAccountCount > 1)) {
:134 V || !Array.isArray(persisted.accounts) || persisted.accounts.length < 1 || persisted.accounts.length > 3
:136 V || !finishing && (persisted.accounts.length !== 1 || persisted.accounts[0].id !== input.selectedAccountIds[0])) {
```

### app/lib/oauth/combined-setup-assets.server.js

```text
createCombinedSetupAssetAccess
:28 T fetchFn = fetch, now = () => new Date(), maxPages = 100, maxRows = 10000, maxElapsedMs = 120000} = {}) {
:32 P || maxPages < 1 || maxPages > 1000 || maxRows < 1 || maxRows > 100000
:33 T || maxElapsedMs < 1 || maxElapsedMs > 600000) fail("COMBINED_ASSET_CONFIG_INVALID");
account
:113 V if (!Array.isArray(products) || products.length > 1 || products.some(p => typeof p?.name !== "string"
:120 T credentialDeadline = Date.parse(current.tokenSet.expires_at) - 60000;
member
:155 V if (adAccount ? !/^act_[1-9][0-9]{0,29}$/.test(record?.id ?? "")
:165 P || !next || next.length > 4096 || cursors.has(next)) fail("COMBINED_ASSET_CURSOR_INVALID");
:177 V if (!Array.isArray(sample.data) || sample.data.length > 1
:191 T const completed = clock(), expires = Math.min(started + 600000, credentialDeadline);
```

### app/lib/oauth/google-identity-credential.server.js

```text
stampGoogleIdentityCredential
:13 Z if (!Number.isInteger(tokenSet.expires_in) || tokenSet.expires_in < 1 || tokenSet.expires_in > 86400) {
inspectGoogleIdentityCredential
:34 Z || tokenSet.expires_in < 1 || tokenSet.expires_in > 86400
:38 Z return Object.freeze({needsRefresh: expires - current <= 60000});
```

### app/lib/oauth/google-oauth-runtime.server.js

```text
—
:33 D const MAX_SELECTION = 3;
selectedAdvertisers
:64 V || selectedIds.length < 1
discoverWithCredential
:141 V if (advertisers.length < 1) throw new Error("GOOGLE_ADS_ENABLED_CUSTOMERS_EMPTY");
:198,301 V if (advertisers.length < 1) {
:516 Z expiresAt: new Date(now().valueOf() + 60_000).toISOString(),
```

### app/lib/oauth/identity-permission-preflight.server.js

```text
—
:16 T const MAX_AGE_MS = 10 * 60 * 1000;
exactString
:23 D function exactString(value, maximum = 255) {
:24 V return typeof value === "string" && value.length > 0 && value.length <= maximum
normalizedScopes
:101 V if (!Array.isArray(value) || value.length > 100
```

### app/lib/oauth/klaviyo-oauth-runtime.server.js

```text
normalizeKlaviyoEstimatedSpend
:28 D if (!Number.isFinite(amount) || amount < 0 || amount > 99999999.99) {
selectKlaviyoAccount
:35 V if (!Array.isArray(accounts) || typeof accountId !== "string" || accountId.length < 1) {
discoverConnectedCredential
:546 Z expiresAt: new Date(new Date(verifiedAt).valueOf() + 60_000).toISOString(),
```

### app/lib/oauth/meta-oauth-runtime.server.js

```text
—
:33 D const MAX_SELECTION = 3;
selectedAdvertisers
:54 V || selectedIds.length < 1
discoverWithCredential
:118 D Date.parse(grant.verifiedAt) + 600000)).toISOString();
:151 V if (typeof stored?.access_token !== "string" || stored.access_token.length < 1) {
:441 Z expiresAt: new Date(now().valueOf() + 60_000).toISOString(),
```

### app/lib/oauth/oauth-permission-profile.server.js

```text
oauthPermissionProfileFromState
:54 V if (typeof state !== "string" || state.length < 1 || state.length > 128) throw new OAuthPermissionProfileError("OAUTH_STATE_INVALID");
:57 V if (state.length > 55) identityOAuthBindingFromState(provider, state);
identityOAuthBindingFromState
:63 V if (typeof state !== "string" || state.length > 128) throw new OAuthPermissionProfileError("OAUTH_IDENTITY_BINDING_INVALID");
validateIdentityOAuthGrantedScopes
:81 V if (!values || values.length < 1 || values.length > 100
:82 V || values.some(value => typeof value !== "string" || !value || value.length > 200 || /\s/.test(value))
```

### app/lib/oauth/oauth-transaction.server.js

```text
bytes32
:52 B if (!Buffer.isBuffer(value) || value.length !== 32) {
createOAuthTransactionBoundary
:204 V if (typeof state !== "string" || state.length < 43 || state.length > 128) {
:254 V if (typeof code !== "string" || code.length < 1 || code.length > 4096) {
```

### app/lib/oauth/provider-account-authority.server.js

```text
—
:9 T const MAX_EVIDENCE_AGE_MS = 10 * 60 * 1000;
:10 D const MAX_EVIDENCE_ACCOUNTS = 1000;
trimmed
:33 D function trimmed(value, code, maximum = 255) {
:36 V || value.length < 1
optionalTrimmed
:45 D function optionalTrimmed(value, code, maximum = 255) {
scopes
:60 V if (!Array.isArray(values) || values.length < 1 || values.length > 100) {
verifiedEvidence
:154 V || value.accounts.length < 1
:168 V if (expectedProvider === "klaviyo" && normalizedAccounts.length !== 1) {
selectedAccounts
:194 V || selectedIds.length < 1
:195 V || selectedIds.length > 3
```

### app/lib/oauth/provider-connection-lifecycle.server.js

```text
—
:12 T const MAX_EVIDENCE_AGE_MS = 10 * 60 * 1000;
text
:45 D function text(value, code, maximum = 255) {
:47 V typeof value !== "string" || value.length < 1
scopes
:80 V if (!Array.isArray(values) || values.length < 1 || values.length > 100) {
reconnectSelection
:135 V accounts.length < 1 || accounts.length > 3
:140 V if (accounts.length !== 1 || evidence.reportingAccountId != null) {
```

### app/lib/oauth/token-envelope.server.js

```text
requiredBuffer
:37 B if (length === null ? buffer.length === 0 : buffer.length !== length) {
decodeKey
:48 V if (key.length !== 32) {
readProviderTokenKeyring
:72 D if (!Number.isSafeInteger(activeVersion) || activeVersion < 1 || activeVersion > 32767) {
:84 D if (version > 32767 || keys.has(version)) {
createTokenEnvelopeCipher
:169 D if (!Number.isSafeInteger(keyVersion) || keyVersion < 1 || keyVersion > 32767) {
```

### app/lib/oauth/token-vault.server.js

```text
tokenSetJson
:60 V serialized.length < 2
:61 V || serialized.length > 65536
assertReady
:269 V if (!Array.isArray(accounts) || accounts.length < 1 || accounts.length > 1000
```

### app/lib/privacy/customer-source-private-request.server.js

```text
cancel
:32 T ||Date.parse(input.deadlineAt)>now()+45000))return stop(400,"request_contract_invalid");
```

### app/lib/privacy/customer-source-worker.server.js

```text
handleCustomerSourceWorkerRequest
:30 T const reserved=(await query(reserve,[input.operationId,input.deadlineAt])).rows?.[0]?.result;
:39 V if(sql==="select privacy.complete_customer_source_run($1::uuid,$2::text,$3::jsonb,$4::text) as result"&&args.length===4&&args[3]===null){
```

### app/lib/providers/candidate-prewrite.server.js

```text
reviewRefreshCandidatePrewrite
:87 P observedEmpty:rows.length===0,counts:{sourceRows:rows.length,candidates:batch.candidates.length,
reviewRefreshCandidatePrewriteCurrent
:110 V ||(scope.provider==="klaviyo"?(row.reportingAccountId!==null||row.accounts?.length!==1||row.accounts[0].id!==scope.accountId)
```

### app/lib/providers/catalog-shopify-candidate.server.js

```text
checkedCatalogSourceRule
:13 V || rule.source_reference.length > 2048) fail("RULE_INVALID");
```

### app/lib/providers/common-adapter.server.d.ts

```text
AdapterContractError
:171 K maximum_attempts_per_page?: 1;
```

### app/lib/providers/common-adapter.server.js

```text
sanitizeProviderEvidence
:183 B const maxBytes = options.maxBytes ?? 65_536;
:184 B if (!Number.isInteger(maxBytes) || maxBytes < 1) {
validateCommonAdapterRequest
:260 V if (!Array.isArray(request.requested_metrics) || request.requested_metrics.length === 0) {
validateCanonicalFunnelFact
:398 V if (extras.length > 0) {
normalizeClassifiedError
:467 T classification.retry_after_ms >= 0
runCommonAdapterOperation
:493 D const maximumPages = limits.maximum_pages ?? 100;
:494 P const maximumRows = limits.maximum_rows ?? 100_000;
:495 T const maximumElapsedMs = limits.maximum_elapsed_ms ?? 120_000;
:496 K const maximumAttemptsPerPage = limits.maximum_attempts_per_page ?? 1;
:497 T const baseDelayMs = limits.base_delay_ms ?? 250;
:498 T const maximumDelayMs = limits.maximum_delay_ms ?? 30_000;
:511 K if (maximumAttemptsPerPage !== 1) {
:512 K fail("REQUEST_CONTRACT_INVALID", "Automatic provider retries are forbidden; maximum_attempts_per_page must be 1");
:521 K let totalAttempts = 0;
:541,696 T elapsed_ms: Math.max(0, now() - startedAt),
:572 K totalAttempts += 1;
:597,601 B maxBytes: limits.maximum_evidence_bytes ?? 65_536,
```

### app/lib/providers/google-account-discovery.server.js

```text
—
:7 D const MAX_DISCOVERED_ACCOUNTS = 1000;
accountName
:39 V if (typeof value === "string" && value.trim().length > 0) {
normalizeStatus
:46 V return typeof value === "string" && value.length <= 100 ? value : null;
normalizedAccount
:64 V typeof value?.timeZone === "string" && value.timeZone.length <= 100
discoverGoogleAdsAccounts
:89 V if (accessible.customers.length < 1) {
:144 D if (accounts.size < 1) {
```

### app/lib/providers/google-ads-rest.server.js

```text
restRequestFailure
:62 V && Array.isArray(failureDetails) && failureDetails.length > 0
:63 V && failureDetails.every(detail => Array.isArray(detail?.errors) && detail.errors.length > 0
:65 V && Object.keys(item.errorCode).length === 1
nonEmpty
:91 D function nonEmpty(value, code, maximum = 4096) {
:94 V || value.length < 1
optionalNonEmpty
:103 D function optionalNonEmpty(value, code, maximum = 4096) {
publicProviderError
:179 V return typeof status === "string" && status.length <= 100 ? status : null;
normalizedTokenSet
:231 Z if (!Number.isSafeInteger(expiresIn) || expiresIn < 1 || expiresIn > 86400) {
:238 B typeof payload?.refresh_token === "string" && payload.refresh_token.length > 0
createGoogleAdsRestClient
:441 D query: nonEmpty(query, "GOOGLE_ADS_QUERY_REQUIRED", 100000),
```

### app/lib/providers/google-identity-collection.server.js

```text
collectGoogleIdentitySource
:26 P fetchFn = fetch, now = () => new Date(), signal, maxPages = 100, maxRows = 10000,
:27 T maxLinkPages = 100, maxLinks = 10000, maxElapsedMs = 120000, sourceRules, dailyIdentities, withShopify,captureSource=false} = {}) {
:28 V if (!positiveInt64(merchantId) || typeof developerToken !== "string" || !developerToken || developerToken.length > 256
:31 P || maxPages < 1 || maxPages > 1000 || maxLinkPages < 1 || maxLinkPages > 1000
:32 P || maxRows < 1 || maxRows > 100000 || maxLinks < 1 || maxLinks > 100000
:33 T || maxElapsedMs < 1 || maxElapsedMs > 600000||typeof captureSource!=="boolean") fail("GOOGLE_IDENTITY_COLLECTION_INPUT_INVALID");
```

### app/lib/providers/google-live-evidence.server.js

```text
—
:15 D const MAX_PAGES_PER_FAMILY = 20;
:16 P const MAX_ROWS_PER_FAMILY = 50_000;
valueState
:175 V if (Array.isArray(value)) return value.length === 0 ? "empty" : "present";
:177 V if (value.length === 0) return "empty";
readCompleteFamily
:260 P if (typeof pageToken !== "string" || pageToken.length < 1 || cursors.has(pageToken)) {
:275 P observation_state: rows.length === 0
```

### app/lib/providers/google-merchant-account-link.server.js

```text
limits
:33 P && Number.isSafeInteger(rows) && rows >= 1 && rows <= 100000;
readGoogleMerchantAccountLink
:38 P maxPages = 100, maxLinks = 10000, signal,captureSource=false} = {}) {
:68 P if (typeof next !== "string" || !next || next !== next.trim() || next.length > 4096) fail("GOOGLE_MERCHANT_LINK_CURSOR_INVALID");
:73 V const result=freeze({state: matches.length === 1 ? "confirmed" : matches.length ? "ambiguous" : "not_observed",
:75 V link: matches.length === 1 ? matches[0] : null, authorizes_activation: false});
currentContext
:92 V || /[\s\u007f]/.test(current.tokenSet.access_token) || current.tokenSet.access_token.length > 4096) fail("GOOGLE_MERCHANT_LINK_CREDENTIAL_INVALID");
readLinkedMerchantProductIdentitySnapshot
:104 P fetchFn = fetch, now = () => new Date(), signal, maxPages = 100, maxRows = 10000,
:105 T maxLinkPages = 100, maxLinks = 10000, maxElapsedMs = 120000} = {}) {
:108 T || developerToken.length > 256 || !Number.isSafeInteger(maxElapsedMs) || maxElapsedMs < 1
:109 T || maxElapsedMs > 600000 || !limits(maxPages, maxRows) || !limits(maxLinkPages, maxLinks)) fail("GOOGLE_MERCHANT_LINK_INPUT_INVALID");
```

### app/lib/providers/google-merchant-discovery.server.js

```text
—
:17 T const limits = Object.freeze({timeoutMs: 20000, readTimeoutMs: 5000, maxBytes: 1048576, maxLinks: 1000});
readGoogleMerchantDiscoveryPlan
:29 B if (typeof raw !== "string" || Buffer.byteLength(raw) > 4096 || !Number.isSafeInteger(now)) fail("configuration_required");
:42 Z || Date.parse(plan.expiresAt) <= now || Date.parse(plan.expiresAt) > now + 900000) fail("configuration_required");
cancel
:86 B if (bytes > (tokenResponse ? 65536 : limits.maxBytes)) {cancel(); fail("response_limit");}
:101 V if (!(typeof count === "string" && /^[0-9]{1,19}$/.test(count)
:102 D || Number.isSafeInteger(count) && count >= 0)) fail("response_invalid");
discoverGoogleMerchantLinks
:164 D return {status: "observed", complete: true, has_linked_merchant: links.link_count > 0, ...links, ...boundary};
current
:190 V || !Array.isArray(before.accounts) || before.accounts.length > 3
:198 V || typeof token.refresh_token !== "string" || !token.refresh_token || token.refresh_token.length > 16384
unchanged
:221 D for (const [key, max] of [["access_token", 4096], ["refresh_token", 16384]]) {
```

### app/lib/providers/google-pd-composition.server.js

```text
composeGooglePdLeaf
:83 P performance.rows.length > 1 || conversions.rows.length > 20_000) return rejected("source_grain_or_bound_invalid");
:84 P if (performance.rows.length + conversions.rows.length === 0) return rejected("leaf_not_observed");
assign
:125 V const complete = values.length > 0 && values.every(value => value !== null);
:131 V values.length > 0 && !complete);
```

### app/lib/providers/google-pd-native-metadata.server.js

```text
readGooglePdNativeMetadata
:16 B || typeof timezone !== "string" || !timezone || !["maxPages", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits?.[k]) && limits[k] > 0)
:17 P || limits.maxPages > 20 || limits.maxRows > 20_000) fail();
:38 V if (typeof next !== "string" || next.length > 4096 || seen.has(next)) fail();
:42 P if (family === "account" && (rows.length !== 1 || rows[0].customer?.id !== accountId
```

### app/lib/providers/google-pd-orchestration.server.js

```text
—
:13 V const text = v => typeof v === "string" && v.length > 0 && v === v.trim();
composeGooglePdSnapshot
:42 P || p.rows.length > 20_000 || !Array.isArray(p.evidence?.page_spans))) return blocked("source_family_or_completeness_invalid");
```

### app/lib/providers/google-pmax-source-links.server.js

```text
—
:4 V const text = v => typeof v === "string" && v.length > 0 && v === v.trim();
fullBusinessDay
:22 D const a = parts(start), b = parts(end), next = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
buildGooglePmaxSourceLinks
:36 P || !text(timezone) || ![pdRows, productRows, saleRows].every(v => Array.isArray(v) && v.length <= 20_000)) {
tick
:44 D const tick = () => {if (++checks > 1_000_000) throw new GoogleReportingError("GOOGLE_PMAX_SOURCE_WORK_BOUND_EXCEEDED", "PMax membership work bound exceeded");};
:57 V && listingEvidence.snapshots.length <= 20_000 && listingEvidence.timezone === timezone
link
:88 P || s.rows.length > 20_000 || !s.rows.length
:94 V if (matches.length !== 1) return {...result, reason: "advertised_product_context_missing_or_ambiguous"};
:108 V return dimensions.some(d => {tick(); return !d || Object.keys(d).length !== 1
:118 V if (refs.length !== 1) return {...result, channel_type: "Unclassified Channel", channel_id: null,
```

### app/lib/providers/google-product-identity-reader.server.js

```text
readMerchantProductSourceSnapshot
:58 P fetchFn = fetch, maxPages = 100, maxRows = 10000, signal,captureSource=false} = {}) {
:61 P if (typeof fetchFn !== "function" || !Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 1000
:62 P || !Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 100000||typeof captureSource!=="boolean") fail("MERCHANT_IDENTITY_LIMIT_INVALID");
:70 P endpoint.searchParams.set("pageSize", "1000");
readMerchantProductIdentitySnapshot
:119 P fetchFn = fetch, maxPages = 100, maxRows = 10000, signal} = {}) {
matchMerchantProductIdentity
:140 V return freeze({state: matches.length === 1 ? "exact_source_record" : matches.length ? "ambiguous" : "unresolved",
:141 V record: matches.length === 1 ? matches[0] : null, provider_link_verified: false,
```

### app/lib/providers/google-product-sales.server.js

```text
projectGoogleProductSales
:34 D if (span.page_index !== index || span.row_start !== covered || !Number.isSafeInteger(span.row_count) || span.row_count < 0
:38 P if (covered !== page.rows.length || spans.length !== page.evidence.page_count || spans.length < 1) fail();
```

### app/lib/providers/google-raw-projection.server.js

```text
parseGoogleRawJson
:8 B if(typeof text!=="string"||Buffer.byteLength(text)>16777216)fail();
value
:12 D function value(depth){if(++nodes>100000||depth>32)fail();ws();const c=text[at];
:20 V if(!token||token.length>1024)fail();at+=token.length;const out={jsonNumber:token};numbers.add(out);return out;
projectGoogleRawPage
:39 V if(v!==null&&(!Array.isArray(v)||v.length>64||v.some(x=>typeof x!=="string"||!/^[A-Z][A-Z_]{0,63}$/.test(x))))fail();
```

### app/lib/providers/google-reporting-authority.server.js

```text
connectedReportingAccount
:47 V if (typeof selected.timezone !== "string" || selected.timezone.length < 1) {
prepareEvidenceExecution
:98 V || stored.refresh_token.length < 1
collect
:136 P for (let pageNumber = 0; pageNumber < (bounds?.maxPages ?? 20); pageNumber++) {
:156 P if (rows.length > 20_000) throw new GoogleReportingError("GOOGLE_REPORTING_ROW_LIMIT_EXCEEDED", "Google row limit exceeded");
:162 P if (typeof page.next_cursor !== "string" || page.next_cursor.length < 1 || page.next_cursor.length > 4096) {
:175 T signal, maxElapsedMs = 120000, ...extra}) {
:176 B if (Object.keys(extra).length || !limits || !["maxPages", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits[k]) && limits[k] > 0)
:177 P || limits.maxPages > 20 || limits.maxRows > 20_000 || dateWindow?.start !== dateWindow?.end) {
check
:216,253,291 B || !["maxPages", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits[k]) && limits[k] > 0)
:217 P || limits.maxPages > 20 || limits.maxRows > 20_000) {
:228 B if (sourceBounds.maxRows < 0 || sourceBounds.maxBytes <= 0) throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
:231 B maxBytes: sourceBounds.maxBytes - Buffer.byteLength(JSON.stringify(performance), "utf8")};
:232 B if (remaining.maxBytes <= 0) throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
:235 B maxBytes: remaining.maxBytes - Buffer.byteLength(JSON.stringify(conversions), "utf8")};
:236 B if (nativeMetadata && (afterBounds.maxRows < 1 || afterBounds.maxBytes <= 0)) throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
:250 T async readSearchSourceEvidenceSnapshot({installationAuthority, dateWindow, limits = null, signal, maxElapsedMs = 120000}) {
:254,292 P || limits.maxPages > 20 || limits.maxRows > 20_000 || dateWindow?.start !== dateWindow?.end))
:287 T async readShoppingSourceEvidenceSnapshot({installationAuthority, dateWindow, limits = null, signal, maxElapsedMs = 120000}) {
```

### app/lib/providers/google-reporting.server.js

```text
requireString
:78 D function requireString(value, code, maximum = 8192) {
:81 V || value.length < 1
fetchGoogleReportingPage
:351 P observation_state: rows.length === 0
mapGooglePdMetrics
:403 D if (metric === "spend_value") value /= 1_000_000;
optionalId
:415 V return typeof value === "string" && value.length > 0 ? value : null;
includedLeafMatches
:528 V if (Array.isArray(dimensions) && dimensions.length > 0) {
resolvePmaxSaleChannel
:603 V || snapshot.tree_hash.length < 1
```

### app/lib/providers/google-source-candidates.server.js

```text
scopeOf
:24 V || typeof value.platform_account_id !== "string" || !/^[1-9][0-9]{0,18}$/.test(value.platform_account_id)
createGoogleCandidateSourceRuleLoader
:42 V if (!Array.isArray(rules) || rules.length > 10000) fail("GOOGLE_SOURCE_CANDIDATE_RULES_INVALID");
verifyGoogleMerchantSourceCandidates
:61 P maxRows = 10000} = {}) {
:69 P if (!Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 100000 || source?.complete !== true
```

### app/lib/providers/google-source-links.server.js

```text
—
:3 V const text = value => typeof value === "string" && value.length > 0 && value.length <= 8192
links
:49 D reason = "pmax_asset_group_reference_pending_item_10_11";
:53 V if (candidates.length > 1) {
:58 V } else if (candidates.length === 0) {
```

### app/lib/providers/google-source-write.server.js

```text
prepareGoogleIdentitySourceWrite
:35 V if(linkRefs.length<2)throw Error("GOOGLE_SOURCE_LINK_EVIDENCE_REQUIRED");
```

### app/lib/providers/identity-read-deadline.server.js

```text
runIdentityReadDeadline
:8 T export async function runIdentityReadDeadline({signal, timeoutMs = 120000, run} = {}) {
:9 T if (typeof run !== "function" || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 600000
```

### app/lib/providers/identity-runtime-authority.server.js

```text
scopes
:23 V if (!Array.isArray(value) || !value.length || value.length > 100
:24 V || value.some(v => typeof v !== "string" || !v || v.length > 200 || /\s/.test(v))
selectAccount
:29 V if (!Array.isArray(connection.accounts) || connection.accounts.length > 3
:32 V ? connection.accounts.length === 1 && connection.reportingAccountId === null && connection.accounts[0]
:36 V || typeof account.id !== "string" || !account.id || account.id.length > 256 || /\s/.test(account.id)
read
:96 V || tokenSet.access_token.length > (provider === "klaviyo" ? 16384 : 4096)
:108 D if (!Number.isFinite(expiry) || expiry <= time.valueOf() + 60000) fail("IDENTITY_RUNTIME_CREDENTIAL_REFRESH_REQUIRED");
```

### app/lib/providers/klaviyo-api.server.js

```text
nonEmpty
:27 D function nonEmpty(value, code, maximum = 4096) {
:29 V typeof value !== "string" || value.length < 1 || value.length > maximum
providerError
:67 V return typeof value === "string" && value.length <= 100 ? value : null;
scopesOf
:75 V (entry) => typeof entry === "string" && entry.length > 0 && entry.length <= 200,
nativeTokenScopes
:150 V if (values.length > 100 || values.some(scope => scope.length > 200) || new Set(values).size !== values.length) {
normalizedTokenSet
:157 B const accessToken = nonEmpty(payload?.access_token, "KLAVIYO_ACCESS_TOKEN_MISSING", 16384);
:158 B const refreshToken = nonEmpty(payload?.refresh_token, "KLAVIYO_REFRESH_TOKEN_MISSING", 16384);
:164 Z if (!Number.isSafeInteger(expiresIn) || expiresIn < 1 || expiresIn > 86400) {
klaviyoTokenRequiresRefresh
:203 D minimumValidityMs = 60_000,
refreshKlaviyoAccessToken
:252 D refresh_token: nonEmpty(refreshToken, "KLAVIYO_REFRESH_TOKEN_REQUIRED", 16384),
discoverKlaviyoAccount
:290 B if (!Array.isArray(payload.data) || payload.data.length !== 1) {
revokeKlaviyoAuthorization
:357 D token: nonEmpty(refreshToken, "KLAVIYO_REFRESH_TOKEN_REQUIRED", 16384),
```

### app/lib/providers/klaviyo-attributed-interaction.server.js

```text
projectEvent
:24 V if (metrics.length !== 1 || metrics[0].id !== metricId.id || !text(metrics[0].attributes?.name)) fail("KLAVIYO_INTERACTION_METRIC_CONFLICT");
:30 D || Math.abs(timestamp * 1000 - Date.parse(time)) > 1)) fail("KLAVIYO_INTERACTION_TIME_CONFLICT");
readKlaviyoAttributedInteractions
:46 B maxInteractions = 1000, maxBytes = 2_000_000} = {}) {
:48 D || !Number.isSafeInteger(maxInteractions) || maxInteractions < 1 || maxInteractions > 10000
:49 B || !Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 20_000_000) fail("KLAVIYO_INTERACTION_INPUT_INVALID");
:65 P if (pending.length + links.length >= 100000) fail("KLAVIYO_INTERACTION_LINK_LIMIT_EXCEEDED");
```

### app/lib/providers/klaviyo-attribution-resolution.server.js

```text
nonEmptyText
:11 V return typeof value === "string" && value.length > 0 && value === value.trim();
collapseEventAttribution
:76 V if (providerAttributions.length === 0) return {resolution: null, reason: "attribution_not_observed"};
:83 V if (candidates.length === 0) return {resolution: null, reason: "message_attribution_not_observed"};
:85 V if (messageKeys.length !== 1) {
:89 V if (sourceEntityIds.length > 1) {
:99 V variationId: variationIds.length === 1 ? variationIds[0] : null,
:100 V variationAmbiguous: variationIds.length > 1,
resolveCatalog
:116 P && messageRows.length > 0
:130 P && variationRows.length > 0
:137 P const mediumRows = exactVariationRows.length > 0 ? exactVariationRows : parentRows;
:147 V channelName: names.length === 1 ? names[0] : null,
:151 V variationName: variationNames.length === 1 ? variationNames[0] : null,
:152 P catalogObserved: parentRows.length > 0,
:153 V catalogMetadataConflict: names.length > 1,
resolveKlaviyoOrderedProductSales
:241 P observation: rows.length === 0 ? "not_observed_in_this_execution" : "observed",
```

### app/lib/providers/klaviyo-click-events.server.js

```text
readKlaviyoClickEvents
:60 V || typeof accessToken !== "string" || !accessToken || accessToken.length > 16384 || /\s/.test(accessToken)) fail("AUTHORITY_REQUIRED");
:66 B if ([maxPages, maxRows, maxBytes].some(value => !Number.isSafeInteger(value) || value < 1)) fail("LIMIT_INVALID");
```

### app/lib/providers/klaviyo-click-source.server.js

```text
—
:5 P export const KLAVIYO_CLICK_BATCH_SIZE = 50;
klaviyoClickDestination
:37 V if (typeof value !== "string" || value.length > 4096) return null;
```

### app/lib/providers/klaviyo-email-click-aggregate.server.js

```text
—
:5 P const pageSize = 500;
:6 D const dayMs = 86_400_000;
:7 B const maxBytes = 2_000_000;
reportUrl
:42 V if (typeof value !== "string" || !value || value.length > 4096) return null;
projectPage
:75 D || counts.some(count => !Number.isSafeInteger(count) || count < 0)) {
nextCursor
:106 P && Boolean(cursor) && cursor.length <= 4096 && cursor === cursor.trim();
readKlaviyoEmailClickAggregate
:117 V || typeof accessToken !== "string" || !accessToken || accessToken.length > 16384 || /\s/.test(accessToken)) {
:129 P if (!Number.isSafeInteger(maxPages) || maxPages < 1) fail("KLAVIYO_CLICK_AGGREGATE_PAGE_LIMIT_INVALID");
:157 T signal: AbortSignal.timeout(10_000),
```

### app/lib/providers/klaviyo-identity-collection.server.js

```text
eventProjection
:66 V || typeof entry.value === "string" && entry.value.length > 8192
:74 V if (!Array.isArray(references) || references.length > 100) fail("KLAVIYO_IDENTITY_ATTRIBUTION_INVALID");
cursorOf
:96 P if (typeof cursor !== "string" || !cursor || cursor.length > 4096 || cursor !== cursor.trim()) fail("KLAVIYO_IDENTITY_PAGINATION_INVALID");
collectKlaviyoIdentitySource
:103 P fetchFn = fetch, now = () => new Date(), signal, maxPages = 100, maxEvents = 10000,
:104 T maxMetrics = 10000, maxIncluded = 20000, maxMessageRows = 10000, maxElapsedMs = 120000,
:105 B maxInteractions = 1000, maxInteractionBytes = 2_000_000, withMessages, withShopify, withInteractions,
:109 P || maxPages < 1 || maxPages > 1000 || maxEvents < 1 || maxEvents > 100000
:110 D || maxMetrics < 1 || maxMetrics > 100000 || maxIncluded < 1 || maxIncluded > 100000
:111 P || maxMessageRows < 1 || maxMessageRows > 100000
:112 T || maxElapsedMs < 1 || maxElapsedMs > 600000 || typeof captureSource !== "boolean"
:113 D || withInteractions && (!Number.isSafeInteger(maxInteractions) || maxInteractions < 1 || maxInteractions > 10000
:114 B || !Number.isSafeInteger(maxInteractionBytes) || maxInteractionBytes < 1 || maxInteractionBytes > 20_000_000)) fail("KLAVIYO_IDENTITY_COLLECTION_INPUT_INVALID");
collect
:184 V if (candidates.length !== 1) fail("KLAVIYO_IDENTITY_ORDERED_PRODUCT_METRIC_AMBIGUOUS_OR_MISSING");
:188 V if (placed.length !== 1) fail("KLAVIYO_IDENTITY_PLACED_ORDER_METRIC_AMBIGUOUS_OR_MISSING");
```

### app/lib/providers/klaviyo-intent-events.server.js

```text
productId
:23 V if (!Array.isArray(lines) || lines.length === 0 || lines.length > 200) return [];
aggregateKlaviyoProductIntent
:133 D row.sendDays[sendDate] = (row.sendDays[sendDate] ?? 0) + 1;
validKlaviyoProductIntentRow
:150 V && Object.keys(sendDays).length > 0 && Object.entries(sendDays).every(([day, count]) =>
:151 V klaviyoIntentDate(day) && typeof count === "string" && /^[1-9][0-9]{0,4}$/.test(count))
:152 D && Object.values(sendDays).reduce((sum, count) => sum + Number(count), 0) <= Number(row.count))
:156 V && typeof row.count === "string" && /^[1-9][0-9]{0,4}$/.test(row.count);
```

### app/lib/providers/klaviyo-intent-opens.server.js

```text
campaignOwnsMessage
:69 P || !cursor || cursor.length > 4096 || next.searchParams.getAll("page[cursor]").length !== 1 || cursors.has(cursor)) invalid();
```

### app/lib/providers/klaviyo-live-evidence.server.js

```text
observation
:81 P return rows.length === 0 ? "not_observed_in_this_execution" : "present";
familyRows
:95 D && (!Number.isSafeInteger(value.page_count) || value.page_count < 1)
productEventSummary
:145 P present: rows.filter((row) => row?.provider_attributions?.length > 0).length,
:146 P not_observed: rows.filter((row) => !(row?.provider_attributions?.length > 0)).length,
summarizeKlaviyoLiveEvidence
:226 V || result.results.metrics.placed_order_metric_id.length === 0
:228 V || result.results.metrics.ordered_product_metric_id.length === 0
```

### app/lib/providers/klaviyo-order-prewrite.server.js

```text
reviewKlaviyoOrderClaimPrewrite
:49 P return freeze({status:"structurally_reviewed_open_gates",scope,referenceReview,orderReview,rows,observedEmpty:rows.length===0,
```

### app/lib/providers/klaviyo-order-rules.server.js

```text
createKlaviyoOrderIdentityRuleLoader
:16 V if(!Array.isArray(rules)||rules.length>10000)fail();
```

### app/lib/providers/klaviyo-pd-composition.server.js

```text
—
:11 V const text = value => typeof value === "string" && value.length > 0 && value === value.trim();
composeKlaviyoPdMessage
:51 V if (!record(selection) || projections.length !== 3) return reject("metric_families_required");
:60 P !Array.isArray(projection.rows) || projection.rows.length > 20_000) return reject("metric_selection_or_bound_invalid");
```

### app/lib/providers/klaviyo-pd-orchestration.server.js

```text
—
:9 V const text = v => typeof v === "string" && v.length > 0 && v === v.trim();
composeKlaviyoPdSnapshot
:38 V if (!Array.isArray(reports) || reports.length !== 6 || !selection) return blocked("metric_families_required");
:44 P || byFamily.has(family) || !Array.isArray(report.rows) || report.rows.length > 20_000
```

### app/lib/providers/klaviyo-product-identity.server.js

```text
text
:13 V function text(value) {return typeof value === "string" && value.length > 0 && value.length <= 256 && !/\s/.test(value);}
verifyKlaviyoProductCandidateRows
:56 D signal, onVerification, maxEvents = 10000} = {}) {
:58 D if (!Number.isSafeInteger(maxEvents) || maxEvents < 1 || maxEvents > 100000
resolveKlaviyoProductIdentities
:125 D signal, maxEvents = 10000} = {}) {
```

### app/lib/providers/klaviyo-reporting-authority.server.js

```text
—
:34 D const MAX_PAGES_PER_FAMILY = 100;
:35 P const MAX_ROWS_PER_FAMILY = 100_000;
text
:49 D function text(value, code, maximum = 4096) {
:52 V || value.length < 1
connectedAccount
:61 V if (!Array.isArray(connection.accounts) || connection.accounts.length !== 1) {
:70 V if (missingScopes.length > 0) {
safeRequestId
:94 V return typeof value === "string" && value.length > 0 && value.length <= 256 ? value : null;
safeProviderCode
:99 V return typeof value === "string" && value.length > 0 && value.length <= 100 ? value : null;
observation
:130 P return rows.length === 0 ? "not_observed_in_this_execution" : "observed";
prepareContext
:270 D accessToken: text(prepared?.tokenSet?.access_token, "KLAVIYO_ACCESS_TOKEN_REQUIRED", 16384),
collect
:319 B budget.bytes += Buffer.byteLength(JSON.stringify(response.payload), "utf8");
:354 B if (limits !== null && (!["maxPages", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits?.[k]) && limits[k] > 0)
:355 P || limits.maxPages > MAX_PAGES_PER_FAMILY || limits.maxRows > 20_000)) fail("KLAVIYO_PD_READ_INPUT_INVALID", "Klaviyo PD limits are invalid");
:356 B const budget = limits === null ? null : {maxPages: limits.maxPages, maxRows: limits.maxRows, maxBytes: limits.maxBytes, rows: 0, bytes: 0};
readNativeAccount
:363 P if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.type !== "account") fail("KLAVIYO_PD_ACCOUNT_METADATA_INVALID", "Klaviyo account metadata is invalid");
:367 B budget.rows++; budget.bytes += Buffer.byteLength(JSON.stringify(result.payload), "utf8");
```

### app/lib/providers/klaviyo-reporting.server.js

```text
text
:52 D function text(value, code, maximum = 4096) {
:55 V value.length < 1 ||
optionalText
:62 D function optionalText(value, code, maximum = 4096) {
localInstant
:104 D const next = localAsUtc - offsetMinutesAt(timeZone, new Date(candidate)) * 60_000;
selectKlaviyoPdShopifyMetrics
:258 V if (ids.length > 1 || (ids.length === 1 && seenIds.has(ids[0]))) {
selectKlaviyoShopifyMetrics
:374 V if (ids.length !== 1) {
classifyKlaviyoCampaignSalesRole
:442 V if (!Array.isArray(advertisedProductIds) || advertisedProductIds.length === 0) {
```

### app/lib/providers/klaviyo-source-capture.server.js

```text
value
:29 D if (++nodes > 100000 || depth > 32) fail(); whitespace(); const c = text[at];
:46 V if (!token || token.length > 1024) fail(); at += token.length;
createKlaviyoSourceCapture
:119 B if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 16777216 || typeof check !== "function") fail();
```

### app/lib/providers/klaviyo-source-write.server.js

```text
index
:56 V if (accounts.length !== 2) throw Error("KLAVIYO_SOURCE_ACCOUNT_EVIDENCE_REQUIRED");
:61 V nativeId: eventId, nativeOrderId: nativeOrder && nativeOrder.length <= 256 ? nativeOrder : null, order: null, linkState: "unlinked", data: e.row});
```

### app/lib/providers/meta-adset-catalog-reference.server.js

```text
token
:22 V if (typeof value !== "string" || !value || value.length > 8192 || /[\s\u007f]/.test(value)) fail("META_CATALOG_REFERENCE_TOKEN_INVALID");
collectReferencedMetaCatalog
:161 T now = () => new Date(), signal, maxPages = 100, maxRows = 10000, maxElapsedMs = 120000, referenceLevel}) {
:165 P || !Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 1000
:166 P || !Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 100000
:167 T || !Number.isSafeInteger(maxElapsedMs) || maxElapsedMs < 1 || maxElapsedMs > 600000) fail("META_CATALOG_REFERENCE_INPUT_INVALID");
```

### app/lib/providers/meta-catalog-identity-reader.server.js

```text
text
:28 V if (typeof value !== "string" || !value || value !== value.trim() || value.length > 8192
readMetaCatalogSourceSnapshot
:66 P fetchFn = fetch, maxPages = 100, maxRows = 10000, signal, captureSource = false} = {}) {
:72 P if (typeof fetchFn !== "function" || !Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 1000
:73 P || !Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 100000) fail("META_CATALOG_IDENTITY_LIMIT_INVALID");
readMetaCatalogIdentitySnapshot
:129 P fetchFn = fetch, maxPages = 100, maxRows = 10000, signal} = {}) {
matchMetaCatalogProductIdentity
:149 V return freeze({state: matches.length === 1 ? "exact_source_record" : matches.length ? "ambiguous" : "unresolved",
:150 V record: matches.length === 1 ? matches[0] : null, namespace,
```

### app/lib/providers/meta-graph.server.js

```text
—
:10 D const MAX_ACCOUNT_PAGES = 20;
:11 D const MAX_ACCOUNTS = 1000;
nonEmpty
:23 D function nonEmpty(value, code, maximum = 4096) {
:26 V || value.length < 1
scopesOf
:141 V (scope) => typeof scope === "string" && scope.length > 0 && scope.length <= 200,
expiryIso
:153 V if (candidates.length < 1) {
account
:274 V const timezone = typeof value?.timezone_name === "string" && value.timezone_name.length <= 100
discoverMetaAdAccounts
:312 D url.searchParams.set("limit", "100");
:342 B const hasNext = typeof payload?.paging?.next === "string" && payload.paging.next.length > 0;
:344 P if (typeof cursor !== "string" || cursor.length < 1 || cursor.length > 4096 || seenCursors.has(cursor)) {
:349 D if (page === MAX_ACCOUNT_PAGES - 1) {
:354 D if (accounts.size < 1) {
```

### app/lib/providers/meta-identity-collection.server.js

```text
collectMetaIdentitySource
:30 T config, fetchFn = fetch, now = () => new Date(), signal, maxPages = 100, maxRows = 10000, maxElapsedMs = 120000,
:31 P sourceRules, withShopify, withReport, dateWindow, reportIdentityRules, maxReportPages = 100, maxReportRows = 10000, captureSource = false} = {}) {
:35 P || maxPages < 1 || maxPages > 1000 || maxRows < 1 || maxRows > 100000
:36 T || maxElapsedMs < 1 || maxElapsedMs > 600000 || typeof captureSource !== "boolean") fail("META_IDENTITY_COLLECTION_INPUT_INVALID");
:42 D if (withReport && (!Number.isSafeInteger(maxReportPages) || maxReportPages < 1 || maxReportPages > 1000
:43 P || !Number.isSafeInteger(maxReportRows) || maxReportRows < 1 || maxReportRows > 100000)) fail("META_IDENTITY_REPORT_LIMIT_INVALID");
```

### app/lib/providers/meta-probe-button.js

```text
—
:9 D const validCount = (value) => Number.isSafeInteger(value) && value >= 0;
```

### app/lib/providers/meta-product-identity-resolution.server.js

```text
reference
:17 V function reference(value) { return typeof value === "string" && value.trim().length > 0 && value.length <= 2048; }
```

### app/lib/providers/meta-raw-projection.server.js

```text
projectMetaRawPage
:34 D request:{graphVersion:META_GRAPH_VERSION,level:"ad",timeIncrement:1,window:{...window},limit:100,
```

### app/lib/providers/meta-report-candidates.server.js

```text
createMetaReportIdentityRuleLoader
:40 V if (!Array.isArray(rules) || rules.length > 10000) fail("META_REPORT_CANDIDATE_RULES_INVALID");
:45 V || r.state !== "verified_report_identity_rule" || !text(r.source_reference) || r.source_reference.length > 2048
readMetaIdentityProductReport
:58 P signal, maxPages = 100, maxRows = 10000, captureSource = false} = {}) {
:61 P if (!Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 1000 || !Number.isSafeInteger(maxRows)
:62 P || maxRows < 1 || maxRows > 100000 || typeof fetchFn !== "function"
:63 V || typeof adAccountId !== "string" || !/^act_[1-9][0-9]{0,29}$/.test(adAccountId)) fail("META_REPORT_CANDIDATE_INPUT_INVALID");
attachMetaReportCandidateReferences
:145 V if (matches.length > 1) {state = "ambiguous"; reason = "multiple_native_catalog_records_for_verified_namespace";}
```

### app/lib/providers/meta-reporting-authority.server.js

```text
—
:16 D const MAX_PAGES_PER_FACT_FAMILY = 20;
:17 P const MAX_ROWS_PER_FACT_FAMILY = 20_000;
loadAuthority
:90 V || stored.access_token.length < 1
```

### app/lib/providers/meta-reporting.server.js

```text
—
:48 D export const META_PRODUCT_BREAKDOWN_ID_LIMIT = 100;
mapMetaPdMetrics
:110 V if (selected.length > 1) metricSchemaError();
:111 V state = value.length === 0 ? "empty" : "absent";
:129 P const MAX_CURSOR_LENGTH = 4096;
:130 D const RATE_LIMIT_CODES = new Set([4, 17, 32, 80000, 80004]);
nonEmpty
:132 D function nonEmpty(value, code, maximum = 8192) {
:135 V || value.length < 1
retryAfterMs
:171 V if (typeof raw !== "string" || raw.length < 1) return null;
:175 D return Number.isNaN(timestamp) ? null : Math.max(0, timestamp - Date.now());
usageEvidence
:182 V return typeof value === "string" && value.length > 0;
validatedRequest
:224 D if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
fetchMetaInsightsPayload
:273 D const rateLimited = response.status === 429 || RATE_LIMIT_CODES.has(code);
:300 B const hasNext = typeof payload?.paging?.next === "string" && payload.paging.next.length > 0;
buildMetaAdChannelInsightsUrl
:319 D limit = 100,
buildMetaProductBreakdownInsightsUrl
:397 D limit = 100,
fetchMetaProductBreakdownInsightsPage
:448 V || row.product_id.length < 1
```

### app/lib/providers/meta-source-candidates.server.js

```text
metaCandidateOwnerScope
:26 V || typeof value.platform_account_id !== "string" || !/^act_[1-9][0-9]{0,29}$/.test(value.platform_account_id)) fail("META_SOURCE_CANDIDATE_SCOPE_INVALID");
createMetaCandidateSourceRuleLoader
:38 V if (!Array.isArray(rules) || rules.length > 10000) fail("META_SOURCE_CANDIDATE_RULES_INVALID");
verifyMetaCatalogSourceCandidates
:55 P export async function verifyMetaCatalogSourceCandidates({source, ownerScope, context, sourceRules, signal, onVerification, maxRows = 10000} = {}) {
:63 P if (!Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 100000 || source?.complete !== true
```

### app/lib/providers/meta-source-links.server.js

```text
identifier
:4 V return typeof value === "string" && value.length > 0 && value.length <= 8192
buildMetaSourceLinks
:53 V if (candidates.length > 1) {
:58 V } else if (candidates.length === 0) {
```

### app/lib/providers/meta-source-write.server.js

```text
reference
:50 V if (relationRefs.length !== 3) throw Error("META_SOURCE_LINK_EVIDENCE_REQUIRED");
```

### app/lib/providers/pd-canonical-bridge.server.js

```text
—
:7 V const text = value => typeof value === "string" && value.length > 0 && value === value.trim();
lineageValid
:49 V if (["present", "zero"].includes(source.observation_state?.[metric]) && references.length === 0) return false;
```

### app/lib/providers/pd-composition-scope.server.js

```text
—
:26 V const text = value => typeof value === "string" && value.length > 0 && value === value.trim();
checkPdCompositionCompatibility
:76 V if (!Array.isArray(sources) || sources.length === 0) return reject("missing_sources", null, "sources");
```

### app/lib/providers/pd-native-metadata.server.js

```text
—
:11 V const text = v => typeof v === "string" && v.length > 0 && v.length < 2048 && v === v.trim();
:12 V const days = v => /^(0|[1-9][0-9]{0,3})$/.test(String(v ?? ""));
googleSettings
:23 P if (!Array.isArray(rows) || rows.length !== 1) return null;
preparePdNativeMetadata
:49 D ? {performance: ["impressions", "clicks", "costMicros"], cost_divisor: 1000000,
:75 D model: "last_touch", channels: {email: {click_days: 5, open_days: 5}},
```

### app/lib/providers/pd-record-orchestration.server.js

```text
—
:11 V const text = v => typeof v === "string" && v.length > 0 && v === v.trim();
metaFacts
:24 P || page.rows.length > 20_000) {
bridgePdReadSnapshot
:102 V || metadata.entries.length > 20_000) return finish("blocked", "record_metadata_invalid");
:114 P || !Array.isArray(composition.rows) || composition.rows.length > 20_000) return finish("blocked", "source_composition_required");
```

### app/lib/providers/provider-live-evidence.server.js

```text
promotedActionTypes
:57 D const ACTION_TYPE_LOG_LIMIT = 50;
validateProviderLiveEvidenceInput
:87 V if (extras.length > 0) {
valueState
:119 V if (Array.isArray(value)) return value.length === 0 ? "empty" : "array";
actionTypes
:157 V && entry.action_type.length > 0
requestEvidence
:198 T retry_after_ms: retryAfterValues.length > 0 ? Math.max(...retryAfterValues) : null,
safeFieldStateCounts
:212 D return Number.isSafeInteger(count) && count >= 0 ? [[state, count]] : [];
summarizeMetaLiveEvidence
:328 V || result.authority.connection_id.length === 0
:330 V || result.authority.reporting_account_id.length === 0
```

### app/lib/providers/reference-prewrite.server.js

```text
reviewRefreshReferencePrewrite
:76 P referenceReview:{state,family,rows,observed,observedEmpty:observed===null?null:rows.length===0},
```

### app/lib/providers/sales-role-prewrite.server.js

```text
—
:5 V const text = v => typeof v === "string" && v.length > 0 && v === v.trim();
salesRoleMetricState
:22 V if (typeof value !== "string" || value.length > 256 || !/^-?\d+(?:\.\d+)?$/.test(value)) return "invalid";
reviewSalesRoleCohort
:38 P || !Array.isArray(rows) || rows.length > 20_000) fail();
```

### app/lib/providers/stored-dataset-projection.server.js

```text
addGoogleNonCatalogEvidence
:268 V if (observations?.length !== 1 || members.some(({row, base}) =>
recordVerifiedSearchZeros
:349 V if (sources.length > 32) continue; // Never truncate Dataset provenance.
googleSource
:379 V if (identity.length !== 1 || get(identity[0].f, "customer.currency_code") !== account.source.currency
```

### app/lib/providers/stored-klaviyo-dataset.server.js

```text
addStoredClickRows
:73 B for (let offset = 0; offset < Math.max(payload.records.length, 1); offset += KLAVIYO_CLICK_BATCH_SIZE) {
projectStoredKlaviyoDataset
:116 B if (page.payload.records.length !== 1) fail("ACCOUNT_CONTEXT_INVALID");
:182 V if (ordered.length > 1) fail("METRIC_CONTEXT_INVALID");
:226 V const validOrder = typeof orderId === "string" && orderId.length > 0 && orderId.length <= 256
```

### app/lib/providers/stored-meta-dataset.server.js

```text
value
:23 V if (selected.length > 1) fail("ACTION_CONFLICT");
purchaseSales
:110 V if (group.length > 0 && group.length === observations.get(comparison.ad_id)?.length) additions.push(...group);
```

### app/lib/refresh/admission-policy.server.js

```text
—
:3 T const HOUR_MS = 3_600_000;
identifier
:13 V requireValue(typeof value === "string" && value.length > 0 && value.length <= 256 && value.trim() === value);
reserve
:169 V while (pending.length > 0) {
:182 D if (!reason && scopes(job).some(scope => RESOURCES.some(resource => job.cost[resource] > limits.get(scope)[resource] - (used.get(scope)?.[resource] ?? 0)))) reason = "budget_full";
:202 V if (admitted.length > 0) {
```

### app/lib/refresh/chunk-worker.server.js

```text
inputInvalid
:14 D if(!Number.isSafeInteger(limits?.[field])||limits[field]<1) inputInvalid();
:16 T if(limits.requestTimeoutMs>2_147_483_647||!window||typeof window.from!=="string"||typeof window.to!=="string"
:18 K || !["requests","dbWrites","connections"].every(key=>Number.isSafeInteger(claim.cost?.[key])&&claim.cost[key]>=1)
timeLeft
:28 T const timeLeft=()=>{const current=now();return Number.isSafeInteger(current)&&current>=started?limits.deadlineAt-current:-1;};
:31 V && typeof a.connectionId==="string"&&a.connectionId.length>0&&a.connectionId.length<=256
```

### app/lib/refresh/daily-refresh.server.js

```text
createDailyRefreshExecution
:31 P owner, batches, cipher, database, now, signal, limits, expectedRevision: 0,
```

### app/lib/refresh/dataset-bootstrap.server.js

```text
planDatasetBootstrap
:20 D const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
```

### app/lib/refresh/dataset-request.server.js

```text
handleDatasetWriteRequest
:7 D const json = (status, body) => Response.json(body, {status, headers: {"cache-control": "no-store, max-age=0", "cdn-cache-control": "no-store", "x-content-type-options": "nosniff"}});
stop
:29 D || !Number.isInteger(result.rowCount) || result.rowCount < 0 || result.rowCount > 200 || typeof result.reportValuesChanged !== "boolean") return stop(503, "dataset_execution_unconfirmed");
:34 P || !Number.isInteger(result.rowsStored) || result.rowsStored < 0 || result.rowsStored > 200 || result.consumerReceipt !== false
:39 P DatasetWritePerformed: result.rowsStored > 0, consumerReceipt: false, publishable: false, authorizesActivation: false, hourlyRefreshActivated: false});
```

### app/lib/refresh/dataset-server.server.js

```text
readDatasetWritePlan
:16 B if (typeof text !== "string" || Buffer.byteLength(text) > 16384 || !Number.isSafeInteger(now)) fail();
:18 Z if (!exact(p, ["version", "operationId", "expiresAt", "owner", "batches", "limits", "useFx", ...p.version === 2 ? ["expectedRevision"] : []])
:19 D || ![1, 2].includes(p.version) || p.version === 2 && (!Number.isSafeInteger(p.expectedRevision) || p.expectedRevision < 0 || p.expectedRevision > 999999999) || !uuid.test(p.operationId)
:21 Z || Date.parse(p.expiresAt) > now + 600000 || typeof p.useFx !== "boolean") fail();
:23 P if (!["google_ads", "meta", "klaviyo"].includes(p.owner.provider) || !Array.isArray(p.batches) || p.batches.length < 1 || p.batches.length > 3
:26 T || !exact(p.limits, ["maxPages", "maxRows", "maxBytes", "maxElapsedMs"]) || Object.values(p.limits).some(n => !Number.isSafeInteger(n) || n < 1)
:27 T || p.limits.maxPages > 300 || p.limits.maxRows > 20000 || p.limits.maxBytes > 16777216 || p.limits.maxElapsedMs > 120000) fail();
createDatasetServerExecution
:40 T const transport = createDatasetPostgresClient({environment: env, provider: plan.owner.provider, deadlineAt, signal: controller.signal, reconciliation: plan.version === 2, now, poolFactory});
:48 T const forward = () => controller.abort(), timer = setTimeout(forward, Math.max(1, deadlineAt - now()));
:53 T [JSON.stringify(plan.owner), plan.batches[0].attemptId, operationId, digest, new Date(deadlineAt).toISOString()])).rows?.[0]?.result;
```

### app/lib/refresh/development-conversions-start.server.js

```text
runDevelopmentConversions
:45 V const validToken = value => typeof value === "string" && value.length > 0 && !/\s|[\x00-\x1f]/u.test(value);
graphql
:49 T const signals = [signal, child, AbortSignal.timeout(10_000)].filter(Boolean);
:88 P return {owner, grantedScopes: scopes, maxPages: 20,
:96 T return delivery({owner, receipt, accessToken: eventToken, deadlineAt: now() + 60_000,
```

### app/lib/refresh/entitlement-check.server.js

```text
createRefreshEntitlementVerifier
:15 D if(!Number.isSafeInteger(limits?.[key])||limits[key]<1) throw new Error("REFRESH_ENTITLEMENT_INPUT_INVALID");
:16 T if(limits.requestTimeoutMs>2147483647) throw new Error("REFRESH_ENTITLEMENT_INPUT_INVALID");
left
:23 T const left=()=>{const t=now();return Number.isSafeInteger(t)&&t>=started?configured.deadlineAt-t:-1;};
:25 T if(!Number.isSafeInteger(started)||started<0||left()<configured.requestTimeoutMs+configured.finishReserveMs) return {status:"not_started"};
```

### app/lib/refresh/gmail-canary.server.js

```text
readReply
:22 V if (length > 16384) {await reader.cancel(); throw fail();}
createGmailCanarySender
:45 V || !/^[A-Za-z0-9._~+/-]{16,4096}={0,2}$/.test(token.access_token)
```

### app/lib/refresh/google-acceptance-server.server.js

```text
fail
:18 T export const GOOGLE_ACCEPTANCE_READER_LIMITS=Object.freeze({maxElapsedMs:60000,maxBytes:1048576,maxPages:1,maxRows:1000,maxLinkPages:1,maxLinks:1000});
:21 B export const GOOGLE_ACCEPTANCE_WORK_COST=Object.freeze({requests:5,dbWrites:64,connections:3,rows:1000,bytes:1048576});
readGoogleAcceptancePlan
:26 B if(typeof raw!=="string"||Buffer.byteLength(raw)>8192||!Number.isSafeInteger(now))fail();
:37 Z ||Date.parse(p.expiresAt)<=now||Date.parse(p.expiresAt)>now+900000)fail();
createGoogleAcceptanceExecution
:49 T if(Number(env.ADSTABLE_GOOGLE_SOURCE_DB_TIMEOUT_MS)>5000||Number(env.ADSTABLE_GOOGLE_ACCEPTANCE_COORDINATOR_DB_TIMEOUT_MS)>5000
:50 V ||typeof env.GOOGLE_ADS_DEVELOPER_TOKEN!=="string"||!env.GOOGLE_ADS_DEVELOPER_TOKEN||env.GOOGLE_ADS_DEVELOPER_TOKEN.length>256
:75 T const start=now(),deadline=Math.min(start+90000,Date.parse(plan.expiresAt));
:77 T const timer=setTimeout(abort,Math.max(1,deadline-start));
finish
:87 T timer=setTimeout(aborted,Math.max(1,Math.min(5000,deadline-now())));
execute
:106 V if(candidates?.length!==1)return stopped("authority_required");
:113 T if(!current()||deadline-now()<80000)return stopped("stopped_before_call");
:127 T limits:{requestTimeoutMs:10000,finishReserveMs:10000,deadlineAt:deadline}});
:130 T if(!current()||deadline-now()<70000||!allowed(await work.loadBoundAuthority(context()))||!bound(await authority.loadCurrent()))return stop("authority_required");
:136 T if(!current()||deadline-now()<70000)return stop("stopped_before_call");
:142 T if(!current()||deadline-now()<10000||!allowed(await work.loadBoundAuthority(context()))||!bound(await authority.loadCurrent())
```

### app/lib/refresh/google-daily-product-identity.server.js

```text
dailyTargets
:18 B ||first.payload.records.filter(r=>r.merchantCenter?.merchantCenterId===merchantId).length!==1)fail("LINK_REQUIRED");
```

### app/lib/refresh/google-merchant-request.server.js

```text
handleGoogleMerchantServerRequest
:9 D const env={...environment},json=(status,v)=>Response.json(v,{status,headers:{"cache-control":"no-store, max-age=0","cdn-cache-control":"no-store","x-content-type-options":"nosniff"}});
:13 V enabled:typeof env.ADSTABLE_GOOGLE_MERCHANT_DISCOVERY_PLAN==="string"&&env.ADSTABLE_GOOGLE_MERCHANT_DISCOVERY_PLAN.length>0,
:20 V const observed=result?.status==="observed"&&result.complete===true&&Array.isArray(result.merchant_ids)&&result.merchant_ids.length<=1000
:22 D &&Number.isSafeInteger(result.link_count)&&result.link_count>=0&&result.link_count<=1000
:23 V &&(result.link_count===0?result.merchant_ids.length===0:result.merchant_ids.length>0&&result.merchant_ids.length<=result.link_count)
:24 D &&result.has_linked_merchant===(result.link_count>0);
```

### app/lib/refresh/google-merchant-server.server.js

```text
close
:35 T try{result=await runIdentityReadDeadline({signal,timeoutMs:20000,run:async child=>{
```

### app/lib/refresh/google-quota-observation.server.js

```text
googleQuotaObservation
:10 V if(!Array.isArray(errors)||errors.length<1||errors.length>32) return null;
:14 V if(Object.keys(error?.errorCode??{}).length!==1||!codes.has(code)||!["ACCOUNT","DEVELOPER"].includes(scope)) return null;
```

### app/lib/refresh/google-raw-dataset-plan.server.js

```text
readGoogleRawDatasetPlan
:7 D if(!exact(p,["version","target","limits","storageLimits","sourcePolicy","merchant"])||p.version!==2||!Number.isSafeInteger(now))fail();
:15 Z ||typeof t.expiresAt!=="string"||!Number.isFinite(Date.parse(t.expiresAt))||Date.parse(t.expiresAt)<=now||Date.parse(t.expiresAt)>now+900000)fail();
:17 T ||Object.values(l).some(v=>!Number.isSafeInteger(v)||v<1)||l.maxBytes>1048576||l.maxElapsedMs<40000||l.maxElapsedMs>60000
:18 P ||l.maxRequests<18||l.maxRequests>80||l.maxPages>10||l.maxLinkPages!==1||l.maxLinks>1000||l.maxRows>2000
:19 B ||!exact(s,["maxBytes","maxRows"])||!Number.isSafeInteger(s.maxBytes)||s.maxBytes<1||s.maxBytes>2097152
:20 P ||!Number.isSafeInteger(s.maxRows)||s.maxRows<1||s.maxRows>1000)fail();
```

### app/lib/refresh/google-raw-datasets.server.js

```text
cancel
:60 T minimumValidityMs:l.maxElapsedMs+20000});check();
:129 V if(Object.keys(c.merchant).some(k=>initial.merchant?.[k]!==c.merchant[k])||before.filter(r=>r.merchantCenter.merchantCenterId===c.merchant.targetAccountId).length!==1)fail("merchant_target_not_linked");
:132 P if(!r.ok)return r;const text=await r.text();parseGoogleRawJson(text);return new Response(text,{status:r.status,headers:r.headers});},signal:child,maxPages:l.maxPages,maxRows:Math.max(1,l.maxRows-totalRows),captureSource:true});
```

### app/lib/refresh/google-raw-reader.server.js

```text
createGoogleRawReader
:21 T ||Object.values(l).some(v=>!Number.isSafeInteger(v)||v<1)||l.maxBytes>16777216||l.maxElapsedMs>60000||l.maxPages!==1||l.maxLinkPages!==1
:22 P ||["maxPages","maxRows","maxLinks","maxLinkPages"].some(k=>l[k]>1000)
:23 B ||!s||Object.keys(s).sort().join()!=="maxBytes,maxRows"||!Number.isSafeInteger(s.maxRows)||s.maxRows<1||s.maxRows>1000
:24 B ||!Number.isSafeInteger(s.maxBytes)||s.maxBytes<1||s.maxBytes>16777216)fail();
:58 B empty:observation.native_source.records.length===0,responseBytes:bytes,receipt:Object.freeze({batchId:receipt.batchId,
```

### app/lib/refresh/google-raw-request.server.js

```text
handleGoogleRawCaptureRequest
:12 D const json=(status,value)=>Response.json(value,{status,headers:{"cache-control":"no-store, max-age=0","cdn-cache-control":"no-store","x-content-type-options":"nosniff"}});
:31 P &&/^[1-9][0-9]{0,18}$/.test(v.batchId??"")&&/^[0-9a-f-]{36}$/i.test(v.commitId??"")&&/^[a-f0-9]{64}$/.test(v.digest??"");
:32 P const complete=known&&v.status==="stored"&&Number.isSafeInteger(v.recordCount)&&v.recordCount>=0&&v.recordCount<=plan.limits.maxRows;
:51 P &&Number.isSafeInteger(result.recordCount)&&result.recordCount>=0&&result.recordCount<=plan.limits.maxRows
:52 P &&/^[1-9][0-9]{0,18}$/.test(result.receipt?.batchId??"")&&/^[0-9a-f-]{36}$/i.test(result.receipt?.commitId??"")&&/^[a-f0-9]{64}$/.test(result.receipt?.digest??"");
```

### app/lib/refresh/google-raw-server.server.js

```text
readGoogleRawCapturePlan
:30 B if(typeof raw!=="string"||Buffer.byteLength(raw)>16384)fail();
:37 T ||Object.values(l).some(v=>!Number.isSafeInteger(v)||v<1)||l.maxElapsedMs>60000||l.maxBytes>GOOGLE_ACCEPTANCE_WORK_COST.bytes
:38 P ||l.maxPages!==1||l.maxLinkPages!==1
:39 P ||["maxPages","maxRows","maxLinks","maxLinkPages"].some(k=>l[k]>1000)
:40 B ||!exact(s,["maxRows","maxBytes"])||!Number.isSafeInteger(s.maxRows)||s.maxRows<1||s.maxRows>GOOGLE_ACCEPTANCE_WORK_COST.rows
:41 B ||!Number.isSafeInteger(s.maxBytes)||s.maxBytes<1||s.maxBytes>GOOGLE_ACCEPTANCE_WORK_COST.bytes)fail();
createGoogleRawCaptureExecution
:55 T if(Number(env.ADSTABLE_GOOGLE_SOURCE_DB_TIMEOUT_MS)>5000||Number(env.ADSTABLE_GOOGLE_ACCEPTANCE_COORDINATOR_DB_TIMEOUT_MS)>5000)fail();
close
:70 T const start=now(),deadline=Math.min(start+90000,Date.parse(p.expiresAt)),timer=setTimeout(forward,Math.max(1,deadline-start));
:75 K requests:datasetMode?configuration.limits.maxRequests+2:GOOGLE_ACCEPTANCE_WORK_COST.requests,
:76 P rows:configuration.limits.maxRows+2*configuration.limits.maxLinks+(datasetMode?3:1)*configuration.storageLimits.maxRows,
:77 B bytes:configuration.limits.maxBytes+(datasetMode?3:1)*configuration.storageLimits.maxBytes,
:78 P dbWrites:GOOGLE_ACCEPTANCE_WORK_COST.dbWrites+(datasetMode?6:2)*configuration.storageLimits.maxRows+(datasetMode?6:2)};
execute
:102 V const candidates=snapshot.candidates?.filter(sourceMatches);if(candidates?.length!==1)return stopped("authority_required");
:108 T if(!current()||deadline-now()<80000)return stopped("stopped_before_call");
:116 T limits:{requestTimeoutMs:10000,finishReserveMs:10000,deadlineAt:deadline}});
:123 T if(!current()||deadline-now()<70000||!bound(await readIdentity())||!current())return stop("authority_required");
:135 T if(!current()||deadline-now()<10000)return stop("authority_check_failed_after_request");
:137 T if(!current()||deadline-now()<10000||!bound(currentIdentity)||!await work.loadBoundAuthority(context())
:150 T limits:{maxPages:300,maxRows:20000,maxBytes:16777216,deadlineAt:deadline},
```

### app/lib/refresh/google-read-runner.server.js

```text
createGoogleReadRunner
:46 T ||Object.values(l).some(x=>!Number.isSafeInteger(x)||x<1)||l.maxBytes>16777216||l.maxElapsedMs>120000
:47 P ||["maxLinkPages","maxLinks","maxPages","maxRows"].some(k=>l[k]>1000)
:48 V ||typeof env.GOOGLE_ADS_DEVELOPER_TOKEN!=="string"||!env.GOOGLE_ADS_DEVELOPER_TOKEN||env.GOOGLE_ADS_DEVELOPER_TOKEN.length>256
cancel
:101 P ||source.records.length>l.maxRows||!Number.isSafeInteger(source.pages)||source.pages<1||source.pages>l.maxPages)
:103 V return freeze({status:"read_complete",provider:"google_ads",recordCount:source.records.length,empty:source.records.length===0,
```

### app/lib/refresh/google-refresh-credential.server.js

```text
prepareGoogleRefreshCredential
:15 D environment,fetchFn,signal,now=Date.now,minimumValidityMs=60000}) {
:16 D if(!Number.isSafeInteger(minimumValidityMs)||minimumValidityMs<60000||minimumValidityMs>660000)fail();
:28 T return runIdentityReadDeadline({signal,timeoutMs:20000,run:async child=>{
cancel
:57 B bytes+=part.value.byteLength;if(bytes>65536){cancel();fail();}chunks.push(part.value);}
:64 D for(const [key,max] of [["access_token",4096],["refresh_token",16384]])
```

### app/lib/refresh/google-server-runtime.server.js

```text
createGoogleServerRuntime
:8 T const pool=poolFactory({...options,query_timeout:5000});let stopped=false,busy=false;
:15 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",["5000ms"]);
```

### app/lib/refresh/google-source-mapping-flow.server.js

```text
—
:12 V const policy=(p,t)=>p&&Object.keys(p).sort().join()==="until,version"&&typeof p.version==="string"&&p.version.length>0&&p.version.length<=128&&instant(p.until)&&Date.parse(p.until)>t;
createGoogleSourceMappingFlow
:21 V if(!Array.isArray(additionalPlans)||additionalPlans.length>199)fail("PLAN_INVALID");
:26 T if(plan?.deadlineAt!==plans[0]?.deadlineAt||plan?.identity?.accountId!==plans[0]?.identity?.accountId
:30 V ||plan.identity.accountId!==readerOptions.claim?.accountId||typeof plan.identity.nativeId!=="string"||!plan.identity.nativeId.length||plan.identity.nativeId.length>1024
:32 B ||Buffer.byteLength(canonicalSourceJson(plan.identity))>8192||!plan.ruleProposal
:33 T ||!instant(plan.deadlineAt)||Date.parse(plan.deadlineAt)<=time||Date.parse(plan.deadlineAt)>time+600000
bounded
:55 T const timer=setTimeout(()=>abort.abort(),Math.max(1,Date.parse(plan.deadlineAt)-now()));timer.unref?.();
:75 V if(selected.length!==1||selected[0].state!=="unresolved")fail("TARGET_NOT_UNRESOLVED");
:103 V (error?.message?.length<=128&&/^(?:GOOGLE_MAPPING_FLOW_|SOURCE_RULE_|MAPPING_STORE_|MAPPING_)[A-Z_]+$/.test(error.message))?error.message:"stage_failed";
```

### app/lib/refresh/google-source-server.server.js

```text
createGoogleSourceServerExecution
:20 V ||!Array.isArray(config.sourceRules)||!config.sourceRules.length||config.sourceRules.length>1000
:22 D ||Object.values(config.limits).some(v=>!Number.isSafeInteger(v)||v<1)
:23 T ||config.limits.maxBytes>16777216||config.limits.maxElapsedMs>120000
:24 P ||["maxRows","maxPages","maxLinks","maxLinkPages"].some(k=>config.limits[k]>1000))fail();
```

### app/lib/refresh/integrated-prewrite-review.server.js

```text
reviewRefreshIntegratedPrewrite
:52 V ordersState:shopify===null?"not_supplied":orderReview.orderReview.orders.length===0?"observed_empty":"reviewed",
```

### app/lib/refresh/klaviyo-raw-collection.server.js

```text
createKlaviyoRawPacer
:18 T const last=new Map();return async kind=>{const spacing={campaign:31000,flow:31000,accounts:4100,metrics:410,events:20}[kind];if(!spacing)return;
:19 T for(;;){if(signal.aborted)fail("read_aborted");const wait=last.has(kind)?spacing-(now()-last.get(kind)):0;if(now()+Math.max(0,wait)>=deadlineAt)fail("read_deadline_exceeded");if(wait<=0)break;await delay(wait,signal);}
cursorOf
:28 P ||next.searchParams.getAll(parameter).length!==1||typeof cursor!=="string"||!cursor||cursor.length>4096||cursor!==cursor.trim())fail("response_invalid");
readAccount
:47 V const a=result.body.data;if(!Array.isArray(a)||a.length!==1||a[0]?.type!=="account"||a[0].id!==accountId
collect
:74 V if(ordered.length>1)fail("response_invalid");
:78 P let sends, reservedRequests=limits.maxPages+2; // Ordered Product pages and two planned account checks.
sendsFor
:127 V if(clicked.length>1)fail("response_invalid");
:128 V if(clicked.length===0)continue;
:162 V if (matches.length !== 1) continue;
:205 V await onDataset({dataset:"product_performance",pages:[...proof,...events.pages,accountPages.at(-1)],complete:ordered.length===1,
```

### app/lib/refresh/klaviyo-raw-dataset-plan.server.js

```text
readKlaviyoRawDatasetPlan
:7 D if(!exact(p,["version","target","limits","storageLimits","sourcePolicy"])||p.version!==1||!Number.isSafeInteger(now))fail();
:11 V ||typeof t.accountId!=="string"||!/^[A-Za-z0-9_-]{1,256}$/.test(t.accountId)||!Number.isSafeInteger(t.connectionVersion)||t.connectionVersion<1||!/^gid:\/\/shopify\/Shop\/[1-9][0-9]*$/.test(t.shopId)
:15 Z ||typeof t.expiresAt!=="string"||!Number.isFinite(Date.parse(t.expiresAt))||Date.parse(t.expiresAt)<=now||Date.parse(t.expiresAt)>now+900000)fail();
:17 T ||Object.values(l).some(v=>!Number.isSafeInteger(v)||v<1)||l.maxBytes>1048576||l.maxElapsedMs<90000||l.maxElapsedMs>120000
:18 P ||l.maxRequests<11||l.maxRequests>21||l.maxPages>10||l.maxRows>2000
:19 B ||!exact(s,["maxBytes","maxRows"])||!Number.isSafeInteger(s.maxBytes)||s.maxBytes<1||s.maxBytes>1048576
:20 P ||!Number.isSafeInteger(s.maxRows)||s.maxRows<1||s.maxRows>1000)fail();
```

### app/lib/refresh/klaviyo-raw-datasets.server.js

```text
—
:18 T export const KLAVIYO_DAILY_INTENT_MAX_MS = 90_000;
createKlaviyoClickHistory
:27 P const batch=result.rows?.length===1?result.rows[0].result:undefined;
:28 P if(!Array.isArray(batch)||batch.length>1)fail("response_invalid");
cancel
:91 T if(Date.parse(current.tokenSet.expires_at)<=now()+maxElapsedMs+60000)fail("credential_refresh_required");
```

### app/lib/refresh/klaviyo-raw-eligibility.server.js

```text
midnight
:3 D function midnight(time,timezone){const p=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(new Date(time));return p==="00:00:00"&&time%1000===0;}
```

### app/lib/refresh/klaviyo-raw-request.server.js

```text
handleKlaviyoRawCaptureRequest
:14 D const json=(status,value)=>Response.json(value,{status,headers:{"cache-control":"no-store, max-age=0","cdn-cache-control":"no-store","x-content-type-options":"nosniff"}});
:27 P &&/^[1-9][0-9]{0,18}$/.test(v.batchId??"")&&/^[0-9a-f-]{36}$/i.test(v.commitId??"")&&/^[a-f0-9]{64}$/.test(v.digest??"")
:28 P &&(v.status!=="stored"?v.recordCount===null&&v.empty===null:Number.isSafeInteger(v.recordCount)&&v.recordCount>=0&&v.recordCount<=gate.plan.limits.maxRows);
```

### app/lib/refresh/klaviyo-raw-server.server.js

```text
readKlaviyoRawCapturePlan
:27 B if(typeof raw!=="string"||Buffer.byteLength(raw)>16384)fail();
createKlaviyoRawCaptureExecution
:42 T if(Number(env.ADSTABLE_KLAVIYO_SOURCE_DB_TIMEOUT_MS)>5000||Number(env.ADSTABLE_GOOGLE_ACCEPTANCE_COORDINATOR_DB_TIMEOUT_MS)>5000)fail();
close
:57 T const start=now(),deadline=Math.min(start+150000,Date.parse(p.expiresAt)),timer=setTimeout(forward,Math.max(1,deadline-start));
:62 K requests:configuration.limits.maxRequests+1,
:63 P rows:configuration.limits.maxRows+3*configuration.storageLimits.maxRows,
:64 B bytes:configuration.limits.maxBytes+3*configuration.storageLimits.maxBytes,
:65 P dbWrites:96+6*configuration.storageLimits.maxRows+6};
current
:73 V &&a.connectionId===p.connectionId&&a.selectionEpoch===p.selectionId&&a.reportingAccountId===null&&a.accounts?.length===1&&a.accounts[0]?.id===p.accountId
execute
:89 V const candidates=snapshot.candidates?.filter(sourceMatches);if(candidates?.length!==1)return stopped("authority_required");
:95 T if(!current()||deadline-now()<140000)return stopped("stopped_before_call");
:103 T limits:{requestTimeoutMs:10000,finishReserveMs:10000,deadlineAt:deadline}});
:108 T if(!current()||deadline-now()<130000||!bound(await readIdentity())||!current())return stop("authority_required");
:115 T if(!current()||deadline-now()<10000)return stop("authority_check_failed_after_request");
:134 P batches:datasets.map(({attemptId})=>({attemptId,ordinal:0})),claim,window:p.window,signal:controller.signal,
:135 T limits:{maxPages:300,maxRows:20000,maxBytes:16777216,deadlineAt:deadline},
```

### app/lib/refresh/maturity-policy.server.js

```text
—
:10 D || Number(value.slice(0, 4)) < 1900 || Number(value.slice(0, 4)) > 9990) fail("DATE_INVALID");
:18 Z const windowDays = (value, max) => typeof value === "string" && /^(0|[1-9][0-9]{0,2})$/.test(value) && Number(value) <= max;
deriveMaturityPolicy
:27 V && native.before.length <= 20000 && canonicalSourceJson(native.before) === canonicalSourceJson(native.after)) {
:34 Z || !windowDays(action.click_days, 90) || !windowDays(action.view_days, 30)) valid = false;
:39 V } else if (provider === "meta" && native?.complete === true && Array.isArray(native.settings) && native.settings.length > 0 && native.settings.length <= 20000) {
maturityBoundary
:61 Z if (!Number.isInteger(horizonDays) || horizonDays < 0 || horizonDays > 365) fail("HORIZON_INVALID");
:63 Z const next = new Date(Date.parse(businessDate) + (horizonDays + 2) * 86400000).toISOString().slice(0, 10);
```

### app/lib/refresh/meta-raw-dataset-plan.server.js

```text
readMetaRawDatasetPlan
:7 D if(!exact(p,["version","target","limits","storageLimits","sourcePolicy"])||p.version!==1||!Number.isSafeInteger(now))fail();
:15 Z ||typeof t.expiresAt!=="string"||!Number.isFinite(Date.parse(t.expiresAt))||Date.parse(t.expiresAt)<=now||Date.parse(t.expiresAt)>now+900000)fail();
:17 T ||Object.values(l).some(v=>!Number.isSafeInteger(v)||v<1)||l.maxBytes>1048576||l.maxElapsedMs<40000||l.maxElapsedMs>60000
:18 P ||l.maxRequests<3||l.maxRequests>21||l.maxPages>10||l.maxRows>1000
:19 B ||!exact(s,["maxBytes","maxRows"])||!Number.isSafeInteger(s.maxBytes)||s.maxBytes<1||s.maxBytes>1048576
:20 P ||!Number.isSafeInteger(s.maxRows)||s.maxRows<1||s.maxRows>1000)fail();
```

### app/lib/refresh/meta-raw-datasets.server.js

```text
checkPermission
:74 P if(requests>=l.maxRequests-1||rows>=l.maxRows)break;
```

### app/lib/refresh/meta-raw-eligibility.server.js

```text
midnight
:3 D function midnight(time,timezone){const p=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(new Date(time));return p==="00:00:00"&&time%1000===0;}
```

### app/lib/refresh/meta-raw-request.server.js

```text
handleMetaRawCaptureRequest
:14 D const json=(status,value)=>Response.json(value,{status,headers:{"cache-control":"no-store, max-age=0","cdn-cache-control":"no-store","x-content-type-options":"nosniff"}});
:27 P &&/^[1-9][0-9]{0,18}$/.test(v.batchId??"")&&/^[0-9a-f-]{36}$/i.test(v.commitId??"")&&/^[a-f0-9]{64}$/.test(v.digest??"")
:28 P &&Number.isSafeInteger(v.recordCount)&&v.recordCount>=0&&v.recordCount<=gate.plan.limits.maxRows;
```

### app/lib/refresh/meta-raw-server.server.js

```text
readMetaRawCapturePlan
:27 B if(typeof raw!=="string"||Buffer.byteLength(raw)>16384)fail();
createMetaRawCaptureExecution
:41 T if(Number(env.ADSTABLE_META_SOURCE_DB_TIMEOUT_MS)>5000||Number(env.ADSTABLE_GOOGLE_ACCEPTANCE_COORDINATOR_DB_TIMEOUT_MS)>5000)fail();
close
:56 T const start=now(),deadline=Math.min(start+90000,Date.parse(p.expiresAt)),timer=setTimeout(forward,Math.max(1,deadline-start));
:61 K requests:configuration.limits.maxRequests+1,
:62 P rows:configuration.limits.maxRows+2*configuration.storageLimits.maxRows,
:63 B bytes:configuration.limits.maxBytes+2*configuration.storageLimits.maxBytes,
:64 P dbWrites:64+4*configuration.storageLimits.maxRows+4};
execute
:88 V const candidates=snapshot.candidates?.filter(sourceMatches);if(candidates?.length!==1)return stopped("authority_required");
:94 T if(!current()||deadline-now()<80000)return stopped("stopped_before_call");
:102 T limits:{requestTimeoutMs:10000,finishReserveMs:10000,deadlineAt:deadline}});
:107 T if(!current()||deadline-now()<70000||!bound(await readIdentity())||!current())return stop("authority_required");
:114 T if(!current()||deadline-now()<10000||!bound(await readIdentity())||!await work.loadBoundAuthority(context())
```

### app/lib/refresh/observability.server.js

```text
readQueueWitness
:18 P if (rows?.length !== 1) bad();
readRefreshObservation
:28 V if (typeof database?.query !== "function" || !/^\d{4}-\d{2}-\d{2}$/.test(businessDate) || typeof timeZone !== "string" || timeZone.length > 64) bad();
costMeasurementInputs
:62 V if (!Array.isArray(samples) || samples.length > 10000 || !integer(activeWorkspaces)) bad();
:69 T if (m?.version !== OBSERVABILITY_VERSION || m.counterCoverage !== "instrumented_calls_only" || !/^\d{1,30}$/.test(m.elapsedNanoseconds)) bad();
observeQueueWitness
:94 T return frozen({state: frozen(next), accepted, elapsedMs, deadlineAtMs: reference + 120000,
:95 T status: elapsedMs > 120000 ? "critical" : "within_window", durableWitness: false, datasetFreshness: "not_proven"});
evaluateRefreshHealth
:132 V if (!integer(nowMs) || !Array.isArray(expected) || expected.length > 10000 || !Array.isArray(observations)
:133 V || observations.length > 10000 || !exact(limits, ["waitMs", "stageMs", "freshnessMs", "reconciliationMs"])
:134 D || !exact(limits.stageMs,stages) || Object.values(limits.stageMs).some(v => !integer(v) || v < 1)
:135 D || [limits.waitMs,limits.freshnessMs,limits.reconciliationMs].some(v => !integer(v) || v < 1)) bad();
:151 D if (o.eligible && o.dueAtMs !== null && nowMs - o.dueAtMs > limits.waitMs) rules.push("AL02");
:152 D if (o.eligible && o.stageAtMs !== null && nowMs - o.stageAtMs > limits.stageMs[o.stage]) rules.push("AL13");
:154 D if (o.eligible && (age === null || age > limits.freshnessMs)) rules.push("AL13");
:156 D if (o.eligible && reconciliationAgeMs !== null && reconciliationAgeMs > limits.reconciliationMs) rules.push("AL13");
recordAlarm
:169 Z || previous.expiresAtMs <= signal.observedAtMs || !integer(previous.count + 1)) bad();
validateIncident
:178 Z || ![incident.firstAtMs,incident.lastAtMs,incident.count,incident.expiresAtMs].every(integer) || incident.count < 1
runQueueSilenceAlarm
:209 T || !uuid(scopeRef) || !integer(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000 || !integer(retentionMs) || retentionMs < 1) bad();
```

### app/lib/refresh/pd-prewrite-chunk.server.js

```text
reviewRefreshPdPrewrite
:26 P || !Array.isArray(records.rows) || records.rows.length === 0) return blocked(records?.reason ?? "validated_records_required");
runRefreshPdPrewriteChunk
:49 B if (window.from !== window.to || !Number.isSafeInteger(limits.maxBytes) || limits.maxBytes < 2048
boundedAuthority
:61 D if (!Number.isSafeInteger(remaining) || remaining < 1 || remaining > 2_147_483_647) fail();
```

### app/lib/refresh/pd-source-reader.server.js

```text
refreshPdSourceAuthorityMatches
:38 V || !Array.isArray(row.accounts) || row.accounts.length < 1 || row.accounts.length > 3
:49 V && (b.provider === "klaviyo" ? row.accounts.length === 1 && account.kind === "account" && account.status === "active"
:54 V const text = v => typeof v === "string" && v.length > 0 && v === v.trim();
createRefreshPdSourceReader
:91 P || !Number.isSafeInteger(limits?.maxPages) || limits.maxPages < 1 || limits.maxPages > 100 || limits.maxRows > 20_000)) fail("INPUT_INVALID");
:103 T || !["maxElapsedMs", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits?.[k]) && limits[k] > 0)
:104 T || limits.maxElapsedMs > 2_147_483_647
:108 P || !Number.isSafeInteger(limits?.maxPages) || limits.maxPages < 1 || limits.maxPages > 20 || limits.maxRows > 20_000
currentContext
:150 V || !Array.isArray(a.accounts) || !a.accounts.length || a.accounts.length > 3
:154 V || (claim.provider === "klaviyo" ? a.accounts.length !== 1 || a.reportingAccountId !== null
operation
:225 P const remaining = {maxPages: boundLimits.maxPages, maxRows: boundLimits.maxRows - usedRows - (pmaxHistoryEvidence?.counts.rows ?? 0),
:226 B maxBytes: boundLimits.maxBytes - Buffer.byteLength(JSON.stringify(evidence), "utf8")
:227 B - (pmaxHistoryEvidence ? Buffer.byteLength(JSON.stringify(pmaxHistoryEvidence), "utf8") : 0)};
:228,244,259 B if (remaining.maxRows < 1 || remaining.maxBytes < 1) fail("RESULT_BOUND_EXCEEDED");
:243 B maxBytes: boundLimits.maxBytes - Buffer.byteLength(JSON.stringify(evidence), "utf8")};
:258 B Buffer.byteLength(JSON.stringify(pmaxHistoryEvidence), "utf8"));
:313 P const rows = pages.reduce((n, p) => n + p.rows.length, 0) + (pmaxHistoryEvidence?.counts.rows ?? 0)
:314 P + (pmaxEvidence ? Object.values(pmaxEvidence.results).reduce((n, p) => n + p.rows.length, 0) : 0)
:317 B if (rows > boundLimits.maxRows || Buffer.byteLength(JSON.stringify(evidence), "utf8") > boundLimits.maxBytes) fail("RESULT_BOUND_EXCEEDED");
```

### app/lib/refresh/preflight-bridge.server.js

```text
dispatchRefreshPreflight
:50 V if(typeof plan?.partitionId!=="string"||plan.partitionId.length<1||plan.partitionId.length>256
:52 T || !["requestTimeoutMs","finishReserveMs","maxRows","maxBytes","deadlineAt"].every(k=>Number.isSafeInteger(l?.[k])&&l[k]>0)
:53 T || l.requestTimeoutMs>2_147_483_647||!Number.isSafeInteger(current)||current<0||l.deadlineAt-current<l.requestTimeoutMs+l.finishReserveMs
:54 K || !Number.isSafeInteger(plan.cost?.requests)||plan.cost.requests<2
:55 D || !["dbWrites","connections"].every(k=>Number.isSafeInteger(plan.cost?.[k])&&plan.cost[k]>0)
:56 B || !["rows","bytes"].every(k=>Number.isSafeInteger(plan.cost?.[k])&&plan.cost[k]>=0)
:96 T limits:{maxPages:300,maxRows:limits.maxRows,maxBytes:limits.maxBytes,deadlineAt:limits.deadlineAt},
```

### app/lib/refresh/queue-check.server.js

```text
identifier
:7 V function identifier(value) { requireInput(typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= 256); }
prepareRefreshInventory
:22 D integer(account.connectionVersion); requireInput(account.connectionVersion > 0);
refreshQueueSilence
:57 T return {status: nowMs - reference > 120_000 ? "critical" : "within_window", elapsedMs: nowMs - reference};
```

### app/lib/refresh/queue-cron-entry.server.js

```text
reply
:9 D headers:{"cache-control":"no-store, max-age=0","cdn-cache-control":"no-store","vercel-cdn-cache-control":"no-store","x-content-type-options":"nosniff",...status===405?{allow:"GET"}:{}}});
```

### app/lib/refresh/quota-authority-binding.server.js

```text
createKlaviyoIdentityReader
:124 B ||sourceStorage.limits.maxBytes<1||sourceStorage.limits.maxBytes>16777216||!Number.isSafeInteger(sourceStorage.limits.maxRows)
:125 P ||sourceStorage.limits.maxRows<1||sourceStorage.limits.maxRows>1000))throw Error("KLAVIYO_SOURCE_STORAGE_INPUT_INVALID");
:142 T const attemptId=storage?randomUUID():null,deadlineAt=storage?new Date(readNow().valueOf()+(maxElapsedMs??120000)).toISOString():null;
createMetaIdentityReader
:208 T const attemptId=storage?randomUUID():null,deadlineAt=storage?new Date(readNow().valueOf()+(maxElapsedMs??120000)).toISOString():null;
createGoogleIdentityReader
:265 T const attemptId=storage?randomUUID():null,deadlineAt=storage?new Date(Math.min(readNow().valueOf()+(maxElapsedMs??120000),executionDeadlineAt===null?Infinity:Date.parse(executionDeadlineAt))).toISOString():null;
:271 T environment,fetchFn:transport,signal,now:()=>readNow().valueOf(),minimumValidityMs:Math.max(60000,(maxElapsedMs??120000)+20000)});
```

### app/lib/refresh/quota-native-fetch.server.js

```text
createQuotaReadExecution
:16 K readExecutions.set(execution,{attempts:0,closed:false});
metaIdentityFamily
:31 V if (init?.body != null || [...url.searchParams.keys()].some(k => !allowed.includes(k) || url.searchParams.getAll(k).length !== 1)) return null;
:36 D || catalog && url.searchParams.get("limit") !== "100") return null;
descriptor
:88 V const products=path.match(/^\/products\/v1\/accounts\/([1-9][0-9]{0,18})\/products$/);
:89 P const queryOk=[...url.searchParams.keys()].every(k=>["pageSize","pageToken"].includes(k)&&url.searchParams.getAll(k).length===1);
:101 V &&[...url.searchParams.keys()].length===3
:102 V &&["include","fields[event]","fields[metric]"].every(k=>url.searchParams.getAll(k).length===1)
:107 P &&url.searchParams.getAll("page[cursor]").length<=1) family="campaign_message_relationships";
:112 V if(provider==="klaviyo"&&(url.searchParams.getAll("include").length>1||[...url.searchParams.keys()].some(k=>k.startsWith("additional-fields")))) throw control("not_configured");
createQuotaManagedFetch
:123 K let attempts=0,closed=false;
seal
:161 K if(provider==="shopify_admin"&&(!Number.isSafeInteger(requestedCostCeiling)||requestedCostCeiling<1))throw Error("QUOTA_NATIVE_COST_BUDGET_REQUIRED");
:174 B rejected=rejected||Boolean(payload?.error)||errors.length>0;
:177 B if(provider==="shopify_partner"&&[200,429].includes(response.status)&&!payload?.error&&errors.length>0
:179 B if(provider==="shopify_admin"&&[200,429].includes(response.status)&&!payload?.error&&errors.length>0
```

### app/lib/refresh/quota-response-feedback.server.js

```text
quotaResponseFeedback
:9 K return retry!==null&&retry<=2147483647?{...empty("retry_after"),retryAfterSeconds:retry}:empty("invalid");
:14 D if(limit===null||limit<1||remaining===null||remaining>limit||resetSeconds===null||resetSeconds>60) return empty("invalid");
```

### app/lib/refresh/quota-scope-resolver.server.js

```text
quotaRouteIdentity
:22 V ||!Array.isArray(descriptor.includes)||descriptor.includes.length>16
:35 V if(typeof context.accountId!=="string"||context.accountId.length>253
:40 V if(typeof context.accountId!=="string"||context.accountId.length>256||!pattern.test(context.accountId)
:52 V if(context.provider!=="klaviyo"&&descriptor.includes.length!==0) fail();
```

### app/lib/refresh/quota-work-wait.server.js

```text
refreshQuotaWait
:9 K if(control?.status!=="waiting"||control.priorBoundaryAttempts!==0||observedErrors.has(error)
```

### app/lib/refresh/scheduled-queue-check.server.js

```text
runScheduledRefreshWithDataset
:52 P && (scope.historicalReread===true || Array.isArray(inputs.batches) && inputs.batches.length>3);
```

### app/lib/refresh/setup-proof-review.server.js

```text
—
:11 D && Date.parse(start)<=Date.parse(end)&&Date.parse(end)<=now&&now-Date.parse(start)<=600000;
```

### app/lib/refresh/shared-quota.server.js

```text
adminCostBudget
:8 D if(unit!==SHOPIFY_ADMIN_COST_UNIT||!Number.isSafeInteger(reservedRequestedCost)||reservedRequestedCost<1)return null;
createSharedQuotaGuard
:47 T ||!Number.isSafeInteger(permit.dispatchBudgetMs)||permit.dispatchBudgetMs<1||!Number.isFinite(started)||!Number.isFinite(elapsed)||elapsed<0||elapsed>=permit.dispatchBudgetMs
```

### app/lib/refresh/shopify-admin-identity-quota.server.js

```text
shopifyAdminIdentityFamily
:6 V if(typeof raw!=="string"||raw.length>65536)return null;
```

### app/lib/refresh/shopify-admin-sdk-quota-bridge.server.js

```text
wrap
:40 T function wrap({admin,transport,signal,timeoutMs=120000,...extra}={},classify=shopifyAdminIdentityFamily) {
:43 T ||signal!==undefined&&!(signal instanceof AbortSignal)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>600000)throw fail("INPUT_INVALID");
```

### app/lib/refresh/shopify-order-admin-reader.server.js

```text
createIndependentShopifyOrderReader
:20 T const maxima={maxElapsedMs:600000,maxRequests:10000,maxRows:1000000,maxBytes:134217728,pageSize:100};
:22 D ||Object.entries(maxima).some(([k,max])=>!Number.isSafeInteger(caps[k])||caps[k]<1||caps[k]>max)
:24 T ||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>600000||timeoutMs>caps.maxElapsedMs
one
:42 P if(!Array.isArray(r?.rows)||r.rows.length!==1||!Object.hasOwn(r.rows[0],"result"))throw Error();return r.rows[0].result;
```

### app/lib/refresh/shopify-order-background-dispatcher.server.js

```text
fail
:16 D const integer=(v,max)=>Number.isSafeInteger(v)&&v>0&&v<=max;
createShopifyOrderBackgroundDispatcher
:33 T const maxima={maxJobs:100,maxCandidates:100,maxElapsedMs:600000,jobTimeoutMs:600000,requestTimeoutMs:600000,finishReserveMs:600000};
:37 T const cm={maxElapsedMs:600000,maxRequests:10000,maxRows:1000000,maxBytes:134217728,pageSize:100};
```

### app/lib/refresh/shopify-order-entitlement.server.js

```text
createShopifyOrderEntitlementCheck
:17 T for(const k of ["requestTimeoutMs","finishReserveMs","deadlineAt"])if(!Number.isSafeInteger(bound?.[k])||bound[k]<1)fail();
:18 T if(bound.requestTimeoutMs>2147483647||!["resolveRoute","reserve","settle","stop","recordFeedback"].every(k=>typeof quotaStore?.[k]==="function"))fail();
one
:25 P if(!Array.isArray(r?.rows)||r.rows.length!==1||!Object.hasOwn(r.rows[0],"result"))throw Error();return r.rows[0].result;
stop
:36 T const started=now(),left=()=>{const t=now();return !signal?.aborted&&Number.isSafeInteger(t)&&t>=started?bound.deadlineAt-t:-1;};
```

### app/lib/refresh/shopify-order-range-plan.server.js

```text
policySnapshot
:30 T ||!Number.isSafeInteger(p.settleDelayMs)||p.settleDelayMs<0
:31 D ||!Number.isSafeInteger(p.maxRanges)||p.maxRanges<1||p.maxRanges>1000
:32 P ||!Number.isSafeInteger(p.pageSize)||p.pageSize<1||p.pageSize>100||typeof p.includeOrderHistory!=="boolean")fail("POLICY_REQUIRED");
reviewShopifyOrderRangeInterruption
:91 K if(control?.status==="waiting"&&Number.isSafeInteger(attempts)&&attempts>=0){
:92 K status=attempts===0?"waiting_before_first_attempt":"partial_read_not_durable";
:93 K action=attempts===0?"fresh_admission_required":"durable_prefix_review_required";
```

### app/lib/refresh/shopify-order-reconciliation.server.js

```text
one
:24 P if(!Array.isArray(r?.rows)||r.rows.length!==1||!Object.hasOwn(r.rows[0],"result"))throw Error();
validate
:30 K ||!safe(row.adminRequests)||row.adminRequests>10000||![null,0,1].includes(row.entitlementRequests)
```

### app/lib/refresh/shopify-order-work-reservation.server.js

```text
one
:25 P if(!Array.isArray(result?.rows)||result.rows.length!==1||!Object.hasOwn(result.rows[0],"result"))throw Error();
:30 V if(Object.keys(overrides).length||!Number.isSafeInteger(maxCandidates)||maxCandidates<1||maxCandidates>100
:31 V ||!Array.isArray(excludeWorkspaceIds)||excludeWorkspaceIds.length>100||excludeWorkspaceIds.some(v=>!uuid(v))
:41 P if(typeof p.includeOrderHistory!=="boolean"||!Number.isSafeInteger(p.pageSize)||p.pageSize<1||p.pageSize>100
:71 K const released=await one("select operations.release_shopify_order_work($1::bigint,$2::uuid,$3::bigint,$4::text,$5::text,$6::text,$7::uuid,$8::bigint) as result",[...args(h.p),h.attemptId,h.fence]);
```

### app/lib/refresh/work-stop-policy.server.js

```text
refreshWorkIdentity
:13 V if (typeof value?.[field] !== "string" || !value[field].length || value[field].length > 256
```

### app/lib/reporting/channel-intent.server.js

```text
projectGoogleIntent
:117 V row.channelId == null && expand([key, row]).length === 1).map(([, row]) => catalogScopeKey(row)));
:129 V const status = list => list.length === 0 ? "no_data" : list.some(row => row.coverage === "partial") ? "partial" : "available";
```

### app/lib/reporting/compare-calendar.server.js

```text
—
:1 T const DAY_MS = 86_400_000;
:3 D const VIEW_LIMITS = new Map([["summary", 90], ["table", 90], ["daily", 31]]);
boundedDayCount
:36 T const dayCount = (end - start) / DAY_MS + 1;
```

### app/lib/reporting/compare-request.server.js

```text
requestFilters
:27 V || [account, campaign, channel].some(value => value !== null && (value.trim() === "" || value.length > 1024))
:28 V || (product !== null && (product.length > 128 || !/^gid:\/\/shopify\/Product\/[1-9][0-9]*$/.test(product)))) {
handleCompareRequest
:120 D || (error?.code === "42501" && error.message === "REPORT_COMPARE_SCOPE_UNAVAILABLE")) {
```

### app/lib/reporting/conversion-labels.server.js

```text
label
:4 V return typeof value === "string" && value.trim() && Array.from(value).length <= 128
```

### app/lib/reporting/conversion-metrics.server.js

```text
reportRatio
:31 V const numerator = BigInt(wholeNumerator + fractionNumerator) * 10n ** BigInt(fractionDenominator.length + 6);
```

### app/lib/reporting/google-conversions-request.server.js

```text
handleGoogleConversionsRequest
:60 V || params.getAll("startDate").length !== 1 || params.getAll("endDate").length !== 1) {
:85 P if (!includeAllProviders && result?.rows?.length === 1 && result.rows[0].google_ads === null) return json({code: "CONVERSIONS_GOOGLE_ACCOUNT_UNAVAILABLE"}, 409);
:86 P if (result?.rows?.length !== 1) {
:109 D || (error?.code === "42501" && error.message === "GOOGLE_CONVERSIONS_SCOPE_UNAVAILABLE")) {
:112 D if (error?.code === "54000" && error.message === "GOOGLE_CONVERSIONS_TOO_MANY_FACTS") {
```

### app/lib/reporting/klaviyo-conversion-clicks.server.js

```text
—
:4 D const dayMs = 86_400_000;
```

### app/lib/reporting/meta-klaviyo-conversions.server.js

```text
mobileReportSpend
:93 V const scale = Math.max(2, value.split(".")[1]?.length ?? 0);
unallocatedSales
:101 V const scale = Math.max(nativeSales.split(".")[1]?.length ?? 0, observedSales.split(".")[1]?.length ?? 0);
applyKlaviyoProductClicks
:128 V const scale = Math.max(2, spend?.split(".")[1]?.length ?? 0);
allocateKlaviyoEstimates
:181 P if (rows.length === 1) {
addSale
:319 P const noRevenueLeft = noOrders || (!pending.has(key) && remainder === "0" && rows.length > 0 &&
:323 P || (remainder !== null && (remainder !== "0" || rows.length === 0))) {
```

### app/lib/reporting/meta-product-intent.server.js

```text
readMetaProductIntent
:10 P if (result?.rows?.length !== 1) throw new Error("CONVERSIONS_RESULT_INVALID");
projectMetaChannelIntent
:131 P const status = rows.length === 0 ? "no_data" : rows.some(row => row.coverage === "partial") ? "partial" : "available";
```

### app/lib/reporting/product-funnel.server.js

```text
readProductFunnel
:256 P if (rows.length !== 1 || selected.some((p) => rows[0][p] !== null && !Array.isArray(rows[0][p]))) {
```

### app/lib/reporting/shopify-conversions-delivery.server.js

```text
appEventsSubmit
:36 T signal: AbortSignal.timeout(Math.min(remaining, 15_000)),
loadReport
:55 P const publication = rows?.length === 1 ? rows[0] : null;
```

### app/lib/reporting/shopify-conversions-draft.server.js

```text
members
:112 V if (members.length <= 1) return members[0];
projectShopifyConversionsDraft
:188 V if (row.products.length === 0) {
```

### app/lib/reporting/shopify-initial-report-dispatch.server.js

```text
single
:27 P if (rows?.length !== 1) invalid();
createShopifyReportRowDispatcher
:115 V return result(events.length === 0 ? "empty" : "received");
```

### app/lib/reporting/shopify-initial-report-schema.server.js

```text
validateFunnelFields
:25 D && (!counts.includes(key) || !Number.isFinite(n) || n < 0 || n > Number.MAX_SAFE_INTEGER))) {
validateConversionsReportFields
:57 D if (counts.includes(field)) return !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER;
validateInitialShopifyReportFields
:100 V ? attributes.product_name === "Unknown" && Object.keys(attributes).length === salesOnlyFields.size + 1
```

### app/lib/reporting/shopify-initial-report-snapshot-writer.server.js

```text
createInitialShopifyReportSnapshotWriter
:26 P || !Array.isArray(receipt.batchIds) || receipt.batchIds.length === 0) unavailable();
:34 P || handles.some(handle => report.views.filter(view => view?.eventHandle === handle && Array.isArray(view.rows)).length !== 1)) {
:73 D || [outcome.received, outcome.alreadyReceived].some(count => !Number.isSafeInteger(count) || count < 0)
```

### app/lib/reporting/shopify-product-funnel-delivery.server.js

```text
loadReport
:71 P const publication = result.rows.length === 1 ? result.rows[0] : null;
```

### app/lib/reporting/shopify-report-correction.server.js

```text
isKey
:17 V return typeof value === "string" && value.trim() !== "" && value.length <= 512;
indexRows
:40 B || (value !== null && (typeof value !== "string" || Buffer.byteLength(value, "utf8") > 128)))) {
appendChange
:58 V if (Object.keys(changes).length === 0) return true;
:67 V if (Object.keys(attributes).length > 15) throw new RangeError("SHOPIFY_REPORT_CORRECTION_FIELD_COUNT_INVALID");
```

### app/lib/reporting/shopify-report-dataset-loader.server.js

```text
stop
:21 P || !Array.isArray(receipt.batchIds) || receipt.batchIds.length === 0) {
:31 P if (result?.rows?.length !== 1 || !Object.hasOwn(result.rows[0], "result")) throw new Error("SHOPIFY_REPORT_DATASET_READ_INVALID");
```

### app/lib/reporting/shopify-report-event.server.js

```text
validTimestamp
:22 V const canonical = value.length === 20 ? `${value.slice(0, -1)}.000Z` : value;
reportAttributes
:35 B if (text ? typeof value !== "string" || Buffer.byteLength(value, "utf8") > 128 : !Number.isSafeInteger(value)) {
:40 V if (fields.length === 0 || fields.length > 15) throw new RangeError("SHOPIFY_REPORT_EVENT_FIELD_COUNT_INVALID");
prepareShopifyReportEvent
:49 V || [publicationKey, rowKey].some(key => typeof key !== "string" || key.trim() === "" || key.length > 512)) {
```

### app/lib/reporting/shopify-report-publication-snapshot.server.js

```text
projection
:65 B || (value !== null && (typeof value !== "string" || Buffer.byteLength(value, "utf8") > 128)))
prepareShopifyReportPublicationSnapshot
:114 P const pageCount = Math.max(1, Math.ceil(selected.length / rowsPerPage));
readShopifyReportPublicationSnapshot
:128 D || !Number.isSafeInteger(snapshot.rowCount) || snapshot.rowCount < 0
:130 P || !Array.isArray(snapshot.pages) || snapshot.pages.length !== Math.max(1, Math.ceil(snapshot.rowCount / rowsPerPage))
```

### app/lib/reporting/shopify-report-row.server.js

```text
usableLabel
:82 B return typeof value === "string" && value.trim() !== "" && Buffer.byteLength(value, "utf8") <= 128
```

### app/lib/reporting/shopify-report-snapshot-repository.server.js

```text
single
:9 P if (result?.rows?.length !== 1 || !Object.hasOwn(result.rows[0], "result")) {
```

### app/lib/reporting/shopify-reread-report-delivery.server.js

```text
createShopifyRereadReportDelivery
:22 P || !Array.isArray(receipt.batchIds) || receipt.batchIds.length === 0) unavailable();
:36 P || handles.some(handle => publication.views.filter(view => view?.eventHandle === handle && Array.isArray(view.rows)).length !== 1)) {
:62 P if (rows.length === 0) continue;
:66 D || [outcome.received, outcome.alreadyReceived].some(count => !Number.isSafeInteger(count) || count < 0)
```

### app/lib/shopify/app-pricing-entitlement.server.js

```text
normalizeActiveSubscription
:84 B if (Array.isArray(payload.errors) && payload.errors.length > 0) {
:117 V if (typeof subscription.billingPeriod !== "string" || subscription.billingPeriod.length === 0) {
:123 V if (!Array.isArray(subscription.items) || subscription.items.length === 0) {
```

### app/lib/shopify/klaviyo-click-product-verification.server.js

```text
verifyKlaviyoClickProducts
:39 V if (body?.errors !== undefined && (!Array.isArray(body.errors) || body.errors.length > 0)
```

### app/lib/shopify/order-collection.server.js

```text
createShopifyOrderReadExecution
:36 T const maxima={maxElapsedMs:600000,maxRequests:10000,maxRows:1000000,maxBytes:134217728,pageSize:100};
:37 D if(Object.entries(maxima).some(([key,max])=>!Number.isSafeInteger(caps[key])||caps[key]<1||caps[key]>max))fail("LIMITS_INVALID");
```

### app/lib/shopify/order-read-protocol.server.js

```text
shopifyOrderReadFamily
:65 V if(typeof raw!=="string"||raw.length>65536)return null;
text
:105 V if(typeof v!=="string"||v.length>8192)fail("SCHEMA_INVALID");return v;
money
:114 V const m=v[k];if(!object(m)||typeof m.amount!=="string"||m.amount.length>128||! /^-?\d+(?:\.\d+)?$/.test(m.amount))fail("MONEY_INVALID");
connection
:152 P if(end!==(cursors.at(-1)??null)||v.pageInfo.hasNextPage&&(rows.length===0||end===request.variables.after))fail("PAGE_INVALID");
line
:164 D if(![v.quantity,v.currentQuantity].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647)||typeof v.isGiftCard!=="boolean")fail("SCHEMA_INVALID");
visit
:174 V if(!object(v)||typeof v.id!=="string"||v.id.length>2048||!/^gid:\/\/shopify\/CustomerVisit\/[^\s?#]+$/.test(v.id))fail("VISIT_INVALID");
parseShopifyOrderPage
:183 V if(!object(body)||(Object.hasOwn(body,"errors")&&(!Array.isArray(body.errors)||body.errors.length>0))
:189 V ||Object.hasOwn(s,"warnings")&&(!Array.isArray(s.warnings)||s.warnings.length>0)))fail("SEARCH_INVALID");
```

### app/lib/shopify/partner-api.server.js

```text
readShopifyPartnerRuntimeConfig
:20 V accessToken.length === 0 ||
createShopifyPartnerApi
:44 V if (typeof query !== "string" || query.length === 0 || !variables) {
```

### app/lib/shopify/permission-scope-protocol.server.js

```text
shopifyPermissionScopeFamily
:16 V if(typeof raw!=="string"||raw.length>65536)return null;
:21 V if(keys!=="query"&&(keys!=="query,variables"||!object(body.variables)||Object.keys(body.variables).length!==0))return null;
parseShopifyPermissionScopePage
:29 V if(!object(body)||(Object.hasOwn(body,"errors")&&(!Array.isArray(body.errors)||body.errors.length>0))||!object(body.data))fail("RESPONSE_INVALID");
:35 V if(scopes.some(s=>typeof s!=="string"||s.length>200||!/^[a-z][a-z0-9_]*$/.test(s))||new Set(scopes).size!==scopes.length)fail("RESPONSE_INVALID");
```

### app/lib/shopify/permission-scopes.server.js

```text
readShopifyPermissionScopes
:37 V if ((body?.errors && (!Array.isArray(body.errors) || body.errors.length > 0))
:46 V || !Array.isArray(installation.accessScopes) || installation.accessScopes.length > 100) {
:50 V if (scopes.some(scope => typeof scope !== "string" || scope.length > 200 || !/^[a-z][a-z0-9_]*$/.test(scope))
```

### app/lib/shopify/permission-settings.server.js

```text
validScopeBinding
:16 V && Object.keys(value).length === 3;
selectionSnapshot
:20 V if (typeof result.connectionId !== "string" || !result.connectionId || result.connectionId.length > 128
:24 V if (!Array.isArray(result.accounts) || result.accounts.length > 10000) throw new Error("PERMISSION_SETTINGS_ACCOUNTS_INVALID");
:27 V if (typeof account?.id !== "string" || !account.id || account.id.length > 128 || ids.has(account.id)
:28 V || typeof account.name !== "string" || account.name.length > 512) throw new Error("PERMISSION_SETTINGS_ACCOUNTS_INVALID");
:32 V if (reportingAccountId !== null && (typeof reportingAccountId !== "string" || !reportingAccountId || reportingAccountId.length > 128)) {
providerStatus
:42 V if (!projection || projection.accounts.length < 1 || projection.accounts.length > 3
expectedBinding
:49 V if (typeof value?.connectionId !== "string" || !value.connectionId || value.connectionId.length > 128
check
:179 V if (!Array.isArray(selectedAccountIds) || selectedAccountIds.length < 1 || selectedAccountIds.length > 3
:180 V || selectedAccountIds.some(id => typeof id !== "string" || !id || id.length > 128)
:185 V if (typeof reportingAccountId !== "string" || !reportingAccountId || reportingAccountId.length > 128) throw new Error("PERMISSION_SETTINGS_ACCOUNTS_INVALID");
```

### app/lib/shopify/privacy-lifecycle.server.js

```text
createPrivacyLifecycleRuntime
:69 P if(response.rows?.length!==1)throw Error("SOURCE_PRIVACY_RUN_INVALID");
```

### app/lib/shopify/privacy-webhook.server.js

```text
sourceRequestScope
:72 P if (!Array.isArray(rows) || rows.length > 1000) throw new InvalidShopifyWebhookError("SHOPIFY_WEBHOOK_ORDER_SCOPE_INVALID");
```

### app/lib/shopify/product-identity-verification.server.js

```text
defaultVariantSku
:48 V if (product?.hasOnlyDefaultVariant !== true || !Array.isArray(variants) || variants.length !== 1) return null;
verifyShopifyProductCandidate
:90 V || (Object.hasOwn(body, "errors") && (!Array.isArray(body.errors) || body.errors.length > 0))
:110 B const productTitle = typeof title === "string" && title.trim() && Buffer.byteLength(title,"utf8") <= 128
```

### app/lib/shopify/progressive-permissions.server.js

```text
scopeList
:16 V if (!Array.isArray(values) || values.length > 100 || values.some(v => typeof v !== "string"
createShopifyProgressivePermissions
:25 T optionalScopesReleased = false, now = () => new Date(), maxElapsedMs = 120000} = {}) {
prepare
:112 V if (!body || body.errors && (!Array.isArray(body.errors) || body.errors.length > 0)
```

### app/lib/shopify/provider-claim-prewrite.server.js

```text
reviewShopifyProviderClaimReadiness
:15 V if(Object.keys(extra).length||!Array.isArray(providers)||providers.length<1||providers.length>10000)fail("INPUT_INVALID");
```

### app/lib/shopify/session-envelope.server.js

```text
requiredBuffer
:28 B if (length === null ? buffer.length === 0 : buffer.length !== length) {
readSessionEncryptionKey
:46 V if (key.length !== 32) throw invalidKey();
```

### app/lib/ui/permission-settings-response.js

```text
permissionResponseMatches
:27 V && validSelection(reply.connection) && reply.connection.accounts.length >= 1 && reply.connection.accounts.length <= 3
validShopifyScopeRequest
:42 V && Object.keys(b).length === 3 && value.authorizationUrl === undefined;
validSelection
:47 V if (typeof value?.connectionId !== "string" || !value.connectionId || value.connectionId.length > 128
:48 V || !Number.isSafeInteger(value.version) || value.version < 1 || !Array.isArray(value.accounts) || value.accounts.length > 10000
:49 V || value.reportingAccountId !== null && (typeof value.reportingAccountId !== "string" || !value.reportingAccountId || value.reportingAccountId.length > 128)) return false;
:52 V if (typeof account?.id !== "string" || !account.id || account.id.length > 128 || ids.has(account.id)
:53 V || typeof account.name !== "string" || account.name.length > 512) return false;
```

### app/routes/_admin.settings.tsx

```text
shouldRevalidate
:480 V if (encoded !== null && (typeof encoded !== "string" || encoded.length > 512)) throw new Error("PERMISSION_SETTINGS_SCOPE_BINDING_INVALID");
:494 V if (encoded.length > 1024) throw new Error("PERMISSION_SETTINGS_ACCOUNTS_INVALID");
continueKlaviyoSetup
:1002 V const account = ids.length === 1 ? klaviyoSetupAccount(state.klaviyo.accounts, ids[0]) : null;
prepareKlaviyoCorrection
:1335,1464,1527 D max={99999999.99}
:1444 V disabled={permissions.busy || (klaviyoPeriods.length === 0)}
```

### app/routes/auth.google-ads.callback.ts

```text
parameter
:25 V if (value.length < 1 || value.length > maximum) {
```

### app/routes/auth.klaviyo.callback.ts

```text
parameter
:13 V if (value.length < 1 || value.length > maximum) {
```

### app/routes/auth.meta.callback.ts

```text
parameter
:15 V if (value.length < 1 || value.length > maximum) {
```

### app/routes/internal.google.merchant-links.ts

```text
—
:3 T export const config={maxDuration:60};
```

### app/routes/internal.google.raw-capture.ts

```text
—
:6 T export const config={maxDuration:120,regions:["fra1"]};
```

### app/routes/internal.klaviyo.raw-capture.ts

```text
—
:6 T export const config={maxDuration:180,regions:["fra1"]};
```

### app/routes/internal.meta.raw-capture.ts

```text
—
:6 T export const config={maxDuration:120,regions:["fra1"]};
```

### app/routes/internal.privacy.source-worker.ts

```text
—
:3 T export const config={maxDuration:60,regions:["fra1"]};
```

### supabase/migrations/20261006140517_eo02b_workspace_installation_authority.sql

```text
shopify.bootstrap_installation
:121 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
```

### supabase/migrations/20261006140828_eo02b_acceptance_probe.sql

```text
—
:41 Z verified_at - interval '1 second'
```

### supabase/migrations/20261006142841_eo02c_shopify_app_pricing_entitlement.sql

```text
billing.apply_shopify_app_pricing_snapshot
:161 Z or p_observed_at > statement_timestamp() + interval '1 minute'
```

### supabase/migrations/20261006142953_eo02c_disambiguate_upserts.sql

```text
billing.apply_shopify_app_pricing_snapshot
:47 Z or p_observed_at > statement_timestamp() + interval '1 minute'
```

### supabase/migrations/20261006143039_eo02c_acceptance_probe.sql

```text
—
:11 Z trial_observed timestamptz := statement_timestamp() - interval '2 hours';
:31 Z trial_observed - interval '1 hour',
:46,64 Z trial_observed + interval '14 days',
:88,113 Z trial_observed - interval '1 day',
:89,114 Z trial_observed + interval '29 days',
:92 Z trial_observed - interval '1 second',
:117 Z trial_observed + interval '1 hour',
:127 Z trial_observed + interval '30 minutes'
:141 Z trial_observed + interval '90 minutes'
:161 Z trial_observed + interval '90 minutes',
```

### supabase/migrations/20261008104511_eo02c_encrypted_shopify_runtime_sessions.sql

```text
shopify.runtime_sessions
:7 V check (char_length(session_id) between 1 and 255),
:11 B check (octet_length(payload_ciphertext) > 0),
shopify.store_runtime_session
:56 V or char_length(p_session_id) not between 1 and 255
:62 B or octet_length(p_nonce) <> 12
:64 B or octet_length(p_auth_tag) <> 16
```

### supabase/migrations/20261008140818_eo02d_privacy_lifecycle.sql

```text
privacy.webhook_claims
:12 V webhook_id text not null unique check (char_length(webhook_id) between 8 and 128),
:13 V event_id text check (event_id is null or char_length(event_id) between 8 and 128),
:27 Z triggered_at is null or received_at >= triggered_at - interval '1 minute'
privacy.deletion_runs
:37 V request_key text not null unique check (char_length(request_key) between 8 and 128),
:50 K attempt_count integer not null default 0 check (attempt_count >= 0),
shopify.bootstrap_installation
:136 B or octet_length(p_shop_identity_sha256) <> 32
:138 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
privacy.claim_shopify_webhook
:254 V or char_length(p_webhook_id) not between 8 and 128
:263 B or octet_length(p_shop_identity_sha256) <> 32
:267 Z or p_received_at > statement_timestamp() + interval '1 minute'
:360 Z p_shop_identity_sha256, run_kind, p_received_at, p_received_at + interval '30 days'
privacy.request_workspace_deletion
:388 V if p_request_key is null or char_length(p_request_key) not between 8 and 128
:393 B or p_shop_identity_sha256 is null or octet_length(p_shop_identity_sha256) <> 32
:395 Z or p_requested_at > statement_timestamp() + interval '1 minute' then
```

### supabase/migrations/20261009070314_eo02bc_installed_shop_authority.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '60s';
billing.apply_shopify_app_pricing_snapshot
:66 Z or p_observed_at > statement_timestamp() + interval '1 minute'
```

### supabase/migrations/20261009074901_eo02d_durable_deletion_worker.sql

```text
privacy.process_deletion_queue
:29 P if p_batch_size is null or p_batch_size < 1 or p_batch_size > 100 then
:46 K and run.attempt_count < 20
:113 Z where end_time < pg_catalog.now() - interval '30 days';$$
```

### supabase/migrations/20261009075721_eo02d_worker_conditional_expression_fix.sql

```text
privacy.process_deletion_queue
:27 P if p_batch_size is null or p_batch_size < 1 or p_batch_size > 100 then
:44 K and run.attempt_count < 20
```

### supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql

```text
integrations.oauth_transactions
:34 Z check (expires_at = created_at + interval '10 minutes'),
integrations.create_oauth_transaction
:108 B or p_state_digest is null or octet_length(p_state_digest) <> 32
:109 B or p_transaction_nonce is null or octet_length(p_transaction_nonce) <> 32
:111 Z or p_created_at > statement_timestamp() + interval '1 minute' then
:147 Z p_pkce_challenge, p_created_at, p_created_at + interval '10 minutes'
integrations.claim_oauth_transaction
:213 B or p_state_digest is null or octet_length(p_state_digest) <> 32
```

### supabase/migrations/20261009113645_eo03b_token_vault.sql

```text
integrations.oauth_pkce_envelopes
:17 B payload_ciphertext bytea not null check (octet_length(payload_ciphertext) > 0),
integrations.provider_credential_envelopes
:41 B payload_ciphertext bytea not null check (octet_length(payload_ciphertext) > 0),
integrations.store_oauth_pkce_envelope
:133 B or p_payload_ciphertext is null or octet_length(p_payload_ciphertext) < 1
:134 B or p_nonce is null or octet_length(p_nonce) <> 12
:135 B or p_auth_tag is null or octet_length(p_auth_tag) <> 16
integrations.store_provider_credential_envelope
:290 B or p_payload_ciphertext is null or octet_length(p_payload_ciphertext) < 1
:291 B or p_nonce is null or octet_length(p_nonce) <> 12
:292 B or p_auth_tag is null or octet_length(p_auth_tag) <> 16
```

### supabase/migrations/20261009130713_eo03c_connection_account_authority.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
integrations.provider_accounts
:45 V and length(provider_account_id) between 1 and 255),
:48 V and length(display_name) between 1 and 255),
:57 V and length(provider_status) between 1 and 100
:63 V check (timezone_name is null or length(timezone_name) between 1 and 100),
:69 V and length(login_account_id) between 1 and 255
integrations.establish_provider_account_authority
:183 V or length(value) < 1
:184 V or length(value) > 200
:189 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:190 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:224 V or length(btrim(item.value ->> 'id')) < 1
:225 V or length(btrim(item.value ->> 'id')) > 255
:226 V or length(btrim(item.value ->> 'name')) < 1
:227 V or length(btrim(item.value ->> 'name')) > 255
:234 V or length(item.value ->> 'status') not between 1 and 100
:248 V or length(item.value ->> 'timezone') not between 1 and 100
:255 V or length(btrim(item.value ->> 'login_account_id')) not between 1 and 255
integrations.select_reporting_account
:419 V or length(p_provider_account_id) < 1
:421 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:422 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
```

### supabase/migrations/20261009131339_eo03c_owner_policies_fk_indexes.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
```

### supabase/migrations/20261009141549_eo03d_provider_connection_lifecycle.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
:25 V and length(disconnect_reason) between 1 and 200
```

### supabase/migrations/20261011114438_eo04c_provider_authorization_handoff.sql

```text
integrations.provider_authorization_handoffs
:26 Z check (expires_at = created_at + interval '10 minutes'),
integrations.create_provider_authorization_handoff
:83 Z or p_created_at < statement_timestamp() - interval '1 minute'
:84 Z or p_created_at > statement_timestamp() + interval '1 minute' then
:132 Z p_created_at, p_created_at + interval '10 minutes'
integrations.expire_provider_authorization_handoffs
:278 D if p_observed_at is null or p_limit is null or p_limit < 1 or p_limit > 500 then
```

### supabase/migrations/20261011163811_eo04c_durable_selection_and_reconnect.sql

```text
integrations.create_provider_authorization_handoff
:81 Z or p_created_at < statement_timestamp() - interval '1 minute'
:82 Z or p_created_at > statement_timestamp() + interval '1 minute' then
integrations.expire_provider_authorization_handoffs
:383 D if p_observed_at is null or p_limit is null or p_limit < 1 or p_limit > 500 then
```

### supabase/migrations/20261011181612_eo04c_canonical_google_account_selection.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
integrations.stage_provider_account_selection
:74 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:75 Z or p_verified_at > statement_timestamp() + interval '1 minute'
:79 V or length(value) not between 1 and 200
integrations.complete_pending_provider_account_selection
:229 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:230 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:254 V or length(btrim(item.value ->> 'id')) not between 1 and 255
:255 V or length(btrim(item.value ->> 'name')) not between 1 and 255
```

### supabase/migrations/20261011183443_eo04c_qualify_account_selection_columns.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
integrations.stage_provider_account_selection
:38 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:39 Z or p_verified_at > statement_timestamp() + interval '1 minute'
:43 V or length(value) not between 1 and 200
integrations.complete_pending_provider_account_selection
:163 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:164 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:188 V or length(btrim(item.value ->> 'id')) not between 1 and 255
:189 V or length(btrim(item.value ->> 'name')) not between 1 and 255
```

### supabase/migrations/20261011194721_eo04c_reporting_account_completion.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
integrations.complete_pending_provider_account_selection
:85 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:86 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:110 V or length(btrim(item.value ->> 'id')) not between 1 and 255
:111 V or length(btrim(item.value ->> 'name')) not between 1 and 255
integrations.load_pending_reporting_account_selection
:297 D having count(account.id) between 2 and 3;
integrations.complete_pending_reporting_account_selection
:330 V or length(p_provider_account_id) not between 1 and 255
:332 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:333 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
```

### supabase/migrations/20261013173301_eo04d_klaviyo_spend_ledger.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
integrations.klaviyo_email_spend_periods
:35 V and length(provider_account_id) between 1 and 255
integrations.complete_klaviyo_setup_with_spend
:98 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:99 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:111 V or length(btrim(p_account ->> 'id')) not between 1 and 255
:112 V or length(btrim(p_account ->> 'name')) not between 1 and 255
:114 V or coalesce(length(p_account ->> 'timezone'), 0) not between 1 and 100
integrations.append_klaviyo_spend_period
:259 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:260 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:300 V or coalesce(length(btrim(p_account ->> 'name')), 0) not between 1 and 255
:301 V or coalesce(length(p_account ->> 'timezone'), 0) not between 1 and 100
```

### supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
integrations.append_klaviyo_spend_period
:49 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:50 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:90 V or coalesce(length(btrim(p_account ->> 'name')), 0) not between 1 and 255
:91 V or coalesce(length(p_account ->> 'timezone'), 0) not between 1 and 100
```

### supabase/migrations/20261013201049_eo04d_klaviyo_reconnect_same_day_spend.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
integrations.complete_klaviyo_setup_with_spend
:44 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:45 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:57 V or length(btrim(p_account ->> 'id')) not between 1 and 255
:58 V or length(btrim(p_account ->> 'name')) not between 1 and 255
:60 V or coalesce(length(p_account ->> 'timezone'), 0) not between 1 and 100
```

### supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
integrations.complete_klaviyo_setup_with_spend
:43 Z or p_verified_at < statement_timestamp() - interval '10 minutes'
:44 Z or p_verified_at > statement_timestamp() + interval '1 minute' then
:56 V or length(btrim(p_account ->> 'id')) not between 1 and 255
:57 V or length(btrim(p_account ->> 'name')) not between 1 and 255
:59 V or coalesce(length(p_account ->> 'timezone'), 0) not between 1 and 100
```

### supabase/migrations/20261017135321_eo04d_klaviyo_reauthorization_state.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
```

### supabase/migrations/20261018152910_a6tech01_retire_provider_authorization_handoffs.sql

```text
—
:5 T set local lock_timeout = '5s';
:6 T set local statement_timeout = '30s';
```

### supabase/migrations/20261018181906_a6tech01_privacy_workspace_fk_indexes.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
```

### supabase/migrations/20261020092429_eo05a_refresh_work_tracking.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
operations.refresh_runs
:33 V account_id text not null check (length(account_id) between 1 and 256),
:34 V job_id text not null check (length(job_id) between 1 and 256),
```

### supabase/migrations/20261020100851_eo05a_refresh_stop_records.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
operations.refresh_work_stops
:11 V account_id text not null check (length(account_id) between 1 and 256),
:12 V job_id text not null check (length(job_id) between 1 and 256),
operations.record_refresh_work_stop
:79 V or p_account is null or length(p_account) not between 1 and 256 or p_account<>btrim(p_account)
:80 V or p_job is null or length(p_job) not between 1 and 256 or p_job<>btrim(p_job)
```

### supabase/migrations/20261020111425_eo05a_refresh_chunk_progress.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.refresh_work_progress
:10 V account_id text not null check (length(account_id) between 1 and 256),
:11 V job_id text not null check (length(job_id) between 1 and 256),
operations.advance_refresh_work_stage
:32 B if p_stage is null or p_from is null or p_to is null or p_from>p_to or p_rows is null or p_bytes is null or p_rows<0 or p_bytes<0
:41 B if p_stage<>'ready_for_dataset' and (p_rows<>0 or p_bytes<>0) then raise exception 'REFRESH_STAGE_COUNTS_INVALID'; end if;
```

### supabase/migrations/20261020120802_eo05a_refresh_queue_check.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
operations.refresh_queue_control
:10 D max_workspaces integer check (max_workspaces > 0),
:11 D max_accounts integer check (max_accounts > 0),
:12 B max_snapshot_bytes integer check (max_snapshot_bytes > 0),
:13 T max_snapshot_age_ms integer check (max_snapshot_age_ms > 0),
operations.refresh_queue_accounts
:24 V account_id text not null check (length(account_id) between 1 and 256),
:25 V connection_id text not null check (length(connection_id) between 1 and 256),
operations.commit_refresh_queue_check
:108 V or length(coalesce(a->>'accountId','')) not between 1 and 256 or a->>'accountId' <> btrim(a->>'accountId')
:109 V or length(coalesce(a->>'connectionId','')) not between 1 and 256 or a->>'connectionId' <> btrim(a->>'connectionId')
```

### supabase/migrations/20261020122907_eo05a_refresh_entitlement_check.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
```

### supabase/migrations/20261020124834_eo05a_refresh_native_inventory.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
```

### supabase/migrations/20261020131343_eo05a_refresh_preflight_bridge.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
operations.refresh_work_bindings
:17 V partition_id text not null check(length(partition_id) between 1 and 256),
operations.commit_refresh_preflight
:99 V or length(coalesce(p_partition,'')) not between 1 and 256 then return false; end if;
:110 K or selected->>'provider'<>q.provider or selected->>'accountId'<>q.account_id or (selected->'cost'->>'requests')::bigint<2
```

### supabase/migrations/20261020134823_eo05a_shared_api_quota.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
operations.api_quota_policies
:15 D max_outstanding integer not null check(max_outstanding>0),
operations.reserve_shared_api_quota
:72 D if n not between 1 and 16 then return jsonb_build_object('status','not_configured'); end if;
:99 T values(p.id,p_attempt,p_operation,p_lane,p.units,t,t+(p.window_ms+p.dispatch_delay_ms)::double precision*interval '1 millisecond');
operations.cleanup_shared_api_quota
:139 K if p_limit is null or p_limit not between 1 and 1000 then raise exception 'API_QUOTA_CLEANUP_INVALID'; end if;
```

### supabase/migrations/20261020143838_eo05a_quota_work_wait.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.commit_refresh_preflight
:69 V or length(coalesce(p_partition,'')) not between 1 and 256 then return false; end if;
:79 K or selected->>'provider'<>q.provider or selected->>'accountId'<>q.account_id or (selected->'cost'->>'requests')::bigint<2 then return false; end if;
```

### supabase/migrations/20261020150205_eo05a_quota_stop_scope.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261020152516_eo05a_quota_scope_resolver.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.shared_api_quota_profile_valid
:48 K and (select count(*) from operations.api_quota_bindings qb where qb.operation_key=p_operation) between 1 and 16
```

### supabase/migrations/20261020161840_eo05a_quota_authority_binding.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.refresh_quota_contexts
:27 V or (provider='klaviyo' and length(account_id) between 1 and 256 and api_version ~ '^\d{4}-\d{2}-\d{2}$'))))
```

### supabase/migrations/20261020164124_eo05a_quota_response_feedback.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.record_shared_api_quota_feedback
:38 V if status=429 or p_feedback->>'limit' is null or (p_feedback->>'limit')::numeric<1 or p_feedback->>'remaining' is null
:40 K or (p_feedback->>'resetSeconds')::numeric>60 or p_feedback->>'retryAfterSeconds' is not null then raise exception 'API_QUOTA_FEEDBACK_INVALID'; end if;
:42 K if status<>429 or p_feedback->>'retryAfterSeconds' is null or (p_feedback->>'retryAfterSeconds')::numeric>2147483647
:54 V if status between 200 and 299 and p_feedback->>'kind'='steady' and (p_feedback->>'remaining')::bigint=0 then
:55 Z proposed_hold:=t+(p_feedback->>'resetSeconds')::integer*interval '1 second';
operations.reserve_shared_api_quota
:78 K if (select count(*) from operations.api_quota_bindings where operation_key=p_operation) not between 1 and 16
```

### supabase/migrations/20261020165755_eo05a_google_quota_diagnostic.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261020172928_eo05a_refresh_scheduled_queue_check.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
```

### supabase/migrations/20261020184556_eo05a_refresh_interrupted_work.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261020193814_eo05a_refresh_queue_entry_role.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261028132721_eo05a_admin_quota_context.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
:18 V and account_id is not null and length(account_id)<=253 and account_id ~ '^[a-z0-9][a-z0-9-]*\.myshopify\.com$'
:24 V or (provider='klaviyo' and length(account_id) between 1 and 256 and api_version ~ '^\d{4}-\d{2}-\d{2}$')))
```

### supabase/migrations/20261028141201_eo05a_admin_cost_budget.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261028143322_eo05a_admin_cost_feedback.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261028152713_eo05a_merchant_quota_context.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261028161123_eo05a_identity_authority_snapshot.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261028164208_eo05a_identity_oauth_atomic_stage.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
integrations.commit_identity_oauth_credential
:40 Z or p_verified_at is null or p_verified_at < statement_timestamp()-interval '10 minutes'
:41 Z or p_verified_at > statement_timestamp()+interval '1 minute'
:43 D or p_scopes is null or cardinality(p_scopes) not between 1 and 100
:44 V or exists(select 1 from unnest(p_scopes) s(v) where v is null or v<>btrim(v) or length(v) not between 1 and 200)
:51 V if jsonb_array_length(p_accounts) not between 1 and 1000
```

### supabase/migrations/20261028175738_eo05a_google_identity_renewal_receipt.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
integrations.commit_google_identity_renewal
:31 Z or p_verified is null or p_verified<statement_timestamp()-interval '10 minutes'
:32 Z or p_verified>statement_timestamp()+interval '1 minute'
:33 Z or p_expires is null or p_expires<=statement_timestamp()+interval '1 minute'
:34 Z or p_expires>p_verified+interval '1 day'
:35 D or p_scopes is null or cardinality(p_scopes) not between 1 and 100
:36 V or exists(select 1 from unnest(p_scopes) s(v) where v is null or v<>btrim(v) or length(v) not between 1 and 200)
```

### supabase/migrations/20261028185046_eo05a_shopify_installation_owner_read.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
```

### supabase/migrations/20261028201729_eo05a_shopify_order_pending_queue.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.shopify_order_queue_control
:12 D max_pending_total integer check(max_pending_total between 1 and 1000000),
:13 D max_pending_per_installation integer check(max_pending_per_installation between 1 and 1000000),
operations.shopify_order_pending_ranges
:23 D include_order_history boolean not null,page_size integer not null check(page_size between 1 and 100),
operations.enqueue_shopify_order_range
:96 D or p_to>statement_timestamp() or p_history is null or p_page is null or p_page not between 1 and 100
:122 V if jsonb_typeof(p_routes)<>'array' or jsonb_array_length(p_routes)<>5 then raise exception 'SHOPIFY_ORDER_QUEUE_ROUTES_INVALID'; end if;
```

### supabase/migrations/20261028204502_eo05a_shopify_order_worker_reservation.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
:13 K and (worker_cost->>'requests')::numeric>0 and (worker_cost->>'dbWrites')::numeric>0
:14 B and (worker_cost->>'connections')::numeric>0 and (worker_cost->>'rows')::numeric>0 and (worker_cost->>'bytes')::numeric>0));
```

### supabase/migrations/20261028212220_eo05a_shopify_order_entitlement_intent.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261028220207_eo05a_shopify_order_admin_read.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
:10 D add column order_request_count integer not null default 0 check(order_request_count between 0 and 10000),
operations.begin_shopify_order_read
:55 D if p_limits is null or jsonb_typeof(p_limits)<>'object' or (select count(*) from jsonb_object_keys(p_limits))<>5
:62 T if (p_limits->>'maxElapsedMs')::numeric>600000 or (p_limits->>'maxRequests')::numeric>10000
:67 T order_deadline_at=least(p_deadline,clock_timestamp()+(p_limits->>'maxElapsedMs')::double precision*interval '1 millisecond') where attempt_id=p_attempt;
```

### supabase/migrations/20261029083341_eo05a_shopify_order_fair_dispatch.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.reserve_next_shopify_order_work
:20 K if p_attempt is null or p_max_candidates is null or p_max_candidates not between 1 and 100
```

### supabase/migrations/20261029091041_eo05a_shopify_order_reconciliation.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
:10 D add column entitlement_request_count integer default 0 check(entitlement_request_count between 0 and 1),
```

### supabase/migrations/20261031181313_eo05a_identity_oauth_reconnect.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
integrations.commit_identity_oauth_credential
:37 Z or p_verified_at is null or p_verified_at < statement_timestamp()-interval '10 minutes'
:38 Z or p_verified_at > statement_timestamp()+interval '1 minute'
:40 D or p_scopes is null or cardinality(p_scopes) not between 1 and 100
:41 V or exists(select 1 from unnest(p_scopes) s(v) where v is null or v<>btrim(v) or length(v) not between 1 and 200)
:48 V if jsonb_array_length(p_accounts) not between 1 and 1000
```

### supabase/migrations/20261102083049_eo05b_source_evidence_foundation.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_source_batch
:161 B if p_attempt is null or p_ordinal is null or p_ordinal<0 or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>16777216
:164 V if jsonb_typeof(p->k) is distinct from 'array' or jsonb_array_length(p->k)>1000 then raise exception 'SOURCE_BOUNDS_INVALID'; end if;
:171 T if deadline is null or not isfinite(deadline) or deadline<=statement_timestamp() or deadline>meta_until or length(coalesce(policy->k->>'version','')) not between 1 and 128 then raise exception 'SOURCE_POLICY_INVALID'; end if;
evidence.purge_expired_source_pages
:292 D if p_workspace is null or p_after is null or p_after<0 or p_limit is null or p_limit not between 1 and 1000 then raise exception 'SOURCE_PURGE_BOUNDS'; end if;
evidence.read_source_pages
:305 D if p_limit is null or p_limit not between 1 and 100 or p_after is null or p_after<0 then raise exception 'SOURCE_READ_BOUNDS'; end if;
```

### supabase/migrations/20261102095846_eo05b_shopify_order_source_capture.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261102105726_eo05b_google_source_capture.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_google_identity_source
:35 T or (p_read->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261102124704_eo05b_meta_source_capture.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_meta_identity_source
:40 T or (p_read->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261102134448_eo05b_klaviyo_source_capture.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_klaviyo_identity_source
:18 V or sc->>'metricId' is null or length(sc->>'metricId') not between 1 and 256
:46 T or (p_read->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261102143502_eo05b_customer_source_privacy.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
privacy.valid_source_request_scope
:12 V and p->'version'='1'::jsonb and jsonb_typeof(p->'orders')='array' and jsonb_array_length(p->'orders')<=1000
privacy.customer_source_snapshot
:65 B if octet_length(result::text)>40000000 then raise exception 'SOURCE_PRIVACY_SNAPSHOT_BOUNDS';end if;
```

### supabase/migrations/20261102155324_eo05b_source_retention.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
:8 Z check(jsonb_typeof(source_retention_receipts)='array' and jsonb_array_length(source_retention_receipts)<=1000 and octet_length(source_retention_receipts::text)<=1048576);
evidence.retention_ready
:59 P if cardinality(batches)=0 or cardinality(batches)>1000 or exists(select 1 from unnest(batches) x where not exists(select 1 from evidence.source_batches b
evidence.cleanup_source_retention
:99 D if p_workspace is null or p_installation is null or p_generation is null or p_operation is null or p_after is null or p_after<0 or p_limit is null or p_limit not between 1 and 1000
:100 T or p_deadline is null or not isfinite(p_deadline) or p_deadline<=clock_timestamp() or p_deadline>clock_timestamp()+interval '10 minutes'
:103 V or length(p_audit->>'version') not between 1 and 128 or (p_audit->>'version') is null
:105 Z or coalesce((p_audit->>'maxReceipts')::integer not between 1 and 1000,true) then raise exception 'SOURCE_RETENTION_INPUT_INVALID';end if;
:128 P if (select count(distinct x) from unnest(touched||batch_ids) x)>1000 then held:=held+1;continue;end if;
evidence.read_source_pages
:178 D if p_limit is null or p_limit not between 1 and 100 or p_after is null or p_after<0 then raise exception 'SOURCE_READ_BOUNDS';end if;
```

### supabase/migrations/20261102175402_eo05b_product_verification_evidence.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_klaviyo_identity_source
:18 V or sc->>'metricId' is null or length(sc->>'metricId') not between 1 and 256
:48 T or (p_read->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261102185842_eo05b_verified_mapping_store.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
identity.mapping_review_state
:35 V and (r.applicability->>'maxObservationAgeMs')::bigint between 1 and 86400000,false)
:51 Z and (rd->>'completedAt')::timestamptz>clock_timestamp()-((r.applicability->>'maxObservationAgeMs')::bigint*interval '1 millisecond')
:74 V or jsonb_array_length(refs) not between 2 and 100 or not exists(select 1 from jsonb_array_elements(refs) x where x->>'target'='rule')
:81 B if total_bytes>16777216 or page.retain_until<=clock_timestamp() then raise exception 'MAPPING_EVIDENCE_BOUNDS';end if;
identity.commit_verified_mapping
:106 B if p_operation is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>16384
:111 T and (p->>'deadlineAt')::timestamptz<=clock_timestamp()+interval '10 minutes',false)
:126 V if coalesce(length(p->'policy'->>'version'),0) not between 1 and 128 or not coalesce(isfinite(until_time) and until_time>clock_timestamp(),false)
identity.lookup_verified_mapping
:156 B if jsonb_typeof(p_identity) is distinct from 'object' or octet_length(p_identity::text)>8192
:159 V or jsonb_typeof(p_identity->'nativeId') is distinct from 'string' or coalesce(length(p_identity->>'nativeId'),0) not between 1 and 1024
```

### supabase/migrations/20261102201443_eo05b_source_rule_review.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
identity.source_rule_review_state
:15 B if jsonb_typeof(p_proposal) is distinct from 'object' or octet_length(p_proposal::text)>8192
:20 V and (p_proposal->>'maxObservationAgeMs')::bigint between 1 and 86400000,false)
:46 Z and (rd->>'completedAt')::timestamptz>clock_timestamp()-((p_proposal->>'maxObservationAgeMs')::bigint*interval '1 millisecond')
:67 V or jsonb_array_length(refs) not between 2 and 32
:74 B if total_bytes>16711680 or page.retain_until<=clock_timestamp() then raise exception 'MAPPING_EVIDENCE_BOUNDS';end if;
identity.commit_reviewed_source_rule
:101 B if p_operation is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>65536
:104 T and (p->>'deadlineAt')::timestamptz<=clock_timestamp()+interval '10 minutes',false)
:124 V or coalesce(length(p->'policy'->>'version'),0) not between 1 and 128
:127 Z or until_time>(s->>'completedAt')::timestamptz+((p->'proposal'->>'maxObservationAgeMs')::bigint*interval '1 millisecond')
:134 B or (p->'page'->>'plainBytes')::bigint not between 1 and 65536
```

### supabase/migrations/20261103221715_eo05_google_refresh_credential_handoff.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
:15 V and length(refresh_job_id) between 1 and 256 and refresh_job_fence>0));
integrations.commit_google_refresh_renewal
:73 V or length(p_job) not between 1 and 256 or p_fence is null or p_fence<1
```

### supabase/migrations/20261104110401_eo05_google_raw_datasets.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_google_dataset_source
:28 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:54 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261104142557_eo05_meta_raw_datasets.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_meta_dataset_source
:24 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:43 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261104161732_eo05_meta_raw_first_day.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.commit_meta_raw_preflight_with_deadline
:46 K or coalesce((selected->'cost'->>'requests')::bigint,0)<2
evidence.commit_meta_dataset_source
:75 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:94 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261104181254_eo05_klaviyo_raw_datasets.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.commit_klaviyo_raw_preflight_with_deadline
:46 K or coalesce((selected->'cost'->>'requests')::bigint,0)<2
evidence.commit_klaviyo_dataset_source
:76 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 2 and 100
:94 P or (x->>'state'='present' and ((x->>'pageCount')::integer<1 or (r->>'dataset'<>'configuration' and (coalesce(x->>'metricId','')!~ '^[A-Za-z0-9_-]+$' or length(x->>'metricId')>256))))
:116 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261104213905_eo05_source_retention_policy.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
:7 Z check(jsonb_typeof(source_retention_policy_receipts)='array' and jsonb_array_length(source_retention_policy_receipts)<=100 and octet_length(source_retention_policy_receipts::text)<=1048576);
evidence.apply_source_retention_policy
:18 T or p_deadline is null or not isfinite(p_deadline) or p_deadline<=clock_timestamp() or p_deadline>clock_timestamp()+interval '10 minutes'
:20 B if jsonb_array_length(p_expected) not between 1 and 1000 or octet_length(p_expected::text)>262144
:33 Z if jsonb_array_length(receipts)>=100 then raise exception 'SOURCE_RETENTION_POLICY_AUDIT_CAPACITY';end if;
:57 Z new_until:=greatest(old_until,recorded+case when row_data->>'retention_class'='metadata' then interval '8760 hours' else interval '2160 hours' end);
```

### supabase/migrations/20261105100338_eo05_customer_request_completion.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261105111527_eo05_private_customer_source_worker.sql

```text
privacy.source_worker_operations
:13 Z retain_until timestamptz not null default (clock_timestamp()+interval '8760 hours'),
:14 B receipt jsonb not null default '{}'::jsonb check(jsonb_typeof(receipt)='object' and octet_length(receipt::text)<=2048),
privacy.reserve_customer_source_work
:44 T if p_operation is null or p_deadline is null or p_deadline<=clock_timestamp() or p_deadline>clock_timestamp()+interval '60 seconds' then raise exception 'PRIVACY_OPERATION_INVALID';end if;
privacy.worker_customer_source_snapshot
:87 B if octet_length(v::text)>40000000 then raise exception 'PRIVACY_SNAPSHOT_LIMIT';end if;
privacy.process_deletion_queue
:156 P if p_batch_size is null or p_batch_size < 1 or p_batch_size > 100 then
:173 K and run.attempt_count < 20
```

### supabase/migrations/20261105193000_eo05_pmax_history_lookup.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.find_google_pmax_source_batches
:17 D or p_limit is null or p_limit not between 1 and 11 then raise exception 'PMAX_HISTORY_INPUT_INVALID';end if;
```

### supabase/migrations/20261108085004_eo05b_dataset_storage.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.fx_rates
:21 V check(fx_rate>0 and fx_rate::text not in ('NaN','Infinity','-Infinity') and length(fx_rate::text)<=128),
:23 B check(jsonb_typeof(source_reference)='object' and source_reference<>'{}' and octet_length(source_reference::text)<=16384)
analytics.pd_facts
:104 B check(length(extension_schema_version) between 1 and 128 and jsonb_typeof(metric_extensions)='object' and octet_length(metric_extensions::text)<=16384),
:106 B check(jsonb_typeof(provenance)='object' and octet_length(provenance::text)<=32768),
:108 V check(impression is null or (impression>=0 and impression::text not in ('NaN','Infinity','-Infinity') and length(impression::text)<=128)),
:111 V check(ad_click is null or (ad_click>=0 and ad_click::text not in ('NaN','Infinity','-Infinity') and length(ad_click::text)<=128)),
:114 V check(spend_value is null or (spend_value>=0 and spend_value::text not in ('NaN','Infinity','-Infinity') and length(spend_value::text)<=128)),
:117 V check(add_to_cart is null or (add_to_cart>=0 and add_to_cart::text not in ('NaN','Infinity','-Infinity') and length(add_to_cart::text)<=128)),
:120 V check(add_to_cart_value is null or (add_to_cart_value>=0 and add_to_cart_value::text not in ('NaN','Infinity','-Infinity') and length(add_to_cart_value::text)<=128)),
:123 V check(checkout is null or (checkout>=0 and checkout::text not in ('NaN','Infinity','-Infinity') and length(checkout::text)<=128)),
:126 V check(checkout_value is null or (checkout_value>=0 and checkout_value::text not in ('NaN','Infinity','-Infinity') and length(checkout_value::text)<=128)),
:129 V check(purchase is null or (purchase>=0 and purchase::text not in ('NaN','Infinity','-Infinity') and length(purchase::text)<=128)),
:132 V check(purchase_value is null or (purchase_value>=0 and purchase_value::text not in ('NaN','Infinity','-Infinity') and length(purchase_value::text)<=128)),
analytics.cpd_product_performance_facts
:215 B check(length(extension_schema_version) between 1 and 128 and jsonb_typeof(metric_extensions)='object' and octet_length(metric_extensions::text)<=16384),
:217 B check(jsonb_typeof(provenance)='object' and octet_length(provenance::text)<=32768),
:219 V check(impression is null or (impression>=0 and impression::text not in ('NaN','Infinity','-Infinity') and length(impression::text)<=128)),
:222 V check(click is null or (click>=0 and click::text not in ('NaN','Infinity','-Infinity') and length(click::text)<=128)),
:225 V check(spend_value is null or (spend_value>=0 and spend_value::text not in ('NaN','Infinity','-Infinity') and length(spend_value::text)<=128)),
analytics.cpd_product_sales_facts
:319 B check(length(extension_schema_version) between 1 and 128 and jsonb_typeof(metric_extensions)='object' and octet_length(metric_extensions::text)<=16384),
:321 B check(jsonb_typeof(provenance)='object' and octet_length(provenance::text)<=32768),
:323 V check(sales_quantity is null or (sales_quantity>=0 and sales_quantity::text not in ('NaN','Infinity','-Infinity') and length(sales_quantity::text)<=128)),
:326 V check(sales_value is null or (sales_value>=0 and sales_value::text not in ('NaN','Infinity','-Infinity') and length(sales_value::text)<=128)),
analytics.dataset_json
:368 B if octet_length(result)>1048576 then raise exception 'DATASET_JSON_BOUNDS';end if;
analytics.validate_dataset_fact
:408 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:409 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
analytics.commit_dataset_storage
:513 P or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') not between 1 and 200
:514 B or octet_length(analytics.dataset_json(p))>1048576 then raise exception 'DATASET_INPUT_INVALID';end if;
:520 P primary_id:=(p->'rows'->0->'row'->>'source_batch_id')::bigint;
:542 V if r->k<>'null'::jsonb and (jsonb_typeof(r->k)<>'string' or length(r->>k)>128 or r->>k !~ '^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$') then raise exception 'DATASET_DECIMAL_INVALID';end if;
analytics.record_dataset_fx
:713 V or (p->>'fx_rate')::numeric<=0 or length(p->>'fx_rate')>128 or p->>'source_currency'=p->>'target_currency'
:715 B or octet_length(analytics.dataset_json(p))>32768 then raise exception 'DATASET_FX_INVALID';end if;
```

### supabase/migrations/20261108103823_eo05b_source_dataset_binding.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.validate_dataset_fact
:20 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:21 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
```

### supabase/migrations/20261108133633_eo05b_synchronized_report_retention.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.report_retention_until
:9 D if d is null or not isfinite(d) or extract(year from d) not between 1900 and 9995
:12 Z return (((d+interval '3 years')::date+1)::timestamp at time zone tz);
analytics.hold_report_source_batch
:29 P or (select count(*) from evidence.source_references r join evidence.source_pages p on p.id=r.page_id where p.workspace_id=w and p.installation_id=i and p.installation_generation=g and p.batch_id=bid)>1000
analytics.assert_report_source_context
:70 V or jsonb_typeof(refs) is distinct from 'array' or jsonb_array_length(refs) not between 1 and 300 then raise exception 'REPORT_CONTEXT_INVALID';end if;
analytics.commit_dataset_empty_retention
:135 B or octet_length(p::text)>1048576 or p->'policy'->>'version' is distinct from 'report-source-3y-v1'
:155 Z if (select count(*) from jsonb_object_keys(coalesce(b.manifest->'datasetEmptyRetentionReceipts','{}')))>=32 then raise exception 'REPORT_EMPTY_RECEIPT_CAPACITY';end if;
:163 B if octet_length(b.manifest::text)+octet_length(receipt::text)>1048576 then raise exception 'REPORT_EMPTY_RECEIPT_CAPACITY';end if;
analytics.commit_dataset_storage
:186 P or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') not between 1 and 200
:187 B or octet_length(analytics.dataset_json(p))>1048576 then raise exception 'DATASET_INPUT_INVALID';end if;
:193 P primary_id:=(p->'rows'->0->'row'->>'source_batch_id')::bigint;
:232 V if r->k<>'null'::jsonb and (jsonb_typeof(r->k)<>'string' or length(r->>k)>128 or r->>k !~ '^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$') then raise exception 'DATASET_DECIMAL_INVALID';end if;
analytics.cleanup_dataset_retention
:283 D if w is null or i is null or g is null or op is null or a is null or a<0 or n is null or n not between 1 and 200
:285 Z or d is null or not isfinite(d) or d<=clock_timestamp() or d>clock_timestamp()+interval '10 minutes'
:287 V or not audit ?& array['version','until','maxReceipts'] or coalesce(length(audit->>'version'),0) not between 1 and 128
:289 D or jsonb_typeof(audit->'maxReceipts') is distinct from 'number' or not coalesce((audit->>'maxReceipts')::integer between 1 and 1000,false)
:306 V blocked:=jsonb_array_length(r->'provenance'->'sources') not between 1 and 32;
:321 Z if octet_length(receipts::text)>1048576 then raise exception 'DATASET_RETENTION_AUDIT_CAPACITY';end if;
```

### supabase/migrations/20261108150218_eo05b_fx_reporting_currency.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.dataset_fx_publication_date
:82 D if d is null or not isfinite(d) or extract(year from d) not between 1900 and 9995 then raise exception 'DATASET_FX_DATE_INVALID';end if;
analytics.record_dataset_fx
:146 V or (p->>'fx_rate')::numeric<=0 or length(p->>'fx_rate')>128 or p->>'source_currency'=p->>'target_currency'
:148 B or octet_length(analytics.dataset_json(p))>32768 then raise exception 'DATASET_FX_INVALID';end if;
analytics.validate_dataset_fact
:175 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:176 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
```

### supabase/migrations/20261108170735_eo05b_dataset_server_context.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.read_dataset_source_context
:13 V if coalesce(o->>'provider','') not in ('google_ads','meta','klaviyo') or j is null or length(j) not between 1 and 128
evidence.begin_dataset_storage_operation
:33 Z or d<=clock_timestamp() or d>clock_timestamp()+interval '120 seconds' then raise exception 'DATASET_OPERATION_INVALID';end if;
:42 B if octet_length(m::text)>1048576 then raise exception 'DATASET_OPERATION_CAPACITY';end if;
```

### supabase/migrations/20261110175346_eo05c_maturity_finality.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.maturity_policy
:16 V and jsonb_array_length(n->'before') between 1 and 20000 and n->'before'=n->'after' then
:30 V and jsonb_array_length(n->'settings') between 1 and 20000 then
evidence.register_maturity_configuration
:54 Z if d is null or not isfinite(d) or d<=clock_timestamp() or d>clock_timestamp()+interval '120 seconds'
:55 B or a is null or p->>'provider' is distinct from o->>'provider' or octet_length(p::text)>1048576
:57 Z or (p->>'observedAt')::timestamptz>clock_timestamp() or (p->>'observedAt')::timestamptz<clock_timestamp()-interval '60 seconds'
:74 B if octet_length(m::text)>1048576 or d<=clock_timestamp() then raise exception 'MATURITY_CONFIGURATION_LIMIT';end if;
evidence.commit_maturity_decision
:89 B or p->>'version' is distinct from 'eo05c-maturity-v1' or octet_length(p::text)>1048576
:90 Z or d is null or not isfinite(d) or d<=clock_timestamp() or d>clock_timestamp()+interval '120 seconds'
:93 P or jsonb_typeof(p->'reportBatchIds') is distinct from 'array' or jsonb_array_length(p->'reportBatchIds') not between 2 and 3
:94 V or jsonb_typeof(p->'sources') is distinct from 'array' or jsonb_array_length(p->'sources') not between 1 and 300
:113 Z or (cfg.manifest->'maturityConfiguration'->>'observedAt')::timestamptz<clock_timestamp()-interval '60 seconds'
:188 B if octet_length(m::text)>1048576 or octet_length((anchor.manifest||jsonb_build_object('maturityHead',result))::text)>1048576
```

### supabase/migrations/20261110191004_eo05d_dataset_reconciliation.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics._commit_dataset_reconciliation
:71 P or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') not between 0 and 200
:72 B or octet_length(analytics.dataset_json(p))>1048576 then raise exception 'DATASET_INPUT_INVALID';end if;
:81 P primary_id:=(c->'batchIds'->>0)::bigint;
:88 V or jsonb_typeof(c->'sources') is distinct from 'array' or jsonb_array_length(c->'sources') not between 1 and 300
:89 P or jsonb_typeof(c->'batchIds') is distinct from 'array' or jsonb_array_length(c->'batchIds') not between 2 and 3
:91 Z or d is null or not isfinite(d) or d<=clock_timestamp() or d>clock_timestamp()+interval '120 seconds'
:194 V if r->k<>'null'::jsonb and (jsonb_typeof(r->k)<>'string' or length(r->>k)>128 or r->>k !~ '^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$') then raise exception 'DATASET_DECIMAL_INVALID';end if;
:244 B if octet_length(result::text)>262144 then raise exception 'DATASET_RECONCILIATION_RECEIPT_LIMIT';end if;
:251 B if exists(select 1 from evidence.source_batches where id in(select value::bigint from jsonb_array_elements_text(c->'batchIds')) and octet_length(manifest::text)>1048576)
analytics.commit_dataset_reconciliation
:269 P bid:=(c->'batchIds'->>0)::bigint;
analytics.validate_dataset_fact
:343 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:344 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
evidence.commit_maturity_decision
:449 B or p->>'version' is distinct from 'eo05c-maturity-v1' or octet_length(p::text)>1048576
:450 Z or d is null or not isfinite(d) or d<=clock_timestamp() or d>clock_timestamp()+interval '120 seconds'
:453 P or jsonb_typeof(p->'reportBatchIds') is distinct from 'array' or jsonb_array_length(p->'reportBatchIds') not between 2 and 3
:454 V or jsonb_typeof(p->'sources') is distinct from 'array' or jsonb_array_length(p->'sources') not between 1 and 300
:473 Z or (cfg.manifest->'maturityConfiguration'->>'observedAt')::timestamptz<clock_timestamp()-interval '60 seconds'
:551 B if octet_length(m::text)>1048576 or octet_length((anchor.manifest||jsonb_build_object('maturityHead',result))::text)>1048576
```

### supabase/migrations/20261110202849_eo05e_operational_observability.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261111131821_eo05_refresh_fenced_dataset_commit.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.commit_scheduled_dataset_reconciliation
:45 B and octet_length(manifest::text)>1048576) then raise exception 'SCHEDULED_DATASET_RECEIPT_LIMIT'; end if;
```

### supabase/migrations/20261117174509_eo05_klaviyo_daily_raw_packages.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_klaviyo_dataset_source
:19 B or octet_length(p::text)>1048576 then raise exception 'KLAVIYO_DATASET_PACKAGE_INVALID';end if;
:53 P or (x->>'state'='present' and ((x->>'pageCount')::integer<1 or (r->>'dataset'<>'configuration' and (coalesce(x->>'metricId','')!~ '^[A-Za-z0-9_-]+$' or length(x->>'metricId')>256))))
:76 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
:113 P if event_pages>(r->'coverage'->0->>'pageCount')::integer or event_records>(r->'coverage'->0->>'recordCount')::integer
:114 P or (p_ordinal=package_count-1 and (event_pages<>(r->'coverage'->0->>'pageCount')::integer
evidence.assert_klaviyo_daily_product_packages
:149 D if package_count not between 2 and 20 then raise exception 'KLAVIYO_DAILY_SOURCE_GROUP_INVALID'; end if;
```

### supabase/migrations/20261117183725_eo05_klaviyo_report_package_staging.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.stage_klaviyo_daily_report_package
:49 D or package_count is null or package_count not between 1 and 20
:56 D if row_count not between 1 and 200
analytics.verify_klaviyo_daily_report_stage
:113 D if package_count not between 1 and 20
:128 D where s.package_ordinal not between 0 and package_count-1 or s.day_binding<>binding
analytics.klaviyo_daily_report_fingerprint
:487 D or expected is null or expected not between 1 and 4000 then raise exception 'KLAVIYO_REPORT_FACT_READBACK_MISMATCH'; end if;
analytics.publish_klaviyo_staged_report_day
:566 P if jsonb_typeof(c->'batchIds') is distinct from 'array' or jsonb_array_length(c->'batchIds') not between 3 and 22
:609 V if config<>1 or accounts<>1 or jsonb_array_length(products)<1 then raise exception 'KLAVIYO_REPORT_RECEIPT_SCOPE_INVALID';end if;
:610 V if jsonb_array_length(products)>1 then
:612 P elsif not exists(select 1 from evidence.source_batches where id=(products->>0)::bigint
:644 B if octet_length(receipt::text)>262144 or d<=clock_timestamp() then raise exception 'KLAVIYO_REPORT_RECEIPT_INVALID';end if;
:656 B and id in (select value::bigint from jsonb_array_elements_text(c->'batchIds')) and octet_length(manifest::text)>1048576) then
analytics.commit_dataset_storage
:703 P or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') not between 1 and 200
:704 B or octet_length(analytics.dataset_json(p))>1048576 then raise exception 'DATASET_INPUT_INVALID';end if;
:710 P primary_id:=(p->'rows'->0->'row'->>'source_batch_id')::bigint;
:779 V if r->k<>'null'::jsonb and (jsonb_typeof(r->k)<>'string' or length(r->>k)>128 or r->>k !~ '^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$') then raise exception 'DATASET_DECIMAL_INVALID';end if;
```

### supabase/migrations/20261119112554_eo05_google_daily_packages.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_google_dataset_source
:35 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:63 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
evidence.assert_google_daily_packages
:89 V if o->>'provider' is distinct from 'google_ads' or jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids) not between 2 and 20
analytics.google_daily_json
:120 B if octet_length(result)>1048576 then raise exception 'DATASET_JSON_BOUNDS';end if;
analytics.stage_google_daily_report_package
:168 D or package_count is null or package_count not between 1 and 20
:175 D if (row_count not between 1 and 200 and not (row_count=0 and package_count=1 and ordinal=0))
analytics.verify_google_daily_report_stage
:230 D if package_count not between 1 and 20
:245 D where s.package_ordinal not between 0 and package_count-1 or s.day_binding<>binding
analytics.google_daily_report_fingerprint
:419 D or expected is null or expected not between 0 and 4000 then raise exception 'GOOGLE_REPORT_FACT_READBACK_MISMATCH'; end if;
analytics.commit_google_daily_package
:513 P or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') not between 1 and 200
:514 B or octet_length(analytics.google_daily_json(p))>1048576 then raise exception 'DATASET_INPUT_INVALID';end if;
:520 P primary_id:=(p->'rows'->0->'row'->>'source_batch_id')::bigint;
:543 P cached_day:=(p->'rows'->0->'row'->>'business_date')::date;cached_tz:=p->'rows'->0->'row'->>'source_timezone';
:591 V if r->k<>'null'::jsonb and (jsonb_typeof(r->k)<>'string' or length(r->>k)>128 or r->>k !~ '^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$') then raise exception 'DATASET_DECIMAL_INVALID';end if;
:622 P select string_agg(quote_ident(key),',' order by key) into cols from jsonb_object_keys(bulk_rows->name->0) key;
analytics.publish_google_staged_report_day
:678 P or jsonb_typeof(c->'batchIds') is distinct from 'array' or jsonb_array_length(c->'batchIds') not between 2 and 41
:709 V if jsonb_array_length(ids)>1 then
:711 P elsif not exists(select 1 from evidence.source_batches where id=(ids->>0)::bigint and source_state='complete'
:731 B if octet_length(receipt::text)>262144 or d<=clock_timestamp() then raise exception 'GOOGLE_REPORT_RECEIPT_INVALID';end if;
:737 B and octet_length(manifest::text)>1048576) then raise exception 'GOOGLE_REPORT_RECEIPT_INVALID';end if;
```

### supabase/migrations/20261122095213_eo05_google_daily_query_plan.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_google_dataset_source
:39 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:67 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261122104235_eo05_google_daily_verified_product_links.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.read_google_daily_product_links
:33 V if jsonb_typeof(keys) is distinct from 'array' or jsonb_array_length(keys) not between 1 and 250
:34 B or octet_length(keys::text)>400000 then raise exception 'GOOGLE_REPORT_LINK_INPUT_INVALID';end if;
```

### supabase/migrations/20261122111445_eo05_google_register_report_product_link.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
identity.register_google_report_product_link
:32 B or octet_length(p::text)>4096 or not p ?& array['businessDate','role','mappingId','ruleId','revision','productId','replacesMappingId',
:37 T and isfinite(deadline) and deadline>clock_timestamp() and deadline<=clock_timestamp()+interval '10 minutes'
analytics.read_google_daily_product_links
:112 V if jsonb_typeof(keys) is distinct from 'array' or jsonb_array_length(keys) not between 1 and 250
:113 B or octet_length(keys::text)>400000 then raise exception 'GOOGLE_REPORT_LINK_INPUT_INVALID';end if;
```

### supabase/migrations/20261122142447_eo05_klaviyo_daily_purchase_scope.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_klaviyo_dataset_source
:19 B or octet_length(p::text)>1048576 then raise exception 'KLAVIYO_DATASET_PACKAGE_INVALID';end if;
:55 P or (x->>'state'='present' and ((x->>'pageCount')::integer<1 or (r->>'dataset'<>'configuration' and (coalesce(x->>'metricId','')!~ '^[A-Za-z0-9_-]+$' or length(x->>'metricId')>256))))
:78 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
:116 P if event_pages>(r->'coverage'->0->>'pageCount')::integer or event_records>(r->'coverage'->0->>'recordCount')::integer
:117 P or (p_ordinal=package_count-1 and (event_pages<>(r->'coverage'->0->>'pageCount')::integer
```

### supabase/migrations/20261125093522_eo06b_report_sales_compare.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
analytics.read_report_sales_compare
:44 V or (p_account is not null and length(p_account) not between 1 and 1024)
:45 V or (p_campaign is not null and length(p_campaign) not between 1 and 1024)
:46 V or (p_channel is not null and length(p_channel) not between 1 and 1024)
:47 V or (p_product is not null and (length(p_product) > 128 or p_product !~ '^gid://shopify/Product/[1-9][0-9]*$')) then
```

### supabase/migrations/20261125153035_eo06d_google_daily_report_replacement.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
analytics.validate_dataset_fact
:48 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:49 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
analytics.replace_google_staged_report_day
:318 P and attname in (select jsonb_object_keys(group_rows.items->0->'row'));
analytics.correct_google_staged_report_day
:356 P or jsonb_typeof(c->'batchIds') is distinct from 'array' or jsonb_array_length(c->'batchIds') not between 2 and 41
:390 V if jsonb_array_length(ids)>1 then
:392 P elsif not exists(select 1 from evidence.source_batches where id=(ids->>0)::bigint and source_state='complete'
:414 B if octet_length(receipt::text)>262144 or d<=clock_timestamp() then raise exception 'GOOGLE_REPORT_RECEIPT_INVALID';end if;
:422 B and octet_length(manifest::text)>1048576) then raise exception 'GOOGLE_REPORT_RECEIPT_INVALID';end if;
```

### supabase/migrations/20261125170837_eo06d_verified_reread_queue.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
operations.record_refresh_historical_reread
:68 Z anchor,j,f,receipt->>'digest',((finished at time zone tz)+interval '7 days') at time zone tz)
```

### supabase/migrations/20261125180106_eo06d_meta_packaged_report_reconciliation.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.validate_dataset_fact
:49 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:50 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
analytics._commit_meta_packaged_report
:196 V or jsonb_array_length(p) not between 1 and 5 or jsonb_array_length(p)<>jsonb_array_length(expected)
:202 P or part-'rows' is distinct from (parts->0)-'rows' or jsonb_typeof(part->'rows') is distinct from 'array'
:203 P or jsonb_array_length(part->'rows')>200 or (jsonb_array_length(parts)>1 and jsonb_array_length(part->'rows')=0)
:228 P primary_id:=(c->'batchIds'->>0)::bigint;
:235 V or jsonb_typeof(c->'sources') is distinct from 'array' or jsonb_array_length(c->'sources') not between 1 and 300
:236 P or jsonb_typeof(c->'batchIds') is distinct from 'array' or jsonb_array_length(c->'batchIds')<>2
:238 Z or d is null or not isfinite(d) or d<=clock_timestamp() or d>clock_timestamp()+interval '120 seconds'
:332 V if r->k<>'null'::jsonb and (jsonb_typeof(r->k)<>'string' or length(r->>k)>128 or r->>k !~ '^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$') then raise exception 'DATASET_DECIMAL_INVALID';end if;
:374 P select string_agg(format('%I=v.%I',key,key),',' order by key) into cols from jsonb_object_keys(group_rows.items->0->'row') key;
:406 B if octet_length(result::text)>262144 then raise exception 'DATASET_RECONCILIATION_RECEIPT_LIMIT';end if;
:413 B if exists(select 1 from evidence.source_batches where id in(select value::bigint from jsonb_array_elements_text(c->'batchIds')) and octet_length(manifest::text)>1048576)
analytics.commit_scheduled_meta_packaged_report
:455 P where id=(c->'batchIds'->>0)::bigint and authority=o and storage_state='committed' and handoff_state='pending';
:465 B and octet_length(manifest::text)>1048576) then raise exception 'SCHEDULED_DATASET_RECEIPT_LIMIT'; end if;
```

### supabase/migrations/20261125185757_eo06d_klaviyo_multipart_revision.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.klaviyo_staged_revision_allowed
:26 D if (m->>'packageCount')::int not between 2 and 20 then return false; end if;
analytics.validate_dataset_fact
:89 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:90 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
```

### supabase/migrations/20261125201832_eo06d_klaviyo_verified_empty_reread.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.stage_klaviyo_daily_report_package
:20 D or package_count is null or package_count not between 1 and 20
analytics.replace_klaviyo_staged_report_day
:94 P if jsonb_array_length(c->'batchIds')<>3 or exists(
:107 V else jsonb_array_length(native.proof->'coverage')<>1 end
:128 P where jsonb_array_length(body->'rows')>0 order by package_ordinal loop
analytics.klaviyo_daily_report_fingerprint
:193 D or expected is null or expected not between 0 and 4000 then raise exception 'KLAVIYO_REPORT_FACT_READBACK_MISMATCH'; end if;
```

### supabase/migrations/20261130193237_eo06e_shopify_report_delivery_ledger.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
operations.shopify_report_deliveries
:21 D response_status integer check (response_status between 100 and 599),
```

### supabase/migrations/20261130205325_eo06e_shopify_report_snapshot_storage.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
operations.store_shopify_report_snapshot
:66 P or jsonb_typeof(p_snapshot->'rowCount') is distinct from 'number' or number_of_rows < 0
:83 B or (page->>'plainBytes')::integer > 8388608
:85 B or length(page->>'ciphertext') <> 2 * (page->>'plainBytes')::integer
```

### supabase/migrations/20261130212322_eo06e_shopify_report_dataset_read.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
```

### supabase/migrations/20261206115254_eo06e_meta_report_purchase_events.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
```

### supabase/migrations/20261207170403_eo06a_google_conversions_read.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
analytics.read_conversions_facts
:112 V if jsonb_array_length(facts) > 20000 then
```

### supabase/migrations/20261208172000_eo06_report_catalog_evidence.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
analytics.read_conversions_facts
:297 V if jsonb_array_length(facts) > 20000 then
```

### supabase/migrations/20261208174500_eo06_dataset_catalog_provenance.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
analytics.validate_dataset_fact
:50 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:51 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
```

### supabase/migrations/20261208180000_eo06_catalog_source_families.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
evidence.commit_meta_dataset_source
:23 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:42 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
evidence.commit_google_dataset_source
:108 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:136 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
```

### supabase/migrations/20261211080319_eo07a_meta_google_channel_intent.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
analytics.read_conversions_facts
:136 V if jsonb_array_length(facts) > 20000 then
:139 V if jsonb_array_length(channel_intent) > 20000 then
```

### supabase/migrations/20261211083031_eo07a_meta_product_intent.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
analytics.validate_dataset_fact
:50 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:51 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:122 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
analytics.read_meta_product_intent_facts
:236 V if jsonb_array_length(facts) > 20000 then
```

### supabase/migrations/20261211104313_eo07a_google_product_intent.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
evidence.commit_google_dataset_source
:43 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:71 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
analytics.validate_dataset_fact
:136 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:137 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:209,250 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
analytics.read_conversions_facts
:442 V if jsonb_array_length(facts) > 20000 then
:445 V if jsonb_array_length(channel_intent) > 20000 then
```

### supabase/migrations/20261211113313_eo07a_klaviyo_channel_intent.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_klaviyo_dataset_source
:18 B or octet_length(p::text)>1048576 then raise exception 'KLAVIYO_DATASET_PACKAGE_INVALID';end if;
:43 V closed_day_subset:=r->>'dataset'='account_performance' and jsonb_array_length(r->'coverage')<6;
:60 P or (x->>'state'='present' and ((x->>'pageCount')::integer<1 or (r->>'dataset'<>'configuration' and (coalesce(x->>'metricId','')!~ '^[A-Za-z0-9_-]+$' or length(x->>'metricId')>256))))
:83 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
:121 P if event_pages>(r->'coverage'->0->>'pageCount')::integer or event_records>(r->'coverage'->0->>'recordCount')::integer
:122 P or (p_ordinal=package_count-1 and (event_pages<>(r->'coverage'->0->>'pageCount')::integer
analytics.read_conversions_facts
:270 V if jsonb_array_length(facts) > 20000 then
:273 V if jsonb_array_length(channel_intent) > 20000 then
```

### supabase/migrations/20261213093708_eo07a_klaviyo_product_purchases.sql

```text
analytics.read_conversions_facts
:153 V if jsonb_array_length(facts) > 20000 then
:156 V if jsonb_array_length(channel_intent) > 20000 then
```

### supabase/migrations/20261214174500_eo07a_klaviyo_link_click_source.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_klaviyo_dataset_source
:18 B or octet_length(p::text)>1048576 then raise exception 'KLAVIYO_DATASET_PACKAGE_INVALID';end if;
:45 V closed_day_subset:=r->>'dataset'='account_performance' and jsonb_array_length(r->'coverage')<6;
:62 P or (x->>'state'='present' and ((x->>'pageCount')::integer<1 or (r->>'dataset'<>'configuration' and (coalesce(x->>'metricId','')!~ '^[A-Za-z0-9_-]+$' or length(x->>'metricId')>256))))
:85 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
:123 P if event_pages>(r->'coverage'->0->>'pageCount')::integer or event_records>(r->'coverage'->0->>'recordCount')::integer
:124 P or (p_ordinal=package_count-1 and (event_pages<>(r->'coverage'->0->>'pageCount')::integer
```

### supabase/migrations/20261214180911_eo07a_klaviyo_send_day_dataset.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.validate_dataset_fact
:49 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:50 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:122,163 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:175 P or jsonb_array_length(new.metric_extensions->'rows')>50
:185 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
```

### supabase/migrations/20261214182832_eo07a_klaviyo_click_product_binding.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
analytics.validate_dataset_fact
:49 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:50 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:122,163 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:175 P or jsonb_array_length(new.metric_extensions->'rows')>50
:191 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
```

### supabase/migrations/20261214183420_eo07a_klaviyo_send_day_conversions.sql

```text
analytics.read_conversions_facts
:163 V if jsonb_array_length(facts) > 20000 then
:166 V if jsonb_array_length(channel_intent) > 20000 then
:169 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
```

### supabase/migrations/20261215074929_eo07a_google_search_catalog_conversions.sql

```text
—
:3 T set local lock_timeout='5s';
:4 T set local statement_timeout='30s';
analytics.validate_dataset_fact
:50 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:51 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:131,172 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:184 P or jsonb_array_length(new.metric_extensions->'rows')>50
:200 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
analytics.read_conversions_facts
:430 V if jsonb_array_length(facts) > 20000 then
:433 V if jsonb_array_length(channel_intent) > 20000 then
:436 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
```

### supabase/migrations/20261216073602_eo07a_google_pmax_spend_asset_group.sql

```text
—
:3 T set local lock_timeout='5s';
:4 T set local statement_timeout='30s';
analytics.validate_dataset_fact
:50 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:51 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:154,195 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:207 P or jsonb_array_length(new.metric_extensions->'rows')>50
:223 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
analytics.read_conversions_facts
:455 V if jsonb_array_length(facts) > 20000 then
:458 V if jsonb_array_length(channel_intent) > 20000 then
:461 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
```

### supabase/migrations/20261216090017_eo07a_google_pmax_purchase_asset_group.sql

```text
—
:3 T set local lock_timeout='5s';
:4 T set local statement_timeout='30s';
evidence.commit_google_dataset_source
:47 V if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between 1 and 100
:75 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
analytics.validate_dataset_fact
:140 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:141 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:284,325 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:337 P or jsonb_array_length(new.metric_extensions->'rows')>50
:353 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
analytics.read_conversions_facts
:589 V if jsonb_array_length(facts) > 20000 then
:592 V if jsonb_array_length(channel_intent) > 20000 then
:595 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
```

### supabase/migrations/20261216130800_eo07a_google_pmax_click_asset_group.sql

```text
—
:3 T set local lock_timeout='5s';
:4 T set local statement_timeout='30s';
analytics.validate_dataset_fact
:50 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:51 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:217,258 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:270 P or jsonb_array_length(new.metric_extensions->'rows')>50
:286 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
analytics.read_conversions_facts
:524 V if jsonb_array_length(facts) > 20000 then
:527 V if jsonb_array_length(channel_intent) > 20000 then
:530 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
```

### supabase/migrations/20261216142154_eo07a_google_search_sold_product_channel.sql

```text
—
:3 T set local lock_timeout='5s';
:4 T set local statement_timeout='30s';
analytics.read_conversions_facts
:185 V if jsonb_array_length(facts) > 20000 then
:188 V if jsonb_array_length(channel_intent) > 20000 then
:191 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
```

### supabase/migrations/20261216230000_eo07a_klaviyo_product_intent.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
evidence.commit_klaviyo_dataset_source
:18 B or octet_length(p::text)>1048576 then raise exception 'KLAVIYO_DATASET_PACKAGE_INVALID';end if;
:47 V closed_day_subset:=r->>'dataset'='account_performance' and jsonb_array_length(r->'coverage')<6;
:64 P or (x->>'state'='present' and ((x->>'pageCount')::integer<1 or (r->>'dataset'<>'configuration' and (coalesce(x->>'metricId','')!~ '^[A-Za-z0-9_-]+$' or length(x->>'metricId')>256))))
:87 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
:125 P if event_pages>(r->'coverage'->0->>'pageCount')::integer or event_records>(r->'coverage'->0->>'recordCount')::integer
:126 P or (p_ordinal=package_count-1 and (event_pages<>(r->'coverage'->0->>'pageCount')::integer
evidence.read_klaviyo_click_history
:146 K evidence.read_source_pages(o,x.attempt_id,0,x.page_id-1,1)->0))
analytics.validate_dataset_fact
:213 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:214 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:418,459 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:471 P or jsonb_array_length(new.metric_extensions->'rows')>50
:487 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
:508 P or jsonb_array_length(new.metric_extensions->'rows') not between 1 and 50
analytics.read_conversions_facts
:848 V if jsonb_array_length(facts) > 20000 then
:851 V if jsonb_array_length(channel_intent) > 20000 then
:854 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
:859 V if jsonb_array_length(klaviyo_product_intent) > 20000 or (
:864 V if jsonb_array_length(klaviyo_intent_clicks) > 20000 or (
:869 V if jsonb_array_length(klaviyo_open_purchases) > 20000 then
```

### supabase/migrations/20261218100000_eo07a_klaviyo_mobile_clicks.sql

```text
—
:3 T set local lock_timeout='5s';
:4 T set local statement_timeout='30s';
evidence.commit_klaviyo_dataset_source
:19 B or octet_length(p::text)>1048576 then raise exception 'KLAVIYO_DATASET_PACKAGE_INVALID';end if;
:61 V closed_day_subset:=r->>'dataset'='account_performance' and jsonb_array_length(r->'coverage')<6;
:78 P or (x->>'state'='present' and ((x->>'pageCount')::integer<1 or (r->>'dataset'<>'configuration' and (coalesce(x->>'metricId','')!~ '^[A-Za-z0-9_-]+$' or length(x->>'metricId')>256))))
:101 T or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
:139 P if event_pages>(r->'coverage'->0->>'pageCount')::integer or event_records>(r->'coverage'->0->>'recordCount')::integer
:140 P or (p_ordinal=package_count-1 and (event_pages<>(r->'coverage'->0->>'pageCount')::integer
analytics.validate_dataset_fact
:195 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:196 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:400,441 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:453 P or jsonb_array_length(new.metric_extensions->'rows')>50
:469 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
:495 P or jsonb_array_length(new.metric_extensions->'rows') not between 1 and 50
analytics.read_conversions_facts
:837 V if jsonb_array_length(facts) > 20000 then
:840 V if jsonb_array_length(channel_intent) > 20000 then
:843 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
:848 V if jsonb_array_length(klaviyo_product_intent) > 20000 or (
:853 V if jsonb_array_length(klaviyo_intent_clicks) > 20000 or (
:858 V if jsonb_array_length(klaviyo_open_purchases) > 20000 then
```

### supabase/migrations/20261218120000_eo07a_google_search_contribution.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
```

### supabase/migrations/20261218130000_eo07a_klaviyo_sale_product_proof.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
:43 V and length(native_sales_metrics->'klaviyo_open_sale'->>'campaignId') between 1 and 256
:45 V and length(native_sales_metrics->'klaviyo_open_sale'->>'messageId') between 1 and 256
analytics.validate_dataset_fact
:95 B if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
:96 V or jsonb_array_length(new.provenance->'sources') not between 1 and 32
:300,341 V or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
:353 P or jsonb_array_length(new.metric_extensions->'rows')>50
:369 V or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
:395 P or jsonb_array_length(new.metric_extensions->'rows') not between 1 and 50
:411 V or jsonb_typeof(x->'campaignId') is distinct from 'string' or coalesce(x->>'campaignId','') !~ '^[A-Za-z0-9_-]+$' or length(coalesce(x->>'campaignId','')) > 256
:412 V or jsonb_typeof(x->'channelId') is distinct from 'string' or coalesce(x->>'channelId','') !~ '^[A-Za-z0-9_-]+$' or length(coalesce(x->>'channelId','')) > 256
```

### supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
analytics.read_conversions_facts
:269 V if jsonb_array_length(facts) > 20000 then
:272 V if jsonb_array_length(channel_intent) > 20000 then
:275 V if jsonb_array_length(klaviyo_clicks) > 20000 or (
:280 V if jsonb_array_length(klaviyo_product_intent) > 20000 or (
:285 V if jsonb_array_length(klaviyo_intent_clicks) > 20000 or (
:290 V if jsonb_array_length(klaviyo_open_purchases) > 20000 then
```

### supabase/migrations/20261218160000_eo07a_google_conversion_parent.sql

```text
—
:4 T set local lock_timeout = '5s';
:5 T set local statement_timeout = '30s';
```

### supabase/migrations/20261218170000_eo07a_google_conversion_titles.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
```

### supabase/migrations/20261218180000_eo07a_klaviyo_click_titles.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
:22 B or octet_length(title #>> '{}') > 128 or title #>> '{}' ~ '[[:cntrl:]]'
```

### supabase/migrations/20261219184500_eo07a_google_verified_daily_facts.sql

```text
—
:4 T set local lock_timeout = '5s';
:5 T set local statement_timeout = '30s';
```

### supabase/migrations/20261220090000_eo07a_google_search_report_scope.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
```

### supabase/migrations/20261220110000_eo07a_google_search_before_report_limit.sql

```text
—
:4 T set local lock_timeout = '5s';
:5 T set local statement_timeout = '30s';
```

### supabase/migrations/20261220120000_eo07a_google_bound_refresh_checks.sql

```text
—
:5 T set local lock_timeout = '5s';
:6 T set local statement_timeout = '30s';
operations.google_bound_quota_context
:125 K if array_length(string_to_array(ddl,anchor),1) is distinct from 2 or position('operations.google_bound_quota_context' in ddl)>0 then
```

### supabase/migrations/20261220130000_eo07a_klaviyo_bound_refresh_checks.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### supabase/migrations/20261220140000_eo07a_product_funnel.sql

```text
—
:2 T set local lock_timeout = '5s';
:3 T set local statement_timeout = '30s';
```

### supabase/migrations/20261221140000_eo07a_google_contribution_placements.sql

```text
—
:3 T set local lock_timeout = '5s';
```

### supabase/migrations/20261221150000_eo07a_google_contribution_labels.sql

```text
—
:3 T set local lock_timeout = '5s';
```

### supabase/migrations/20261221160000_eo07a_klaviyo_contribution_send_day.sql

```text
—
:3 T set local lock_timeout = '5s';
```

### supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql

```text
—
:3 T set local lock_timeout = '5s';
```

### supabase/migrations/20261222200000_eo07a_google_conversion_advertised_id.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '30s';
```

### tools/eo05-google-acceptance-probe.mjs

```text
googleAcceptanceRehearsal
:53 T await client.query("update operations.refresh_queue_control set max_snapshot_age_ms=60000 where singleton");
:56 T const environment={ADSTABLE_GOOGLE_ACCEPTANCE_ENABLED:"true",ADSTABLE_GOOGLE_SOURCE_DB_TIMEOUT_MS:"5000",ADSTABLE_GOOGLE_ACCEPTANCE_COORDINATOR_DB_TIMEOUT_MS:"5000",
poolFactory
:113 T if(sql.includes("commit_refresh_preflight_with_deadline")&&r.rows[0].result===true)admitted=JSON.parse(args[2]).claims.find(x=>!admitted||x.id!==admitted.id)??JSON.parse(args[2]).claims.at(-1);}
:154 T environment.ADSTABLE_GOOGLE_RAW_CAPTURE_PLAN=JSON.stringify({target:plan,limits:{maxElapsedMs:60000,maxBytes:1048576,maxPages:1,maxRows:100,maxLinkPages:1,maxLinks:100},
:155 B storageLimits:{maxRows:1000,maxBytes:1048576},sourcePolicy:sourceStoreFixture().input.policy});
:158 T limits:{maxElapsedMs:60000,maxBytes:1048576,maxPages:1,maxRows:1000,maxLinkPages:1,maxLinks:100,maxRequests:40},storageLimits:{maxRows:1000,maxBytes:1048576},sourcePolicy:sourceStoreFixture().input.policy});}
```

### tools/eo05-google-daily-packages-probe.mjs

```text
verifyGoogleDailyReplacement
:16 B googleRevenueMicros:"17500000",googlePageSize:10000,googleStorageMaxBytes:2097152});
:17 T const deadlineAt=Date.now()+120000,deadline=new Date(deadlineAt).toISOString();
:21 T await client.query(`update operations.refresh_work_bindings set fence=$6,deadline_at_ms=$7,source=operations.refresh_preflight_source($1,$2,$3,$4)
:30 T const bundle=await readStoredDatasetSources({...input,limits:{...input.limits,deadlineAt,maxBytes:16000000,maxRows:2000}});
:54 T const staged=(await rpc(GOOGLE_DAILY_STAGE_SQL,[ownerJson,JSON.stringify(writes[i]),contextJson,deadline,i,writes.length])).rows[0].result;
verifyHistoricalQueue
:88 Z h.due_at=r.finished_at+interval '7 days' as on_time,w.source
:110 Z await client.query(`update operations.refresh_historical_rereads set due_at=clock_timestamp()-interval '1 second'
:119 T await client.query("update operations.refresh_queue_control set last_success_at_ms=$1,max_snapshot_age_ms=300000 where singleton",[now]);
:134 T limits:{deadlineAt:Date.now()+30000,requestTimeoutMs:1000,finishReserveMs:100,maxRows:10,maxBytes:10000}}:null,
googleDailyPackagesProbe
:160 P {nonempty:true,rows:1000,packages:5,googleProducts:500,googleSalesProducts:499,googlePageSize:10000}]){
:173 B ...(scenario.rows===1000?{googleSalesProducts:scenario.googleSalesProducts,googlePageSize:scenario.googlePageSize,googleStorageMaxBytes:2097152}:{})});
:174 T const job="synthetic-binding-job",day="2026-11-01",deadlineAt=Date.now()+120000,deadline=new Date(deadlineAt).toISOString();
:177 T await client.query(`update operations.refresh_work_bindings set fence=$6,deadline_at_ms=$7,source=operations.refresh_preflight_source($1,$2,$3,$4)
:187 T const bundle=await readStoredDatasetSources({...input,limits:{...input.limits,deadlineAt,maxBytes:16000000,maxRows:scenario.rows===1000?2000:1000}});
reject
:222 T const receipt=(await rpc(GOOGLE_DAILY_STAGE_SQL,[args[0],JSON.stringify(writes[i]),args[1],deadline,i,writes.length])).rows[0].result;
```

### tools/eo05-google-daily-timing-probe.mjs

```text
installGoogleQuotaClaimReuse
:238 T and b.deadline_at_ms>floor(extract(epoch from clock_timestamp())*1000)::bigint) then return null; end if;
compareGoogleQuotaClaimReuse
:303 T const expired=await client.query("update operations.refresh_work_bindings set deadline_at_ms=1 where workspace_id=$1 and job_id=$2 and fence=$3",args.filter((_,i)=>[0,4,5].includes(i)));
installGoogleFactTriggerTrace
:551 T trace_binding_ms double precision:=0;
:552 T trace_source_ms double precision:=0;
poolFactory
:805 T ADSTABLE_GOOGLE_SOURCE_DB_TIMEOUT_MS:"5000",ADSTABLE_REFRESH_DATASET_DB_TIMEOUT_MS:"30000"};
:857 T await client.query("update operations.refresh_queue_control set max_workspaces=8,max_accounts=8,max_snapshot_bytes=100000,max_snapshot_age_ms=60000 where singleton");
resolveMapping
:881 T const limits={deadlineAt:now()+120000,requestTimeoutMs:100000,finishReserveMs:2000,maxRows:2000,maxBytes:cost.bytes};
:912 T reader=createReader({verified,environment,tokenVault,execution:scope,configuration:{operationId,limits:{maxRows:2000,maxBytes:1048576,maxElapsedMs:60000,maxRequests:40,maxPages:10,maxLinkPages:1,maxLinks:100},
:913 B storageLimits:{maxRows:1000,maxBytes:2097152},sourcePolicy:sourceStoreFixture().input.policy,merchant:catalog?.merchant??null},dailyReport,collectCatalogUsage:Boolean(conversions),signal,now,poolFactory:poolFactory("adstable_google_source_runner"),
:959 B limits:{...limits,maxPages:300,maxRows:20000,maxBytes:16777216},sourcePolicy:sourceStoreFixture().input.policy});
:967 T if(dailyReport&&mapping)await mapping.seedGoogleDailyReportLinks({batches,deadlineAt,day,dailyOffer:costSample?.mappings[0],includeAdvertised:Boolean(shopifyPublicationProof||conversions)});
:1007 K await client.query("release savepoint eo05_single_close_proof");
```

### tools/eo05-google-mapping-flow-probe.mjs

```text
googleMappingFlowRehearsal
:52 T const day=new Date(Date.now()-86400000).toISOString().slice(0,10),window={from:day,to:day},limits={deadlineAt:Date.now()+120000,requestTimeoutMs:1000,finishReserveMs:10};
:57 B buildWorkPlan:async s=>s.provider==="google_ads"?{partitionId:"google-source-mapping-flow",workClass:"hourly_hot_window",window,cost:{requests:2,dbWrites:5,connections:1,rows:5,bytes:1000},limits:{...limits,maxRows:5,maxBytes:1000}}:null,
profileReady
:136 T rulePolicy:{version:"synthetic",until:new Date(issued+30000).toISOString()},mappingPolicy:{version:"synthetic",until:new Date(issued+30000).toISOString()},deadlineAt:new Date(issued+60000).toISOString()};
:140 B maxPages:mode==="partial_native"?1:10,sourceStorage:{cipher:input.cipher,policy:input.policy,limits:{maxRows:1000,maxBytes:1000000}},fetchFn:async(endpoint,init)=>{
poolFactory
:215 T if(lastKind==="mapping"&&mode==="mapping_abort"){controller.abort();return new Promise(resolve=>setTimeout(()=>resolve({rows:[]}),20));}
:232 T configuration:{merchantId:"99",limits:{maxRows:1000,maxBytes:mode==="response_limit"?8:1000000,maxPages:mode==="partial_native"?1:10,maxLinkPages:10,maxLinks:1000,maxElapsedMs:mode==="deadline"?20:120000}},
:236 T limits:{maxRows:1000,maxBytes:1000000,maxPages:mode==="partial_native"?1:10,maxLinkPages:10,maxLinks:1000,maxElapsedMs:120000}},
:279 T assert.equal((await client.query("select manifest->'googleRead'->>'deadlineAt' value from evidence.source_batches where id=$1",[r.source.batchId])).rows[0].value,plan.deadlineAt,"actual source SQL deadline is bounded by the whole flow");
:286 T if(mode==="mapping_abort"){await new Promise(resolve=>setTimeout(resolve,30));assert.equal(counts.current,0,"late acknowledgement cannot advance to current read");}
```

### tools/eo05-google-quota-probe.mjs

```text
googleQuotaProbe
:23 P const attempt=(await client.query("select attempt_id from operations.api_quota_debits where operation_key=$1 limit 1",[ops[i]])).rows[0].attempt_id;
```

### tools/eo05-google-source-capture-probe.mjs

```text
read
:61 B ...execution,workStore:store,quotaStore,now:Date.now,readNow:()=>new Date(),sourceStorage:{cipher:input.cipher,policy:input.policy,limits:{maxRows:1000,maxBytes:1000000}},
```

### tools/eo05-google-source-role-plan.mjs

```text
renderGoogleSourceRoleInstallation
:80 T set local lock_timeout='5s';
:81 T set local statement_timeout='30s';
```

### tools/eo05-identity-oauth-atomic-probe.mjs

```text
transaction
:53 Z statement_timestamp()+interval '10 minutes',statement_timestamp()
input
:115 Z if(mode==="expired_claim")await client.query("update integrations.oauth_transactions set created_at=statement_timestamp()-interval '11 minutes',expires_at=statement_timestamp()-interval '1 minute' where id=$1",[bad.transactionId]);
```

### tools/eo05-klaviyo-daily-timing-probe.mjs

```text
—
:27 P const pageSize=200;
:28 B const storageLimits={maxRows:1000,maxBytes:1048576};
definition
:114 P limit 4001 for share of x
verifySharedDaySources
:612 P const {rows:[{fact}]}=await client.query("select to_jsonb(x) fact from analytics.cpd_product_sales_facts x where installation_id=$1 limit 1",[owner.installationId]);
reject
:640 Z ["update evidence.source_pages set retain_until=retain_until+interval '1 second' where id=$1",[ref.page_id]],
:643 T ["update pg_temp.eo05_day_meta set body=jsonb_set(body,'{deadline}',to_jsonb((clock_timestamp()-interval '1 second')::text))",[]],
installReadbackMetadataReuse
:747 P order by x.native_key_hash collate "C" limit 4001
rewrite
:842 P order by s.package_ordinal limit 1;
before
:910 T perform set_config('eo05.trigger_phase_ms',array_to_string(array[${triggerPhases.map((phase,index)=>`eo05_phase_totals[${index+1}]+eo05_${phase}`).join(",")}],','),true);`);
:911 T await client.query("set local eo05.trigger_phase_ms='0,0,0,0,0'");
installSalesTriggerTimer
:1006 T await client.query("set local eo05.sales_trigger_ms='0'");
record
:1079 T const {rows:[{triggerMs}]}=await client.query("select current_setting('eo05.sales_trigger_ms')::float8 as \"triggerMs\"");
measureBulkPlans
:1142 K await client.query("release savepoint eo05_bulk_plan_sample");
syntheticResponse
:1243 P assert.ok(offset>=0&&offset<productEvents&&offset%pageSize===0);
:1251 P links:{next:offset+pageSize<productEvents?url.origin+url.pathname+"?page%5Bcursor%5D="+(offset+pageSize):null},
prepareMatchedKlaviyoTransport
:1265 T await client.query("set local statement_timeout='60s'");
:1292 T ADSTABLE_KLAVIYO_SOURCE_DB_TIMEOUT_MS:"5000",
klaviyoHistoricalRereadProbe
:1365 Z r.due_at=w.finished_at+interval '7 days' as on_time
:1373 Z await client.query(`update operations.refresh_historical_rereads set due_at=clock_timestamp()-interval '1 second'
installHostedReportClocks
:1489,1497 T elapsed_ms:=1000*extract(epoch from clock_timestamp()-started);
runKlaviyoDailyTimingProbe
:1527 T await client.query("set local statement_timeout='60s'");
:1608 T elapsed_ms:=1000*extract(epoch from clock_timestamp()-started);
:1612 Z await client.query("update integrations.provider_connections set connected_at=clock_timestamp()-interval '3 days' where id=$1",[owner.connectionId]);
:1613 Z if(conversions)await client.query("update integrations.provider_connections set connected_at=$2::date-interval '1 day' where id=$1",[owner.connectionId,day]);
:1634 T await client.query("update operations.refresh_queue_control set max_workspaces=8,max_accounts=8,max_snapshot_bytes=100000,max_snapshot_age_ms=60000 where singleton");
executeMeasured
:1675 T assert.ok(Number.isFinite(measurement.elapsed_ms)&&measurement.elapsed_ms>=0);
timedQuery
:1733 T [ownerJson,JSON.stringify({...body,rows:[]}),context,deadline,0,1])).rows[0].result;
:1798 T const limits={deadlineAt:now()+120000,requestTimeoutMs:100000,finishReserveMs:2000,maxRows:2000,maxBytes:4000000};
:1877 B window,limits:{...limits,maxPages:10,maxBytes:1048576},signal,now,guard,transport,dailyReport:dailyPurchaseOnly,
:1880 B loadHistoricalSends:createKlaviyoClickHistory({database:rawDatabase,cipher,owner,guard,businessDate:day,timeZone:"UTC",maxBytes:1048576})
:1926 T const reportTimeout=Math.min(30000,deadlineAt-now());
:1927 T assert.ok(reportTimeout>0);
:1928 T await client.query("select pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$1,true)",
:2007 K await client.query("release savepoint eo05_single_close_proof");
:2044 T const {rows:[{timings}]}=await client.query("select string_to_array(current_setting('eo05.trigger_phase_ms'),',')::float8[] as timings");
```

### tools/eo05-klaviyo-raw-datasets-probe.mjs

```text
klaviyoFirstDayRehearsal
:32 T const definitions=async()=>(await client.query("select oid::regprocedure::text name,pg_get_functiondef(oid) body from pg_proc where pronamespace='operations'::regnamespace and proname in ('commit_refresh_preflight','commit_refresh_preflight_with_deadline','commit_refresh_admissions') order by 1")).rows;
:49 Z const c=(await client.query("update integrations.provider_connections set connected_at=date_trunc('hour',statement_timestamp())-interval '2 hours'+interval '1 millisecond',last_verified_at=statement_timestamp(),updated_at=statement_timestamp(),granted_scopes=$2 where workspace_id=$1 and provider='klaviyo' returning id,credential_id,connection_version",[workspace,scopes])).rows[0];
:55 T await client.query("update operations.refresh_queue_control set max_snapshot_age_ms=60000 where singleton");
:82 T assert.equal(await store.commitPreflight({expectedRevision:snapshot.state.revision,queueRevision:snapshot.queueRevision,nextState:proposal.nextState,source,window,partitionId:"klaviyo-raw-capture:"+operationId,deadlineAt:Date.now()+90000}),false,"generic refresh still rejects first-day pre-connection hours");
:92 T if(mode==="expired_deadline")args[6]=Date.now()-1;
:93 T const r=await client.query("select operations.commit_klaviyo_raw_preflight_with_deadline($1::bigint,$2::bigint,$3::jsonb,$4::jsonb,$5::jsonb,$6::uuid,$7::bigint) result",args);
poolFactory
:113 B limits:{maxRows:7,maxBytes:1048576},now:new Date().toISOString(),maxPackages:2,guard:async()=>{},
:144 T environment.ADSTABLE_KLAVIYO_RAW_CAPTURE_PLAN=JSON.stringify({version:1,target,limits:{maxElapsedMs:120000,maxBytes:1048576,maxPages:1,maxRows:100,maxRequests:15},storageLimits:{maxRows:1000,maxBytes:1048576},sourcePolicy:sourceStoreFixture().input.policy});
:179 T if((await client.query("select exists(select 1 from pg_roles where rolname=$1) present",[role])).rows[0].present)assert.equal((await client.query("select has_function_privilege($1,'operations.commit_klaviyo_raw_preflight_with_deadline(bigint,bigint,jsonb,jsonb,jsonb,uuid,bigint)','EXECUTE') allowed",[role])).rows[0].allowed,false);
```

### tools/eo05-klaviyo-source-capture-probe.mjs

```text
klaviyoSourceCaptureRehearsal
:30 T const limits = {deadlineAt: Date.now() + 120000, requestTimeoutMs: 1000, finishReserveMs: 10};
:39 B cost: {requests: 2, dbWrites: 5, connections: 1, rows: 5, bytes: 1000}, limits: {...limits, maxRows: 5, maxBytes: 1000}} : null,
read
:116 B sourceStorage: {cipher: input.cipher, policy: input.policy, limits: {maxRows: 1000, maxBytes: 1000000}},
```

### tools/eo05-meta-daily-report-probe.mjs

```text
publish
:36 T const deadlineAt = Date.now()+120000, observedAt = new Date().toISOString();
:39 T await client.query(`update operations.refresh_work_bindings set fence=$6,deadline_at_ms=$7,source=operations.refresh_preflight_source($1,$2,$3,$4)
:56 T const result = await reconcileStoredDatasetSources({...input,database,limits:{...input.limits,deadlineAt,maxBytes:4000000},
:67 Z r.due_at=w.finished_at+interval '7 days' as on_time,r.admitted_at
```

### tools/eo05-meta-first-day-probe.mjs

```text
metaFirstDayRehearsal
:28 T const definitions=async()=>(await client.query("select oid::regprocedure::text name,pg_get_functiondef(oid) body from pg_proc where pronamespace='operations'::regnamespace and proname in ('commit_refresh_preflight','commit_refresh_preflight_with_deadline','commit_refresh_admissions') order by 1")).rows;
:44 Z const c=(await client.query("update integrations.provider_connections set connected_at=date_trunc('hour',statement_timestamp())-interval '2 hours'+interval '1 millisecond',last_verified_at=statement_timestamp(),updated_at=statement_timestamp(),granted_scopes=$2 where workspace_id=$1 and provider='meta' returning id,credential_id,connection_version",[workspace,scopes])).rows[0];
:50 T await client.query("update operations.refresh_queue_control set max_snapshot_age_ms=60000 where singleton");
:77 T assert.equal(await store.commitPreflight({expectedRevision:snapshot.state.revision,queueRevision:snapshot.queueRevision,nextState:proposal.nextState,source,window,partitionId:"meta-raw-capture:"+operationId,deadlineAt:Date.now()+90000}),false,"generic refresh still rejects first-day pre-connection hours");
:87 T if(mode==="expired_deadline")args[6]=Date.now()-1;
:88 T const r=await client.query("select operations.commit_meta_raw_preflight_with_deadline($1::bigint,$2::bigint,$3::jsonb,$4::jsonb,$5::jsonb,$6::uuid,$7::bigint) result",args);
poolFactory
:103 T environment.ADSTABLE_META_RAW_CAPTURE_PLAN=JSON.stringify({version:1,target,limits:{maxElapsedMs:60000,maxBytes:1048576,maxPages:1,maxRows:100,maxRequests:5},storageLimits:{maxRows:1000,maxBytes:1048576},sourcePolicy:sourceStoreFixture().input.policy});
:124 T if((await client.query("select exists(select 1 from pg_roles where rolname=$1) present",[role])).rows[0].present)assert.equal((await client.query("select has_function_privilege($1,'operations.commit_meta_raw_preflight_with_deadline(bigint,bigint,jsonb,jsonb,jsonb,uuid,bigint)','EXECUTE') allowed",[role])).rows[0].allowed,false);
```

### tools/eo05-meta-raw-datasets-probe.mjs

```text
metaRawDatasetProbe
:69 T reader=createMetaRawDatasetReader({environment,verified,execution,configuration:{operationId:randomUUID(),limits:{maxElapsedMs:60000,maxBytes:1048576,maxRequests:5,maxPages:1,maxRows:100},storageLimits:{maxRows:1000,maxBytes:1048576},sourcePolicy:sourceStoreFixture().input.policy},
```

### tools/eo05-meta-shopify-refresh-probe.mjs

```text
metaShopifyRefreshProbe
:81 T environment.ADSTABLE_REFRESH_DATASET_DB_TIMEOUT_MS="30000";
:103 T await client.query("update operations.refresh_queue_control set max_workspaces=8,max_accounts=8,max_snapshot_bytes=100000,max_snapshot_age_ms=60000 where singleton");
:165 T const limits={deadlineAt:now()+115000,requestTimeoutMs:80000,finishReserveMs:2000,maxRows:1000,maxBytes:cost.bytes};
:186 T configuration:{operationId:randomUUID(),limits:{maxElapsedMs:70000,maxBytes:1048576,maxRequests:12,maxPages:10,maxRows:1000},
:187 B storageLimits:{maxRows:1000,maxBytes:1048576},sourcePolicy:sourceStoreFixture().input.policy},poolFactory:pool(sourceRole),
```

### tools/eo05-meta-source-capture-probe.mjs

```text
metaSourceCaptureRehearsal
:31 T const limits = {deadlineAt: Date.now() + 120000, requestTimeoutMs: 1000, finishReserveMs: 10};
:40 B cost: {requests: 2, dbWrites: 5, connections: 1, rows: 5, bytes: 1000}, limits: {...limits, maxRows: 5, maxBytes: 1000}} : null,
read
:114 B sourceStorage: {cipher: input.cipher, policy: input.policy, limits: {maxRows: 1000, maxBytes: 1000000}},
```

### tools/eo05-pmax-history-probe.mjs

```text
googlePmaxHistoryProbe
:20 T const limits={maxBatches:4,maxPages:100,maxRows:20000,maxBytes:8388608,maxElapsedMs:10000};
:22 T .load({owner,businessDate,timezone:"UTC",deadlineAt:Date.now()+10000});
:37 Z await client.query("update evidence.source_pages set retain_until=statement_timestamp()-interval '1 second' where batch_id=$1",[batchId]);
```

### tools/eo05-privacy-source-worker-probe.mjs

```text
privacySourceWorkerProbe
:55 T const runBody=()=>({mode:'run',operationId:randomUUID(),deadlineAt:new Date(Date.now()+44000).toISOString()});
wholeRequest
:81 T await client.query("update privacy.source_worker_operations set deadline_at=clock_timestamp()-interval '1 second' where operation_id=$1",[b.operationId]);
```

### tools/eo05-quota-feedback-probe.mjs

```text
quotaFeedbackProbe
:16 K fetchFn:async()=>{calls++;return new Response("{}",{status,headers:status===429?{"content-type":"application/json","retry-after":"60"}:
:37 Z await client.query("update operations.api_quota_feedback set hold_until=clock_timestamp()-interval '1 second' where operation_key=$1",[op]);
:44 Z await client.query("update operations.api_quota_feedback set hold_until=clock_timestamp()-interval '1 day' where operation_key=$1",[op]);
```

### tools/eo05-refresh-entitlement-probe.mjs

```text
refreshEntitlementProbe
:36 T limits:{requestTimeoutMs:1000,finishReserveMs:10,deadlineAt:Date.now()+30000},authorizeRead:async()=>true,
```

### tools/eo05-refresh-interrupted-work-probe.mjs

```text
refreshInterruptedWorkProbe
:5 T const binding=(await client.query("select deadline_at_ms from operations.refresh_work_bindings where fence=$1",[claim.fence])).rows[0];
:14 T await client.query("update operations.refresh_work_bindings set deadline_at_ms=1 where fence=$1",[claim.fence]);
:32 T await client.query("update operations.refresh_work_bindings set deadline_at_ms=null where fence=$1",[claim.fence]);
:41 T assert.equal((await client.query("select has_function_privilege($1,'operations.commit_refresh_preflight_with_deadline(bigint,bigint,jsonb,jsonb,jsonb,text,bigint)','EXECUTE') allowed",[role])).rows[0].allowed,role==="adstable_refresh_coordinator");
```

### tools/eo05-refresh-native-inventory-probe.mjs

```text
refreshNativeInventoryProbe
:34 T await client.query("update operations.refresh_queue_control set max_workspaces=8,max_accounts=8,max_snapshot_bytes=30000,max_snapshot_age_ms=60000 where singleton");
```

### tools/eo05-refresh-preflight-probe.mjs

```text
refreshPreflightProbe
:37 T cost:{requests:2,dbWrites:5,connections:1,rows:5,bytes:1000},limits:{deadlineAt:Date.now()+30000,requestTimeoutMs:1000,finishReserveMs:10,maxRows:5,maxBytes:1000}});
:42 T limits:{deadlineAt:Date.now()+30000,requestTimeoutMs:1000,finishReserveMs:10},authorizeRead:async()=>true,
```

### tools/eo05-refresh-queue-check-probe.mjs

```text
refreshQueueCheckProbe
:16 T await client.query("update operations.refresh_queue_control set max_workspaces=4,max_accounts=4,max_snapshot_bytes=10000,max_snapshot_age_ms=60000 where singleton");
```

### tools/eo05-refresh-scheduled-queue-probe.mjs

```text
refreshScheduledQueueProbe
:29 T await client.query("update operations.refresh_tick_control set last_minute=floor(extract(epoch from clock_timestamp())/60),last_checked_at_ms=0 where singleton");
```

### tools/eo05-refresh-small-baseline.mjs

```text
durationSummary
:21 T return {samples:ordered.length,p50_ms:percentile(0.5),p95_ms:percentile(0.95),max_ms:rounded(ordered.at(-1))};
runCase
:75 B const explained=(await admin.query("explain (analyze,buffers,format json) select * from operations.refresh_runs where status='running' order by fence limit 5")).rows[0]["QUERY PLAN"][0];
:137 T elapsed_ms:Math.round(elapsed),metadata_jobs_per_second:Math.round(jobs.length/elapsed*1e6)/1000,
```

### tools/eo05-refresh-work-chunk-probe.mjs

```text
refreshWorkChunkProbe
:49 T limits:{deadlineAt:10000,requestTimeoutMs:500,finishReserveMs:10,maxRows:5,maxBytes:1000},
```

### tools/eo05-shared-quota-probe.mjs

```text
sharedQuotaProbe
:40 Z await client.query("update operations.api_quota_debits set reserved_at=clock_timestamp()-interval '2 hours',expires_at=clock_timestamp()-interval '1 hour' where policy_id=$1",[policy]);
:46 P const remaining=(await client.query("select operation_key,attempt_id from operations.api_quota_debits where policy_id=$1 limit 1",[policy])).rows[0];
:67 Z await client.query("update operations.api_quota_policies set last_observed_at=clock_timestamp()+interval '1 hour' where id=$1",[otherPolicy]);
quotaStopScopeProbe
:118 Z await client.query("update operations.api_quota_debits set reserved_at=clock_timestamp()-interval '2 hours',expires_at=clock_timestamp()-interval '1 hour' where operation_key=$1 and attempt_id=$2",[b,uncertain.attemptId]);
```

### tools/eo05-shared-refresh-probe.mjs

```text
earlyExit
:70 T await client.query("update operations.refresh_queue_control set max_workspaces=8,max_accounts=8,max_snapshot_bytes=100000,max_snapshot_age_ms=60000 where singleton");
```

### tools/eo05-shopify-installation-owner-probe.mjs

```text
shopifyInstallationOwnerProbe
:18 T policy:{anchorAt:"2026-10-01T00:00:00Z",cadenceMs:3600000,sliceMs:86400000,settleDelayMs:0,maxRanges:2,pageSize:100,includeOrderHistory:false},
```

### tools/eo05-shopify-order-admin-probe.mjs

```text
scenario
:44 T limits:{requestTimeoutMs:2000,finishReserveMs:10,deadlineAt:now+20000},fetchFn:async()=>Response.json({data:{activeSubscription:{shop:{id:owner.shopId,myshopifyDomain:owner.shopDomain},
:64 B ...sourceMode?{sourceStorage:{cipher:sourceConfig.cipher,policy:sourceConfig.policy,limits:{maxBytes:1000000,maxRows:1000}}}:{},
:65 T limits:{maxElapsedMs:10000,maxRequests:100,maxRows:1000,maxBytes:1000000,pageSize:inputs[0].plan.policy.pageSize},timeoutMs:2000,
:101 T await client.query("update operations.shopify_order_work_reservations set order_deadline_at=statement_timestamp()-interval '1 second' where attempt_id=$1",[reservation.attemptId]);
:113 K assert.equal((await database.query("select operations.release_shopify_order_work($1::bigint,$2::uuid,$3::bigint,$4::text,$5::text,$6::text,$7::uuid,$8::bigint) as result",
```

### tools/eo05-shopify-order-entitlement-probe.mjs

```text
shopifyOrderEntitlementProbe
:13 K const directRelease=r=>database.query("select operations.release_shopify_order_work($1::bigint,$2::uuid,$3::bigint,$4::text,$5::text,$6::text,$7::uuid,$8::bigint) as result",sourceArgs(r));
scenario
:24 T now:Date.now,limits:{requestTimeoutMs:2000,finishReserveMs:10,deadlineAt:now+20000},fetchFn:async()=>{
:26 P assert.equal((await directRelease(activeReservation)).rows[0].result,false,"SQL closes old pre-request release after intent");
:64,73,76 P assert.equal((await directRelease(chosen)).rows[0].result,false);
```

### tools/eo05-shopify-order-queue-probe.mjs

```text
shopifyOrderQueueProbe
:18 T policy:{anchorAt:"2026-10-01T00:00:00Z",cadenceMs:3600000,sliceMs:3600000,settleDelayMs:0,maxRanges:3,pageSize:100,includeOrderHistory:false},
:99 P assert.equal((await repo.enqueue({...args,proposal:{...proposal,pageSize:99}})).status,"record_conflict");
```

### tools/eo05-shopify-order-reconciliation-probe.mjs

```text
scenario
:27 T limits:{requestTimeoutMs:2000,finishReserveMs:10,deadlineAt:now+20000},fetchFn:async()=>Response.json({data:{activeSubscription:{shop:{id:owner.shopId,myshopifyDomain:owner.shopDomain},
:34 T assert.ok(await rpc("begin_shopify_order_read",[...receipt,{type:"jsonb",value:JSON.stringify({maxElapsedMs:10000,maxRequests:10,maxRows:1,maxBytes:1,pageSize:inputs[0].plan.policy.pageSize})},
```

### tools/eo05-shopify-order-work-probe.mjs

```text
shopifyOrderWorkProbe
:23 K const directRelease=(r,override={})=>database.query("select operations.release_shopify_order_work($1::bigint,$2::uuid,$3::bigint,$4::text,$5::text,$6::text,$7::uuid,$8::bigint) as result",
:78 K assert.equal((await worker.reserve(inputs[1])).status,"not_configured");assert.equal((await ads.readAdmissionSnapshot()).state.externalClaims.length,1,"policy disable never releases unknown work");
:80 P assert.equal((await directRelease(first,{fence:first.fence+1})).rows[0].result,false);
:88 P assert.equal((await directRelease(first)).rows[0].result,false,"old fence/attempt cannot release newer owner");
:100 P assert.equal((await directRelease(observed)).rows[0].result,true,"explicit trusted fixture reconciliation only, not observation authority");
:108 K const releaseCase=await worker.reserve(inputs[0]);assert.equal(releaseCase.status,"reserved");
```

### tools/eo05-single-report-close-probe.mjs

```text
checkOpen
:93 P select ctid from analytics.cpd_product_sales_facts where installation_id=$1 limit 1)`, [owner.installationId]);
:98 K await client.query("release savepoint eo05_single_close_changed_fact");
```

### tools/eo05-source-evidence-probe.mjs

```text
sourceEvidenceProbe
:82 P const ref = (await client.query("select id::text from evidence.source_references where installation_id=$1 order by id limit 1", [owner.installationId])).rows[0].id;
:85 Z values($1,$2,$3,$4,'metadata',statement_timestamp()+interval '1 day',$5,'foreign',$6)`,
:95 Z await client.query("update evidence.source_pages set retain_until=statement_timestamp()-interval '1 day' where installation_id=$1", [owner.installationId]);
:102 Z await client.query(`update ${table} set retain_until=statement_timestamp()-interval '1 hour' where installation_id=$1`, [owner.installationId]);
```

### tools/eo05-source-retention-policy-probe.mjs

```text
sourceRetentionPolicyProbe
:23 P const ref=(await client.query('select id::text from evidence.source_references where installation_id=$1 order by id limit 1',[installationId])).rows[0].id;
expected
:27 T const apply=(items,op=randomUUID(),workspace=owner.workspaceId,deadline=new Date(Date.now()+60000).toISOString())=>client.query('select evidence.apply_source_retention_policy($1,$2,$3,$4,$5::jsonb,$6) result',[workspace,installationId,owner.generation,op,JSON.stringify(items),deadline]);
:28 T const first=await expected(),before=await snapshot(),op=randomUUID(),deadline=new Date(Date.now()+60000).toISOString();
:31 T assert.deepEqual((await apply(first,op,owner.workspaceId,deadline)).rows[0].result,receipt);
:44 Z if(mode==='expired_page')await client.query("update evidence.source_pages set retain_until=statement_timestamp()-interval '1 second' where installation_id=$1",[installationId]);
```

### tools/eo05-source-retention-probe.mjs

```text
expire
:25 Z async function expire(consumed=true){for(const table of tables)await client.query('update '+table+" set retain_until=statement_timestamp()-interval '1 second' where installation_id=$1",[installationId]);if(consumed)await client.query("update evidence.source_batches set handoff_state='consumed',handoff_receipt=repeat('a',64) where installation_id=$1",[installationId]);}
:27 T const plan=(kind,patch={})=>prepareSourceRetentionSweep({workspaceId:owner.workspaceId,installationId,generation:owner.generation,kind,after:'0',limit:100,deadlineAt:new Date(Date.now()+60000).toISOString(),auditPolicy:audit(),...patch});
validateForeignKeys
:35 Z if(mode==='future')await client.query("update source.provider_claim_versions set retain_until=statement_timestamp()+interval '1 day' where installation_id=$1",[installationId]);
:36 Z if(mode==='long_parent')await client.query("update source.shopify_order_versions set retain_until=statement_timestamp()+interval '1 day' where installation_id=$1",[installationId]);
:71 Z await client.query("update source.shopify_order_versions set retain_until=statement_timestamp()+interval '1 day' where installation_id=$1",[installationId]);await retention.cleanup(plan('claim'));
```

### tools/eo05-source-rule-probe.mjs

```text
repository
:13 T const prepare=async r=>r.prepare(await r.review(input),{policy,deadlineAt:new Date(Date.now()+20000).toISOString()});
:18 Z if(mode==="expired")await client.query("update identity.product_identity_mappings set retain_until=clock_timestamp()-interval '1 second' where id=$1",[mappingId]);
:21 P if(mode==="crypto")await client.query("update evidence.source_pages set auth_tag=decode(repeat('00',16),'hex') where id=(select page_id from evidence.source_references where id=(select source_reference_id from evidence.source_reference_links where mapping_id=$1 and role='candidate_check' limit 1))",[mappingId]);
:22 P if(mode==="hash")await client.query("update evidence.source_references set record_hash=repeat('0',64) where id=(select source_reference_id from evidence.source_reference_links where mapping_id=$1 and role='candidate_check' limit 1)",[mappingId]);
:27 Z if(mode==="CAS")await client.query("update identity.product_identity_mappings set applicability=applicability||jsonb_build_object('changed',true),retain_until=retain_until-interval '1 second' where id=$1",[mappingId]);
:56 T const nextInput={...input,proposal:{...proposal,previousRuleId:rid}},review=await r.review(nextInput),next=r.prepare(review,{policy,deadlineAt:new Date(Date.now()+20000).toISOString()}),nextReceipt=await r.commit(next);
```

### tools/eo05-verified-mapping-probe.mjs

```text
verifiedMappingProbe
:44 Z if(mode==="expired")await client.query("update evidence.source_pages set retain_until=clock_timestamp()-interval '1 second' where id=(select page_id from evidence.source_references where id=(select source_reference_id from evidence.source_reference_links where mapping_id=$1 and role='candidate_check' limit 1))",[mappingId]);
:49 P if(mode==="crypto")await client.query("update evidence.source_pages set auth_tag=decode(repeat('00',16),'hex') where id=(select page_id from evidence.source_references where id=(select source_reference_id from evidence.source_reference_links where mapping_id=$1 and role='candidate_check' limit 1))",[mappingId]);
:50 P if(mode==="hash")await client.query("update evidence.source_references set record_hash=repeat('0',64) where id=(select source_reference_id from evidence.source_reference_links where mapping_id=$1 and role='candidate_check' limit 1)",[mappingId]);
:56 T const review=await repository.review(input),prepared=repository.prepare(review,{policy:f.policy,deadlineAt:new Date(Date.now()+20000).toISOString()});
```

### tools/eo05b-dataset-server-probe.mjs

```text
datasetServerProbe
:42 T ["ADSTABLE_" + prefix + "_SOURCE_DB_TIMEOUT_MS"]: "1000"};
:50 T limits: {maxPages: 100, maxRows: 1000, maxBytes: 1000000, maxElapsedMs: 60000}, useFx: false};
```

### tools/eo05b-dataset-storage-probe.mjs

```text
conversionMatrix
:223 K await client.query("release savepoint matrix_525");
datasetStorageProbe
:398 K }finally{await client.query("rollback to savepoint eo05_four_phase_diagnostics");await client.query("release savepoint eo05_four_phase_diagnostics");}
:443 K await client.query("release savepoint eo05_single_close_comparison");
```

### tools/eo05b-report-retention-probe.mjs

```text
reportMappingRetentionProbe
:29 Z await rejected(client, () => client.query("update identity.product_identity_mappings set retain_until=clock_timestamp()+interval '1 second' where id=$1", [mappingId]), /REPORT_RETENTION_PINNED/);
:32 Z await client.query("update identity.source_rule_versions set applicability=jsonb_set(applicability,'{until}',to_jsonb((clock_timestamp()-interval '1 second')::text)) where id=(select source_rule_version_id from identity.product_identity_mappings where id=$1)", [mappingId]);
rejected
:45 T table: "pd_facts", after: "0", limit: 10, deadlineAt: new Date(Date.now() + 20000).toISOString(),
reportRetentionProbe
:69 Z await rejected(client, () => client.query(`update ${table} set retain_until=clock_timestamp()+interval '1 day' where installation_id=$1`, [owner.installationId]), /REPORT_RETENTION_PINNED/);
:97 T await client.query("select pg_sleep(1.1)");
:107 Z await rejected(client, () => client.query("select analytics.cleanup_dataset_retention($1,$2,$3,$4,'unknown',0,10,clock_timestamp()+interval '1 second',$5)",
```

### tools/eo05c-maturity-probe.mjs

```text
maturityProbe
:37 T const limits = {maxBytes: 1000000, maxRows: 1000, deadlineAt: Date.now() + 60000, maxObservationAgeMs: 60000};
:41 T policy: source.envelopes.values().next().value.sourceWrite.body.policy, limits: {...limits, deadlineAt: Date.now() + 60000}});
:48 T batches: source.batches, expectedRevision: 0, limits: {...source.limits, deadlineAt: Date.now() + 60000}};
:59 T const written = await bindStoredDatasetSources({...source, database: client, limits: {...source.limits, deadlineAt: Date.now() + 60000}});
:61 T const recordInput = {...input, expectedRevision: 1, reportOperationId: written.retentionReceipt.operationId, limits: {...source.limits, deadlineAt: Date.now() + 60000}};
```

### tools/eo05d-reconciliation-probe.mjs

```text
probeKlaviyoReportStage
:31 Z await client.query("update integrations.provider_connections set connected_at=$2::date-interval '1 day' where id=$1",
:33 T const bound=(await client.query(`update operations.refresh_work_bindings set fence=$6,deadline_at_ms=$7,
:36 T [...scope,fence,input.limits.deadlineAt])).rows[0];
:66 T JSON.stringify(owner),JSON.stringify(write),JSON.stringify(ctx),deadline,ordinal,2,
:70,73,113,123,132,143 T [JSON.stringify(owner),JSON.stringify(context),deadline,operationId,JSON.stringify(writes[0].policy),JSON.stringify(digests)]);
source
:200 T return {...f, database, expectedRevision: 0, limits: {...f.limits, deadlineAt: Date.now() + 60000}};
:220 T limits: {maxBytes: 1000000, maxRows: 1000, maxObservationAgeMs: 60000, deadlineAt: Date.now() + 60000}});
asScheduledRunner
:309 T await client.query(`update operations.refresh_work_bindings set fence=$5,deadline_at_ms=$6,
:326 T ADSTABLE_REFRESH_DATASET_DB_TIMEOUT_MS: "5000"}, poolFactory: () => ({on() {}, async end() {}, async connect() {
:356 P assert.equal((await rejected(client, () => asScheduledRunner("select * from analytics.pd_facts limit 1"))).code,"42501");
:357 T assert.equal((await rejected(client, () => asScheduledRunner(DATASET_RECONCILE_SQL,[JSON.stringify(scheduledOwner),"{}","{}",new Date(input.limits.deadlineAt).toISOString()]))).code,"42501");
```

### tools/eo05e-observability-probe.mjs

```text
observabilityProbe
:29 T const committed=await reconcileStoredDatasetSources({...stored,database:client,expectedRevision:0,limits:{...stored.limits,deadlineAt:Date.now()+60000}});
```

### tools/eo06e-compare-reread-proof.mjs

```text
readCompareRereadDay
:34 K await client.query("release savepoint eo06e_compare_read");
```

### tools/queue-observer/service.mjs

```text
—
:9 T const timeoutMs = 5_000;
:12 T const syntheticRecoveryDelayMs = 5 * minuteMs;
openTestDatabase
:152 T max: 1, connectionTimeoutMillis: 2_000, query_timeout: 2_000,
```

### tools/run-customer-source-worker.mjs

```text
callCustomerSourceWorker
:9 T if(args.length===1&&args[0]==="--run")input={mode:"run",operationId:randomUUID(),deadlineAt:new Date(now()+40000).toISOString()};
:15 T const r=await fetchFn(origin+"/internal/privacy/source-worker",{method:"POST",redirect:"error",signal:AbortSignal.timeout(50000),
```

### tools/sql/eo05-google-dataset-source-role-extension.sql

```text
—
:4 T set local lock_timeout='5s';
:5 T set local statement_timeout='30s';
```

### tools/sql/eo05-google-source-role-install.sql

```text
—
:5 T set local lock_timeout='5s';
:6 T set local statement_timeout='30s';
```

### tools/sql/eo05-klaviyo-source-role-install.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### tools/sql/eo05-meta-source-role-install.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### tools/sql/eo05-privacy-source-role-install.sql

```text
—
:2 T set local lock_timeout='5s';
:3 T set local statement_timeout='30s';
```

### tools/sql/eo05-queue-observer-role.sql

```text
—
:3 T set local lock_timeout = '5s';
:4 T set local statement_timeout = '10s';
:7 P noinherit noreplication nobypassrls connection limit 1;
```

### tools/sql/eo05b-dataset-role-extension.sql

```text
—
:3 T set local lock_timeout='5s';
:4 T set local statement_timeout='30s';
```

### tools/sql/eo05d-reconciliation-role-extension.sql

```text
—
:4 T set local lock_timeout='5s';
:5 T set local statement_timeout='30s';
```
