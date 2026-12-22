# 25 · Altıncı incelemenin önceki beş incelemeye etkisi

## Karar tablosu

| İnceleme | Karar | Neden |
|---|---|---|
| 1 · Sınırlar | 🟠 Kısmi tekrar gerekli | D01-02 ikinci seviyeyi zaten tanımlıyor. Yönetici ağacı kararı ve ilk gün yürütmesi yeniden ele alınmalı. |
| 2 · Ham kayıt → Dataset | 🟡 Ek inceleme gerekli | 12-K06 doğrulandı. Yetki ve maliyet sürümü kaynak tüketiminden ayrı denetlenmeli. |
| 3 · Dataset ve DB | 🟠 Kısmi tekrar gerekli | 15-03 doğrudan doğrulandı. 15-01 ve 15-02 yayın öncesi hesap anahtarı ve etkin rol yönünden açılmalı. |
| 4 · Shopify Analizler | 🟠 Kısmi tekrar gerekli | 18-01 zincirinin başlangıcı ve 18-05 tahmin bilgisinin sonu birlikte izlenmeli. |
| 5 · İş yönetimi | 🟡 Ek inceleme gerekli | Korunan taslaklar listede, içerik ve teknik kararlar kapsam dışı kalmış. |

Tam tekrar önerilmedi. Kararlar gelecekteki çalışma içindir. Yeni denetim, test, PR okuması veya canlı inceleme yapılmadı. 24 serisinin çalışma ağacı ile 21’in 39fc8e39 anlık görüntüsü aynı sürüm sayılmadı.

## Kayıt kapsamı

05 ve 10 açıklamaları, 06 temel envanteri, 08 kararları ve 11 dağılımı, 12–23 bağımsız raporlar, karşılaştırmalar, planlar ve Ozel-Sorular-Kontrol.md kullanıldı. 08’in 327 ve 11’in 216 kaydı yeniden eklenmedi. 06 içindeki koruma kararları dahil bütün girdiler karşılaştırıldı.

- 06 grubunda 790 kaydın 31 tanesinde bağ var.
- 12 grubunda 16 kaydın 2 tanesinde bağ var.
- 15 grubunda 13 kaydın 2 tanesinde bağ var.
- 18 grubunda 29 kaydın 12 tanesinde bağ var.
- 21 grubunda 85 kaydın 16 tanesinde bağ var.

933 farklı kimliğin 63’ünde 68 ilişki var. Kalan 870 kaydın boş links dizisi yalnız yedi yeni bulguyla belgelenmiş ilişki bulunmadığını gösterir. Önceki konunun kapandığı anlamına gelmez. Örneğin 15-01 yerel hesap yarışı, 24-07 uzak erişim güncelliğidir. Bu iki sorun tek bulgu olarak bağlanmadı. #264 ve #279 da içerikleri bilinmeden eşleştirilmedi.

## Tekrar ve ek inceleme dosyaları

Her satırdaki S numaraları ilgili eski denetime aittir. Birinci denetimde üç soru remove, keep ve underlying alanlarıdır. Beşinci inceleme için ortak soru belgesinde numaralı bölüm yok. Bu iki durumda 24 serisi soruları ayrıca gösterildi.

### 1. inceleme · D01-02 D01-03 D01-04 O05-05

keep ve underlying, 24 S10/11/48

İkinci seviye kapsamı bilinçli sınırlı. Sayfa devamı ve ağacın eksik dalı ayrı nedenler. Korunacak davranış — Negatif seviye reddi, yöneticinin seçilememesi, O01-01–04. Kabul ölçütü — Desteklenen derinlikte tüm reklamverenler tekil ve doğru login hesabıyla görünür. Desteklenmeyen dal açıklanır.

app/lib/providers/google-account-discovery.server.js:7–19 sorgu, 80–143 discoverGoogleAdsAccounts

- D01-02 · app/lib/providers/google-account-discovery.server.js:19,127–129 discoverGoogleAdsAccounts
- D01-03 · app/lib/providers/google-account-discovery.server.js:99–124 discoverGoogleAdsAccounts
- D01-04 · app/lib/providers/google-account-discovery.server.js:7,137–139 discoverGoogleAdsAccounts
- O05-05 · app/lib/oauth/provider-account-authority.server.js:10,155 verifiedEvidence

### 1. inceleme · O01-06 O01-07 O05-01 O05-03 O05-06

keep, 24 S14/15

Son kanıt zamanı ile yetkinin daha sonra geri alınması farklı. Korunacak davranış — İlk ret sınırı ve sınırlı yenileme. Kabul ölçütü — Eski sürümün reddi yeni hesabı bozmaz. Geçici hata kesin iptale dönüşmez.

app/lib/oauth/google-oauth-runtime.server.js:99–175 discoverWithCredential, 485–498 disconnect • app/lib/oauth/klaviyo-oauth-runtime.server.js:100–174 refreshBeforeProviderRequest, 177–206 prepareCredential

- O01-06 · app/lib/oauth/google-oauth-runtime.server.js:154–160 discoverWithCredential / callback
- O01-07 · app/lib/oauth/google-oauth-runtime.server.js:160–170 discoverWithCredential / callback
- O05-01 · app/lib/oauth/provider-account-authority.server.js:9,147–148 verifiedEvidence
- O05-03 · app/lib/oauth/provider-connection-lifecycle.server.js:12,73–74 freshEvidence
- O05-06 · app/lib/oauth/identity-permission-preflight.server.js:16,136 assessIdentityPermissionScopes

### 1. inceleme · Q01-08 Q01-16 Q01-19 Q02-02

underlying, 24 S37–39

Kontrolün 200 olması işin başladığını göstermiyor. Korunacak davranış — queue_only ve ayrı işçi yetkisi. Kabul ölçütü — Kuyruk, işçi ve ilk günlük makbuz ayrı görünür.

app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight

- Q01-08 · app/lib/refresh/queue-cron-entry.server.js:26 handleQueueCronRequest
- Q01-16 · app/lib/refresh/queue-cron-entry.server.js:48 handleQueueCronRequest
- Q01-19 · app/lib/refresh/scheduled-queue-check.server.js:5–31 runScheduledRefreshCheck
- Q02-02 · contracts/eo-05a-refresh-queue-cron-entry-v1.json:17,29 schedule_intent

### 2. inceleme · 12-K06

S3/11/12, 24 S34/42

Kaynak dövizi ile hesap dövizi farklı olabilir. Korunacak davranış — unknown ve gerçek sıfır ayrımı. Kabul ölçütü — Her desteklenen ortamda özgün tutar bir kez dönüştürülür. Kur yoksa eksiklik kaydedilir.

app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo

- 12-K06 · app/lib/providers/klaviyo-source-capture.server.js:101–105 projection → app/lib/providers/stored-klaviyo-dataset.server.js:164–176 projectStoredKlaviyoDataset

### 2. inceleme · 12-C01

S1/5/15, 24 S17/28/36

Yetki kanıtı, kaynak okuması ve sonradan bağlanan tahmin farklı zamanlarda oluşuyor. Korunacak davranış — Kapanış makbuzu ve tüketim farkı. Kabul ölçütü — Bağlantı sürümü ve tahmin kaynağı ayrı geri okunur.

app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts

- 12-C01 · app/lib/database/dataset-source-reader.server.js:31–88,133–140 readStoredDatasetSources → app/lib/database/dataset-reconciliation.server.js:202–225,262–272 reconcileStoredDatasetSources ve commitScheduledKlaviyoDailyReport

### 3. inceleme · 15-01 15-02

S7/8/23/25/30, 24 S11–13/23

Makbuz ve satır seçimi arasında aktif hesap değişebilir. Dar rolün çalışması kanıtsız. Korunacak davranış — Hesap filtresi ve en dar rol. Kabul ölçütü — A makbuzu ile B satırı dönmez. Yetkili rol yalnız gerekli işlevlere erişir.

app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü • app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight

- 15-01 · app/lib/reporting/shopify-product-funnel-delivery.server.js:12–20,64–79 readFunnel ve loadReport • supabase/migrations/20261220140000_eo07a_product_funnel.sql:10–16 read_product_funnel_facts • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:47–69 • supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql:40–50
- 15-02 · app/lib/reporting/shopify-product-funnel-delivery.server.js:12–20,57–70 createProductFunnelPublication • supabase/migrations/20261220090000_eo07a_google_search_report_scope.sql:7–11,208–209 read_shopify_report_dataset • supabase/migrations/20261220140000_eo07a_product_funnel.sql:54–55 • supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql:55–57,113–119

### 3. inceleme · 15-03 15-12

S30/32, 24 S29–31/36

İki sorgunun eşit tarih bağlayıcısı yok. Korunacak davranış — Aynı güne birden çok giriş ve kimlikle düzeltme. Kabul ölçütü — İki okuyucu aynı dönem ve sürümü gösterir, önceki gün aynı kalır.

supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo

- 15-03 · supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:7–14,229,284 klaviyo_email_spend_periods • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:15–22 • supabase/migrations/20261220140000_eo07a_product_funnel.sql:10–16
- 15-12 · supabase/migrations/20261220140000_eo07a_product_funnel.sql:6–16,44–55 read_product_funnel_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–50 ve supabase/migrations/20261222200000_eo07a_google_conversion_advertised_id.sql:10–26 read_conversions_facts • supabase/migrations/20261220130000_eo07a_klaviyo_bound_refresh_checks.sql:38–74

### 4. inceleme · 18-01 18-20 18-21 18-28

S12/15/20/25, 24 S37–43

Kapanış ile teslim, kabul ve görünürlük ayrı. Korunacak davranış — Belirsiz cevapta tekrar yok. Kabul ölçütü — Tek yürütme için dört aşamanın sonucu tek tek gözlenir.

app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight • app/lib/refresh/daily-refresh.server.js:9–55 createDailyRefreshExecution, app/lib/refresh/closed-dataset-delivery.server.js:4–9 deliverClosedDataset

- 18-01 · app/lib/reporting/shopify-conversions-delivery.server.js:11–20,73–91 createConversionsReportDelivery
- 18-20 · app/lib/reporting/shopify-initial-report-snapshot-writer.server.js:59–80 saveInitialShopifyReport
- 18-21 · app/lib/reporting/shopify-report-event.server.js:76–93 sendShopifyReportEvent
- 18-28 · app/lib/reporting/shopify-initial-report-dispatch.server.js:90–115 dispatch

### 4. inceleme · 18-05 18-07 18-17

S4/7/11/15, 24 S30/31/36

Dönem sürümü ve tahmin bayrağı teslimin gerisine bağlanamıyor. Korunacak davranış — Yeniden hesaplanan oranlar ve tahmin işareti. Kabul ölçütü — Tutarın dağıtım ve düzeltme izi makbuza döner. Aylık yuvarlama ayrıca açıklanır.

supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow

- 18-05 · app/lib/reporting/shopify-conversions-delivery.server.js:57–70 loadReport
- 18-07 · app/lib/reporting/shopify-reread-report-delivery.server.js:3–19 createShopifyRereadReportDelivery
- 18-17 · app/lib/reporting/meta-klaviyo-conversions.server.js:163–195 allocateKlaviyoEstimates

### 4. inceleme · 18-16 18-18 18-19

S3/4/20/22, 24 S34/42

Ortam, yuvarlama ve döviz desteği birbirinden bağımsız. Korunacak davranış — Bilinmeyen tutarı sıfır yapmama. Kabul ölçütü — Mobil servis, kaynak döviz ve rapor dövizi ayrı kanıtlanır.

app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow

- 18-16 · app/lib/reporting/klaviyo-conversion-clicks.server.js:14–49,59–67 klaviyoClickWeights
- 18-18 · app/lib/reporting/meta-klaviyo-conversions.server.js:91–96,310–325 mobileReportSpend / projectKlaviyo
- 18-19 · app/lib/reporting/shopify-product-funnel-delivery.server.js:64–79 loadReport

### 4. inceleme · 18-29

S11/23, 24 S11–14

Conversions yerel sahiplik kontrolü uzak iptal veya Funnel yarışını çözmez. Korunacak davranış — Kapanmış kaynağın hesap ve mağaza kapsamı. Kabul ölçütü — Yanlış nesil ve hesap reddedilir. Güncel erişim ayrı gösterilir.

app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü

- 18-29 · supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql:28–52 analytics.read_closed_shopify_conversions

### 5. inceleme · #279 #264 #493

24 S6/51/52 ve S55/57

21-Bagimsiz.md satır 15, 36–37 ve 63 envanter düzeyini gösteriyor. Korunacak davranış — Katalog seçiminin geri gelmemesi, inceleme ve merge ayrımı. Kabul ölçütü — İçerik kararı ancak ayrıca yetkili belge eşleştirmesinde verilir. Mevcut listede iki taslak da korunur.

app/routes/_admin.settings.tsx:416–431 loader, 1074–1075 Connect orders • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete

- #279 · https://github.com/fyilanli-oss/ads-table-embedded/pull/279
- #264 · https://github.com/fyilanli-oss/ads-table-embedded/pull/264
- #493 · https://github.com/fyilanli-oss/ads-table-embedded/pull/493

### 5. inceleme · 507-D EO05-A EO05-26 #520

24 S37–43 ve S61

Geliştirme başlangıcı ile sürekli işçi kanıtı farklı. Korunacak davranış — #507 altında izleme ve gerçek kabul ayrımı. Kabul ölçütü — Canlı zamanlama ve ilk makbuz ayrı kanıtlara bağlanır.

app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/refresh/development-conversions-start.server.js:27–46 runDevelopmentConversions • app/lib/refresh/daily-refresh.server.js:9–55 createDailyRefreshExecution, app/lib/refresh/closed-dataset-delivery.server.js:4–9 deliverClosedDataset

- 507-D · https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L245
- EO05-A · https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L110
- EO05-26 · https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L34
- #520 · https://github.com/fyilanli-oss/ads-table-embedded/pull/520

### 5. inceleme · EO05-25 #500 507-K EO07-A7

24 S25–36 ve S61

Dağıtım provasından doğru dönem seçimi çıkarılamaz. Korunacak davranış — Tek iş takibi ve ayrı kanıtlar. Kabul ölçütü — Maliyet seçim kimliği, ürün toplamı ve düzeltme kabulü ayrı işaretlenir.

supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo

- EO05-25 · https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L33
- #500 · https://github.com/fyilanli-oss/ads-table-embedded/pull/500
- 507-K · https://github.com/fyilanli-oss/ads-table-embedded/issues/507
- EO07-A7 · https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L68

## Önceki özel soruların açık kısımları

İlk incelemenin 790 satırında üç soru alanı dolu. Alt neden bakımından aşağıdaki 80 kayıt yetersiz sınıfında kalıyor. Q01-16 için 200 yanıtının iş yürütme anlamına gelmediği netleşti. Bu, HTTP durum seçiminin operasyonel kanıtı değildir. D01-06 tüm hesapların elenmesinde boş seçimi engeller, fakat erişilemeyen hesap nedenlerinin tam ayrımı kanıtlanmadı. 199 ölçüm önerisi yürütülmüş sayılmadı.

D01-06, O02-05, O05-09, R01-04, R01-21, R01-38, R08-01, R08-02, R08-03, R08-04, R08-05, R09-01, R09-04, R09-06, D04-01, D04-04, D04-06, G03-20, G03-22, G04-02, G04-04, G06-16, G08-08, G10-12, G10-14, K02-10, K02-20, K02-22, K05-02, K05-04, K05-06, K05-08, K05-10, K05-12, K05-14, K05-16, K05-18, K05-20, K05-22, K05-24, K05-26, K05-28, K05-30, K05-53, K07-08, K07-09, K07-10, K07-11, K07-12, K07-13, K07-14, K07-15, K09-07, K09-08, K11-03, Q01-03, Q01-07, Q01-13, Q01-14, Q01-15, Q01-16, Q01-17, Q02-01, Q04-03, Q04-04, Q04-05, Q04-06, Q04-07, Q04-08, Q04-09, Q04-10, Q06-01, Q06-02, Q06-03, Q06-04, Q06-05, Q07-04, Q11-02, Q11-05, Q12-05

İkinci, üçüncü ve dördüncü incelemelerin sırasıyla 7, 15 ve 12 doğrudan yanıtı korunuyor. Aşağıda 40 kısmi yanıtın her birinde eksik kalan bölüm veya yeni dar cevap var. Hiçbir genel soru yalnız tek örnek üzerinden tam kabul edilmedi.

### 2. inceleme

- 1. Sağlayıcıdan aldığımız ancak ham kayda yazmadığımız herhangi bir veri var mı? Klaviyo maliyeti OAuth ham yanıtı değil, defter girdisidir. Alan envanteri açık.
- 5. Bir kez alınabilecek veriyi birden fazla kez alıyor muyuz? Seçim sırasında tekrar keşif güncellik sağlar. Tüm istek sayıları açık.
- 6. Bir kez doğrulanabilecek ürün kimliğini gereksiz yere tekrar doğruluyor muyuz? Hesap denetimi ürün kimliği sorgusunun maliyetini açıklamaz. Sorgu sayımı açık.
- 8. Bir işlemin yavaş veya karmaşık olmasının altında yanlış bir veri modeli bulunuyor mu? Maliyet seçimi kusuru görüldü. Paketleme süreleri ölçülmedi.
- 10. Sağlayıcıya özgü kalması gereken ancak ortaklaştırarak sorun yarattığımız kodlar var mı? Kapsam ve yenileme farkı gösterildi. Tüm adaptörler karşılaştırılmadı.
- 11. Conversion, Funnel ve Contribution için aynı kaynak veriyi farklı kurallarla hazırlıyor muyuz? Conversions tahmin bağı açıklandı. Diğer iki raporun alan matrisi açık.
- 12. Bir raporda yapılan geliştirme diğer raporların kaynak verisini bozabilir mi? Paylaşılan dönem okuyucusu etkilenir. Tüm rapor bağımlılıkları açık.
- 13. Eski geliştirmelerden kalan, artık kullanılmayan veya aynı işi yapan alternatif kod yolları var mı? Profil ve Development farkı var. Kullanılmayan yol ispatlanmadı.
- 15. Yarım kalan işlem yeniden çalıştırıldığında mükerrer kayıt veya veri kaybı oluşabilir mi? Claim denetimi var. Yarım gönderimin uzak sonucu bilinmiyor.
- 16. Mağazanın veri hacmi büyüdüğünde ilk darboğaz hangi kodda oluşacak? Otomatik işin başlamaması kapasite ölçümü sağlamaz.

### 3. inceleme

- 1. Bugün bu veritabanını sıfırdan tasarlasaydın mevcut tabloların hangilerini oluşturmazdın? Dönem tablosu geçmiş için gereklidir. Tüm şema alternatifi açık.
- 7. Aynı mağaza, ürün, kampanya ve güne ait bir veri yanlışlıkla iki defa yazılabilir mi? Bağlantı ve nesil filtreleri var. Günlük yazım tekilliği açık.
- 8. Bir ürünün farklı kampanyalardaki hareketleri birbirine karışabilir mi? 15-01 hesap yarışı önemlidir. Kampanya tekilliğini çözmez.
- 9. Bir sağlayıcının verisi diğer sağlayıcının kaydını değiştirebilir veya engelleyebilir mi? Ortak ön kontrol hatası olası. Sağlayıcılar arası gerçek bekleme ölçülmedi.
- 12. Tek bir sorguyla alınabilecek veriyi kaç farklı sorguyla alıyoruz? Kimlik okuması tekrar edebilir. Çağrı toplamı açık.
- 13. Her ürün için ayrı SQL sorgusu çalıştırdığımız noktalar nereler? Maliyet seçimi satırla ilişkilidir. Ürün başı sorgu envanteri açık.
- 15. Mevcut paketleme yöntemine veritabanının gerçekten ihtiyacı var mı? Başlangıç bağlantısı paket gereksinimini belirlemez.
- 18. 10, 100, 1.000 ve 10.000 mağazada ilk darboğaz nerede ortaya çıkar? Kapasite ölçümü yok. Kontrol sonucu iş yükü sayılmamalı.
- 21. Veri hacmi arttıkça sorgu süresi doğrusal mı artar, yoksa daha hızlı mı büyür? Sorgu büyüme eğrisi ölçülmedi.
- 23. Bugün boş bir PostgreSQL veritabanına bütün migration'ları sırasıyla uygulasak eksiksiz çalışan bir yapı elde edebilir miyiz? OAuth fonksiyonları örneklendi. Temiz kurulum kanıtı yok.
- 25. Uygulama kodunun çağırdığı ancak migration'larda bulunmayan fonksiyon var mı? İmza ve rol matrisi tam değil.
- 26. Oluşturulmuş ancak hiçbir yerden çağrılmayan fonksiyonlar, tablolar veya kolonlar var mı? Depo dışı görevlerin tüketimi açık.
- 28. Refresh'in ortasında veritabanı bağlantısı kesilirse ne olur? İzin ve claim tekrar okunur. Kesintide commit sonucu açık.
- 29. Yazım tamamlanıp makbuz alınamazsa ne olur? Kayıp cevapta uzak sonuç bilinemez. Makbuz uzlaştırması açık.
- 30. Aynı anda iki işlem aynı mağazanın aynı gününü güncellerse ne olur? Aynı tarihli tahminde sıralama yetersiz. Diğer eşzamanlı yazımlar açık.
- 31. Bozuk bir kayıt tüm mağazanın veya diğer mağazaların işlemlerini durdurabilir mi? Ortak iş planı hatası mümkün. Mağazalar arası yayılım ölçülmedi.
- 32. Hatalı bir veri yazıldığında hangi kaynaktan geldiğini ve hangi raporları etkilediğini geriye doğru bulabilir miyiz? Tahmin sürümü bu zincirde izlenemiyor. Tüm kaynaklar için harita açık.

### 4. inceleme

- 3. Dataset’te bulunan bütün alanların raporlarda karşılığı var mı? Kullanılmadan bırakılan alanlar hangileri? Tahmin bayrağı taslakta var. Teslim alanlarının tamamı karşılaştırılmadı.
- 4. Eksik veri herhangi bir aşamada gerçek sıfıra dönüşüyor mu? USD dışı mobil maliyet unknown kalır. Son sunum açık.
- 7. CPC ve ROAS gibi oranlar ara toplam ve dip toplamlarda yeniden hesaplanıyor mu? Ürün satırı CPC ve ROAS üretir. Shopify toplamları açık.
- 11. Shopify’a gönderilen her satırın hangi Dataset kaydından üretildiğini geriye doğru takip edebiliyor muyuz? Dönem sürümü olmadığı için tam iz gösterilemiyor. Diğer alanlar açık.
- 12. Aynı günün verisi ikinci kez gönderildiğinde satışlar ikiye katlanabilir mi? Belirsiz cevapta tekrar yasak. Uzak tekillik kanıtı yok.
- 15. Geçmiş gün düzeltmesi mevcut mimariyle gerçekten yapılabilir mi? Eski dönem düzeltmesi okuma değerini değiştirir. Yeniden yayın açık.
- 17. Shopify’a doğru gönderilen bir değer, Shopify’ın kendi toplama davranışı nedeniyle yanlış gösterilebilir mi? Shopify toplama sonucu gözlenmedi.
- 19. Kullanıcı bir boyutu rapordan kaldırdığında ürünler yanlış birleşebilir mi? Boyut kaldırma etkisi arayüzde gözlenmedi.
- 20. Mevcut rapor üretme kodu, Shopify Analizler’de beklenen raporu eksiksiz oluşturabilecek durumda mı? İlk işçi zinciri eksik. Bütün görünümler doğrulanmadı.
- 21. Aynı hesaplama farklı dosyalarda kaç defa uygulanmış? İki seçim yolu biliniyor. Tüm formül kopyaları sayılmadı.
- 22. Hangi kodlar ortaklaştırılmalı, hangileri sağlayıcıya veya rapora özgü kalmalı? Dönem seçicisi ortak olabilir. Sağlayıcı izinleri ayrı kalmalı.
- 23. Hangi kontroller gerçek bir güvenlik gereksinimi, hangileri mevcut kodlama problemlerini telafi ediyor? Hesap sahipliği korunmalı. Her kontrolün sınıflandırması açık.
- 25. Mevcut yapı 1.000 mağazanın günlük gönderimini kaldırabilecek mimariye sahip mi? Bunu değerlendirmek için hangi ölçümler eksik? Kuyruk başarısı kapasite vermez. İşçi ve teslim hacmi ölçülmeli.

### 5. inceleme

Ozel-Sorular-Kontrol.md ilk dört denetimi kapsıyor. Beşinci için eski soru sayısı uydurulmadı. #264 ve #279 listede mi sorusu evet olarak kapanır. İçerik, kabul, birleşme ve güncel durum açık. #493 ürün erişimi kararı ayrı. 21-Bagimsiz.md satır 15’teki kapalı PR yorumları, geçmiş issue kayıtları, yan sözleşmeler ve dal farkları bu çalışmada da tam taranmadı.

## 55–64

### 55. Önceki beş denetçinin OAuth kapsamı dışında bırakması hangi teknik boşlukları oluşturmuş?

Tam · İlk denetim OAuth sınırlarının bir bölümünü zaten içeriyor. Açık kalan bağlar yönetici derinliğinden gerçek seçime, hesap kapsamından rapor okumasına, harcama sürümünden teslim makbuzuna ve kuyruktan ilk güne uzanıyor. Beşinci inceleme iki korumalı PR’ı içerik düzeyinde değerlendirmedi.

06 D01-02, O01-06, Q01-19 • 12-K06 • 15-03 • 18-01/05 • 21-Bagimsiz.md:15,36–37 • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount • app/lib/providers/google-account-discovery.server.js:7–19 sorgu, 80–143 discoverGoogleAdsAccounts • app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts



### 56. Önceki denetimlerde doğru olduğu varsayılan ancak OAuth incelemesi sonucunda yanlış olduğu görülen kabuller var mı?

Tam · Önceki raporların temel varsayımının yanlışlandığı gösterilmedi. İkinci seviye ve queue_only sınırları bilinçli yazılmıştı. Bunlardan bütün hesapların listelendiği veya ilk günün çekildiği sonucu çıkarılamaz. 15-03 ve 12-K06 bağımsız olarak doğrulandı.

06 D01-02 ve Q01-08/16/19 • 15-03 • 12-K06 • app/lib/providers/google-account-discovery.server.js:7–19 sorgu, 80–143 discoverGoogleAdsAccounts • app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset



### 57. Daha önce koru kararı verilen kodlardan yeniden değerlendirilmesi gerekenler hangileri?

Tam · D01-02 kapsam kararı, Q01-08/16/19 ile Q02-02 etkinleştirme bağı, O05-01–04 ile erişim güncelliği yeniden ele alınmalı. Kuralın koruyucu etkisini sürdür. 18-29 yerel hesap denetimini Funnel için yeterli sayma.

06-Sinirlar-Tek-Tek.json ilgili keep alanları • 15-01 • 18-29 • app/lib/providers/google-account-discovery.server.js:7–19 sorgu, 80–143 discoverGoogleAdsAccounts • app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim



### 58. Daha önce hata olarak tanımlanan bir sorunun asıl kaynağı OAuth veya kurulum süreci olabilir mi?

Kısmi · İlk veri yokluğunda kısmi grant veya iptal olasıdır. Yetki geçse dahi 24-01 ayrı engel. 12-K06 ve 15-03 için gösterilen nedenler projeksiyon ve sıralamadır. OAuth hatasına aktarılamazlar.

24-01/04/07 • app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount • app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts

Gerçek eksik gün için aynı sürümün izin, çalışma, veri ve teslim kanıtı.

### 59. İlk beş denetimde hiç kimsenin incelemediği ortak bir kod alanı var mı?

Kısmi · Önceki beş belgede tamamlama anındaki accounts:read kontrolü ile raporun dört ek kapsamı ve Connected görünümünün birlikte sınandığı kayıt bulamadım. Bu, daha önce kimsenin kodu okumadığını ispatlamaz.

06 O04-01 • EO05-07 • app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete

Önceki denetçilerin kayıt dışı inceleme kapsamı bilinemez.

### 60. Önceki denetimlerin özel sorularından hangileri bu yeni inceleme sonucunda cevaplanabiliyor?

Tam · İkinci denetim S3 güçlendi. Üçüncü S30 için aynı gün seçiminin belirsizliği, S32 ve dördüncü S11 için harcama sürümünün izlenememesi gösterildi. Dördüncü S20 için otomatik zincir yeterli değil. Genel soruların tüm alt yolları kapanmadı.

Ozel-Sorular-Kontrol.md bölümler 2–4 • supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow • app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck



### 61. Yeni bulgular önceki denetçilerin önerdiği geliştirme sırasını değiştiriyor mu?

Tam · Evet. İlk günlük işi ve hesap yetki bağını doğrulama, toplu kapasite kabulünden önce gelmeli. 15-03 maliyet seçimi, dağıtım ve geçmiş düzeltme kabulünden önce çözülmeli. İlk işçi yayına açılmadan 15-01 sınanmalı.

10-Degerlendirme.md • 17-Is-Plani.md 15-01/03 • 20-Is-Plani.md 18-01 • 23-Is-Plani.md 507-D • 24-01/02



### 62. Önceki denetimlerden hangileri tamamen veya kısmen tekrarlanmalı?

Tam · Birinci, üçüncü ve dördüncü için kısmi tekrar, ikinci ve beşinci için ek inceleme öneriyorum. Tam tekrar gerektiren bir temel varsayım kaybı yok. Tekrar yürütülmedi.

25-Karsilastirma.md karar tablosu ve müdahale kayıtları • 25-Eslesmeler.json



### 63. Altı denetimin tamamından sonra hâlâ teknik kapsam dışında kalan bir alan bulunuyor mu?

Tam · Evet. Gerçek personel rolleri, ilk kurulumun temiz veritabanındaki izinleri, sağlayıcı kaynaklı iptal, teslim yarışı, gizlilik işlerinin sonuçları ve Shopify Analizler’in toplamları açık.

24 S1/5/15/23/24/40/43/53 • app/lib/shopify/shopify-route-authority.server.js:14–37 resolveShopifyRouteAuthority, app/lib/shopify/installation-authority.server.js:60–73 bootstrapWorkspaceInstallation • app/routes/webhooks.shopify.tsx:13–14 claimVerifiedWebhook, supabase/migrations/20261008140818_eo02d_privacy_lifecycle.sql:306–338 uninstall/redact dalları • app/lib/privacy/customer-source-worker.server.js:45 executeDeletionRun, 61–72 safeObservation • app/lib/refresh/daily-refresh.server.js:9–55 createDailyRefreshExecution, app/lib/refresh/closed-dataset-delivery.server.js:4–9 deliverClosedDataset



### 64. Başka bir bağımsız uzmanlık denetimine ihtiyaç var mı? Varsa neden?

Tam · Evet. Dar kapsamlı bağımsız veritabanı yetkisi ve yaşam döngüsü incelemesi gerekli. Etkin rol, RLS, fonksiyon sahibi, nesil değişimi ve gecikmiş silme birlikte değerlendirilmeli. Rapor mutabakatı ayrıca ürün ve maliyet uzmanlığı ister. Bunlar mevcut denetimlerin topluca tekrarı değildir.

15-01/02 • 24 S22–24/36/42 • app/routes/webhooks.shopify.tsx:13–14 claimVerifiedWebhook, supabase/migrations/20261008140818_eo02d_privacy_lifecycle.sql:306–338 uninstall/redact dalları • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • app/lib/privacy/customer-source-worker.server.js:45 executeDeletionRun, 61–72 safeObservation • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow



## İlişki gerekçeleri

- D01-02 → 24-03 · Aynı sınır · İkinci seviye reklamverenin görülmediği eski keep alanında da açık.
- D01-03 → 24-03 · Bağımlılık · Alt yöneticilerin taranması mevcut kök başına tek sorgu kuralını etkiler. Sayfalama ayrı kusurdur.
- D01-04 → 24-03 · Bağımlılık · Daha geniş ağaçta keşif ve kanıttaki 1000 hesap sınırları birlikte dolabilir.
- O01-01 → 24-03 · Koruma · Yeni yönetici sorguları da ilk hata, iki dar istisna ve dışlanan kökün tekrarlanmaması kuralına tabi olmalı.
- O01-02 → 24-03 · Koruma · Yeni yönetici sorguları da ilk hata, iki dar istisna ve dışlanan kökün tekrarlanmaması kuralına tabi olmalı.
- O01-03 → 24-03 · Koruma · Yeni yönetici sorguları da ilk hata, iki dar istisna ve dışlanan kökün tekrarlanmaması kuralına tabi olmalı.
- O01-04 → 24-03 · Koruma · Yeni yönetici sorguları da ilk hata, iki dar istisna ve dışlanan kökün tekrarlanmaması kuralına tabi olmalı.
- O01-06 → 24-07 · Bağımlılık · 401 ve yenileme sonrası tek keşif dış erişim kaybının hangi aşamada gözlenebileceğini sınırlar.
- O01-07 → 24-07 · Bağımlılık · 401 ve yenileme sonrası tek keşif dış erişim kaybının hangi aşamada gözlenebileceğini sınırlar.
- O04-01 → 24-04 · Kapsam ayrımı · Tek Klaviyo hesabı doğrulaması rapor kapsamlarının da verildiğini doğrulamaz.
- O05-01 → 24-07 · Koruma · Kanıtın yaş ve ömür denetimi sürmeli. Kayıt anındaki güncellik sonraki erişim reddini tek başına algılamaz.
- O05-02 → 24-07 · Koruma · Kanıtın yaş ve ömür denetimi sürmeli. Kayıt anındaki güncellik sonraki erişim reddini tek başına algılamaz.
- O05-03 → 24-07 · Koruma · Kanıtın yaş ve ömür denetimi sürmeli. Kayıt anındaki güncellik sonraki erişim reddini tek başına algılamaz.
- O05-04 → 24-07 · Koruma · Kanıtın yaş ve ömür denetimi sürmeli. Kayıt anındaki güncellik sonraki erişim reddini tek başına algılamaz.
- O05-05 → 24-03 · Bağımlılık · Daha geniş ağaçta keşif ve kanıttaki 1000 hesap sınırları birlikte dolabilir.
- O05-06 → 24-07 · Koruma · Gelecekteki veya eski yetki kanıtı güncel kabul edilmemeli.
- O05-07 → 24-07 · Koruma · Gelecekteki veya eski yetki kanıtı güncel kabul edilmemeli.
- Q01-08 → 24-01 · Aynı sınır · queue_only, work_policy_required ile dönen 200 ve ayrı iş politikası aynı kontrol ile yürütme ayrımının parçaları.
- Q01-16 → 24-01 · Aynı sınır · queue_only, work_policy_required ile dönen 200 ve ayrı iş politikası aynı kontrol ile yürütme ayrımının parçaları.
- Q01-19 → 24-01 · Aynı sınır · queue_only, work_policy_required ile dönen 200 ve ayrı iş politikası aynı kontrol ile yürütme ayrımının parçaları.
- Q01-20 → 24-01 · Koruma · Yürütmeye geçmeden kesinti incelemesi tamamlanmalı.
- Q02-01 → 24-01 · Bağımlılık · Önerilen sıklık ve kayıt yapılmamış olması, denetim rotasının gerçek etkinleştirmesinden ayrı.
- Q02-02 → 24-01 · Bağımlılık · Önerilen sıklık ve kayıt yapılmamış olması, denetim rotasının gerçek etkinleştirmesinden ayrı.
- Q02-04 → 24-01 · Bağımlılık · Kontrol sessizliği alarmı sağlayıcı verisinin gerçekten çekildiğini göstermez.
- Q04-20 → 24-01 · Koruma · İşçi bağlandığında plan ofseti, hesap beklemesi, etkin iş ve ön kontrol tekilliği gözetilmeli.
- Q04-21 → 24-01 · Koruma · İşçi bağlandığında plan ofseti, hesap beklemesi, etkin iş ve ön kontrol tekilliği gözetilmeli.
- Q04-22 → 24-01 · Koruma · İşçi bağlandığında plan ofseti, hesap beklemesi, etkin iş ve ön kontrol tekilliği gözetilmeli.
- Q04-23 → 24-01 · Koruma · İşçi bağlandığında plan ofseti, hesap beklemesi, etkin iş ve ön kontrol tekilliği gözetilmeli.
- Q06-27 → 24-01 · Koruma · İlk iş de istek öncesi güncel hak gerektirir.
- Q12-01 → 24-01 · Bağımlılık · İlk makbuz yokken yeniden okuma akışı ilk yükün yerini tutmaz.
- Q12-02 → 24-01 · Bağımlılık · İlk makbuz yokken yeniden okuma akışı ilk yükün yerini tutmaz.
- 12-K06 → 24-05 · Aynı sorun · USD dışı hesapta text_message_spend değerinin unknown kalması aynı projeksiyon dalıdır.
- 12-C01 → 24-06 · Kapsam ayrımı · Kaynak makbuzu tüketimden ayrılıyor. Sonradan sorgulanan dönem sürümünün tüketim kanıtı ayrıca gerekir.
- 15-03 → 24-02 · Aynı sorun · İki okuyucuda da aynı gün bağlayıcı ikinci sıralama yok.
- 15-03 → 24-06 · Bağımlılık · Seçilen satır kesinleştikten sonra dönem ve sürüm makbuza taşınabilir.
- 15-12 → 24-02 · Bağımlılık · Metin yamalı okuyucu ve kopyalarında farklı dönem seçimi kalmamalı.
- 18-01 → 24-01 · Aynı teslim · Kontrolün çalışması ile otomatik sağlayıcı ve yayın zincirinin çalışması ayrılıyor.
- 18-05 → 24-06 · Bağımlılık · Taslak tahmin bilgisinin teslimde kaybı dönemden rapora izlemeyi ayrıca sınırlar.
- 18-07 → 24-06 · Bağımlılık · Geçmiş dönem düzeltmesinin gönderim sürümüne bağlanması gerekir.
- 18-16 → 24-05 · Kapsam ayrımı · Mobil ortam kapsamı ile döviz desteği ayrı. Birini çözmek diğerini kapatmaz.
- 18-17 → 24-02 · Kapsam ayrımı · Önce dönem seçilir, sonra günlük yuvarlama uygulanır. Aylık fark ayrı bir sebeptir.
- 18-17 → 24-06 · Ortak kanıt · Aylık tutarla karşılaştırmada hangi sürümün dağıtıldığı bilinmeli.
- 18-18 → 24-05 · Kapsam ayrımı · Mobil tutarın dönüşümü ve erken yuvarlama aynı tutarı farklı aşamalarda etkiler.
- 18-19 → 24-05 · Bağımlılık · USD dışı mobil projeksiyonun açılması tek başına USD zorunlu yayın kapısını çözmez.
- 18-20 → 24-01 · Koruma · İşçi kısmi, kabul edilmiş ve bilinmeyen gönderim durumlarını ayırmalı ve kör tekrar yapmamalı.
- 18-21 → 24-01 · Koruma · İşçi kısmi, kabul edilmiş ve bilinmeyen gönderim durumlarını ayırmalı ve kör tekrar yapmamalı.
- 18-25 → 24-01 · Ortak kanıt · İlk gün otomatik teslimi yerel testten türetilemez.
- 18-28 → 24-01 · Koruma · İşçi kısmi, kabul edilmiş ve bilinmeyen gönderim durumlarını ayırmalı ve kör tekrar yapmamalı.
- 18-29 → 24-07 · Kapsam ayrımı · Kapanışta yerel hesap denetimi uzak sağlayıcının erişimi hâlâ verdiğini göstermez.
- EO05-07 → 24-04 · Bağımlılık · Kaynak erişiminde Klaviyo rapor kapsamlarının geri okuması ayrıca gerekir.
- EO05-07 → 24-07 · Bağımlılık · Settings ve gerçek kaynak erişimi ayrı doğrulanmalı.
- EO05-23 → 24-05 · Bağımlılık · Mobil döviz dönüşümünün kaynak ve kur izi bu kabulün parçasıdır.
- EO05-23 → 24-06 · Bağımlılık · Yazım makbuzunun yanına sonradan bağlanan maliyet dönemi kanıtı gerekir.
- EO05-25 → 24-02 · Bağımlılık · Klaviyo maliyet teslimleri, aynı gün değişen tahminin her iki yolda doğru seçildiğini kanıtlamıyor.
- EO05-25 → 24-06 · Bağımlılık · Spend kabulünde ürün payından dönem sürümüne dönüş gerekir.
- EO05-26 → 24-01 · Bağımlılık · İlk günlük otomatik toplama ve gönderim bütünleşik kabulün açık önkoşulu.
- #520 → 24-01 · Kapsam ayrımı · Dar başlangıç veya sentetik teslim üretim işçisi kanıtı sağlamaz.
- #507 → 24-01 · Bağımlılık · İlk günlük otomatik toplama ve gönderim bütünleşik kabulün açık önkoşulu.
- 507-K → 24-02 · Bağımlılık · Klaviyo maliyet teslimleri, aynı gün değişen tahminin her iki yolda doğru seçildiğini kanıtlamıyor.
- 507-D → 24-01 · Bağımlılık · İlk günlük otomatik toplama ve gönderim bütünleşik kabulün açık önkoşulu.
- EO05-A → 24-01 · Bağımlılık · İlk günlük otomatik toplama ve gönderim bütünleşik kabulün açık önkoşulu.
- EO05-B → 24-05 · Bağımlılık · Mobil döviz dönüşümünün kaynak ve kur izi bu kabulün parçasıdır.
- EO05-E → 24-01 · Bağımlılık · Kuyruk kontrolü ve kapanmış ilk gün için ayrı gecikme ve hata göstergeleri gerekir.
- EO07-A2 → 24-06 · Bağımlılık · Eski dönem düzeltmesinde önceki teslim kimliğini bulmak gerekir.
- EO07-A4 → 24-05 · Bağımlılık · Rapor döviz kararı USD dışı mobil kaynak kapsamıyla uyumlu olmalı.
- EO07-A7 → 24-02 · Bağımlılık · Klaviyo maliyet teslimleri, aynı gün değişen tahminin her iki yolda doğru seçildiğini kanıtlamıyor.
- #500 → 24-02 · Bağımlılık · Klaviyo maliyet teslimleri, aynı gün değişen tahminin her iki yolda doğru seçildiğini kanıtlamıyor.
- #379 → 24-01 · Kapsam ayrımı · Dar başlangıç veya sentetik teslim üretim işçisi kanıtı sağlamaz.
