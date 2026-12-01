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

## EO-06-E · Shopify rapor gönderim provası

30 Kasım 2026. Prova, rapor üretiminin mevcut parçalarını aynı sentetik yayın üzerinde birleştirdi. Satış satırları ile yayın makbuzları izole PostgreSQL 17.5 örneğinde hazırlandı. Kod, satırı gerçek dönüştürücüyle okudu ve gerçek teslim kaydı migration’ını çalıştırdı. Shopify’a giden isteğin yerini 202 döndüren yerel bir test işlevi aldı. İlk rapor görünürlüğü test kanıtıyla ayrı kaydedildi. Bu çalışma, üretimde ilk yayını kaydeden veya ikinci okumayı başlatan bir işleyiciyi devreye almaz.

| Kontrol | Sonuç |
|---|---|
| İlk yayın | Product ve Channel olaylarının her birinde 1 adet ve ₺100 oluşturuldu. Tanımlardaki zorunlu alanlar mevcuttu. |
| Eksik ikinci okuma | Düzeltme bekletildi. Gönderilecek olay oluşmadı. |
| Değişmeyen ikinci okuma | Gönderilecek olay oluşmadı. |
| Yedinci gün, aynı satır ₺80 | İki raporda da kaynak tarih 23 Kasım olarak korundu. Her biri için bir −₺20 farkı çıktı. Yerel toplama 1 adet ve ₺80 verdi. |
| Aynı düzeltme yeniden çalıştırıldı | Teslim kaydı ikinci gönderimi engelledi. Eski kaynak yayın da tekrar gönderime alınamadı. |
| Teslim ve görünürlük | 202 alındığında rapor görünürlüğü kendiliğinden onaylanmadı. |
| Düzeltme paketinin Product şemasına uyumu | Başarısız. Zorunlu `ordered_quantity` ve `contributed_quantity` alanları pakette yok. |
| Düzeltme paketinin Channel şemasına uyumu | Başarısız. Zorunlu `contribution_to_sales_amount` alanı pakette yok. |

Prova, bu üç alanın ilgili satırlarda iki okumada da bilinen ve değişmeyen değerler olduğunu doğruladı. Bu alanlar için düzeltme paketine **sıfır fark** eklendiğinde iki olay da zorunlu alan kontrolünden geçti ve satış farkı −₺20 kaldı. Bu değişiklik [fark hesabı PR’ına](https://github.com/fyilanli-oss/ads-table-embedded/pull/429/commits/dc3ee66a0fb8e31b8852573578c87392aa4e3123) eklendi. Güncel kodla tekrarlanan izole provada her iki paket mevcut şemaya uydu, toplam 1 adet ve ₺80 oldu, teslim kaydı tekrar gönderimi engelledi.

### AdsTable Development’ta rapor doğrulaması

30 Kasım 2026. **23 Kasım 2026** tarihli `EO06E D7 PROVA 20261130` kampanyası kullanıldı. Shopify, ilk ₺100 gönderimini Product ve Channel olaylarının her biri için HTTP 202 ile aldı. Ürün sahibi iki raporda da tek satırda 1 adet ve ₺100 gördüğünü bildirdi. [İlk gönderim kaydı](https://vercel.com/firats-projects-d22284db/ads-table-embedded/BQiYxsVBVuTC5Gph9RxyiJR61RrB)

Aynı gün ve aynı kırılımla −₺20 düzeltmesi birer kez gönderildi. Shopify iki olay için de HTTP 202 döndü. Ürün sahibi, Product ve Channel raporlarında satış tutarının **₺80** göründüğünü doğruladı. Düzeltme paketindeki adet farkı sıfırdı. Tekrar gönderim engeli izole PostgreSQL provasında doğrulandı. Development kontrolü raporda geçmiş gün satış tutarının değiştiğini doğrular. [Düzeltme gönderim kaydı](https://vercel.com/firats-projects-d22284db/ads-table-embedded/7feDGoPnYMtiZKjshoP3CCfykkbk)

### Development API okuma provası

1 Aralık 2026. Hedef, mevcut AdsTable kurulumuyla 23 Kasım 2026 tarihli `EO06E D7 PROVA 20261130` kampanyasının iki raporunu Admin GraphQL üzerinden salt okunur doğrulamak.

**İzin kontrolünün sonucu.** Doğru AdsTable uygulamasında birinci ve ikinci düzey erişim **Talep edilmedi** durumunda görüldü. Shopify ekibi, `shopifyqlQuery` erişim kontrolünün API alanına uygulandığını ve kişisel veri içermeyen toplam sorgularında da ikinci düzey erişim gerektiğini açıklıyor. 1 Aralık 2026 itibarıyla `FROM app_events` için ayrı bir istisna belgelenmemiş. Bu API provası aşağıdaki V1 kararıyla beklemede. [Doğru AdsTable izin ekranı](https://dev.shopify.com/dashboard/239318688/apps/432251994113/settings/protected_customer_data) · [Shopify ekibinin erişim açıklaması](https://community.shopify.dev/t/required-permissions-for-accessing-non-pii-aggregated-data/29032/2)

1. Shopify Dev Dashboard’da **Uygulamalar → AdsTable → Ayarlar → Erişim talepleri → Korunan müşteri verileri → Yönet** yolundan erişim durumunu kontrol et. Prova kampanya, ürün ve adet/tutar alanlarını kullanır. Erişim talebi veya korunan alan seçimi için ayrıca ürün sahibi kararı gerekir. [Shopify izin gereksinimleri](https://shopify.dev/docs/api/admin-graphql/latest/queries/shopifyqlQuery) · [Korumalı müşteri verisi](https://shopify.dev/docs/apps/launch/protected-customer-data)
2. Ayrı yayın onayından sonra mevcut AdsTable sürümündeki `optional_scopes` listesine `read_reports` eklenir. Sürüm mevcut AdsTable uygulamasına aittir. Mağaza izni ayrıca yalnız **AdsTable Development** kurulumunda istenir. Zorunlu izinler ve mevcut Products/Orders yetkileri kendi akışında kalır. [Shopify erişim kapsamları](https://shopify.dev/docs/apps/build/authentication-authorization/manage-access-scopes)
3. Development kurulumuna bağlı Admin GraphQL bağlamında aşağıdaki salt okunur işlemle mağaza kimliği ile güncel kurulumun `read_reports` iznini doğrula. Mağaza kimliğini mevcut Development kurulum kaydıyla eşleştir. İzin yoksa veya sorgu hata verirse rapor okumaya geçme.

```graphql
query AdsTableDevelopmentReportAccess {
  shop {
    id
    myshopifyDomain
  }
  currentAppInstallation {
    id
    accessScopes {
      handle
    }
  }
}
```

4. Aynı kurulumla aşağıdaki GraphQL işlemini önce Product, sonra Channel için birer kez çağır. `statement` değişkeni ilgili ShopifyQL metnidir. İki tarih sınırı da dahildir. [Shopify’ın App Events API okuma örneği](https://shopify.dev/docs/apps/build/analytics/campaign-dashboard-app-events) · [ShopifyQL tarih ve filtre sözdizimi](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/shopifyql-editor/shopifyql-syntax)

```graphql
query AdsTableDevelopmentReport($statement: String!) {
  shopifyqlQuery(query: $statement) {
    parseErrors
    tableData {
      columns {
        name
        dataType
      }
      rows
    }
  }
}
```

#### Product

```text
FROM app_events
SHOW event."adstable-1".ecosystem_product_sku_probe.product_sku_quantity_ordered,
  event."adstable-1".ecosystem_product_sku_probe.product_sku_sales
WHERE event."adstable-1".ecosystem_product_sku_probe.campaign = 'EO06E D7 PROVA 20261130'
GROUP BY event."adstable-1".ecosystem_product_sku_probe.product_name,
  event."adstable-1".ecosystem_product_sku_probe.advertised_product,
  event."adstable-1".ecosystem_product_sku_probe.sold_product
SINCE 2026-11-23 UNTIL 2026-11-23
```

#### Channel

```text
FROM app_events
SHOW event."adstable-1".ecosystem_channel_sku_probe.channel_sku_quantity_ordered,
  event."adstable-1".ecosystem_channel_sku_probe.channel_sku_sales
WHERE event."adstable-1".ecosystem_channel_sku_probe.campaign = 'EO06E D7 PROVA 20261130'
GROUP BY event."adstable-1".ecosystem_channel_sku_probe.platform,
  event."adstable-1".ecosystem_channel_sku_probe.channel,
  event."adstable-1".ecosystem_channel_sku_probe.advertised_product,
  event."adstable-1".ecosystem_channel_sku_probe.sold_product
SINCE 2026-11-23 UNTIL 2026-11-23
```

Her sorguda beklenen sonuç, ilgili kırılımda tek rapor satırı, **1 adet ve ₺80**. GraphQL veya ShopifyQL hatası, boş/eksik tablo, yanlış mağaza, beklenmeyen para birimi ya da eşleşmeyen sonuç kabulü durdurur. Hata metniyle birlikte hangi sorgunun durduğunu kaydet. Bu kampanya filtresi tek Development provasının kanıtıdır. Birden çok gerçek yayını birbirinden ayırabilecek görünürlük kanıtı ayrıca doğrulanır.

### V1 kararı · Shopify yedinci gün düzeltmesi

1 Aralık 2026’da ürün sahibi yedinci gün tekrar okumasının ve koşulları sağlayan ikinci Dataset yayınının korunmasını onayladı. Shopify Product ve Channel raporlarına otomatik fark gönderimi **canlı kabulde açık**. İlk yayının aynı mağaza, rapor ve özgün gün için gerçekten göründüğünü doğrulayan güvenilir kanıt bulunana kadar fark gönderimi bekler.

Örneğin ilk ₺100 rapora düşmediyse, tek başına −₺20 göndermek Shopify raporunda yanlış tutar gösterir. App Events teslim makbuzu rapor görünürlüğünü doğrulamaz. Development’ta iki raporda görülen 1 adet ve ₺80 prova kanıtı olarak korunur. AdsTable bu doğrulama için `read_reports` ve ikinci düzey korunan müşteri verisi erişimi talep etmez. [Ana paket kabul kaydı](A6_EO_IMPLEMENTATION_MASTER_TABLE.md#eo-06-e-izole-rapor-ve-api-kabulü) · [Makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo06e_shopify_day_seven_visibility_gate_2026_12_01)

#### İzin istemeden geçmiş günü düzeltme araştırması

1 Aralık 2026. App Events referansı yeni olay gönderimini belgeliyor. İşlenmiş bir Analytics olayını güncelleyen ya da silen bir uç, olay bazında Analytics görünürlük makbuzu veya webhook belgelenmemiş. HTTP 202 ve 24 saatlik tekrar koruması, önceki olayın rapora düştüğünü göstermez. Aynı sorun Shopify geliştirici forumunda 1 Aralık’ta soruldu ve inceleme sırasında Shopify yanıtı yoktu. [App Events API](https://shopify.dev/docs/api/app-events/latest) · [Shopify geliştirici forumu](https://community.shopify.dev/t/roadmap-question-edit-delete-or-purge-capabilities-for-app-events-in-shopify-analytics/40236)

Shopify, metaobject alanlarını sipariş, müşteri, ürün veya varyant üzerindeki referanslar üzerinden rapor boyutu ve filtresi olarak belgeliyor. AdsTable’ın mağaza–gün–kampanya–ürün satış satırlarını bağımsız, güncellenebilir bir Analytics veri kaynağı olarak bu yolla yükleyebileceği doğrulanmadı. Marketing Engagement işlemi ise mağazadan `write_marketing_events` ister ve satış tutarını pazarlama aktivitesi düzeyinde alır. Reklamı yapılan ve satılan ürün çiftini taşıyan bir alan sunmaz. [Shopify metaobject özellikleri](https://shopify.dev/docs/apps/build/metaobjects/use-metaobject-capabilities) · [Marketing Engagement işlemi](https://shopify.dev/docs/api/admin-graphql/latest/mutations/marketingEngagementCreate) · [Girdi alanları](https://shopify.dev/docs/api/admin-graphql/latest/input-objects/MarketingEngagementInput)

Mevcut kabul koşulu geçerlidir. Desteklenen bir yol, ek mağaza izni olmadan ilk olayın gerçekten göründüğünü kanıtlamalı veya özgün güne ait rapor satırını güvenli biçimde değiştirebilmelidir. Dün raporunun ilk yayını ile 7. gün güncellemesinin aynı raporda çalışması ve tekrar gönderimin mükerrer tutar oluşturmaması kabul sırasında birlikte doğrulanır.

### Tekrar çalıştırma

[Düzeltme provası](../tests/shopify-report-delivery-rehearsal.test.js) ve [ilk yayın provası](../tests/shopify-report-dataset-loader.test.js) aynı daldaki kodu çalıştırır. Prova çalıştırılırken `ADSTABLE_REPORT_REHEARSAL_PGLITE` değişkenine ayrı kurulu PGlite 0.3.14’ün yerel `dist/index.js` yolu verilir.

```text
node --test tests/shopify-report-dataset-loader.test.js tests/shopify-report-delivery-rehearsal.test.js tests/shopify-report-snapshot-storage.test.js
```

### İlk yayının kuyruktan kapanışa entegrasyon provası

1 Aralık 2026. Bütün ilk yayın parçaları aynı daldaki zamanlayıcı girişinden çalıştırıldı. Kuyruk deposu, sağlayıcı ve abonelik yanıtı ile Dataset yazma/kapatma makbuzları prova girdileridir. Mevcut işçi şifreli Google kaynak sayfalarını okudu, Dataset satırlarını oluşturdu ve makbuzu doğruladı. Sentetik ürün eşlemesiyle elde edilen satırlar, rapor tarafında PostgreSQL’e yazıldı. Gerçek rapor okuma, şifreli snapshot ve teslim kaydı SQL’i bu verilerle çalıştı.

Product ve Channel için özgün günde 2 adet ve ₺100 birer kez gönderildi. Simüle 202 yanıtları iki teslim kaydına yazıldıktan sonra iş emri tamamlandı. Aynı yayın tekrar çalıştırıldığında yeni gönderim olmadı. Simüle 429, ilk teslimi reddedilmiş olarak kaydetti, ikinci raporu ve iş emri kapanışını durdurdu. Raporda görünürlük alanı boş kaldı. Üretim yetkisi, taşıması ve gerçek mağaza kabulü için ayrı kanıt gerekir. [Shopify App Events](https://shopify.dev/docs/api/app-events/latest)

Bağlı işler: [rapor tanımları #425](https://github.com/fyilanli-oss/ads-table-embedded/pull/425) · [satır dönüştürme #426](https://github.com/fyilanli-oss/ads-table-embedded/pull/426) · [olay hazırlama #427](https://github.com/fyilanli-oss/ads-table-embedded/pull/427) · [teslim kaydı #428](https://github.com/fyilanli-oss/ads-table-embedded/pull/428) · [fark hesabı #429](https://github.com/fyilanli-oss/ads-table-embedded/pull/429).

30 Kasım 2026’da kontrol edilen teknik belgeler. [Shopify App Events](https://shopify.dev/docs/api/app-events/latest) · [Shopify Analytics olay şeması](https://shopify.dev/docs/apps/build/app-events/analytics) · [PGlite](https://pglite.dev/docs/) · [Supabase yerel migration](https://supabase.com/docs/guides/local-development/database-migrations).

### Development’ta ilk yayın ve tekrar kontrolü

1 Aralık 2026. [PR #435](https://github.com/fyilanli-oss/ads-table-embedded/pull/435) yeşil CI ile `main`e birleştirildi. İzole PostgreSQL CI provasında iki simüle 202 makbuzu iş emrini kapattı. İlk simüle 429’da Dataset kaydı korundu, Channel gönderimine geçilmedi ve iş emri açık kaldı. [F01 CI sonucu](https://github.com/fyilanli-oss/ads-table-embedded/actions/runs/46736576200)

AdsTable Development provası, izole PostgreSQL’deki sentetik Dataset yayınını gerçek Shopify App Events taşımasına bağladı. 30 Kasım 2026 tarihli `EO06E ILK YAYIN 20261201` kampanyasında Shopify, Product ve Channel olaylarının her birini HTTP 202 ile kabul etti. Aynı yayın tekrar çalıştırıldığında yeni Shopify isteği çıkmadı. Ürün sahibi mevcut iki raporun her birinde **1 satır, 2 adet ve ₺100** gördüğünü doğruladı. [Development gönderim kaydı](https://vercel.com/firats-projects-d22284db/ads-table-embedded/Gxxr7SQwZWpDP8mUudV7HY246h4z)

Bu kabul tek bir Development mağazasındaki ilk yayını kapsar. Yedinci günün otomatik Shopify gönderimi açık kalır. İzin genişletmeden ilk yayının görünürlüğünü doğrulayacak veya geçmiş satırı güvenli biçimde güncelleyecek destek haftalık takip maddesinde izlenir. [Shopify geliştirici forumu](https://community.shopify.dev/t/roadmap-question-edit-delete-or-purge-capabilities-for-app-events-in-shopify-analytics/40236)

### Kampanya kimliği ile gruplama

1 Aralık 2026 ürün sahibi kararı. Hazır raporların kampanya gruplaması mağaza kapsamındaki sağlayıcı, reklam hesabı ve kampanya kimliğine dayanır. Kampanya adı görüntüleme bilgisidir. AdsTable aynı kimlik için benzersiz ve sabit bir rapor etiketi üretir. ShopifyQL bu alanı grup olarak kullanır. Sağlayıcıdaki ad değişikliği daha önce yayımlanmış günler ile sonraki günleri ayrı kampanya dilimlerine bölmez.

Development’ta **Campaign to product level breakdowns** raporu Kampanya → Kanal → Satılan ürün sırasıyla gruplandı. Aynı isimli Fırsat Kampanyası tek dilimde ₺2.950 göründü. **Platform to channel level breakdowns** raporunda bu tutar Google ₺1.950 ve Meta ₺1.000 olarak ayrıldı. Kampanya grafiğinin üç halkası korunarak aynı isimli kampanyalar ayrılacak. [Kampanya raporu](https://admin.shopify.com/store/adstable-development/analytics/reports/510066777) · [Platform raporu](https://admin.shopify.com/store/adstable-development/analytics/reports/510099545)

Kampanya kimliği Dataset’te mevcut. Önce Product olayına bir gruplama alanı eklenerek prova yapılacak. Mevcut Product olay şeması 14 alan, Channel olay şeması 15 alan içeriyor. Shopify olay başına 15 alan kabul ediyor. Channel için alan değişikliği ve yayımlanmış eski satırların geçişi ayrı tasarım kararı gerektirir. [ShopifyQL gruplama](https://shopify.dev/docs/api/shopifyql/latest/syntax/group-by) · [Shopify App Events alan sınırı](https://shopify.dev/docs/api/app-events/latest)

Kabul örnekleri aynı adlı iki farklı platformdaki kampanya, aynı adlı iki farklı hesaptaki kampanya, aynı hesaptaki iki farklı kampanya kimliği ve günler arasında adı değişen tek kampanyadır. Beklenen sonuç ayrı kimlikler için ayrı dilim, yeniden adlandırılan kimlik için tek dilim ve aynı satış toplamıdır. Görsel kabul Development’ta yapılır.

#### Development Product kampanya grafiği kabulü

1 Aralık 2026. Ürün sahibi yalnız Product olayına `campaign_group` ekleyen Shopify sürümünü yayınladı. 29–30 Kasım tarihli beş sentetik Product olayı Shopify’da HTTP 202 aldı. Tekrar çalıştırma sıfır yeni istek üretti. Grafik dört ayrı dilimde ₺2.000, ₺1.000, ₺120 ve ₺80 gösterdi. Google kampanyasının ₺1.950’lik ilk günü ve ad değişikliğinden sonraki ₺50’lik günü aynı dilimde kaldı. [Shopify sürümü](https://dev.shopify.com/dashboard/239318688/apps/432251994113/versions/1274982727681) · [Gönderim kaydı](https://vercel.com/firats-projects-d22284db/ads-table-embedded/HRdyBsU3WkQsLzKD3xrfVCh6Vksk)

**Campaign to product level breakdowns** mevcut rapor kaydında **Campaign group → Channel → Sold product** ve sunburst ile kaydedildi. Açılış tarihi **Bugün**, karşılaştırma kapalı ve filtre paneli boş. Rapor sorgu parametresi olmadan yeniden açılarak yapı doğrulandı. Dilimlerin ve toplamın doğrulandığı veri 29–30 Kasım günlerine aittir. Bugün görünümü kontrol sırasında veri göstermedi. Channel şeması ve rapor kaydı bu çalışmanın dışında kaldı. [Kayıtlı rapor](https://admin.shopify.com/store/adstable-development/analytics/reports/510066777) · [Kalıcı etiket kodu](https://github.com/fyilanli-oss/ads-table-embedded/pull/437)
