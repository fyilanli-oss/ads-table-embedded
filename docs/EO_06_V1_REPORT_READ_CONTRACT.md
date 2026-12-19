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

### Geçmiş Gün Kayıtlarının Güncellenmesi

**EO-07-A · Açık.** Dört raporun veri yapıları netleşince ortak güncelleme akışı kurulacak. Yedinci gün tekrar okuması tek bir senaryodur. Geç gelen işlemler, sağlayıcı revizyonları, maliyet düzeltmeleri ve kampanya adı değişiklikleri de kapsamdadır. Güncelleme ihtiyacı yedinci gün takviminden bağımsızdır.

- **Conversions · [#507, Klaviyo 1.3](https://github.com/fyilanli-oss/ads-table-embedded/issues/507#issuecomment-7842648904).** Campaign ve Flow için pazartesi gönderilen mesaja atfedilen perşembe satışının pazartesi toplamına girdiği [yerel yeniden hesaplamada](https://github.com/fyilanli-oss/ads-table-embedded/commit/0a683bea6b44279a0cca933b02b3a4f6bdbd4199) doğrulandı. **Açık kısım** perşembe verisi işlendiğinde daha önce yayımlanmış pazartesi kaydının otomatik güncellenmesi. Product ve Channel raporlarında satış yalnız bir kez sayılmalı. Tutar zaten kanal toplamındaysa ürün dağılımı düzeltilirken kanal toplamı artmamalı.
- **Conversions · [#525, Google 5.2](https://github.com/fyilanli-oss/ads-table-embedded/pull/525) · Açık.** Günlük akış ilk yazımı seçiyor (`expectedRevision: 0`). Dataset düzeltme işlevi mevcut, ancak ilk Shopify gönderimi yalnız revizyon 1 kabul ediyor. İlk okumada yalnız Click ve Spend varsa geç gelen satışla mevcut günü güncelle. Başarılı boş yanıtta sıfır satırı üretme, veri gelince günü oluştur. Başarısız isteği boş yanıttan ayır. Her iki durumda da kapanan işten sonra aynı günün yeniden okunmasını, doğru revizyonun seçilmesini ve aynı sonuç tekrar işlendiğinde Product ve Channel toplamlarının çoğalmamasını doğrula. Bir saat örnek gecikmedir. USD Conversions için uçtan uca kabul yapılmadı.
- **Intent.** İşlem gününü koru. Bu örnekte satın alma perşembede kalır. Geçmiş bir günün sepet veya Checkout sayısı değişirse o günün adetlerini ve geçiş oranlarını yeniden doğrula.
- **Contribution.** Geç gelen veya değişen satıştan etkilenen ürün ve kanal katkılarını ilgili rapor gününde güncelle.
- **Comparison.** Düzeltilen kaynak değerlerin Product seviyesinde ilgili platforma ve karşılaştırma sonucuna bir kez yansıdığını doğrula.

**Ortak kabul.** Her rapor etkilenen gün ve satırları kendi kurallarına göre belirler. Ortak akış, doğrulanmış önceki yayınla yeni sonucu karşılaştırır ve gerekli farkı özgün güne gönderir. Aynı düzeltmenin tekrarı ek satış veya harcama üretmez. Etiket değiştiğinde eski ve yeni kırılımlar birlikte kontrol edilir. Aşağıdaki ₺100 → ₺80 Development provası başlangıç kanıtıdır. Her raporun otomatik güncellenmesi ayrıca doğrulanır.

#### V1 kararı · Shopify yedinci gün düzeltmesi

Shopify raporundaki görünürlük şartının takibi EO-07-A’dadır.

1 Aralık 2026’da ürün sahibi yedinci gün tekrar okumasının ve koşulları sağlayan ikinci Dataset yayınının korunmasını onayladı. Shopify Product ve Channel raporlarına otomatik fark gönderimi **canlı kabulde açık**. İlk yayının aynı mağaza, rapor ve özgün gün için gerçekten göründüğünü doğrulayan güvenilir kanıt bulunana kadar fark gönderimi bekler.

Örneğin ilk ₺100 rapora düşmediyse, tek başına −₺20 göndermek Shopify raporunda yanlış tutar gösterir. App Events teslim makbuzu rapor görünürlüğünü doğrulamaz. Development’ta iki raporda görülen 1 adet ve ₺80 prova kanıtı olarak korunur. AdsTable bu doğrulama için `read_reports` ve ikinci düzey korunan müşteri verisi erişimi talep etmez. [Ana paket kabul kaydı](A6_EO_IMPLEMENTATION_MASTER_TABLE.md#eo-06-e-izole-rapor-ve-api-kabulü) · [Makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo06e_shopify_day_seven_visibility_gate_2026_12_01)

#### İzin istemeden geçmiş günü düzeltme araştırması

1 Aralık 2026. App Events referansı yeni olay gönderimini belgeliyor. İşlenmiş bir Analytics olayını güncelleyen ya da silen bir uç, olay bazında Analytics görünürlük makbuzu veya webhook belgelenmemiş. HTTP 202 ve 24 saatlik tekrar koruması, önceki olayın rapora düştüğünü göstermez. Aynı sorun Shopify geliştirici forumunda 1 Aralık’ta soruldu ve inceleme sırasında Shopify yanıtı yoktu. [App Events API](https://shopify.dev/docs/api/app-events/latest) · [Shopify geliştirici forumu](https://community.shopify.dev/t/roadmap-question-edit-delete-or-purge-capabilities-for-app-events-in-shopify-analytics/40236)

Shopify, metaobject alanlarını sipariş, müşteri, ürün veya varyant üzerindeki referanslar üzerinden rapor boyutu ve filtresi olarak belgeliyor. AdsTable’ın mağaza–gün–kampanya–ürün satış satırlarını bağımsız, güncellenebilir bir Analytics veri kaynağı olarak bu yolla yükleyebileceği doğrulanmadı. Marketing Engagement işlemi ise mağazadan `write_marketing_events` ister ve satış tutarını pazarlama aktivitesi düzeyinde alır. Reklamı yapılan ve satılan ürün çiftini taşıyan bir alan sunmaz. [Shopify metaobject özellikleri](https://shopify.dev/docs/apps/build/metaobjects/use-metaobject-capabilities) · [Marketing Engagement işlemi](https://shopify.dev/docs/api/admin-graphql/latest/mutations/marketingEngagementCreate) · [Girdi alanları](https://shopify.dev/docs/api/admin-graphql/latest/input-objects/MarketingEngagementInput)

Mevcut kabul koşulu geçerlidir. Desteklenen bir yol, ek mağaza izni olmadan ilk olayın gerçekten göründüğünü kanıtlamalı veya özgün güne ait rapor satırını güvenli biçimde değiştirebilmelidir. Dün raporunun ilk yayını ile 7. gün güncellemesinin aynı raporda çalışması ve tekrar gönderimin mükerrer tutar oluşturmaması kabul sırasında birlikte doğrulanır.

### Tekrar çalıştırma

[Temiz şema ve ilk gönderim testi](../tests/shopify-clean-initial-report.test.js) Shopify taslağına girecek dosyayı doğrudan okur. Dataset ve snapshot depolama testleri için `ADSTABLE_REPORT_REHEARSAL_PGLITE` değişkenine ayrı kurulu PGlite 0.3.14’ün yerel `dist/index.js` yolu verilir. Eski düzeltme provasının kanıtı Git geçmişindedir.

```text
node --test tests/shopify-clean-initial-report.test.js tests/shopify-report-dataset-loader.test.js tests/shopify-report-snapshot-storage.test.js
```

### İlk yayının kuyruktan kapanışa entegrasyon provası

1 Aralık 2026. Bütün ilk yayın parçaları aynı daldaki zamanlayıcı girişinden çalıştırıldı. Kuyruk deposu, sağlayıcı ve abonelik yanıtı ile Dataset yazma/kapatma makbuzları prova girdileridir. Mevcut işçi şifreli Google kaynak sayfalarını okudu, Dataset satırlarını oluşturdu ve makbuzu doğruladı. Sentetik ürün eşlemesiyle elde edilen satırlar, rapor tarafında PostgreSQL’e yazıldı. Gerçek rapor okuma, şifreli snapshot ve teslim kaydı SQL’i bu verilerle çalıştı.

Product ve Channel için özgün günde 2 adet ve ₺100 birer kez gönderildi. Simüle 202 yanıtları iki teslim kaydına yazıldıktan sonra iş emri tamamlandı. Aynı yayın tekrar çalıştırıldığında yeni gönderim olmadı. Simüle 429, ilk teslimi reddedilmiş olarak kaydetti, ikinci raporu ve iş emri kapanışını durdurdu. Raporda görünürlük alanı boş kaldı. Üretim yetkisi, taşıması ve gerçek mağaza kabulü için ayrı kanıt gerekir. [Shopify App Events](https://shopify.dev/docs/api/app-events/latest)

Bağlı işler: [rapor tanımları #425](https://github.com/fyilanli-oss/ads-table-embedded/pull/425) · [satır dönüştürme #426](https://github.com/fyilanli-oss/ads-table-embedded/pull/426) · [olay hazırlama #427](https://github.com/fyilanli-oss/ads-table-embedded/pull/427) · [teslim kaydı #428](https://github.com/fyilanli-oss/ads-table-embedded/pull/428) · [fark hesabı #429](https://github.com/fyilanli-oss/ads-table-embedded/pull/429).

30 Kasım 2026’da kontrol edilen teknik belgeler. [Shopify App Events](https://shopify.dev/docs/api/app-events/latest) · [Shopify Analytics olay şeması](https://shopify.dev/docs/apps/build/app-events/analytics) · [PGlite](https://pglite.dev/docs/) · [Supabase yerel migration](https://supabase.com/docs/guides/local-development/database-migrations).

## Shopify Analizler · İki temel rapor

2 Aralık 2026 ürün sahibi kararı. Shopify Analizler’de **Product level ad analysis** ve **Channel level ad analysis** iki temel AdsTable raporudur. Her biri kendi olay kaynağını okur. Sonraki rapor ve grafikler ilgili temel rapordan türetilir ve aynı kaynağa bağlı kalır.

| Temel rapor | Olay etiketi | Olay kimliği | Gönderilen alan |
| --- | --- | --- | ---: |
| Product level ad analysis | Product ad analysis | `adstable-1.product_ad_analysis` | 14 |
| Channel level ad analysis | Channel ad analysis | `adstable-1.channel_ad_analysis` | 15 |

### Development sürümü

- [İki olayın Shopify şeması](evidence/eo06-shopify-report-foundations/shopify.extension.toml)
- [İki temel raporun ShopifyQL sorguları](../app/lib/reporting/shopify-report-templates.js)

İki tablo **Gün** ile başlar. Açılış tarihi **Bugün**, karşılaştırma kapalıdır. İç içe satırlar, ara toplamlar ve genel toplam kullanılır. Dört metrik iki raporda da şu sırayla gelir. **Quantity Ordered → Sales → Quantity Contributed To → Contribution To**. Gün, Shopify’ın olay zamanından hesapladığı boyuttur. Gönderilen alan sayısına dahil edilmez. Taslak, Development provasında önceki kabulde kullanılan TRY para birimini esas alır. [Shopify olay şeması ve alan sınırları](https://shopify.dev/docs/apps/build/app-events/analytics/toml-configuration#limits) · [ShopifyQL gruplama](https://shopify.dev/docs/api/shopifyql/latest/syntax/group-by)

### Development kabulü

Rapor hazırlığı ve sentetik prova EO-07-A’da, gerçek Shopify Admin kabulü EO-07-F’de yürütülür.

İki olaylı temiz App Events sürümü 2 Aralık 2026’da etkinleştirildi. İlk gönderim yalnız bu iki olayı kabul eder. Development’ta Product raporuna gönderilen iki sentetik satır **2 adet ve ₺130** olarak görüldü. [Shopify sürümü](https://dev.shopify.com/dashboard/239318688/apps/432251994113/versions/1276736536577)

- **Otomatik 7. gün düzeltmesi** için 1 Aralık 2026’daki forum sorusu takip edilir. [Shopify geliştirici forumu](https://community.shopify.dev/t/roadmap-question-edit-delete-or-purge-capabilities-for-app-events-in-shopify-analytics/40236)
- **Sütun etiketleri.** Verili Product tablosu boyutta `Product ad analysis • Product Title`, metrikte `Sales • Product ad analysis` gösterdi. Kaydedip yeniden açınca görünüm sürdü. Shopify’a bu adlandırmanın hangi koşulda uygulandığı ve olay etiketini gizlemenin desteklenen bir yolu olup olmadığı sorulur.
- **Sentetik veri yenileme.** Fırat yeni veri setini sağladığında önce Development’taki mevcut AdsTable sentetik verisi temizlenir. Desteklenen temizleme yolu ve temizliğin sonucu doğrulanır. Sonra yeni set Product ve Channel raporlarına yüklenir.

Kabulde yeni veri setinden beklenen satır, adet ve tutarlar iki raporda karşılaştırılır. Sütun sırası, Gün, açılış tarihi, karşılaştırma, ara toplamlar ve **Boyut ekle** menüsündeki alanlar kontrol edilir. Shopify, metriklerin dayandığı sayısal alanları seçicide ayrıca gösterebilir. Seçici davranışı Development kabulünde gözlemlenir.

Temizlik ve yeni veri gönderimi ayrı işlem adımları olarak izlenir. [Shopify özel metrik tanımı](https://shopify.dev/docs/apps/build/app-events/analytics/toml-configuration#custom-metrics) · [Shopify sürüm oluşturma ve yayın](https://shopify.dev/docs/apps/launch/deployment/deploy-app-versions)

#### 10 ve 11 Aralık 2026 Shopify Development prova sonuçları

| Prova | Shopify Development’ta görülen sonuç | Kanıt |
|---|---|---|
| Conversions, kataloglu Product ve karma Channel | Kataloglu Product ve Channel satırlarında $40 Spend ve $100 Sales. Katalogsuz Channel’da $20 Spend ve $80 Sales. Channel dip toplamı $60 Spend, $180 Sales ve 3 ROAS. | [#467](https://github.com/fyilanli-oss/ads-table-embedded/pull/467) |
| Comparison, Product ve Channel | İki dönemli Sales düşüş sırası −%80, −%60. Dip toplam $130 / $400 ve yuvarlanmış %68 düşüş. | [#471](https://github.com/fyilanli-oss/ads-table-embedded/pull/471) |
| Intent, Product ve Channel | İki dönemin adetleri ve dört geçiş oranı özet satırında göründü. Oranlar her dönemin toplam adetleriyle hesaplandı. | [#475](https://github.com/fyilanli-oss/ads-table-embedded/pull/475) |
| Channel Intent ve Conversions | Bracelets’ta Intent Add to Cart 4, Checkout 2, Purchases 1 ve Checkout-to-Purchase %50. Aynı provada Conversions Quantity Ordered 3. Gönderilmeyen Conversions Purchase ekranda 0 göründü. | [#481](https://github.com/fyilanli-oss/ads-table-embedded/pull/481) · [#482](https://github.com/fyilanli-oss/ads-table-embedded/pull/482) |
| Meta Product Intent | Lotus 7 inceleme, 2 sepet, 1 checkout ve 1 satın alma. Kare Zirkon kontrol satırında oranlar için veri yoktu. | [#482](https://github.com/fyilanli-oss/ads-table-embedded/pull/482) |

**Açık kabul.** Shopify gönderilmeyen bazı toplama ölçülerini `0` gösterdi. Karma satırlarda bu davranış CPC, Sales After Spend ve ROAS toplamlarının yorumunu etkiliyor. Eksik ve doğrulanmış sıfırın görünümü açık. Comparison’da Sales After Spend düşüş sırası, Channel altındaki ürünler ve diğer dönem senaryoları ayrı doğrulanacak. Geçmiş gün kayıtlarının güncellenmesi ve gerçek Meta, Google Ads ve Klaviyo kabulü açık. [#465](https://github.com/fyilanli-oss/ads-table-embedded/pull/465) · [Comparison kabul senaryosu](EXECUTION_PLAN.md#comparison-kabulü--product-ve-channel)

#### 13 Aralık 2026 · Yeni Shopify raporlarının kabul kontrolleri

Aşağıdaki kontroller **bekliyor**. Aynı AdsTable Development mağazasında eski kaydedilmiş Contribution raporu referans alınır. Yeni Product Intent ve Channel Intent, kendi Shopify olay tanımlarıyla kontrol edilir. Eski raporun sorgusu kayıt sırasında değiştirilmez.

| Madde | Prova ve kabul ölçütü |
| --- | --- |
| **2. [Geçmiş Gün Kayıtlarının Güncellenmesi](#geçmiş-gün-kayıtlarının-güncellenmesi)** | [Önceki Development provasında](#adstable-developmentta-rapor-doğrulaması) Product ve Channel raporlarında aynı güne gönderilen −₺20 farkıyla ₺100 → ₺80 ve 1 adet doğrulandı. Yeni Conversions olaylarında aynı deneyi USD ile yap. İlk 100 USD raporda görünür olduktan sonra özgün güne −20 USD farkını gönder. Aynı gün ve aynı satırda 80 USD ve 1 adet görünsün. Bugünün verisi değişmesin. Tekrar işleme toplamı değiştirmesin. Ayrı senaryoda kampanya etiketi değiştiğinde tutar yeni etikete taşınsın ve toplam yalnız bir kez sayılsın. Eski etiketin sıfırla listelenip listelenmediğini kaydet. **Güncellemeleri etkinleştir** düğmesi görünüyorsa etkisini ayrı gözlemle. |
| **3. Rapor kategorisi** | Shopify **Analizler → Raporlar** listesinde daha önce **Satışlar** olarak görülen kaydedilmiş Contribution raporunu aç. Yeni Intent raporlarını kaydedip aynı listede kategorilerini karşılaştır. **Satışlar** veya **Yok** sonucunu ve hangi açma veya kaydetme akışında çıktığını kaydet. Olayın `category` alanı ayrı kaydedilir. |
| **4. Rapor adı** | AdsTable **Reports** sekmesinden iki Intent raporunu aç. Shopify **Kaydet** penceresindeki hazır adı, kullanıcı herhangi bir ad girmeden kontrol et. Beklenen adlar **Product level intent** ve **Channel level intent**. Raporları kaydettikten sonra aynı adlarla **Raporlar** listesinde bul ve yeniden aç. **Yeni keşif** değeri kalıyorsa sonucu kaydet. [Önceki adla kayıt kanıtı](https://github.com/fyilanli-oss/ads-table-embedded/commit/92c682b9d20ed39185cb332d100049c5151f7f7a) · [Mevcut açılış akışı #491](https://github.com/fyilanli-oss/ads-table-embedded/pull/491) |
| **5. Boyut önekleri** | Yeni olaylarda **SKU**, **Product**, **Platform**, **Campaign** ve **Channel** etiketlerini kullan. Sorguda boyut takma adı kullanma. Product sırası **SKU → Product → Platform → Campaign → Channel**. Channel sırası **Platform → Campaign → Channel → SKU → Product**. Her iki raporda başlıkları ilk açılışta ve kaydedip listeden yeniden açınca kontrol et. Başlıklarda olay adı görünmemeli. |

#### Klaviyo mobil mesaj maliyeti · Conversions kabulü

- E-posta, SMS ve WhatsApp satışları, sağlayıcı verisi geldiğinde kendi kanalında gösterilir. Product Conversions satış için doğrulanmış ürün eşleşmesi gerektirir. E-posta mevcut Estimated Spend kuralını kullanır.
- SMS Campaign ve Flow için `text_message_spend` ayrı geliştirmede değerlendirilir. Kanal maliyeti eksikse Spend, Sales After Spend ve ROAS `—` görünür. WhatsApp için doğrulanmış Campaign veya Flow maliyeti gelene kadar aynı kural geçerlidir. Mobil maliyet, güvenilir ürün düzeyi dağıtım anahtarı doğrulanana kadar ürünlere dağıtılmaz.
- **Bekleyen Shopify kabulü.** Product ve Channel Conversions'da satış toplamına giren bir kanalın maliyeti eksikse Sales toplamı korunur, toplam Sales After Spend ve ROAS `—` görünür. Örnek Channel provasında e-posta 100 USD Estimated Spend ile 500 USD, SMS ise maliyet verisi olmadan 200 USD satış getirir. E-posta ROAS'ı 5×, Klaviyo Sales toplamı 700 USD olmalı. Klaviyo toplam ROAS ve Sales After Spend `—` görünmeli. Aynı toplam kuralı WhatsApp ve doğrulanmış ürüne bağlı satış satırlarıyla da kontrol edilir.

#### Raporlama dövizi · Conversions ve Contributions kabulü

- **İlk Reports açılışı.** Mağazanın raporlama dövizi henüz belirlenmemişse kullanıcı dövizi seçer. Kaydetmeden önce seçtiği kodu ve kararın değiştirilemeyeceğini görüp onaylar. Onaydan sonra seçim mağaza başına bir kez kaydedilir. İptal seçim kaydetmez. Yeniden açılışta kayıtlı seçim kullanılır.
- **Tutar ve döviz kodu.** AdsTable, raporlama tutarlarını Shopify'a gönderimden önce seçilen dövize dönüştürür. Önceden USD olarak gönderilmiş değerler yeni dövizle etiketlenmez ve farklı dövizler aynı toplamda birleştirilmez. Shopify'ın yerleşik `money` dövizi yayımlanmış olay tanımı başına sabittir. Mağaza bazlı seçenekler sayısal metrikleri kullanır. [Shopify App Events para alanları](https://shopify.dev/docs/apps/build/app-events/analytics/toml-configuration#declare-money-amounts)
- [ ] **Klaviyo mobil harcama · yeni olay tanımlarından önce.** Campaign ve Flow için SMS ve WhatsApp harcamasını (`text_message_spend`, USD) kaynak döviziyle koru. Bugünkü Dataset yazımı USD dışındaki hesaplarda bu tutarı boş bırakıyor. Mobil tutarı seçilen raporlama dövizine bir kez dönüştür, e-posta plan maliyetinden ayrı dağıt ve Product ile Channel toplamlarını karşılaştır. Kurun kaynağı ve tarihi karara bağlanacak. Kur yoksa tutarı sıfır sayma, eksik toplamı tam harcama gibi gösterme. Gerçek sıfırı koru.
- **Kabul örneği · #507.** TRY provasında e-posta 100 TRY, SMS 24 USD, WhatsApp 18 USD. Aynı gün ve aynı kur için beklenen Spend = 100 TRY + 42 USD × USD/TRY kuru. USD provasında 100 USD e-posta ile toplam 142 USD. İki seviyede Spend, CPC, Sales After Spend ve ROAS sonuçlarını doğrula. Satış ve adetler değişmemeli.
- **Başlık seçeneği.** AdsTable raporu açarken ShopifyQL takma adına seçilen döviz kodunu ekler. Örnek Conversions başlıkları **CPC TRY** ve **Sales TRY**, Contributions başlıkları **Sales TRY** ve **Contribution To TRY**. Başlıklar ilk açılışta, kaydedince ve listeden yeniden açınca kontrol edilir. [ShopifyQL takma adları](https://shopify.dev/docs/api/shopifyql/latest/syntax/from-and-show#as)
- **Currency sütunu seçeneği.** Döviz kodu metin boyutu, tutarlar sayısal metrik olarak gönderilir. Örnek **CPC | Currency** satırı **3,00 | TRY**. Bu seçenek bir ek olay alanı kullanır. Özellikle 15 alanlı Channel Contribution tanımında alan bütçesi kontrol edilir. [Shopify olay sınırları](https://shopify.dev/docs/apps/build/app-events/analytics/toml-configuration#limits)
- **Bekleyen Development kabulü.** İlk seçim, iptal ve tekrar açılış kontrol edilir. İki gösterim seçeneği aynı sentetik tutarla denenir. Conversions ve Contributions Product ile Channel raporlarında dönüşmüş tutar, ara toplam ve kaydedip yeniden açınca görünen döviz doğrulanır. Mevcut USD kararı kabul tamamlanana kadar geçerlidir.

#### EO-07-A · Product Intent, Contributions ve Comparison denetim girdileri · 19 Aralık 2026

Her raporun sırası geldiğinde iki denetçi bulgularını birbirinden bağımsız olarak tamamlar. Ardından bulgular aşağıdaki maddelerle karşılaştırılır. Bu liste denetimin kapsamını sınırlamaz. Açık kutular geliştirme veya kabulün tamamlandığını göstermez. [#525](https://github.com/fyilanli-oss/ads-table-embedded/pull/525) yalnız Conversions takibidir.

##### Product Intent

- [ ] Son adımda **Purchase** korunur. Quantity Ordered satın alma sayısı yerine kullanılmaz. Klaviyo’da aynı gün, mesaj ve ürün için aynı sipariş bir kez sayılır.
- [ ] **Click-to-Purchase Rate** bağlantısını kontrol et. Oran Purchase / Click olarak hesaplanır ve yüzde gösterilir. Click eksik veya sıfırsa oran `—` kalır.
- [ ] Klaviyo Campaign ve Flow için Email, SMS ve WhatsApp’ı ayrı ayrı incele. Click, Add to Cart, Checkout, Purchase ve dört geçiş oranını ürün satırından rapora kadar kontrol et.
- [ ] MMS’in Klaviyo tarafından SMS kapsamında raporlanıp raporlanmadığını doğrula. Ayrı bir MMS kırılımı varsayma.
- [ ] **Unknown Product** satırı gösterilmez.

##### Product Contributions

- [ ] Sadeleştirilmiş **Contribution Roles** düzeninde Contribution From ve Contribution To yönlerini, **Related Product**, **Quantity Ordered (From)** ve **Quantity Ordered (To)** ile birlikte kontrol et.
- [ ] Klaviyo Campaign ve Flow’da tanıtılan ürün bilinmediğinde **Indirect** kuralını koru. Satılan ürün biliniyorsa onu koru. Bilinmeyen ürünü Related Product olarak tahmin etme.
- [ ] **Unknown Product** bağımsız bir ürün satırı olarak gösterilmez. Tanıtılan ürünün bilinmemesi ile satılan ürünün bilinmemesini ayrı değerlendir.

##### Product Comparison

- [ ] Kaynak **Conversions Dataset**. Her ürün tek satırda, **Meta**, **Google Ads** ve **Klaviyo** yan yana sütunlarda gösterilir.
- [ ] Seçilebilir beş metrik **Quantity Ordered, Sales, Spend, CPC ve ROAS**. Click, CPC hesabında kullanılır. Purchase ve Click ayrı seçim olarak sunulmaz.
- [ ] **Unknown Product** dahil edilir. Aynı satışı iki kez saymadan her sağlayıcının ilgili kapsamdaki Sales dip toplamını koru.
- [ ] Platform ve ürün bazında ROAS için Sales ve Spend’in, CPC için Spend ve Click’in birlikte bulunduğu satırları kullan. İlgili toplamları böl. Spend’i eksik satışlar Sales içinde kalır, ROAS’ı yükseltmez. Hesaplanamayan değer `—`, doğrulanmış sıfır `0` olarak korunur.

#### Product Comparison · Kaynak ve açık metrik kapsamı

**Tarihsel inceleme.** Aşağıdaki yedi seçenekli öneri ve Purchase alan bütçesi önceki değerlendirmeyi kaydeder. Güncel denetimde yukarıdaki beş metrik esas alınır.

- **Karar.** Shopify Analytics'teki Product Comparison kendi Product App Event tanımını kullanır ve mevcut Conversions Dataset'inden beslenir. Ürün başına bir satır gösterilir. Meta, Google Ads ve Klaviyo ayrı sütunlardır. Kullanıcının seçtiği metrik aynı üç sütunda gösterilir. Dataset'te platform boyut olarak kalır. İki dönem arasındaki değişim incelemesi Trends kapsamında değerlendirilir.
- **İncelenecek metrikler.** Quantity Ordered, Sales, Spend, Click, ROAS, CPC ve Purchase. ROAS ile CPC, seçilen dönemde her platformun toplam Sales, Spend ve Click değerlerinden hesaplanır. Eksik veri `—` kalır. Doğrulanmış sıfır korunur. Purchase satın alma olayı, Quantity Ordered ürün birimi olarak gösterilir.
- **Purchase kaynak kontrolü.** Meta ürün satış kaydında satın alma olayı sayısı vardır. Klaviyo ürün satış kaydında doğrulanmış ürün ve kanal eşleşmesiyle satın alma olayı sayısı vardır. Mevcut rapor kodu bu Klaviyo sayısını `intentPurchase` alanında taşır. Google PMax ve Shopping Product Conversions ürün birim adedini `quantityOrdered` olarak taşır ve `purchase` boş kalır. Google Product Purchase hücresi `—` görünür. Ürün birim adedi ve Channel Purchase toplamı bu hücreyi doldurmaz. [Meta ve Klaviyo ürün kaynakları](../app/lib/reporting/meta-klaviyo-conversions.server.js) · [Google ürün kaynağı](../app/lib/reporting/google-product-conversions.server.js)
- **Alan bütçesi açık.** Product Title ve üç platform için Quantity Ordered, Sales, Spend ve Click toplam 13 olay alanı kullanır. Üç Purchase alanıyla toplam 16 olur. Yalnız mevcut Meta ve Klaviyo Purchase kaynaklarına iki alan ayırmak 15 alanı doldurur. Bu seçenek Google Purchase, ayrı Currency boyutu veya başka bir ürün alanı eklenmeden önce yeniden değerlendirilir. Olay yerleşimi kesinleşene kadar Add to Cart ve diğer metriklerin kapsamı açık kalır. [Shopify App Events sınırları](https://shopify.dev/docs/apps/build/app-events/analytics/toml-configuration#limits)
- **Bekleyen Development kabulü.** Yedi metrik seçeneği, ürün başına tek satır, üç platform sütununun gösterimi ve kaydedilip yeniden açıldığında düzenin korunması denenir. Purchase provasında ürün birim adedi ile satın alma olayı sayısı farklı değerler taşır. Google Purchase hücresinin eksik veriyi gösterdiği ayrıca doğrulanır.

#### Shopify Ad Spend · Araştırma notu

- [ ] Development'ta bir kampanyanın bir günlük Ad Spend tutarının Shopify'a kaydedilip kaydedilmediğini ve yerleşik pazarlama raporunda hangi kampanya satırında göründüğünü ayrı ayrı doğrula. Harcama kaydedilir ancak hedef satırda görünmezse, Shopify Net Sales ve Ad Spend'i ayrı bir Shopify Analytics raporunda birlikte sorgulamayı dene. Bu kayıt araştırma kapsamındadır. [Marketing Engagement API](https://shopify.dev/docs/api/admin-graphql/latest/mutations/marketingengagementcreate) · [ShopifyQL pazarlama harcaması](https://shopify.dev/docs/api/shopifyql/latest/schemas/marketing/marketing_engagements)

### Sağlayıcı ürün ve Cross-sell verisinin doğrulanması

Meta, Google Ads ve Klaviyo için Shopify Product ve Channel raporlarını besleyen veride güvenilir en alt analiz seviyesi belirlenir. Reklamı yapılan ve satılan ürünün doğrulanmış Shopify ürün kimlikleri, sağlayıcının gösterdiği etkileşim, satış adedi ve satış tutarı kaynak kanıtıyla karşılaştırılır.

Etkileşim alan ürünün satın alınmadığı ve başka ürünlerin satıldığı senaryo ile etkileşim alan ürünün başka ürünlerle birlikte satın alındığı senaryo sağlayıcı bazında doğrulanır. Mevcut kanıt yeniden kullanılır. EO-06-E gerçek sağlayıcı kanıtlarını toplar. Sonuçlar EO-07-F’deki gerçek sağlayıcı kabulünde onaylanır. Eksik eşleme veya desteklenmeyen ilişki, doğrulanmış satış ya da sıfır olarak yayımlanmaz.

### Settings’ten rapor açma · EO-07-A analist özeti

2 Aralık 2026 ürün sahibi kararı. EO-07-A’daki sütun etiketi öneki çözüldüğünde AdsTable’ın sağ üstüne **Home Page | Reports | Settings** sekmeleri eklenir. Home Page boş kalır, mevcut iki rapor bağlantısı Reports altında sunulur, Settings ekranı ve ayar akışları korunur. Aşağıdaki özet mevcut Settings bağlantılarını kaydeder. [EO-07-A kararı](EXECUTION_PLAN.md#eo-07-a--adstable-sekmeleri-2-aralık-2026)

- Amaç, mağaza sahibinin AdsTable Settings’te bir rapor seçip Shopify Analizler’de hazır sorguyu açması ve kendi mağazasında kaydetmesidir. Mevcut Settings sayfasının başında **Reports** bölümü, **Product level ad analysis** ve **Channel level ad analysis** bağlantıları ve **Open a report in Shopify Analytics, then select Save to add it to your reports.** metni görünür.
- Masaüstünde ve mobilde `s-section` içinde blok yönünde `s-stack`, `s-paragraph` ve `s-link` kullanılır. Bağlantılar `href` ve `target="_top"` ile App Bridge üzerinden etkin mağazanın Shopify Admin’ine gider. Tek rapor listesine türev eklemek, ilgili temel olay kaynağını kullanan sorgu dosyası ve bağlantı eklemekle yapılır.
- Başlangıç, iki bağlantının görünmesidir. Bağlantı açıldığında yükleme, veri yok, hata, kaydetme ve vazgeçme durumlarını Shopify yönetir. Settings ek bir yükleme, modal, yeniden deneme veya yeniden yetkilendirme akışı başlatmaz. Kullanıcı vazgeçerse kaydedilmiş rapor oluşmaz. Mevcut bağlantı ve OAuth akışları kapsam dışındadır.
- Shopify’ın `Yeni keşif` bağlantısı Development’ta `/analytics/reports/explore` yoluna açıldı. URL’ye `ql` ile verilen yerleşik bir satış sorgusunun önceden dolduğu ve **Kaydet** eylemini gösterdiği 2 Aralık 2026’da kaydetmeden doğrulandı. Bu URL davranışının, iki yeni olay şeması kullanılabilir olduktan sonra her iki gerçek sorguyla da doğrulanması gerekir. [Polaris Link](https://shopify.dev/docs/api/app-home/latest/web-components/actions/link) · [App Bridge Navigation](https://shopify.dev/docs/api/app-home/latest/apis/user-interface-and-interactions/navigation-api) · [Shopify rapor kaydetme](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/custom-reports/create-custom-explorations)
- Kabulde masaüstü ve en az 320 px gerçek mobil Shopify Admin’de iki bağlantı açılır, doğru mağaza ve sorgu doğrulanır, boş ve veri bulunan durumlar gözlemlenir, kaydetme ile vazgeçme kontrol edilir. Yeni olay tanımları hazır olmadan Settings bağlantıları mağazaya yayımlanmaz. AdsTable için yeni izin talep edilmez. Kullanıcının rapor kaydetme yetkisini Shopify uygular.

## 8 Aralık 2026 · Katalog kullanımının raporlara yansıması

Conversions kayıtlı faktları, Contribution kendi yayın makbuzuna bağlı faktları okur. İki rapor aynı katalog kanıtı kuralını uygular ve satış tutarını kendi okuma kapsamından alır.

| Kanıt | Rapor davranışı |
| --- | --- |
| Doğrulanmış katalog kullanımı | Katalog akışı kullanılır. Ürün kırılımının boş gelmesi katalog durumunu değiştirmez. |
| Doğrulanmış katalogsuz kayıt | İlgili Channel için Product `Unknown` ve yalnız Sales. Contribution'da iki ürün alanı `Unknown` olur. Aynı Channel satışları ürün satırı olarak yeniden sayılmaz. |
| Eksik veya çelişkili kanıt | Katalog durumu belirsiz kalır. Conversions eldeki Sales tutarını korur ve katalogsuz olarak işaretlemez. Contribution'ın mevcut doğrulanmış ürün satış akışı korunur. |

İzole provada aynı güne ait doğrulanmış reklam faktının `provenance.catalog_evidence` alanı kullanılır. Beklenen sağlayıcı kanıtı Meta için `meta_ad_configuration`, Google Ads için `google_ad_product_data` ve katalog kullanımı için açık boolean değerdir. Alanın eksikliği katalogsuzluk kanıtı sayılamaz. Google'da Campaign düzeyindeki gözlem ancak aynı gün için bütün Channel kayıtlarının kapsamını doğruluyorsa kullanılabilir. Kapsam dışı veya tarihsel olarak bağlanamayan kanıtlar boş kalır.

Dataset katalog kanıtını satırın kaynak sayfasına ve özgün rapor gününe bağlar. Meta'nın mevcut ürün kırılımında doğrulanmış gösterimler, aynı reklam ve gün için katalog kullanımını kanıtlar. Google'ın tarihli PMax satırındaki Merchant Center kimliği feed bağlantısını ve Shopping/PMax ürün gösterimi ürün verisinin kullanımını kanıtlar. Bugünkü kampanya ayarı geçmiş güne taşınmaz. Kanıt, Dataset'in native satır anahtarını değiştirmez.

Katalogsuzluk okuması sentetik yanıtlarla denenir ve normal refresh akışında kapalıdır. Meta'da basit video veya bağlantı reklamının ayarları aynı hesaba, kampanyaya ve reklam setine ait olmalı, tarih kontrollerini geçmeli, katalog referansı içermemeli ve ürün uzantısı açıkça kapalı olmalıdır. Google Search'te kampanya ve gün için `ad_using_product_data=false` satırının gösterimleri reklam satırlarının toplamını karşılamalıdır. Gerçek reklam kanıtları EO-06-E’de toplanır ve EO-07-F’de kabul edilir. Shopify App Events tanımı, Sales-only satırında adet, katkı tutarı ve rol alanlarının gönderilmemesine izin vermelidir. Mevcut yayımlanmış tanımın uyumu Development'ta ayrıca doğrulanır.

### 13 Aralık 2026 · Product Intent katalog koşulu

Meta Product Intent aynı gün, kampanya ve reklam için tamamlanmış Dataset katalog kanıtı ister. Google Product Intent yalnız tamamlanmış, o güne ait olumlu katalog kanıtı taşıyan Shopping veya PMax ürün satırlarını gösterir. Aynı kampanya ve gün için açık katalog dışı kanıtı varsa Product Intent satırı elenir. Google’ın mevcut Channel Intent projeksiyonu ayrı tutulur. Shopify gönderimi, yeni migration ve canlı ortam işlemi bu değişikliğin kapsamında yer almaz.

### 13 Aralık 2026 · Klaviyo Product Intent satın alma sayısı

Campaign ve Flow için mevcut Ordered Product olayları, aynı Dataset günü ve doğrulanmış mesaj + sipariş + ürün kapsamında bir kez sayılır. Kararlı olay sırasından yalnız bir satır katkı verir. Aynı ürün ve mesaj grubunda sipariş kimliği eksikse veya kaynak kısmi ise Purchases gözlemi üretilmez. OrderId sadece kaynak projeksiyonu sırasında kullanılır. Dataset ve Shopify olay taslağı yalnız sayıyı taşır. Tarihsel Dataset satırları sayım kanıtı gelene kadar Purchases açısından boş kalır. Quantity Ordered, Channel Intent ve diğer sağlayıcıların sorgu alanları korunur.

Yerel SQL `20261213093708_eo07a_klaviyo_product_purchases.sql` mevcut mağaza kapsamlı rapor fonksiyonunda sayıyı açar. İzole PostgreSQL provasında tarihsel boş satır, üç birim ve bir satın alma, geçersiz değer ve sağlayıcının reddi ve anonim erişimin engellenmesi doğrulandı. Canlı migration ve Shopify gönderimi yapılmadı. 13 Aralık 2026 resmî kaynakları. [Klaviyo Shopify verileri](https://help.klaviyo.com/hc/en-us/articles/115005080447) · [Supabase migration](https://supabase.com/docs/guides/deployment/database-migrations)
