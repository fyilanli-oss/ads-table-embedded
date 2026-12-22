# 15 • Dataset ve PostgreSQL bağımsız incelemesi

22 Aralık 2026 • Aşama 1 • Yerel eo07a-product-funnel/ads-table-embedded • HEAD 8c20cbab7b20f9c4295b2bce9202b38de6983b15 ve diskteki içerik. Statik değerlendirme. SQL, proje kodu, test, canlı erişim veya CI çalıştırılmadı. İnceleme için yeni mağaza veya sağlayıcı izni gerekmedi. Düzeltme önerileri yetki oluşturmaz.

**Öncelik** — Funnel teslimi etkinleştirilmeden önce hesap bağını ve rol yolunu birlikte kapatın. Klaviyo için maliyet sıralamasını ve kurulum sırasına bağlı geçmiş erişimini düzeltin. Sonra hacim sınırı ve sürüm davranışını doğrulayın. Hiçbir örnek gerçekleşmiş veri kaybı veya fiyat ölçümü anlamına gelmez.

[15-Dizin.md](15-Dizin.md) tüm migration adlarını, tablo oluşturma izlerini ve tipli çağrıları içerir. M numarası bu dizindeki tam dosya yoludur. Örneğin M141:47, 20261218150000_eo07a_klaviyo_conversion_attribution.sql dosyasında 47. satırdır. Her bulguda SQL ve uygulama konumu birlikte değerlendirilir.

## 1. Tablo, fonksiyon ve veri haritası

| Katman | Bağ ve görev |
|---|---|
| Sahiplik | M2:5–43 app.workspaces → shopify.installations ve nesil. M17:7–96 provider_connections → provider_accounts → reporting_account_bindings. M141:36–63 aktif kurulum, silme durumu, seçili hesap ve geçerli batch kontrolü. Aynı workspace tek başına yeterli değil. |
| İş ve sınırlar | M40–46 refresh_runs, refresh_service_order, refresh_work_bindings, duruş ve ilerleme. M47–52 kota politikası, borç ve geribildirim. M65–70 Shopify sipariş aralığı → rezervasyon → yetki ve okuma → uzlaştırma. M109:6 yeniden okuma kuyruğu. |
| Hammadde | M72:10–66 source_batches → source_pages → source_references ve çoklu source_reference_links. Benzersizlik kurulum, nesil, attempt_id ve ordinal üzerinde. commit_id ile handoff_receipt farklı aşamalar. M78:175–188 read_source_pages. Şifreli sayfa, makbuz ve sahiplik birlikte korunmalı. |
| Kimlik ve sipariş | M72:27–66 source_rule_versions → product_identity_mappings ile Shopify Product ve opsiyonel ProductVariant. Kabul batch’i, kural ve önceki revizyon FK ile bağlı. shopify_order_versions, shopify_line_versions, shopify_journey_versions ve provider_claim_versions farklı gözlemler. M73:8 commit_shopify_order_source sipariş yazımı. Bu tabloları platform satışlarının bire bir karşılığı saymayın. |
| Dataset | M91:32–144 PD varlık ve kampanya metrikleri. M91:146–242 CPD gösterim, tıklama, harcama. M91:244–348 CPD satış, satılan ve reklamı yapılan ürün. fx_rates M91:8–19, workspace_settings M94:8. M140:52–497 validate_dataset_fact ve sonraki yamalar. |
| Teslim | M146:7–82 read_shopify_report_dataset makbuz, kapsam ve gün toplamını karşılaştırır. M114:6–28 snapshot, M113:6–35 teslim defteri. claim ve record M113:49–113. received, refused, unconfirmed ve visible_at ayrı kanıtlardır. Gerçek Shopify Analizler görünümü incelenmedi. |

**Google Ads.** M104:8–43 Merchant ve nativeId bağını doğrulanmış ürünle çözer. M141:109–122 PMax harcama, satın alma, tıklama kanıtlarını ayrı okur. app/lib/reporting/google-product-conversions.server.js:6,75,137,196–225 PMax Asset Group ve Shopping Ad Group ayrımını, satılan ürün ile ilan edilen ürünün farklı olmasını işler. M155:15–18 advertised kimliğini Conversions satış okumasına ekler. M147:14–19 Search satırlarını ilgili Conversions sınırından önce eler. M146:84–99,190–200 ve M151:29–48 ayrı Shopify Contribution kapsamıdır. Search kaynakta olabilir, bu raporların aynı satırları vermesi beklenmemeli. Merchant eşleşmesi yoksa SKU tahmini veya ürün sıfırı üretilmemeli.

**Klaviyo.** M138:49–55,481–483 medium işaretlerinden Email, SMS ve WhatsApp ayrılır. M141:135–155,192–235 Ordered Product satışı, açılış kanıtı, send_day ve etkinlik tarihi ayrı işlenir. M154:15–41 Email için tıklama gününü ve önceki Campaign/Flow mesajını bağlar. app/lib/reporting/meta-klaviyo-conversions.server.js:125–188,219–241,289–349 tahmini e-posta harcamasını, mobil harcamayı ve bilinmeyen ürün payını ayırır. Bu kaynaklarda bağımsız MMS değeri yok. MMS’in SMS içine doğru katıldığı veya veri kaybettiği sağlayıcı örneği olmadan söylenemez. M33:16–24 tahmin numeric(10,2), effective_from date ve düzeltme sayacı. M34:186–199 aynı dönem düzeltmesinde eski tutar üzerine yazar. Denetim için eski tutarı ayrı sürümde tutmak gerekirse önce saklama ve silme kapsamı belirlenmeli.

**Meta.** M141:135 ve M146:84–99 reklamın satın alma sayısı ve katalog kanıtını ayırır. app/lib/reporting/meta-klaviyo-conversions.server.js:22–75 kataloglu ürün, katalog dışı Channel ve kanıtı çözülemeyen satış için Unknown ayrımı yapar. Ürün görünmemesi katalog yokluğuna kanıt değildir. PD ve CPD toplamları toplanırsa aynı satış iki kez sayılabilir. M150:16 Funnel kapsamı Google ve Klaviyo ile sınırlı.

**Tekillik ve iz sürme.** Fact PK bigint. M91:86–89,197–200,228,301–304,329–330 bileşik kaynak ve eşleme FK’lerini, FX bağlantısını ve owner, platform, hesap, grain_version, native_key_hash tekilliğini kurar. M140:451–473 günlük hash içine native kimlik, tarih, saat dilimi, reporting_scope ve para girer. Klaviyo event kimliği günlük tarihten bağımsızdır. Aynı gün kampanya ve ürün bazında tek satır garantisi yoktur. Farklı Merchant, Asset Group, teklif ve rapor kapsamı bunu gerektirebilir. Yalnız rapor seviyesinde eşdeğer anahtarları birleştirin. Bağlantı değişiminde aynı doğal hash çakışmasını ayrıca kontrol edin. Veri türleri numeric, iş günü date, zaman sınırları timestamptz. M91:108–114 NULL, sıfır, sonluluk ve uzunluk ayrımı yapar.

Hatalı tutarı geriye izlemek için snapshot publication_key ve source_batch_id → manifest makbuzu ve batchIds → üç fact tablosunda kaynak, gün, hesap, native_key_hash, payload_digest → provenance.sources, mapping ve FX sürümü → source_references ve owner bağlı şifreli sayfa izlenir. Her adımda generation ve silme durumunu kontrol edin. Günlük toplamdan tek siparişe bire bir bağ garanti edilmez. Üzerine yazılan fact için önceki tam satır, kaynak ve projeksiyon sürümü olmadan geri üretilemeyebilir.

## 2. Migration ve uygulama tutarlılığı

Dizinde 156 dosya sıralı tarandı. 64 şema nitelikli CREATE TABLE izi, güncel katalog sayımı değildir. app/lib altındaki JS/TS metninden açık şema, parametre ve cast içeren ifadeler çıkarıldı. Sabit sağlayıcılar text, 0 ve 1 integer olarak yorumlandı. Aynı imzalar birleştirildi. **155 imza için 155 tanım adayı** var. Bu sınıfta kayıp fonksiyon veya açık tip farkı doğrulanmadı. 41 imza için migration içinde düz GRANT EXECUTE eşleşmedi. Ayrı tools/sql betikleri eklendiğinde 19 tanesinde yine düz eşleşme yok. Bunlar otomatik hata sayısı değildir. Bakım fonksiyonları, hazırlık kapıları ve owner iç çağrıları da kapsanır. Dizin, EXECUTE yanında schema USAGE, RLS, SECURITY INVOKER, varsayılan ACL ve son REVOKE etkisini hesaplamaz.

- M0:77–103 postgres üyeliği ve anon, authenticated, service_role rollerine atıf yapıyor. Bu rollerin bulunmadığı yalın cluster için bağımsız kurulum beklenmez. M99:86–98, M135 ve M136 NOLOGIN rol ile izin kurulumu yapar. Oturum aktivasyonu ve dış provisioning ayrı. tools/sql altında sekiz betik migration klasöründe değil. Özellikle eo05b-dataset-role-extension.sql ve eo05d-reconciliation-role-extension.sql ayrı ele alınmalı.
- M10 eski billing imzalarını değiştiriyor. M38:144–161 altı handoff fonksiyonunu kaldırıyor, tarihsel tablo ve owner okuması korunuyor. Dizindeki tipli çağrılarda bu altı eski ad görülmedi. M41–67 RENAME zincirinde önceki fonksiyonlar wrapper yardımcısı olabilir. Yalnız doğrudan uygulama referansı bulunmaması silme nedeni değildir.
- M140:52 validator son tam tanımı. M143–145 ve M151 yamalarını da hesaba katın. M141:16 Conversions için son tam tanım, M142–144, M147, M154–155 gövde yamaları var. M150 kopya alır. M146:7 Shopify raporunun son tam tanımı, M151–153 değiştirir. M148–149 kota, claim ve writer gövdelerini de değiştirir. Dizin son açık DDL konumunu verir, sunucuda oluşmuş metni vermez.
- M99:91, M101:807, M102:741, M104:83, M108:427, M110:473 scheduled runner çağrıları app/lib/database/dataset-rpc.server.js:23–63 ve dataset-postgres.server.js:33–72 ile karşılaştırıldı. Google düzeltme, eşleme, Meta paket ve Klaviyo aşama çağrıları için grant izleri var. Google historyMode app/lib/database/google-source-postgres.server.js:39–40,79–85 M90:13–31 özel iznini gerektirir. Migration grant vermediğini açıkça söyler. Bilinçli kapıyı otomatik açmayın.
- Kısmi dinamik inceleme kapsamında app/lib/refresh/shopify-order-admin-reader.server.js:40–74 ve shopify-order-entitlement.server.js:22–69 sabit adları M67–70 ile uyumlu görünüyor. app/lib/database/privacy-lifecycle-repository.server.js:24–26 webhook için M9 ve M77 imzalarına ayrılıyor. app/lib/reporting/shopify-initial-report-dispatch.server.js:22–43 ile shopify-report-snapshot-repository.server.js:17–25 son eki M113–114 ve M136 yollarını ayırıyor. Sıfır argümanlı, dolaylı, araç içi SQL ve birleşik şablonlar 155 sayısına dahil edilmedi. app içinde createProductFunnelPublication tam adı yalnız tanımda bulundu. Harici tüketici, alias veya dinamik bağlantı dışlanmadı.

**Atomiklik.** app/lib/database/dataset-postgres.server.js:115–158 BEGIN, işlem içi timeouts, rol kontrolü, COMMIT ve hata yolunda rollback uygular. M101:64–70 ve M102:183–189 staging geçicidir. Aynı transaction gerekir. M108:175,255,319,405–419 beklenen revizyon, eski satır silme, güncelleme ve yeni makbuzu bağlar. M110:300,375,401 Meta tarafında benzer işlemler yapar. M101:645–653 önceki partileri superseded yapar. Başarılı commit sonrasında yanıt kaybı rollback ile geri alınamaz. Yeni yazma denemeden aynı operation için açık yetkili salt okunur inspect gerekir. Kaynak makbuzu, Dataset doğrulaması, iş bitişi ve Shopify teslimi ayrı sonuçlardır.

## 3. Performans ve maliyet

M91:141–144,238–242,343–348 gün, kaynak, expiry, FX ve mapping indekslerini içeriyor. Önce M141:56–74 available ve scoped_performance, M154 mesaj alt sorgusu, M137 geçmiş sayfa okuması, M102:419–421 sıralı fingerprint ve M93:303 temizlik planlarını ölçün. M141:201 tıklamaları başlangıçtan itibaren alıyor. Gönderim gününe sonradan bağlanan hareketler nedeniyle kör bir bitiş filtresi eklenmemeli. Email M154:41 daha dar. M102:168–175 staging sınırı 20 paket ve paket başına 200 satır. Bu sınırın dışında kalınca kısmi veriyi tam kabul etmeyin. Paketler belleği, doğrulamayı ve işlem boyutunu sınırlar. Paket sayısını azaltmadan önce tek işlem gereğini koruyun.

app/lib/database/dataset-postgres.server.js:54–60,103–124 tek istemci havuzunda max 1 kullanır. Bu sistem geneli bağlantı tavanı değildir. Her işlemde profil ve katalog kontrolü var. Bağlantı ve statement zaman aşımı, kalan deadline, eşzamanlı istemci ve pool bekleme süresini birlikte kaydedin. Güvenlik kontrolünü kaldırmayın. Çoklu bağımsız RPC'yi tek yetkili transaction içinde toplamanın yararını ölçün.

| Ölçek senaryosu | Önce incelenecek sınır |
|---|---|
| 10 mağaza | Tek iş süresi, başlangıç ve profil sorgusu payı |
| 100 mağaza | Aynı dakikada tetiklenen işlerde singleton bekleme ve kuyruk yaşı |
| 1.000 mağaza | Eşzamanlı pool ve kota kapasitesi, geride kalan işlerin adil dağıtımı |
| 10.000 mağaza | Bölümlü dispatch, aktivasyon dalgaları, saklama temizliği ve birikmiş işin erime süresi |
| Tek büyük mağaza | Günlük paket ve dönem limitleri, çoklu JSON açılımı, geçici disk, kilit elde tutma süresi |

Bunlar tahmin veya kapasite garantisi değildir. Günlük iş sayısını aktif hesap × yayın günü × gerekli parçalar üzerinden hesaplayın. Her saatte aynı tam pencere yeniden okunursa günde 24 zaman dilimi oluşur. Değişen veri miktarını ve gerçekten tekrar okunan byte değerini ölçmeden maliyeti 24 ile çarpmayın. Saatlik yenilemede günlük doğal anahtarı koruyup pencere ve revizyonu iş metaverisinde tutun. Saatlik ayrı rapor gerekirse yeni grain sürümü ve saat dilimi geçişleri gerekir.

Supabase için compute, disk, şifreli sayfa ve indeks hacmi, ağ çıkışı ve yedekleme planını ayrı değerlendirin. WAL, vacuum, TOAST, geçici dosya ve bağlantı bekleme teknik maliyet sürücüleridir. Ayrı fatura kalemi oldukları varsayılmadı. [Supabase kullanım rehberi](https://supabase.com/docs/guides/platform/manage-your-usage) 22 Aralık 2026 tarihinde kontrol edildi.

## 4. Teknik borç ve kayıpsız geçiş

PD ve iki CPD tablosunu koruyun. Satış ile reklam gösterimi farklı ürün ve kapsam taşıyabilir. Kaynak, kimlik, snapshot ve teslim defteri de farklı yaşam döngülerine sahip. M38 tarihsel tabloyu silmeyin. Ayrı provider başına yeni fact tabloları için gerekçe bulunmadı. Tekrarlanan manifest makbuzu ve provenance için önce byte ve güncelleme büyümesini ölçün. Gerekirse receipt başlığı ile batch üyeliğini owner bileşik FK üzerinden ayırın. Karar öncesinde aynı gün tekrarlı native anahtar, NULL durumu, FX, kaynak digest, tutar ve alt toplam eşitliğini karşılaştırın.

M93:6–12 rapor saat diliminde üç takvim yılı sonrasındaki gün sınırını hesaplar. Bağlı kaynak ve mapping tutulması M93:17–63 ile birlikte ele alınır. Bağlantısız kayıtların 90/365 günlük politika ayrımı ve zorunlu silme önceliği korunmalı. Yedekten dönüşte silme kayıtlarının uygulanması, canlı bakım sıklığı ve eski snapshot’ların gerçekten temizlenmesi doğrulanmadı.

Kayıpsız geçiş için ileri migration ile yeni sürümü ekleyin. Eski veriyi değiştirmeden sayfalı geri doldurma, çift okuma ve owner bazında digest, adet, değer, NULL ve durum karşılaştırması yapın. Aktif sürüm işaretini yalnız eşleşme sonrası değiştirin. Uyuşmazlıkta eski okuyucuya dönün. Commit edilmiş dış gönderiyi tekrar oynatmayın. Her iki sürüm zorunlu silme kapsamına girmeli. Anayasa değişiklikleri, korunan yollar, yetki ve canlı işlemler ayrı onay gerektirir.

## Bulgular ve kabul tasarımları

### 15-01 · Funnel makbuzu ile satırların hesabı ayrı çözülüyor

**Yüksek risk · DB ve uygulamayı yeniden tasarla** · Google Ads, Klaviyo

app/lib/reporting/shopify-product-funnel-delivery.server.js:12–20,64–79 readFunnel ve loadReport • supabase/migrations/20261220140000_eo07a_product_funnel.sql:10–16 read_product_funnel_facts • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:47–69 • supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql:40–50

`analytics.read_product_funnel_facts($1,$2,$3,$8,$8,$5)`

Makbuzdaki accountId yalnız M146:203–204 çıktısıyla karşılaştırılıyor. Kopya okuyucu güncel Reporting Account ve connection seçiyor. Arada seçim değişirse aynı mağazadaki A makbuzuyla B’nin Product ve Channel olayları hazırlanabilir. Bağlantı ve hesap beklenen değerleri ikinci çağrıya geçmiyor. Canlı olay kanıtı yok.

**Öneri** — M136 örneğindeki gibi tek statement içinde aktif yetkiyi p_connection ve p_account ile bağla. Okuyucuda beklenen hesap, gün ve geçerli kaynak üyeliğini doğrula. Uyumsuzluğu kapalı sonuç olarak döndür.

**Yan etki** — Seçim sonrası eski yayın bekler. Önceki makbuzları dönüştürme.

**Kabul tasarımı** — A ve B aynı tarihte farklı ürünlere sahipken seçim değişikliğinden sonra A ile hiçbir snapshot üretilmemeli. Güncel B yalnız B’yi okumalı.

### 15-02 · Funnel yayın sorgusuna hazır dar rol yok

**Doğrulanan kurulum farkı · DB erişimini yeniden tasarla** · Google Ads, Klaviyo, Shopify

app/lib/reporting/shopify-product-funnel-delivery.server.js:12–20,57–70 createProductFunnelPublication • supabase/migrations/20261220090000_eo07a_google_search_report_scope.sql:7–11,208–209 read_shopify_report_dataset • supabase/migrations/20261220140000_eo07a_product_funnel.sql:54–55 • supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql:55–57,113–119

`security invoker set search_path = ''`

Runtime Funnel okuyucusunu çalıştırabilir. Aynı sorgunun ilk fonksiyonuna EXECUTE yetkisi kaldırılmıştır. Conversions rolü yalnız kendi kapalı fonksiyonlarına erişir. Enjekte edilen özel bağlantının yetkisi bilinmiyor. Normal dar rollerle hazırlık tamamlanamaz.

**Öneri** — Önce 15-01 kapsamını bağla. Ayrı kapalı okuma ve yalnız Funnel handle kabul eden snapshot, claim, record fonksiyonları sun. Tablo SELECT açma.

**Yan etki** — Yeni rol yaşam döngüsü ve ayrı aktivasyon gerekir. Eski Conversions yetkileri korunur.

**Kabul tasarımı** — Rol başına USAGE ve EXECUTE matrisi ile hem okuma hem snapshot çağrılarını kontrol et. İzin dışı handle reddedilmeli.

### 15-03 · Aynı gün Klaviyo e-posta maliyeti tekil sıralanmıyor

**Doğrulanan SQL belirsizliği · DB düzelt** · Klaviyo

supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql:7–14,229,284 klaviyo_email_spend_periods • supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:91–100 read_conversions_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:15–22 • supabase/migrations/20261220140000_eo07a_product_funnel.sql:10–16

`order by period.effective_from desc limit 1`

Günlük unique kaldırılmış. Campaign veya Flow için sabah tahmini akşam güncellendiğinde eski ve yeni kayıt eşit sırada. Teslimli ve yalnız tıklamalı Email için farklı maliyet seçilebilir. Product dağılımı, Channel CPC ve ROAS etkilenebilir.

**Öneri** — Tek bir dönem seçici kullan. Mevcut geçmiş sırasını doğrulayıp ORDER BY effective_from DESC, created_at DESC, id DESC uygula. Tahminin dönem kimliği ve correction_version değerini çıktı kanıtına bağla.

**Yan etki** — Yeniden okumada geçmiş değer değişebilir. Önce mevcut yayınların fark dökümünü çıkar, otomatik gönderme.

**Kabul tasarımı** — Aynı gün farklı tahminlerde hem PD hem click-only sorgusu aynı son dönemi döndürmeli. Önceki gün ve gerçek sıfır korunmalı.

### 15-04 · Klaviyo geçmiş erişimi kurulum sırasına bağlı

**Doğrulanan kurulum farkı · DB düzelt** · Klaviyo

supabase/migrations/20261216230000_eo07a_klaviyo_product_intent.sql:139–169 evidence.read_klaviyo_click_history • tools/sql/eo05-klaviyo-source-role-install.sql:6 • app/lib/database/klaviyo-source-postgres.server.js:55–57 • app/lib/refresh/klaviyo-raw-datasets.server.js:105–107

`if exists(select 1 from pg_catalog.pg_roles where rolname='adstable_klaviyo_source_runner')`

Tüm migration’lar bittikten sonra rol oluşturulursa koşullu grant atlanmış olur. tools/sql kurulumlarında tekrar bulunmuyor. Önceki gün gönderilen Campaign veya Flow tıklamasında geçmiş yükleyici kurulmaz. Gerçek kapsam kaybı doğrulanmadı.

**Öneri** — Onaylı rol kurulumuna özellik açıkken yalnız bu imza için idempotent grant ve beklenen ACL doğrulaması ekle. Özellik kapalıysa açık durum kodu üret.

**Yan etki** — Geçmiş okuma maliyeti artar. Yetki değişimi ayrı onay ister.

**Kabul tasarımı** — Önce rol ve önce migration kurulumlarını karşılaştır. Aynı özellik kümesinde click_history_enabled eşit olmalı.

### 15-05 · Geçmiş gönderi araması düzeltilmiş eski partiyi dışlamıyor

**Yüksek risk · DB ve uygulamayı düzelt** · Klaviyo

supabase/migrations/20261216230000_eo07a_klaviyo_product_intent.sql:144–160 read_klaviyo_click_history • supabase/migrations/20261117183725_eo05_klaviyo_report_package_staging.sql:645–653 publish_klaviyo_staged_report_day • app/lib/refresh/klaviyo-raw-datasets.server.js:20–51 createKlaviyoClickHistory

`order by p.id desc limit 1`

Yeni sürümde bir etkileşim kaldırılmışsa arama eski tam pakete kadar ilerleyebilir. datasetSupersededBy ve datasetReconciliationMismatch süzgeçleri M141:61–63 raporunda var, geçmiş sorgusunda yok. Eski mesaj atfı geri gelebilir. Ham pending girdinin meşru kullanımını ayrıca belirlemek gerekir.

**Öneri** — Yürürlükten kalkmış ve uyumsuz batch’leri ele. Güncel ham kanıt ile tüketilmiş rapor kanıtını ayrı kurallarla seç. Yalnız id sırasını sürüm sayma.

**Yan etki** — Eski kayıt eksik kalabilir. Açık neden ile unknown üret, sıfır üretme.

**Kabul tasarımı** — İlk gönderim ve doğrulanmış yeniden okumada son sürümü izle. Önceki sürümden kaldırılmış kimlik yeniden eşleşmemeli.

### 15-06 · Tek kontrol satırı mağazaları sıraya sokuyor

**Ölçülecek darboğaz · DB yeniden tasarla** · Ortak

supabase/migrations/20261020092429_eo05a_refresh_work_tracking.sql:20–21,63 refresh_control • supabase/migrations/20261119112554_eo05_google_daily_packages.sql:674 publish_google_staged_report_day • supabase/migrations/20261125153035_eo06d_google_daily_report_replacement.sql:351 correct_google_staged_report_day • supabase/migrations/20261117183725_eo05_klaviyo_report_package_staging.sql:562 publish_klaviyo_staged_report_day • supabase/migrations/20261125180106_eo06d_meta_packaged_report_reconciliation.sql:430 commit_scheduled_meta_packaged_report

`perform 1 from operations.refresh_control where singleton for update`

Büyük bir mağaza yayın doğrulaması sürerken başka mağaza da aynı satırı bekler. Aynı gün yarışını daraltır fakat ilgisiz hesapları da etkiler. Kilit bekleme ve deadline riski var. Deadlock görülmüş sayılmaz.

**Öneri** — Küresel kabul ve sıra tahsisini kısa işlemde tut. Yayında workspace, installation, nesil, provider, hesap, gün için kilit satırı ve fence karşılaştırması tasarla. Birden fazla gün ve batch için sabit sıralama uygula.

**Yan etki** — Gizlilik silme, iptal ve quota sıralaması yeniden ispatlanmalı. Eski kilidi kanıt olmadan kaldırma.

**Kabul tasarımı** — Aynı gün iki işten yalnız doğru fence ilerlemeli. Farklı mağaza kilit beklemesi, p95, timeouts ve deadlock kaydı karşılaştırılmalı.

### 15-07 · Geçmiş araması her sayfada ayrı RPC yapıyor

**Doğrulanmış sorgu örüntüsü · uygulama ve DB sadeleştir** · Klaviyo

app/lib/refresh/klaviyo-raw-datasets.server.js:20–51 findSends • supabase/migrations/20261216230000_eo07a_klaviyo_product_intent.sql:145–160 read_klaviyo_click_history • supabase/migrations/20261102083049_eo05b_source_evidence_foundation.sql:20–21

`while(!exhausted&&ids.some(id=>!sends.has(id)))`

Bellekteki Map yeniden kullanılıyor. Yine de eski mesajı bulana kadar sayfa başına sorgu, guard ve şifre çözme var. Yeni Flow tıklamasında yakın sayfalar yeterli, seyrek eski gönderide ağ ve egress artar.

**Öneri** — Aynı owner ve cursor üzerinden sınırlı sayfa ve bayt bütçeli dönen yeni sürüm geliştir. Geçerli sayfaları topluca al, kimlik ve sıra doğrulamasını koru. family ve id içeren kısmi indeksi planla karşılaştır.

**Yan etki** — İlk sayfada eşleşmede fazla okuma olabilir. Küçük adaptif pencere seç.

**Kabul tasarımı** — İlk, son ve bulunmayan mesajlarda çağrı adedi, byte, zaman, aynı atıf ve limitte kısmi duruşu karşılaştır.

### 15-08 · Tıklama başına mesaj araması ve satır başına kanıt sorguları

**Ölçülecek darboğaz · DB sadeleştir** · Klaviyo, ortak

supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:24–35 read_conversions_facts • supabase/migrations/20261218130000_eo07a_klaviyo_sale_product_proof.sql:272–286 validate_dataset_fact • supabase/migrations/20261108085004_eo05b_dataset_storage.sql:141–144

`where p.business_date = (click.value->>'sendDate')::date and p.entity_id = click.value->>'messageId'`

Bir mesajın çok sayıda tıklaması aynı PD kümesinde alt sorgu çalıştırabilir. Yazma tarafında her kaynak için assert ve durum, saklama okumaları tekrarlanıyor. Fiziksel tarama sayısı plandan çıkarılmalı.

**Öneri** — Farklı gönderim günü, mesaj, medium, para ve saat dilimi anahtarlarını önce topla. Tekil isim ve kök doğrulamasından sonra geri bağla. Yazmada tek kilitli okumayla durum ve son tarihi döndür.

**Yan etki** — Yanlış gruplanırsa Campaign ve Flow karışır. Kaynak yetki kontrollerini atlama.

**Kabul tasarımı** — Aynı mesajın çok tıklaması ve farklı mesaj dağılımında satır, toplam, buffers, loops ve geçici disk karşılaştır.

### 15-09 · Temizlik imleci kilitli veya bekletilen kayıtları geçebilir

**İşletim riski · uygulama ve DB iyileştir** · Ortak

supabase/migrations/20261108133633_eo05b_synchronized_report_retention.sql:278–324 cleanup_dataset_retention • supabase/migrations/20261108085004_eo05b_dataset_storage.sql:143,240,345

`order by id limit $5 for update skip locked`

Düşük id kilitliyken daha yüksek id son taranan olur. Bağımlılığı olan kayıt da held olarak geçilir. Sürekli son imleçten devam eden bakım aynı kayıtları görmeyebilir. bounded_scan_only makbuzu tam silme kanıtı değildir.

**Öneri** — Tur sonunda imleci sıfırla ve kalan uygun satır sayısını ayrıca ölç. Sabit kesim zamanıyla retain_until,id sıralamasını mevcut indeksle karşılaştır. Gizlilik silmesini ayrı tut.

**Yan etki** — Tekrar tarama ve makbuz hacmi artar. Kurulumdaki JSON toplam sınırını izle.

**Kabul tasarımı** — Kilit bırakıldıktan ve bağımlılık sona erdikten sonraki turda eski kayıt bulunmalı. Önceki makbuz aynı işlemde değişmemeli.

### 15-10 · Sürüm kapsamları eşit değil

**Doğrulanan kapsam farkı · uygulama ve DB sözleşmesini ayır** · Google Ads, Klaviyo, Meta, Shopify

supabase/migrations/20261125153035_eo06d_google_daily_report_replacement.sql:354–355,405–419 correct_google_staged_report_day • supabase/migrations/20261220090000_eo07a_google_search_report_scope.sql:25–28,48 read_shopify_report_dataset • app/lib/reporting/shopify-initial-report-snapshot-writer.server.js:22–26 saveInitialShopifyReport

`p_revision not in (1, 2)`

Google writer daha yüksek revision üretebilir. Genel Shopify okuyucusu 1 ve 2 ile sınırlı. İlk yayın yazıcısı yalnız 1 kabul eder. İkinci düzeltmede Dataset güncel olsa bile aynı yol kullanılamaz. İlk yayın için bu bilinçli sınır olabilir.

**Öneri** — İlk yayın sınırını koru. Düzeltme yetkisi varsa ayrı okuma ve önceki snapshot’a bağlı fark makbuzu tasarla. Desteklenmeyen revision için açık durum ver.

**Yan etki** — Eski olayları yeniden göndermek mükerrerlik yaratabilir. Mevcut anahtarları koru.

**Kabul tasarımı** — İlk sürüm ve ardışık düzeltmelerde snapshot geçmişini, son Dataset toplamını ve beklenen yayın yokluğunu ayrı karşılaştır.

### 15-11 · Destek ve gözlem durumlarının bazı birleşimleri açık

**Doğrulanan DB kısıt boşluğu · DB ve uygulamayı güçlendir** · Ortak

supabase/migrations/20261108085004_eo05b_dataset_storage.sql:108–113,219–224,323–325 • supabase/migrations/20261218130000_eo07a_klaviyo_sale_product_proof.sql:444–473 validate_dataset_fact

`if new.metric_support->>k='unsupported' and new.observation_state->>k<>'unsupported'`

Örneğin destek unknown, gözlem present ve değer NULL birleşimi bu kontrollerden geçer. numeric sonlu ve negatif olmayan kesirli impression kabul eder. Tüm yazma yollarının bu girdileri ürettiği gösterilmedi.

**Öneri** — Sağlayıcı ve metrik için izinli durum çiftlerini tek kayıtlı kurala bağla. Yalnız kesin tam sayı sayımlarda trunc(x)=x kullan. Kesirli atıf ve parasal tutarı koru. Eski uyumsuz satırları raporla.

**Yan etki** — Genel integer dönüşümü geçerli dönüşümleri kaybettirir. Yeni CHECK’i önce NOT VALID ekleyip tarihçeyi doğrula.

**Kabul tasarımı** — Desteklenen mevcut gözlemde gerçek sıfır ve null ayrılmalı. Onaylı kesirli satış aynı kalmalı. Tanımsız durum çifti reddedilmeli.

### 15-12 · Okuyucu kopyası ve metin yamaları zamanla ayrışıyor

**Teknik borç · DB sadeleştir** · Ortak

supabase/migrations/20261220140000_eo07a_product_funnel.sql:6–16,44–55 read_product_funnel_facts • supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql:8–50 ve supabase/migrations/20261222200000_eo07a_google_conversion_advertised_id.sql:10–26 read_conversions_facts • supabase/migrations/20261220130000_eo07a_klaviyo_bound_refresh_checks.sql:38–74

`if cardinality(string_to_array(ddl, original)) <> 2 then`

Funnel M150 sürümünde dondurulmuştur. Sonraki Email günü ve reklamı yapılan teklif değişiklikleri otomatik taşınmaz. Bu kasıtlı ayrımın dışında ortak güvenlik düzeltmesi de unutulabilir. Şablon değişirse migration durabilir.

**Öneri** — Ortak yetki ve kaynak görünürlüğünü sürümlü dar fonksiyona ayır. Her rapor için ayrı projeksiyon ve açık DDL kullan. Eski migration’ları değiştirme.

**Yan etki** — Plan ve sonuç boyutu değişebilir. Yeni ve eski satırları yan yana karşılaştır.

**Kabul tasarımı** — Boş ve yükseltilen kurulumda iki okuyucunun son tanımı, ACL ve ortak silme filtreleri karşılaştırılmalı. Raporlara özgü tarih kuralları ayrı korunmalı.

### 15-13 · Klaviyo sınır aşımı boş kümeyle aynı gösteriliyor

**Doğrulanan durum kaybı · DB ve uygulamayı düzelt** · Klaviyo

supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:262–293 read_conversions_facts • supabase/migrations/20261220140000_eo07a_product_funnel.sql:10–16 read_product_funnel_facts • app/lib/reporting/klaviyo-conversion-clicks.server.js:60–66

`klaviyo_clicks := '[]'::jsonb`

20.000 üstü tıklamalar, ürün intent, intent tıklamaları ve açılış satın almaları boş kümeye dönüşür. Ana veri hata, Channel intent ise özel işaret verir. Yoğun kampanyada eksik kapsamın nedeni kaybolur. Gerçek sıfır raporlandığı kanıtlanmadı.

**Öneri** — Her kümede bounded_count, coverage ve range_too_wide döndür. Boyut kontrolünü büyük JSON oluşturmadan önce yap. Kısmi veriyi complete olarak yayınlama.

**Yan etki** — Yeni okuyucu sürümü ve istemci uyumu gerekir. Eski istemciye sessiz boş küme verme.

**Kabul tasarımı** — 20.000 ve 20.001 satır ile gerçekten boş sonuçları ayrı karşılaştır. Büyük sonuçta kapsam işareti korunmalı ve tam yayın yapılmamalı.


## İzole PostgreSQL için açık doğrulamalar

1. Hedef sürüm ve platform rol önkoşullarını sabitleyin. Sıfırdan ve önceki şemadan 156 adımı sırayla uygulayıp ilk hatayı kaydedin. tools/sql rol paketleri için iki kurulum sırasını ayrı değerlendirin.
2. Her imza için to_regprocedure, pg_get_function_identity_arguments, pg_get_functiondef, proowner, prosecdef, proacl, search_path, has_schema_privilege ve has_function_privilege sonuçlarını beklenen profille karşılaştırın. Gövde içi çağrılar ve rol bazlı gerçek yürütme ayrıca gereklidir.
3. Ayrı bağlantılarda aynı gün, farklı mağaza, silme ve düzeltme işlerinin kilit sırasını inceleyin. COMMIT öncesi kopma, COMMIT sonrası cevap kaybı ve bitiş makbuzunu ayırın. Otomatik tekrar yapmayın.
4. Yetkili izole örneklerde EXPLAIN (ANALYZE, BUFFERS, WAL) ve kilit, çağrı, byte, p95 ve kuyruk ölçümlerini toplayın. Bu raporda hiçbir plan veya süre ölçülmedi.
5. Her kabul tasarımı gelecekteki tam kapsam matrisine bağlanmalı. Google türleri, Meta katalog durumları, Klaviyo Campaign ve Flow kanalları, Product ve Channel tüm hücreleri, ara ve dip toplamları, ham kaynak, Dataset readback, Shopify yükü, sonuç ve Analizler görünümü ayrı değerlendirilmeli. Uygulanmayan kombinasyonları gerekçelendirin. Çelişkili örnekler yalnız ayrı açık talepte denenebilir. Burada hiçbir prova yapılmadı.

PostgreSQL resmî başvuruları 22 Aralık 2026 tarihinde kontrol edildi. [LIMIT ve sıralama](https://www.postgresql.org/docs/current/queries-limit.html), [kilitler](https://www.postgresql.org/docs/current/explicit-locking.html), [fonksiyon güvenliği](https://www.postgresql.org/docs/current/sql-createfunction.html), [katalog ve yetki inceleme](https://www.postgresql.org/docs/current/functions-info.html). Hedef sunucu sürümü ve kurulu yetkiler statik kaynaklardan doğrulanamaz.
