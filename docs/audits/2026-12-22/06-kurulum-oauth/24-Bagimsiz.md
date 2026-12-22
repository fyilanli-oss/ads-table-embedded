# 24 · Shopify kurulumu ve sağlayıcı bağlantıları

## Bağımsız statik değerlendirme, aşama 1

**Operatörsüz ilk rapor kanıtlanmıyor.** Depodaki zamanlayıcı kuyruk denetiminden sonra iş başlatmıyor. Ayrıca rapordaki Klaviyo tutarı aynı gün kaydedilen son değerden farklı olabilir. Bu iki sorun ilk sırada ele alınmalı. Harici çalışan bir işçi bulunup bulunmadığı incelenmedi. Değer farkı üretimde gözlenmedi.

İncelenen kök codex/eo07a-product-funnel, HEAD 8c20cbab7b20f9c4295b2bce9202b38de6983b15 ve diskteki altı farkın bulunduğu çalışma ağacı. F01 kapsam dışıdır. Dosya konumları bu köke göredir. Proje değişikliği, test yürütme, SQL yürütme, oturum veya canlı veri incelemesi yapılmadı. Önceki denetçi kimlikleri ve bulguları bağımsızlık gereği okunmadı. İlişkiler sonraki aşamaya kaldı.

### Son soruya yanıt

Mağaza için kurulum, erişim, maliyet ve gönderim ayrı ayrı doğrulanmalı. Üretime geçiş kararı için aşağıdakilerin tamamına ilişkin eksik kanıtlar giderilmeli.

1. App Store kurulumu ve süresi bitmiş oturumdan dönüşte doğrulanan Shop GID, workspace ve aktif kurulum nesli aynı mağazaya ait kalmalı. Personel ve sahibi için işlem yetkisi ayrıca gösterilmeli. Ürün okuması ile isteğe bağlı sipariş erişimi ayrı kalmalı.
2. Google Ads hesap ağacının desteklenen derinliği, Meta için raporlama ve kimlik profillerinin sınırı, Klaviyo için hesap ve rapor kapsamları açıklığa kavuşmalı. Sağlayıcı onayı, kullanıcı onayı ve gerçek veri okuma ayrı kanıtlardır. Katalog seçimi geri getirilmemeli.
3. Yeni bağlantıdan sonra ilk kapalı hesap günü için sunucu iş planı üretmeli. Hesap değişimi veya izin kaybında eski işin yeni hesap adına yayın yapamadığı gösterilmeli. Kuyruk kontrolü ile gerçek teslimin sonuçları ayrı kaydedilmeli.
4. Email planına mobil toplamın dahil edilmemesi açıkça anlatılmalı. Aynı tarihli dönem seçimi kesinleştirilmeli. Eski dönem düzeltmesinin yeniden yayın kapsamı belirlenmeli. Kaynak dövizi ile Shopify gönderim dövizi mutabık olmalı.
5. Hesap, gün, ürün eşlemesi, dağıtılan maliyet ve düzeltme sürümü iç makbuzdan izlenebilmeli. Conversion, Funnel ve Contribution için Product ve Channel bazında ayrı doğrulama gerekir. Dataset kapanışı, Shopify gönderim kabulü ve Analizler görünümü birbirinin kanıtı değildir.
6. Kaldırma, yeniden kurulum ve gizlilikte askıya alma, silme ve açıklama talepleri ayrı takip edilmeli. Aktif kurulumun korunması eski kayıtların saklama yükümlülüğünü tek başına çözmez. app/routes/webhooks.shopify.tsx:13–14 claimVerifiedWebhook, supabase/migrations/20261008140818_eo02d_privacy_lifecycle.sql:306–338 uninstall/redact dalları • app/lib/privacy/customer-source-worker.server.js:45 executeDeletionRun, 61–72 safeObservation
7. Temiz veritabanı ve gerçek rol yetkileri doğrulanmadan kurulumun eksiksiz olduğu söylenemez. İzin verilmiş uçtan uca kanıt bulunmadığı için hiçbir kampanya, alt tür, rapor sütunu veya mağaza ekranı canlı kabul almış sayılmadı.

### Resmî kaynak kontrolü, 22 Aralık 2026

[Shopify gizlilik yükümlülükleri](https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance), [Google Ads OAuth](https://developers.google.com/google-ads/api/docs/oauth/overview), [Google hesap hiyerarşisi](https://developers.google.com/google-ads/api/docs/account-management/get-account-hierarchy) ve [Klaviyo OAuth](https://developers.klaviyo.com/en/docs/set_up_oauth) incelendi. Google alt yöneticilerin ayrı sorgulanmasını açıklıyor. Klaviyo PKCE ve yenileme retlerinin ele alınmasını açıklıyor. [Meta Insights](https://developers.facebook.com/docs/marketing-api/insights/v9.0) için yalnız resmî arama özeti erişilebildi. Güncel Meta izin bağımlılıkları ve Shopify çevrimdışı token süreleri bağımsız doğrulanamadı. Bu konulardaki sonuçlar yerel kodla sınırlıdır.

## Bulgular

### 24-01 Günlük işin zamanlayıcıdan başlatılması eksik

Ortak · Refresh · P0 · Doğrulandı

- **Dosya ve kod konumu** — app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight • app/lib/refresh/development-conversions-start.server.js:27–46 runDevelopmentConversions
- **Mevcut davranış ve teknik neden** — Kontrol HTTP 200 queue_checked dönebiliyor. Sunucu work sağlamadığı için preflight çalışmadan dönüyor.
- **Kullanıcı örneği** — İlk bağlantıdan sonraki sabah kuyruk kontrolü başarılı, rapor gelmiyor.
- **Etkilenen alanlar** — Kuyruk, ilk gün, üç sağlayıcı ve Shopify
- **Kod önerisi** — Kontrol rotasını dar tut. Ayrı yetkili sunucu işçisinde work planını, gün kapatmayı ve teslimi bağla.
- **Yan etkiler** — Kota, kira süresi ve tekrar teslim riski
- **Müdahale edilmezse** — Otomatik ilk gün garantisi yok.
- **Kabul kriteri** — Yeni kurulumdan ilk kapalı güne, Dataset geri okumasına ve Shopify kabulüne operatörsüz erişilsin. Yinelenen tetik çift teslim yapmasın.
- **Bağımlılıklar** — İşçi yetkisi, çalışma takvimi ve kota
- **Önceki denetim ilişkisi** — Aşama 1 bağımsızlık kuralı gereği eşleştirilmedi.

### 24-02 Aynı tarihli Email tahminleri tutarlı seçilmiyor

Klaviyo · Raporlama · P0 · Doğrulandı

- **Dosya ve kod konumu** — supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo
- **Mevcut davranış ve teknik neden** — Settings tarih, kayıt zamanı ve kimliği azalan sıralar. İki rapor sorgusunda yalnız tarih ve LIMIT 1 var.
- **Kullanıcı örneği** — Aynı gün 300 ardından 600 USD girilirse beklenen 20 USD yerine 10 USD seçilebilir. Bu bir risk örneğidir.
- **Etkilenen alanlar** — Campaign ve Flow, Product ve Channel, spend, CPC, ROAS
- **Kod önerisi** — Her iki sorguda aynı ortak dönem seçicisini kullan. effective_from, created_at, id DESC ile seç ve dönem kimliğini döndür.
- **Yan etkiler** — Önceden gönderilmiş günlerde fark çıkabilir.
- **Müdahale edilmezse** — Geri okumalar farklı maliyet seçebilir.
- **Kabul kriteri** — İki aynı tarihli kayıtta iki sorgu ve Settings aynı son kimliği seçsin. Önceki güne dokunulmasın.
- **Bağımlılıklar** — Maliyet defteri, yeni migration ve düzeltme politikası
- **Önceki denetim ilişkisi** — Aşama 1 bağımsızlık kuralı gereği eşleştirilmedi.

### 24-03 Alt yönetici altındaki reklamveren keşif dışında kalabilir

Google Ads · Bağlantı · P1 · Koşullu

- **Dosya ve kod konumu** — app/lib/providers/google-account-discovery.server.js:7–19 sorgu, 80–143 discoverGoogleAdsAccounts
- **Mevcut davranış ve teknik neden** — Sorgu düzeyi en fazla bir. Döngü yalnız erişilebilir kökleri tarıyor. Alt yöneticiler yeni kök olarak eklenmiyor.
- **Kullanıcı örneği** — Doğrudan yalnız ana MCC erişimi olan kişi alt MCC müşterisini göremeyebilir.
- **Etkilenen alanlar** — Reporting Account ve sonraki tüm raporlar
- **Kod önerisi** — Kapsam onaylanırsa ziyaret edilmiş yönetici kümesiyle sınırlı dolaşım ve loginCustomerId doğrulaması ekle. Kısıt kaldığında kapsamı açıkça göster.
- **Yan etkiler** — Daha fazla API çağrısı ve kota basıncı
- **Müdahale edilmezse** — Geçerli hesap seçilemeyebilir.
- **Kabul kriteri** — Üç seviyeli hiyerarşide yetkili müşteri tek kez ve doğru giriş hesabıyla seçilebilsin.
- **Bağımlılıklar** — Hiyerarşi kapsam kararı, strict hata istisnaları
- **Önceki denetim ilişkisi** — Aşama 1 bağımsızlık kuralı gereği eşleştirilmedi.

### 24-04 Bağlantı ve raporlama kapsamları farklı doğrulanıyor

Klaviyo · Bağlantı · P1 · Koşullu

- **Dosya ve kod konumu** — app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend
- **Mevcut davranış ve teknik neden** — Token çözümleme accounts:read arıyor. Raporlama dört ek kapsam istiyor. İncelenen tamamlama fonksiyonunda bu dört kapsamın denetimi görünmüyor.
- **Kullanıcı örneği** — Eksik kapsamlı geçerli hesap yanıtı alınırsa kullanıcı maliyet girip rapor bekleyebilir.
- **Etkilenen alanlar** — Connected, kampanya ve akış okuması
- **Kod önerisi** — İzin kanıtını ortak gereksinimle değerlendir. Eksik kapsamı ayrı göster ve gerekli kullanıcı adımını belirt.
- **Yan etkiler** — Mevcut kısmi bağlantıların durumu değişebilir.
- **Müdahale edilmezse** — İlk rapor çağrısı durabilir.
- **Kabul kriteri** — Her eksik kapsam için rapor hazır görünmesin. Tam kanıtlı bağlantı çalışsın.
- **Bağımlılıklar** — Ara katmanların ve sağlayıcının kısmi grant davranışının doğrulanması
- **Önceki denetim ilişkisi** — Aşama 1 bağımsızlık kuralı gereği eşleştirilmedi.

### 24-05 USD dışı mobil maliyet kapalı kalıyor

Klaviyo · Dataset · P1 · Doğrulanmış sınır

- **Dosya ve kod konumu** — app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo
- **Mevcut davranış ve teknik neden** — Kaynak para birimi USD değilse text_message_spend unknown tutuluyor. Shopify taslağı yalnız USD satırı alıyor.
- **Kullanıcı örneği** — EUR hesapta satış görünse de SMS maliyeti eksik kalabilir.
- **Etkilenen alanlar** — Mobil harcama ve ROAS
- **Kod önerisi** — Mobil maliyetin özgün dövizini ayrı taşı. Kanıtlı dönüşüm ve tarih olmadan hazır sayma.
- **Yan etkiler** — Geçmiş döviz düzeltmesi gerekebilir.
- **Müdahale edilmezse** — Eksik maliyet veya durmuş gönderim
- **Kabul kriteri** — USD ve EUR örneklerinde aynı mobil tutar bir kez dönüştürülsün. Kur yoksa eksiklik belirtilsin.
- **Bağımlılıklar** — Desteklenen dövizler, kur sözleşmesi
- **Önceki denetim ilişkisi** — Aşama 1 bağımsızlık kuralı gereği eşleştirilmedi.

### 24-06 Maliyet sürümü rapor satırında izlenemiyor

Klaviyo · Raporlama · P1 · Doğrulandı

- **Dosya ve kod konumu** — supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow
- **Mevcut davranış ve teknik neden** — SQL yalnız tutarı döndürüyor. Dağıtım hesaplanıyor ve taslak tahmin bayrağı taşıyor. Dönem kimliği ve düzeltme sürümü bu zincirde taşınmıyor.
- **Kullanıcı örneği** — Aynı tutarlı iki değişiklikten hangisinin geçmiş gönderime temel olduğu satırdan bulunamıyor.
- **Etkilenen alanlar** — Defter, Dataset, Shopify makbuzu
- **Kod önerisi** — Dönem kimliği, sürüm, hesap, tarih ve dağıtım anahtarlarını iç kanıta bağla.
- **Yan etkiler** — Saklama ve silme kapsamı büyür.
- **Müdahale edilmezse** — Düzeltme mutabakatı eksik kalır.
- **Kabul kriteri** — Teslim makbuzundan kullanılan sürüme ve ürün toplamına geri gidilsin.
- **Bağımlılıklar** — Saklama politikası, makbuz modeli
- **Önceki denetim ilişkisi** — Aşama 1 bağımsızlık kuralı gereği eşleştirilmedi.

### 24-07 Yerel Connected bilgisi güncel erişim kanıtı sağlamıyor

Ortak · Bağlantı · P1 · Koşullu

- **Dosya ve kod konumu** — app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/oauth/meta-oauth-runtime.server.js:172–190 inspect, 231–307 callback, 314–380 seçim • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount
- **Mevcut davranış ve teknik neden** — Google ve Klaviyo inspect yerel otoriteyi okuyor. Meta ayrıca süre ve kimlik kontrolü yapıyor. Bunlar tüm rapor isteklerinin başarılı olacağını göstermiyor.
- **Kullanıcı örneği** — Uygulama dışında izin kaldırıldıktan sonra son başarılı kayıt görüntülenebilir.
- **Etkilenen alanlar** — Settings, refresh ve hata bildirimi
- **Kod önerisi** — Son başarılı okuma zamanını ve son kesin yetki reddini sürümle ilişkilendir. Geçici hatayı ayrı tut.
- **Yan etkiler** — Ek durumlar ve stale sonuç yarışları
- **Müdahale edilmezse** — Kullanıcı yeniden izin gerektiğini geç öğrenebilir.
- **Kabul kriteri** — Dış iptal sonrası ilk kesin ret doğru bağlantı sürümüne yansısın. Geçici hata bağlantıyı silmesin.
- **Bağımlılıklar** — Yetki reddi sınıflandırması
- **Önceki denetim ilişkisi** — Aşama 1 bağımsızlık kuralı gereği eşleştirilmedi.

## 54 soru

Tam yanıt statik kapsamı ifade eder. 19 tam, 35 kısmi yanıt vardır.

### 1. Kullanıcı AdsTable’ı ilk kez kurduğunda hangi işlemler hangi sırayla gerçekleşiyor?

**Kısmi** — İlk doğrulanmış admin yüklemesinde SDK oturumu, mağaza kimliği, workspace ve kurulum kaydı, ardından fiyatlandırma hakkı uzlaştırılır. Settings ayrı yetki çözümlemesi yapar.

app/routes/_admin.tsx:17–23 loader, app/lib/shopify/entitlement-runtime.server.js:22–30 reconcile • app/lib/shopify/shopify-route-authority.server.js:14–37 resolveShopifyRouteAuthority, app/lib/shopify/installation-authority.server.js:60–73 bootstrapWorkspaceInstallation • app/lib/shopify/admin-identity.server.js:5–32 idTokenShopDomain ve readVerifiedShopifyAdminIdentity

Eksik doğrulama — App Store kurulumu, süresi dolan oturum ve ilk yönlendirme gözlemi.

### 2. Kurulumun başarılı görünmesine rağmen veritabanında eksik kayıt kalabilir mi?

**Tam** — Evet. Kurulum kaydı ile hak uzlaştırması ardışık çağrılardır. İkincisi kesilirse ilk kayıt tek başına tam hazırlık göstermez.

app/routes/_admin.tsx:17–23 loader, app/lib/shopify/entitlement-runtime.server.js:22–30 reconcile • app/lib/shopify/shopify-route-authority.server.js:14–37 resolveShopifyRouteAuthority, app/lib/shopify/installation-authority.server.js:60–73 bootstrapWorkspaceInstallation

### 3. Kullanıcı sağlayıcı bağlantısını yarıda bırakırsa sistem hangi durumda kalıyor?

**Tam** — Onay öncesinde bekleyen işlem süreyle sınırlıdır. Kod değişimi ve aşamalandırma sonrası hesap, rapor seçimi veya maliyet beklenebilir. Pencereyi kapatmak geri alma garantisi sağlamaz.

supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql:34 süre kısıtı, 79–147 create_oauth_transaction, 190 claim_oauth_transaction • app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/oauth/meta-oauth-runtime.server.js:172–190 inspect, 231–307 callback, 314–380 seçim • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete

### 4. Kullanıcı aynı sağlayıcıya iki kez bağlanırsa mükerrer kayıt oluşabilir mi?

**Kısmi** — Aynı işlem claim ile, hesap kaydı sürüm ve kimlik denetimiyle korunur. İki ayrı başlatma farklı işlem geçmişi oluşturabilir.

supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql:34 süre kısıtı, 79–147 create_oauth_transaction, 190 claim_oauth_transaction • app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend

Eksik doğrulama — Eşzamanlı iki sekmede aktif bağlantı tekilliği ve tüm benzersiz indeksler.

### 5. Aynı Shopify mağazasına farklı personeller bağlandığında hesap seçimleri birbirini etkileyebilir mi?

**Kısmi** — Evet. Seçim workspace, kurulum nesli ve sağlayıcı kapsamındadır. Yetkili ikinci kişinin seçimi mağaza genelini etkiler. Sürüm denetimi eski kaydı sınırlayabilir.

app/lib/shopify/shopify-route-authority.server.js:14–37 resolveShopifyRouteAuthority, app/lib/shopify/installation-authority.server.js:60–73 bootstrapWorkspaceInstallation • app/routes/_admin.settings.tsx:416–431 loader, 1074–1075 Connect orders • app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü

Eksik doğrulama — Sahip ve personel rollerinin fiilî işlem yetkisi.

### 6. Connect Products izni bulunmadan sağlayıcı Connected durumuna geçebilir mi?

**Kısmi** — Evet, en azından ürün erişimi kaybedildiğinde sağlayıcı Connected görünümü ayrı hesaplanır. Orders düğmesi ürün erişimine bağlıdır.

app/routes/_admin.settings.tsx:416–431 loader, 1074–1075 Connect orders • app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/oauth/meta-oauth-runtime.server.js:172–190 inspect, 231–307 callback, 314–380 seçim • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete

Eksik doğrulama — İlk bağlantı için tüm yayın profillerinde başlangıç kapısı.

### 7. Connect Orders izninin güncel ürün yapımızda hangi işlemler için gerçekten gerekli olduğu koddan anlaşılabiliyor mu?

**Kısmi** — Orders yetkisi sipariş toplama ve arka plan sipariş okuması için kullanılıyor. Sağlayıcı hesabı seçimi ayrı akıyor. Ek olarak read_all_orders için tarihsel okuma ve uygulama onayı ayrı kontrol olarak tanımlı.

app/routes/_admin.settings.tsx:416–431 loader, 1074–1075 Connect orders • app/lib/refresh/shopify-order-admin-reader.server.js:52–61 begin_shopify_order_read ve dispatch_shopify_order_read • app/lib/oauth/identity-permission-preflight.server.js:81–89 identityPermissionRequirements

Eksik doğrulama — Her raporun hangi sütunlarının sipariş verisi gerektirdiği.

### 8. Connected görünen ancak veri çekemeyen hesap oluşabilir mi?

**Tam** — Evet. Yerel bağlı hesap okuması kapsam doğrulaması ve ilk gerçek rapor okumasından farklı bir aşamadır. 24-04 ve 24-07.

app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/oauth/meta-oauth-runtime.server.js:172–190 inspect, 231–307 callback, 314–380 seçim • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount

### 9. Her sağlayıcıdan gerçekten ihtiyaç duyduğumuz izinleri mi talep ediyoruz?

**Kısmi** — Google adwords ve Meta ads_read raporlama içindir. Kimlik profilinde Google content ve Meta katalog bağımlılıkları eklenebilir. Klaviyo hesap, kampanya, akış, olay ve metrik okuma ister.

app/lib/oauth/oauth-permission-profile.server.js:1–8,70–84 oauthPermissionScopes • app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet • app/lib/oauth/identity-permission-preflight.server.js:58–99 identityPermissionRequirements

Eksik doğrulama — Üretimde etkin profil, sağlayıcı incelemesi ve kullanıcı grant listesi.

### 10. Gereksiz veya kullanılmayan izinler bulunuyor mu?

**Kısmi** — Klaviyo hesap kapsamı keşifte, diğer dört kapsam rapor yetkisinde kullanılır. Meta bağımlılıkları sırf doğrudan çağrı görülmediği için gereksiz sayılamaz.

app/lib/oauth/oauth-permission-profile.server.js:1–8,70–84 oauthPermissionScopes • app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount

Eksik doğrulama — Google ve Meta için her etkin isteğin en dar izin kümesi.

### 11. Reporting Account seçimi bütün veri akışlarında aynı şekilde kullanılıyor mu?

**Kısmi** — Reklam sağlayıcıları seçilmiş reklamverene, Klaviyo tek seçilmiş hesaba bağlanır. SQL maliyet sorgusu seçili hesap ve bağlantıyı filtreler.

app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset

Eksik doğrulama — Tüm Funnel ve Contribution yollarındaki anahtar eşitliği.

### 12. Kullanıcı Reporting Account değiştirdiğinde önceki hesabın verileri yeni hesapla karışabilir mi?

**Kısmi** — İncelenen maliyet sorgularında workspace, nesil, bağlantı ve hesap filtreleri karışmayı önler. Doğrudan karışma bulgusu yok.

app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts

Eksik doğrulama — Eski hesapla önceden teslim edilen Shopify günlerinin yeniden kullanım politikası.

### 13. Hesap değişikliği sırasında devam eden refresh işlemi nasıl davranıyor?

**Kısmi** — Çalışan iş izin ve claim güncelliğini okuma ve Dataset yazımı öncesinde tekrar kontrol eder. Güncellik kaybolursa ilerleme durabilir.

app/lib/refresh/chunk-worker.server.js:67–90,126 runRefreshChunk • app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight

Eksik doğrulama — Hesap değişikliğinin her işte claim geçersizleştirmesi ve gönderilmiş çağrının sonucu.

### 14. Kullanıcı sağlayıcı tarafında erişimini kaldırırsa AdsTable bunu hangi aşamada fark ediyor?

**Tam** — Talep sırasında Google 401 yenilemeyi, Klaviyo geçersiz yenileme yeniden yetkilendirmeyi tetikleyebilir. Meta süre kontrolü de yapar. Dış iptal anında tespit garantisi yok.

app/lib/oauth/google-oauth-runtime.server.js:99–175 discoverWithCredential, 485–498 disconnect • app/lib/oauth/klaviyo-oauth-runtime.server.js:100–174 refreshBeforeProviderRequest, 177–206 prepareCredential • app/lib/oauth/meta-oauth-runtime.server.js:172–190 inspect, 231–307 callback, 314–380 seçim

### 15. Token yenileme başarısız olduğunda bağlantı durumu ve kullanıcı bilgilendirmesi doğru çalışıyor mu?

**Kısmi** — Klaviyo belirli yenileme reddinde yeniden izin durumunu işaretler. Google yenileme hatalarının tamamının aynı kullanıcı uyarısına bağlandığı kanıtlanmadı.

app/lib/oauth/klaviyo-oauth-runtime.server.js:100–174 refreshBeforeProviderRequest, 177–206 prepareCredential • app/lib/oauth/google-oauth-runtime.server.js:99–175 discoverWithCredential, 485–498 disconnect • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete

Eksik doğrulama — Hata kodu, kayıt ve Settings görünümü karşılaştırması.

### 16. Bir sağlayıcıdaki bağlantı hatası diğer sağlayıcıların çalışmasını engelleyebilir mi?

**Kısmi** — Settings sağlayıcıları paralel okur. Ortak yetki çözümlemesi başarısız olursa tüm görünüm etkilenebilir. Preflight ortak işlem olarak hata döndürebilir.

app/routes/_admin.settings.tsx:416–431 loader, 1074–1075 Connect orders • app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight

Eksik doğrulama — Tek sağlayıcı başarısızken diğerlerinin kuyruk ilerlemesi.

### 17. OAuth sırasında alınan ancak veritabanına yazılmayan gerekli bilgiler var mı?

**Kısmi** — Şifreli token, hesap, döviz, saat dilimi ve seçim kayıtları görülüyor. Kesin kayıp bir OAuth alanı saptanmadı.

app/lib/oauth/token-envelope.server.js:17 algoritma, 54 aad, 70 readProviderTokenKeyring • app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend

Eksik doğrulama — Her sağlayıcının alınan alanları ile kalıcı kayıtlarının bire bir karşılaştırması.

### 18. Veritabanına yazılan ancak hiçbir işlemde kullanılmayan bilgiler var mı?

**Kısmi** — Hesap, zaman ve durum kayıtlarının saklandığı görülüyor. Hiç tüketilmeyen bir alan kanıtlanamadı.

supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet

Eksik doğrulama — Tüm okurlar, saklama ve denetim gereksinimleri envanteri.

### 19. Aynı bağlantı bilgisi birden fazla tabloda gereksiz yere saklanıyor mu?

**Kısmi** — Bağlantı ve hesap kimliklerinin dönem satırında tekrarı raporun sahiplik filtresini destekliyor. Bu tekrar için gereksizlik kanıtı yok.

supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts

Eksik doğrulama — Diğer tabloların bağımlılık ve indeks maliyeti.

### 20. Bağlantı kaydı ile reklam hesabı kaydı birbirinden kopabilir mi?

**Kısmi** — Klaviyo tamamlama tek fonksiyonda hesap, dönem ve durumu yazar. Connected olup hesap okunamıyorsa inspect tutarsızlık hatası verir.

app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü

Eksik doğrulama — Diğer sağlayıcılarda kısmi kalıcılık ve eski kayıt kontrolleri.

### 21. Bağlantı başarılı olurken veritabanı yazımı başarısız olursa sistem nasıl toparlanıyor?

**Kısmi** — Callback hata dalları yeni credential temizliği ve işlem sonlandırma içeriyor. Veritabanı cevabı kaybolursa sonucun kesinleşmesi için yeniden okuma gerekir.

app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/oauth/meta-oauth-runtime.server.js:172–190 inspect, 231–307 callback, 314–380 seçim • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete

Eksik doğrulama — Her yazım sınırında bağlantı kopması ve telafi davranışı.

### 22. Eski bağlantıya ait kayıtlar yeni bağlantı tarafından yanlışlıkla kullanılabilir mi?

**Kısmi** — Yeni nesil ve hesap anahtarları eski maliyeti sınırlar. Uninstall çalışma alanını askıya alır, oturumları siler. Aktif yeniden kurulum için eski shop/redact olayı ayrılır.

app/lib/shopify/shopify-route-authority.server.js:14–37 resolveShopifyRouteAuthority, app/lib/shopify/installation-authority.server.js:60–73 bootstrapWorkspaceInstallation • app/routes/webhooks.shopify.tsx:13–14 claimVerifiedWebhook, supabase/migrations/20261008140818_eo02d_privacy_lifecycle.sql:306–338 uninstall/redact dalları • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts

Eksik doğrulama — Gecikmiş webhook, aynı hesapla yeniden kurulum ve eski işlerin iptali.

### 23. Veritabanı yapısı, OAuth işlemlerinin gerektirdiği bütün fonksiyonları ve yetkileri içeriyor mu?

**Kısmi** — İşlem oluşturma, claim ve Klaviyo tamamlama için tanımlar var. Tamamlama execute yetkisini açıkça düzenliyor.

supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql:34 süre kısıtı, 79–147 create_oauth_transaction, 190 claim_oauth_transaction • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • tests/eo-04d-klaviyo-spend-ledger.test.js:100–139 aynı gün kayıt testleri, tests/eo-05a-refresh-queue-cron-entry.test.js:20–29 cron yetki testleri

Eksik doğrulama — Tüm etkin rollerin fonksiyon imzaları, RLS ve sahiplik matrisi.

### 24. Yeni bir veritabanı kurulumunda OAuth süreci mevcut migration’larla eksiksiz hazırlanabiliyor mu?

**Kısmi** — Migration dosyalarının bulunması temiz kurulum garantisi vermiyor.

supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql:34 süre kısıtı, 79–147 create_oauth_transaction, 190 claim_oauth_transaction • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend

Eksik doğrulama — İzinli boş veritabanında sıralı kurulum ve runtime rolüyle işlev kanıtı.

### 25. Kullanıcının girdiği Estimated Spend hangi aşamada, hangi tabloya ve hangi hesap kimliğiyle yazılıyor?

**Tam** — Save and connect sırasında yeniden keşfedilen hesapla integrations.klaviyo_email_spend_periods tablosuna connection_id, account_id, provider_account_id, workspace_id ve install_generation ile yazılır.

app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend

### 26. Girilen tutarın yalnızca Email plan maliyeti olduğunu kullanıcıya doğru anlatıyor muyuz?

**Tam** — Etiket açıkça 30 günlük Email maliyeti diyor. Görülen ilk alanda SMS, MMS ve WhatsApp ücretlerini hariç tutma açıklaması yok. Plan toplamını girme riski kalıyor.

app/routes/_admin.settings.tsx:1315–1339 ilk maliyet modalı, 1452–1462 güncelleme

### 27. Kullanıcının girdiği maliyetin dövizi nasıl belirleniyor?

**Tam** — Döviz seçilen hesabın güncel currency alanından gelir. Form son ek olarak gösterir. Veritabanı source_currency alanına yazar.

app/routes/_admin.settings.tsx:1315–1339 ilk maliyet modalı, 1452–1462 güncelleme • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend

### 28. Estimated Spend’in Dataset’e ulaşması için arada hangi işlemler gerçekleşiyor?

**Tam** — Tahmin ayrı deftere yazılır. İncelenen Conversions yolunda kaynak Dataset satırına baştan eklenmez. Okuma işlevi geçerli dönemi bağlar, proje işlemi günlük payı hesaplar.

supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo

### 29. Veritabanına doğru yazılan bir tutar Dataset’e yanlış veya eksik ulaşabilir mi?

**Tam** — Evet. Tarih eşitliği, uyumsuz döviz veya günlük grupta tek bir geçerli tahmin bulunamaması dağıtımı etkileyebilir.

supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo

### 30. Estimated Spend aynı gün içerisinde iki kez değiştirilirse hangi tutar kullanılıyor?

**Tam** — Settings etkin tarih, oluşturulma zamanı ve kimliğe göre en son kaydı alır. Rapor yalnız etkin tarihe sıraladığı için aynı gün sonucu garanti edilmez.

supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts

### 31. Kullanıcı ay ortasında maliyetini değiştirirse önceki günler etkileniyor mu?

**Tam** — Yeni dönem hesap saat diliminde doğrulama gününden itibaren geçerlidir. Eski dönem kimliğini düzelten işlem geçmiş günlerin yeniden hesaplanmasını değiştirebilir.

supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts

### 32. Reporting Account değiştirildiğinde eski hesabın maliyeti yeni hesaba taşınabilir mi?

**Tam** — Farklı hesap için otomatik taşıma bu sorgularda engellenir. Hem seçili bağlantı hem sağlayıcı hesap kimliği eşleşmelidir.

supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts

### 33. Disconnect ve Reconnect sonrasında Estimated Spend nasıl davranıyor?

**Kısmi** — Disconnect önce uzak iptal ardından yerel geçiş ister. Yeniden tamamlama yeni dönem ekler. Aynı gün geçmişi saklanabilir.

app/lib/oauth/meta-oauth-runtime.server.js:411–423 disconnect, app/lib/oauth/klaviyo-oauth-runtime.server.js:516–527 disconnect • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration

Eksik doğrulama — İptal sonrası eski satırların tüm saklama, silme ve geri görüntüleme kuralları.

### 34. Email maliyetiyle SMS, MMS, WhatsApp ve diğer ücretli servis maliyetleri mükerrer hesaplanabilir mi?

**Kısmi** — Email tahmini ve mobil değer ayrı dallardadır. Kullanıcı mobil dahil toplamı girerse ekonomik olarak çift sayım mümkündür. Kodda aynı tutarın zorunlu iki kez eklenmesi görülmedi.

app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset • app/routes/_admin.settings.tsx:1315–1339 ilk maliyet modalı, 1452–1462 güncelleme • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo

Eksik doğrulama — SMS, MMS ve WhatsApp ücretlerinin gerçek sağlayıcı kapsamı.

### 35. Estimated Spend girilmeden Klaviyo bağlantısı tamamlanabilir mi?

**Tam** — Normal tamamlama yolunda hayır. Tutar normalleştirilir ve SQL null değerini reddeder. Açık sıfır geçerlidir. Değer 0 ile 99999999.99 arasında en çok iki ondalık basamakla kabul edilir.

app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:71–169 complete_klaviyo_setup_with_spend • app/lib/oauth/klaviyo-oauth-runtime.server.js:23–32 normalizeKlaviyoEstimatedSpend, supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql:39–41

### 36. Kullanıcının girdiği maliyeti Shopify raporunda ürünlere dağıtılmış son değerine kadar geriye doğru izleyebiliyor muyuz?

**Tam** — Tam iz yok. Günlük tahmin 30’a bölünür, tıklama ağırlıklarıyla dağıtılır. Taslak tahmin bilgisini taşır. Kaynak dönem kimliği ve sürümü taşınmıyor. 24-06.

supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow

### 37. Bağlantısı tamamlanan sağlayıcı hangi koşullarda günlük refresh’e dahil ediliyor?

**Tam** — Güncel nesil, yapılandırılmış envanter, iş planı, kapasite, geçerli yetki ve claim gerekir. Bulunan cron yalnız kontrol yapar. Envanterde eligible olan hesabın connectionOpen olması gerekir. eligibleFromMs, connectionVersion ve nesil saklanır.

app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight • app/lib/refresh/chunk-worker.server.js:67–90,126 runRefreshChunk • app/lib/refresh/queue-check.server.js:11–34 prepareRefreshInventory

### 38. Bunun için manuel işlem gerektiren bir nokta var mı?

**Kısmi** — Depo içinde otomatik sağlayıcı yürütmesini tamamlayan üretim bağı bulunamadı. Development için sınırlı giriş var. Mağaza kullanıcısı bunu Settings ile açamaz.

app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/refresh/development-conversions-start.server.js:27–46 runDevelopmentConversions

Eksik doğrulama — Haricî zamanlayıcı ve işçi envanteri.

### 39. Yeni bağlantının ilk veri çekim tarihi nasıl belirleniyor?

**Kısmi** — Başlangıç günü work planındaki from ve to ile gelir. Geçmiş okuma ayrıca tarih alabilir. İlk bağlantıya otomatik sabit tarih atanması bu girişte yok.

app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight

Eksik doğrulama — Üretim plan oluşturucusu, hesap yerel günü ve ilk kapalı gün kuralı.

### 40. Refresh çalışırken kullanıcı bağlantıyı keserse ne oluyor?

**Kısmi** — Sağlayıcı iptali yerel disconnect isteğinden önce yapılır. İş sonraki güncellik denetiminde durabilir. Önceden gönderilmiş isteğin geri alındığı varsayılamaz.

app/lib/oauth/google-oauth-runtime.server.js:99–175 discoverWithCredential, 485–498 disconnect • app/lib/oauth/meta-oauth-runtime.server.js:411–423 disconnect, app/lib/oauth/klaviyo-oauth-runtime.server.js:516–527 disconnect • app/lib/refresh/chunk-worker.server.js:67–90,126 runRefreshChunk • app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight

Eksik doğrulama — Uzak iptal sonrası yerel yazım kaybı ve teslim sırasındaki yarış.

### 41. Refresh çalışırken kullanıcı Estimated Spend değiştirirse hangi maliyet kullanılıyor?

**Tam** — Tahmin rapor sorgusunun gördüğü döneme göre seçilir. İş başlangıcındaki sürüme sabitleme bu yolda görünmüyor. Eşit tarihte 24-02 geçerlidir.

supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–22 read_conversions_facts • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo

### 42. Bağlantı sırasında belirlenen hesap dövizi ve saat dilimi bütün raporlara doğru ulaşıyor mu?

**Kısmi** — Kaynak hesap zaman dilimi ve dövizi doğrulanır. USD dışı mobil değer unknown olabilir ve Shopify taslağı USD ister.

app/lib/providers/stored-klaviyo-dataset.server.js:109–118,166–173 projectStoredKlaviyoDataset • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo

Eksik doğrulama — Her raporun kur ve gün sınırı dönüşümü.

### 43. İlk veri çekiminden Shopify gönderimine kadar bağlantı bilgilerinin doğruluğu korunuyor mu?

**Kısmi** — Claim ve kapanış makbuzu denetlenir. Teslim ayrı sonuçtur. Dataset tamamlanması Shopify kabulünü garanti etmez.

app/lib/refresh/preflight-bridge.server.js:10–104 dispatchRefreshPreflight • app/lib/refresh/daily-refresh.server.js:9–55 createDailyRefreshExecution, app/lib/refresh/closed-dataset-delivery.server.js:4–9 deliverClosedDataset • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow

Eksik doğrulama — İlk sağlayıcı verisinden Analizler satırına üretim eşleştirmesi.

### 44. OAuth sürecindeki bir eksiklik Conversion, Funnel ve Contribution raporlarını farklı şekillerde etkileyebilir mi?

**Kısmi** — Hesap erişimi kaybı ortak kaynak verisini etkiler. Kimlik eksikliği ürün eşlemesini, maliyet eksikliği harcama ve ROAS hesaplarını etkileyebilir.

app/lib/oauth/identity-permission-preflight.server.js:58–99 identityPermissionRequirements • app/lib/reporting/meta-klaviyo-conversions.server.js:163–188 allocateKlaviyoEstimates, 231–235 ve 302–325 projectKlaviyo • app/lib/reporting/shopify-conversions-draft.server.js:55–93 reportRow • app/lib/refresh/shopify-order-admin-reader.server.js:52–61 begin_shopify_order_read ve dispatch_shopify_order_read

Eksik doğrulama — Funnel ve Contribution bağımlılıkları ve yayınlanmış nihai sütunlar.

### 45. Üç sağlayıcı için gereksiz yere ayrı geliştirilmiş ortak işlemler var mı?

**Tam** — Kod değişimi sonrası saklama, keşif, geçici kayıt, sonlandırma ve hata temizliği üç runtime içinde yineleniyor. Ortak yaşam döngüsü yardımcıları düşünülebilir.

app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/oauth/meta-oauth-runtime.server.js:172–190 inspect, 231–307 callback, 314–380 seçim • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete

### 46. Sağlayıcıya özgü kalması gereken ancak ortaklaştırılmış işlemler var mı?

**Kısmi** — Ortak hesap doğrulaması hesap türlerini ayırıyor. Hatalı ortaklaştırma kanıtlanmadı. Scope doğrulaması, yenileme, MCC ve maliyet kuralları ayrı tutulmalı.

app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü • app/lib/oauth/oauth-permission-profile.server.js:1–8,70–84 oauthPermissionScopes • app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet • app/lib/providers/klaviyo-reporting-authority.server.js:59–72 connectedAccount

Eksik doğrulama — Tüm profil ve adaptör hata sözleşmeleri.

### 47. Token, hesap ve bağlantı doğrulamaları gereksiz yere tekrar ediliyor mu?

**Kısmi** — Admin ve Settings bağımsız kimlik ve kurulum kontrolü yapar. Hesap seçiminde yeniden keşif eskimeyi önler. Aynı istek içindeki salt okumalar ölçülebilir.

app/routes/_admin.tsx:17–23 loader, app/lib/shopify/entitlement-runtime.server.js:22–30 reconcile • app/lib/shopify/shopify-route-authority.server.js:14–37 resolveShopifyRouteAuthority, app/lib/shopify/installation-authority.server.js:60–73 bootstrapWorkspaceInstallation • app/routes/_admin.settings.tsx:416–431 loader, 1074–1075 Connect orders • app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim

Eksik doğrulama — Gerçek istek sayısı ve gecikme ölçümü.

### 48. OAuth sırasında hangi limit, kota ve zaman aşımı kontrolleri bulunuyor?

**Kısmi** — OAuth işlem süresi on dakika. Google keşfi 1000 hesapla sınırlı. Klaviyo token kapsam listesinde 100 girdi ve kapsam başına 200 karakter sınırı var.

supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql:34 süre kısıtı, 79–147 create_oauth_transaction, 190 claim_oauth_transaction • app/lib/providers/google-account-discovery.server.js:7–19 sorgu, 80–143 discoverGoogleAdsAccounts • app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet

Eksik doğrulama — Her uzak çağrının toplam süresi, sayfalama ve kota tepkileri.

### 49. Bu kontrollerin hangileri sağlayıcının zorunluluğu, hangileri bizim tercihimiz?

**Kısmi** — On dakika, 1000 hesap ve kapsam uzunlukları uygulama sınırlarıdır. Klaviyo PKCE ve token değişimi sağlayıcı protokolünde tanımlıdır.

supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql:34 süre kısıtı, 79–147 create_oauth_transaction, 190 claim_oauth_transaction • app/lib/providers/google-account-discovery.server.js:7–19 sorgu, 80–143 discoverGoogleAdsAccounts • app/lib/providers/klaviyo-api.server.js:8–14 KLAVIYO_OAUTH_SCOPES, 70–83 scopesOf, 156–194 normalizedTokenSet

Eksik doğrulama — Her API sürümünün kesin kota ve süre koşulları.

### 50. Eski geliştirmelerden kalmış ve artık kullanılmayan kod yolları var mı?

**Kısmi** — Birleşik seçim, temel raporlama ve Development yolları ayrı duruyor. Yalnız bu ayrım kullanılmayan kod kanıtı sağlamaz.

app/lib/oauth/combined-setup-accounts.server.js:32–65 snapshot ve project • app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/refresh/development-conversions-start.server.js:27–46 runDevelopmentConversions

Eksik doğrulama — Yayın bayrakları ile erişilebilir çağrı grafiği.

### 51. Mevcut OAuth anayasası ile gerçek kod arasında uyuşmazlık bulunuyor mu?

**Kısmi** — Ayrı hesap, maliyet ve ürün önkoşullu Orders davranışları incelenen bölümlerde uyumlu. Connected durumunun erişim güncelliği bakımından sınırı var. Kesin anayasa ihlali saptanmadı. Klaviyo Continue için afterhide dinleyicisi seçimi doğruluyor. İptalde ilerleme yok.

app/routes/_admin.settings.tsx:416–431 loader, 1074–1075 Connect orders • app/lib/oauth/klaviyo-oauth-runtime.server.js:309–340 inspect, 365–411 callback, 420–433 spend.complete • app/routes/_admin.settings.tsx:1315–1339 ilk maliyet modalı, 1452–1462 güncelleme • app/routes/_admin.settings.tsx:850–864 afterHide

Eksik doğrulama — Tüm modal afterhide, lock, unknown ve geçişlerin yürütme kanıtı.

### 52. Mevcut OAuth kuralları teknik borcun giderilmesini zorlaştırıyor mu? Hangi kurallar korunmalı, hangileri yeniden değerlendirilmeli?

**Tam** — Ön onay ve değişiklik kaydı koordinasyon gerektirir. Bunlar, tek kullanımlık işlem ve hesap bağlama korunmalı. Aynı kararın farklı belgelerde tekrarını tek kaynaktan üretme değerlendirilebilir.

supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql:34 süre kısıtı, 79–147 create_oauth_transaction, 190 claim_oauth_transaction • app/lib/oauth/oauth-permission-profile.server.js:1–8,70–84 oauthPermissionScopes • app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü

### 53. Mevcut testler gerçek kullanıcı bağlantı sürecinin hangi bölümlerini kapsamıyor?

**Kısmi** — İncelenen testler defter ve cron sınırlarını kapsıyor. Gerçek mağaza kurulumu, canlı kabul ve Analizler sonucunu tek başlarına kanıtlamıyor.

tests/eo-04d-klaviyo-spend-ledger.test.js:100–139 aynı gün kayıt testleri, tests/eo-05a-refresh-queue-cron-entry.test.js:20–29 cron yetki testleri • app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • app/lib/refresh/daily-refresh.server.js:9–55 createDailyRefreshExecution, app/lib/refresh/closed-dataset-delivery.server.js:4–9 deliverClosedDataset

Eksik doğrulama — Tüm testlerin uçtan uca çalıştırma ve gözlem kayıtları.

### 54. Bugün bu yapıyı devralsaydın hangi kodları korur, hangilerini sadeleştirir, hangilerini yeniden tasarlardın?

**Tam** — Şifreli kasa, sahiplik ve sürüm denetimini korurdum. Callback hata kapanışını sadeleştirirdim. Önce iş yürütme ve tek maliyet seçicisini, sonra erişim güncelliğini tasarlardım.

app/lib/oauth/token-envelope.server.js:17 algoritma, 54 aad, 70 readProviderTokenKeyring • app/lib/oauth/provider-account-authority.server.js:178–228 selectedAccounts, 246–284 kayıt, 316 hedef kontrolü • app/lib/oauth/google-oauth-runtime.server.js:220–251 inspect, 278–358 callback, 365–451 seçim • app/lib/refresh/queue-cron-entry.server.js:25–50 handleQueueCronRequest, app/lib/refresh/scheduled-queue-check.server.js:8–38 runScheduledRefreshCheck • supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:8–13 indeks, 108–129 append_klaviyo_spend_period, 133–199 correct_klaviyo_spend_period, 284 load_klaviyo_spend_configuration • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts
