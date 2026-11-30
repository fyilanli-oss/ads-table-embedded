# EO-06-B/C · V1 rapor okuma sözleşmesi

26 Kasım 2026. Bu sözleşme Dashboard ve EcoSystem'ın yayımlanmış Dataset'i nasıl okuyacağını tanımlar. Dashboard trend, pay ve dağılımı kullanır. EcoSystem aynı değerlerin tablosunu, ürün ilişkilerini ve dönem karşılaştırmasını kullanır. `AdsTable_Campaign_V37.html` veri ihtiyacı için referanstır. Bu teslim sözleşme kapsamındadır. API uygulaması ve EO-07 görsel kabulü açık kalır.

## Alanların kaynağı

| Okuma alanı | Mevcut kaynak | Kural |
|---|---|---|
| Sales ve Purchase | `analytics.cpd_product_sales_facts.sales_value`, `sales_quantity` | Sales sağlayıcının atfettiği ürün satış tutarıdır. Purchase satılan ürün adedidir. Her iki değer de kayıpsız ondalık metin olarak döner. `pd_facts.purchase/purchase_value` ve performans değerleri bu toplama girmez. |
| İş günü ve kaynak durumu | Satış fact'inde `business_date`, `source_timezone`, `reporting_scope`, `source_completeness`, `metric_support`, `observation_state` | Tarih aralığı ve gruplar mevcut `business_date` üzerinden okunur. Kaynak saat dilimi ve raporlama kapsamı korunur. Tarih temeli, satış kapsamı veya ölçü birimi uyuşmayan seriler tek kıyas değeri olarak birleştirilmez. |
| Platform, hesap, kampanya ve kanal | Satış fact'inde `platform`, `platform_account_id`, `root_entity_type/id/name`, `channel_type/id/resolution`, `campaign_type` | Hiyerarşi kimliklerle kurulur. Google'da Campaign türü ve örneğin Search/PMax formatı ayrı alanlardır, Klaviyo'da Campaign ve Flow kökleri ayrıdır. Kanal kimliği ancak `verified` ise kullanılır. Çözülemeyen kanalın satışı kendi kanıtsız kanal grubunda kalır. |
| Kampanya ve kanal adı | Önce satış `root_entity_name`. Aynı kapsam ve günde `analytics.pd_facts.root_entity_name` ve kanal için `entity_name` | `pd_facts` yalnız etiket girdisidir. Mağaza, kurulum nesli, bağlantı, platform, hesap, gün, kök türü ve kimliği eşleşir. Kanal adı için `entity_type/id`, satışın doğrulanmış `channel_type/id` değerine de eşleşir. Tek uyumlu ad alınır. Eksik veya çelişkili etiket `null` kalır ve bilinen kimlik gösterilebilir. |
| Reklamı yapılan ve satılan ürün | Satış fact'inde `advertised_product_mapping_id`, `sold_product_mapping_id` → `identity.product_identity_mappings.shopify_product_id` | İki eşleme ayrı doğrulanır. Aynı mağaza ve nesle ait, geçerli ve süresi dolmamış `verified` bağ kullanılır. Ürün raporu Shopify Product ID düzeyindedir. |
| Ürün adı ve SKU | Mevcut doğrulanmış eşleme Product ID verir. Bugünkü kimlik doğrulama okuması ürün adı ve SKU getirmiyor. | Güvenilir ürün düzeyinde ad ve SKU yoksa alanlar `null` kalır. Ürün kimliğiyle görüntüleme ve filtreleme devam eder. Varyant SKU'su keyfî seçilmez. Ürün adını kullanma kararı geçerlidir ve `Himself` etiketi kullanılmaz. |
| Satış rolü | Satış fact'inde `sales_role` ve ilgili `sales_role_evidence` | `Advertised` ve `Cross-sell` sunumda Direct ve Cross Sell olabilir. `Assisted`, `Triggered` ve `Unclassified` ayrı tutulur. V37'nin Indirect etiketi için ayrıca rol karşılığı kararı gerekir. `All roles` bu satışları korur. |
| Para birimi | Satış fact'inde `source_currency`, `target_currency`, `fx_state`, `fx_rate_id`; `analytics.fx_rates.fx_rate` | Aynı kaynak para biriminde native değerler toplanabilir. Ortak rapor para biriminde yalnız aynı para biriminde olan veya ilgili fact'e bağlı doğrulanmış kurla çevrilen değerler toplanır. Geçerli kur yoksa para grupları ayrı kalır ve birleşik tutar bilinmiyor olarak döner. Ürün adedi bundan etkilenmez. |
| Ürünün gözlendiği reklam yerleşimi | `analytics.cpd_product_performance_facts` içinde tarih, hesap, kök, doğrulanmış `channel_type/id` ve `product_mapping_id` | Geçerli bir Product ID bağıyla pozitif yerleşim gözlemi verir. Performans tablosu satış miktarı veya tutarı üretmez. Satır yokluğu yerleşimin bulunmadığını kanıtlamaz. |

Mevcut okuma, mağaza ve kurulum neslini sunucuda belirler. Aktif kurulum, gizlilik silme durumu, geçerli saklama süresi ve yayımlanmış kaynağın eşliği korunur. Etiket ve yerleşim okumaları da aynı sınırlarla yürütülür. [Dataset şeması](../supabase/migrations/20261108085004_eo05b_dataset_storage.sql) · [Compare sorgusu](../supabase/migrations/20261125093522_eo06b_report_sales_compare.sql) · [Kur sözleşmesi](../contracts/eo-05b-fx-reporting-currency-v1.json) · [Ürün kimliği okuması](../app/lib/shopify/product-identity-verification.server.js)

## Ortak sorgu ve sonuç

- İstek, bir ana tarih aralığı, Product/Channel/Campaign/Platform görünümü ve zaman grubu alır. Platform ve Product ID için çoklu seçimde aynı filtredeki seçimler **veya**, ayrı filtreler **ve** ile birleşir. Hesap, kampanya ve kanal seçimleri kendi üst kapsamına bağlıdır. Ad etiketleri filtre anahtarı olmaz. Product ID seçimi iki ürün ucunu da kapsar. İki uç da seçilmişse aynı satış toplamda bir kez kullanılır.
- EcoSystem Compare iki eşit uzunlukta ve uçları dahil tarih aralığı okur. Özel aralıklar örtüşmez. Önceki dönem ve önceki yıl mevcut takvim kuralını kullanır. Dashboard aynı okumanın ana aralığını kullanır. Daily 31 gün, diğer gruplar 90 günle sınırlıdır. Gün sırası aralık başlangıcından itibaren hesaplanır.
- Zaman grupları Selected Range, Daily, Weekly, Monthly ve Quarterly'dir. Hafta pazartesi başlar. Ay ve çeyrek takvim sınırına uyar. Kenar grupları seçili günlerle sınırlıdır. Kıyas sütunları ana aralığın gün sırasıyla eşlenir ve her sütun ikinci dönemde karşılık gelen gerçek günleri gösterir.
- Sonuç her dönem için aralık, zaman grupları, gruplama kimlikleri, görünen etiketler, Sales, Purchase, para birimi ve veri durumlarını taşır. Product ana satış grubu satılan üründür. Reklamı yapılan ürün, aynı fact'ten çıkan ilişki görünümünde kullanılır. Channel ve Campaign grupları hesap bağını korur. Platform özeti alt gruplarla birlikte gösterilebilir. Toplamlar üst ve alt satırları yeniden toplayarak oluşturulmaz.
- Tutar ve adet toplama yalnız aynı kapsamın uygun satış satırları üzerinden yapılır. Eksik veya desteklenmeyen katkı sıfıra çevrilmez. Bir grubun bir bölümü biliniyorsa sonuç gözlenen alt toplamı ve `partial` durumunu taşır. Bilinen katkı yoksa değer `null` kalır. Kaynakta kayıtlı açık sıfır geçerlidir. Satır olmayan aralık, tek başına doğrulanmış boş yayın veya gecikme kanıtı değildir.
- Tablo, trend, pay ve dağılım aynı toplamları kullanır. Pay yalnız uyumlu para ölçüsü veya ürün adedi için, karşılaştırılabilir tam ve sıfırdan farklı toplam olduğunda hesaplanabilir. Yüzde veya tutar farkı eksik dönemi sıfıra çevirmez. Sağlayıcıların atfettiği satış toplamı, tekil Shopify sipariş toplamı olarak sunulmaz.

## İlişki grafikleri

**Ürün Sankey'i.** İki ürün kimliği aynı satış kaydında doğrulanmışsa bağlantı reklamı yapılan ürün → satılan ürün yönündedir. A → B, A ekranında Contribution To ve B ekranında Contribution From olarak görünür. Bunlar aynı satışın iki görünümüdür. Mutual için A → B ve B → A ayrı ayrı kanıtlanır. A → A, A'nın adıyla kendi satışıdır. Yalnız satılan ürün kanıtlıysa satış toplamda kalır ve ürünler arası bağlantı üretilmez. Örneğin Klaviyo Ordered Product satılan ürünü ve doğrulanmışsa mesaj bağını sağlayabilir. Meta performans satırı tek başına satış veya Cross-sell kanıtı vermez.

**Kanal ve kampanya Sankey'i.** Kaynak kanal satıştaki doğrulanmış kanaldır. Satılan ürünün hedef yerleşimi aynı platform, hesap ve kaynak rapor günündeki doğrulanmış yerleşim eşliğinden okunur. Aynı kanal ve kampanya kimliği **Same Channel**, farklı kanal ve aynı kampanya **Other Channels in Campaign**, farklı kampanya **Other Channels in Other Campaigns** adayıdır. Hedef yerleşimi ürünün orada gözlendiğini belirtir. Satış atfı kaynak kanalda kalır. Birden fazla eşdeğer hedef varsa aynı satış birden fazla hedefe yazılmaz. Tek hedef doğrulanana kadar ilişki sınıfı boş kalır ve satış toplamı korunur. **Non Advertised Products** yalnız o kapsam için eksiksiz yerleşim kanıtı varsa üretilebilir. Bugünkü performans fact'i böyle bir tam envanter sağlamadığı için bu kategori mevcut veriden türetilemez. Google PMax'te kesinleşmemiş kanal ve Klaviyo'da reklamı yapılan ürün eksikse bu bağ kurulmaz.

## Uygulama kabul örnekleri

| Girdi | Beklenen sonuç |
|---|---|
| Aynı satışta A → B, 2 ürün ve 100 TRY. A ve B birlikte seçili. | Toplam 2 ürün ve 100 TRY. A'dan B'ye tek bağlantı. A ve B ekranındaki yön etiketleri toplama ek satış üretmez. |
| A → B 100 TRY ve B → A 25 TRY. | İki ayrı yönde 100 ve 25 TRY. Mutual görünümünde toplam 125 TRY bir kez hesaplanır. |
| Klaviyo'da B ürünü 1 adet, 40 TRY ve bağlı Flow mesajı var. Reklamı yapılan ürün yok. | Flow ve B satışta görünür. Bu satırdan ürünler arası ilişki çıkmaz. |
| B'nin aynı gün başka kanalda iki hedef adayı var. Tam yerleşim listesi yok. | Satış bir kez toplamda kalır. Kesin hedef ve Non Advertised Products etiketi üretilmez. |
| Bir satış 100 TRY, diğeri 10 USD. Ortak kur yok. | Para toplamları para birimine göre ayrı kalır. Birleşik tutar `null`. Satılan ürün adedi uygun satırlardan hesaplanır. |
| Bir satır kayıtlı sıfır, diğer satırın tutarı eksik. | Gözlenen alt toplam `"0"`, grup durumu `partial`. İkisi de eksik olsaydı tutar `null` olurdu. |
| Ana aralık 1–7 Ekim, özel kıyas 4–10 Ekim. | İstek reddedilir. 24–30 Eylül aynı gün adediyle geçerli önceki dönemdir. |

Son doğrulanan gün bilgisi EO-06-D'de makbuza dayalı ayrı karar olarak açık. KPI, ROAS, maliyet dağıtımı ve kesin sipariş Overlap'i bu rapor okumasının kapsamı dışındadır. Teknik referanslar 26 Kasım 2026'da kontrol edildi. [PostgreSQL ondalık türleri](https://www.postgresql.org/docs/17/datatype-numeric.html) · [PostgreSQL takvim işlemleri](https://www.postgresql.org/docs/17/functions-datetime.html)

## Karar taslağı · Shopify raporlarının EO paketlerine etkisi

30 Kasım 2026. Bu çalışma, iki Analysis tablosunun ve dört grafikli raporun Shopify'da sunulması halinde oluşacak paket değişikliklerinin karar taslağıdır. Bağlayıcı paketler ve kabul durumları [ana tabloda](A6_EO_IMPLEMENTATION_MASTER_TABLE.md) izlenir. Bu taslak onları yürürlüğe koymaz.

| Paket | Önerilen güncelleme | Kabul için kalan kanıt |
|---|---|---|
| EO-05 | Mevcut refresh ve rapor makbuzunu EO-06'daki Shopify yayınının girdisi olarak referans göster. Shopify gönderimini doğrulanmış Dataset yayını sonrasında ayrı işle. | Gönderim durduğunda mevcut sağlayıcı işinin kapanışı, kotası ve doğrulanmış Dataset'i etkilenmemeli. Ham kaynak, makbuz ve sahiplik kuralları aynı anda korunmalı. |
| EO-06 | Mevcut dönem, satış okuma ve güncellik çalışmalarını koru. Shopify rapor satırı dönüşümü ve altı ShopifyQL tanımını EO-06-E altında ayrı teslimler olarak kaydet. App Events gönderimi ve yedi gün sonraki yayımlama farkı aynı raporlama kapsamına bağlansın. | Canlı SKU kaynağı, ürün ve kanal katkı kanıtı, para birimi şeması, kaynakla toplam eşliği, tekrar gönderim ve geriye dönük düzeltme ayrı doğrulanır. Eksik veri sıfır olarak yayımlanamaz. |
| EO-07 | Settings dilimini ve sağlayıcı bağlantılarını koru. Müşterinin altı hazır rapora nasıl ulaşacağı kararı verildiğinde rapor kurulumunu burada açık bir madde yap. Mevcut Funnel ve ayrı Ad Analysis arayüz işlerinin hangilerinin Shopify raporlarıyla karşılandığını tek tek eşleştir. EO-07-C'deki ürün ve sağlayıcı kanıtlarını sakla. Attribution Differences için mevcut erteleme kararını ayrıca doğrula. | Önceden raporu olmayan mağazada yetkili kullanıcı kendi hesabıyla ilk raporu bulabilmeli. Rapor listesi, Satışlar kategorisi, kart kurulumu, masaüstü ve mobil akış ile desteklenen yerleşim ayrı kabul edilir. Shopify'ın mevcut kart sıralaması sınırlaması burada görünür kalır. |
| EO-08 | EO-08-B eşlik matrisine Shopify'da görünen satır ve toplamı ekle. EO-08-C'ye kesintili veya gecikmiş Shopify gönderimi, düzeltme ve geri alma senaryolarını ekle. EO-08-D'de müşterinin ilk kurulum kaydı ve review test adımlarını topla. | Gerçek mağazada kaynak → Dataset → Shopify raporu eşliği. Gönderim kabulü ile raporda görünme ayrı kanıt. Review'a hazır olma kararı mevcut onay kapısında kalır. |
| EO-09 ve EO-10 | Shopify yayınının kontrollü pilotta ne zaman açılacağını, hangi sürümün sorumlu olduğunu ve eski tüketicilerin envanterini güncelle. | Canlı GO, geri alma ve eski tüketici kalmadığının kanıtı mevcut kapılarda verilir. Veri saklama ve silme yükümlülükleri ayrıca korunur. |

### Bu teslimin sınırı

Rapor satırı dönüşümü mevcut yayımlanmış satış okumasının alanlarını kullanır. Önceden doğrulanmış SKU bağı ve rapor yönü girdi olarak gelir. SKU kaynağı, Indirect ve kanal katkısı kararı burada üretilmez. Quantity Ordered/Sales ile Quantity Contributed To/Contribution To değerleri ayrı kalır. Eksik alan boş kalır. Tutar bildirilen para biriminin en küçük birimine kayıpsız çevrilemiyorsa veya adet kesirliyse dönüşüm sessizce yuvarlamaz. Bu dilim bir App Events isteğini veya bir zamanlayıcıyı başlatmaz.

Dört grafik ve iki tablonun Development sorguları ayrı [PR #425](https://github.com/fyilanli-oss/ads-table-embedded/pull/425) altında bulunur. Bu iki teslimin EO-06 kanıtı olarak bağlanması, rapor teslim yönteminin EO-07'deki ürün sahibi kararı ve EO-08'deki gerçek mağaza kabulüyle birlikte ana tabloya işlenmelidir.

Shopify, para alanında olayın para biriminin şemada tanımlanmasını ve değerlerin en küçük para birimi cinsinden tam sayı gönderilmesini ister. App Events veriyi sorgulanabilir yapar. Hazır raporları mağazanın Raporlar listesine otomatik kaydeden bir yol bu kaynaklarda doğrulanmadı. 30 Kasım 2026. [App Events in Analytics](https://shopify.dev/docs/apps/build/app-events/analytics) · [ShopifyQL API](https://shopify.dev/docs/apps/build/shopifyql/graphql-admin-api)
