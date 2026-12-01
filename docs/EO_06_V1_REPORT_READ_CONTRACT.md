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

### EO-05 · Refresh ve Dataset

| Alt paket | Önerilen değişiklik |
|---|---|
| **05-A · Zamanlayıcı ve iş emri** | Korunur. Kapanmış günün mevcut refresh'i, sağlayıcı kota ve yetki kontrolleri ve mağaza başına tek hat kuralı devam eder. Shopify yayınının başlangıç kanıtı doğrulanmış Dataset makbuzudur. Shopify gönderimi mevcut iş emrinin kapanışını bekletmez. Çoklu hat geliştirmesi mevcut karara göre EO-08 sonrasında yeniden ele alınır. |
| **05-B · Dataset, kur ve kaynak geçmişi** | Korunur. Dataset V2, kaynak kanıtı, doğrulanmış eşleme, kur ve saklama kuralları AdsTable'da kalır. Ayrı bir Shopify gönderim şeması yalnız raporun ihtiyacı olan alanları dışarı verir. Klaviyo harcamasını ürüne dağıtma V1 kapsamına girmez. |
| **05-C · Olgunluk ve kesinleşme** | Korunur. Kapanmış gün ilk başarılı okuma ve yedi gün sonra bir tam ikinci okuma kuralına tabidir. Sağlayıcıların olgunluk ve atıf anlamları burada kalır. Düzeltilen tutarın Shopify'a yansıması EO-06-D/E'de ele alınır. |
| **05-D · İlk yükleme ve uzlaştırma** | Korunur. Kaynak → Dataset uzlaştırması, fiziksel yazım doğrulaması, tekrar işleme ve checkpoint burada kalır. Shopify teslimi için ayrı gönderim ve görünürlük kanıtı EO-06-E'de izlenir. |
| **05-E · Operasyonel izleme** | Genişler. Sağlayıcı ve Dataset durumu ile Shopify gönderim kuyruğu, gecikme, kabul ve raporda görünme durumu ayrı ölçülür. Shopify gönderimi ayrıca uygulama kotasını tükettiği için bu yük EO-08'de ölçülür. |

### EO-06 · Rapor kuralları ve Shopify'a veri yayını

| Alt paket | Önerilen değişiklik |
|---|---|
| **06-A · Formül motoru** | KPI, ROAS, CPC/CPS ve harcama dağıtımı V1 dışındaki mevcut karar olarak kalır. Shopify geçişi bunları geri getirmez. Satış adedi, tutar ve para birimi doğruluğu 05-B ve 06-B/E kapsamında kalır. |
| **06-B · Sorgu, filtre, dönem** | Yönü değişir. Altı ShopifyQL tanımı tarih, ürün/kanal, satış ve katkı gruplaması ve toplamlar için esas teslim olur. İki Analysis tablosu ve Sales karşılaştırma grafikleri için kabul edilmiş ayarlar korunur. Standart tablolardaki kendi yüzde hesabımız ile satır satır özel Compare V1 teslimine girmez. Kaynak gün ve karşılaştırma kanıtları saklanır. |
| **06-C · BFF/API ve DTO** | Kapsam küçülür. Eski üç ekranı beslemek için yeni BFF/DTO genişletmesi V1'den çıkar. Mevcut Compare API ve kanıtı eşlik kontrolünde kullanılabilir. Teknik tüketici bulunmadığı doğrulanırsa kaldırma ayrıca değerlendirilir. |
| **06-D · Veri durumu ve güncellik** | Genişler. Eksik, kısmi, desteklenmeyen ve gerçek sıfır ayrımı korunur. Kaynağın tamamlanması, Shopify'ın isteği kabul etmesi ve raporun güncel satırı göstermesi ayrı durumlar olarak kaydedilir. Yedi günlük değişiklik özgün satış gününe bağlanır. |
| **06-E · Teknik kabul** | Genişler. Mevcut mağaza ayrımı ve satış sayımı testlerine PR #425'teki altı sorguyu ve PR #426'daki dönüşümü bağla. Üretim şeması ve gönderici, SKU/ad kaynağı, katkı kanıtı, para birimi, tekrar gönderim, düzeltme ve raporda doğrulamayı ayrı açık maddeler olarak ekle. İlk 100 → 80 Development provası bu işin kanıtıdır. Gerçek mağaza ve entegrasyon kabulü EO-08'de kalır. |

### EO-07 · Müşterinin rapora erişimi

| Alt paket | Önerilen değişiklik |
|---|---|
| **07-A · Settings** | Korunur. AdsTable'ın doğrudan Settings açması ve mevcut bağlantı/gizlilik akışları kalır. Hazır rapor girişinin burada olup olmayacağı müşteri teslimi ve Shopify review kararıyla belirlenir. |
| **07-B · Funnel App Home** | V1 geliştirme listesinden çıkar. Eski Funnel/Table, Summary/Daily ve özel Dashboard grafikleri için yeni arayüz yapılmaz. Shopify'da kabul edilen Sales, Breakdowns ve Analysis raporları V1 sunumunu belirler. Bu raporların karşılamadığı eski Funnel işlevleri V1 kapsamının dışında olarak kayda girer. |
| **07-C · Sağlayıcının en alt analiz seviyesi** | Korunur, kapsamı Shopify raporundaki kanıta odaklanır. Meta, Google ve Klaviyo için gerçek ürün, Channel, Direct ve Cross Sell kanıtı gerekir. Sentetik kanıt, gerçek sağlayıcı kabulü sayılmaz. Indirect ve kanal katkısı yalnız mevcut kanıttan üretilebilir. |
| **07-D · Ayrı Ad Analysis arayüzü** | Kapsamı değiştirilir. Eski özel sıralama ekranı, detay modalı ve gömülü grafik yapımı V1'den çıkar. Bu alt paket müşteri mağazasındaki Product/Channel için iki Analysis, iki Sales ve iki Breakdown raporunun kurulumu, Raporlar listesinden erişimi, Satışlar kategorisi ve kart düzeni için kullanılır. Teslim yöntemi henüz ürün kararıdır. |
| **07-E · Attribution Differences** | V1 geliştirme listesinden çıkar ve ertelenmiş karar olarak izlenir. Yeni paket numarası bu çalışmada atanmaz. Kesin sipariş Overlap'i ayrı açık konudur. |
| **07-F · Masaüstü, mobil ve erişilebilirlik** | Korunur ve hedefi değişir. Settings ve müşteri hesabında raporu ilk açma, kaydetme ve Raporlar listesinden tekrar açma akışı kabul edilir. Masaüstü ve mobilde hangi işlemlerin kullanılabilir olduğu ile rapor ve kart davranışları ayrı kaydedilir. |

### EO-08 · Eşlik, geri alma ve review

| Alt paket | Önerilen değişiklik |
|---|---|
| **08-A · Sınırlı taşıma provası** | Korunur. Var olan veri/token taşıma provası devam eder. Shopify tarafındaki ilk yayın tarih aralığı ve daha eski günlerin ne kadar geriye alınabileceği ayrıca kanıtlanır. |
| **08-B · Sağlayıcı, Dataset, API ve rapor eşliği** | Genişler. Üç sağlayıcının gerçek kaydını, AdsTable Dataset'ini ve Shopify'da görünen altı raporu karşılaştır. SKU, adet, iki tutar, katkı yönü, para birimi, mağaza ayrımı, eksik/gerçek sıfır ve yedinci gün düzeltmesi kontrol edilir. Rapor kartındaki tutar sırası müşteriye teslim edilen davranış olarak ayrıca kontrol edilir. |
| **08-C · Hata ve geri alma** | Genişler. Mevcut yedekleme, silme ve geri yükleme kanıtına Shopify kotası/kesintisi, geciken görünürlük, mükerrer olay, kayıp yanıt ve güvenli düzeltme eklenir. Shopify'a gönderilmiş veri için hangi düzeltme/silme yeteneklerinin kullanılabildiği kanıtlanır. |
| **08-D · Müşteri kurulumu ve review kabulü** | Genişler. AdsTable'ı yeni kuran müşterinin kendi mağazasında altı hazır rapora nereden ulaştığını ve Raporlar listesine nasıl kaydettiğini kayda al. Mağaza kullanıcısı yetkileri, Shopify'ın desteklediği akış, listeleme vaadi ve inceleme adımları birebir eşleşir. Review'a hazır olma kararı için insan onayı mevcut kapıda kalır. |

### Gerçek Shopify gönderimine geçmeden önce

- Shopify App Events koşulları olayın uygulamadaki gerçek faaliyeti doğru yansıtmasını, gerekli veri haklarının bulunmasını ve izin verilmeyen kişisel verinin gönderilmemesini ister. Üç harici sağlayıcıdan gelen atfedilmiş satışların hangi olay ve alanlarla gönderilebileceği, geçmiş gün farkının nasıl temsil edileceği ve mağaza silme isteğinde ne olacağı canlı gönderimden önce doğrulanmalıdır. [App Events API koşulları](https://www.shopify.com/legal/app-events-terms)
- Shopify API her istekte bir olay alır ve `202 Accepted` raporda görünme kanıtı değildir. Uygulama kotası ve Shopify'da raporu görünür kılan işlem süresi ayrı ölçülmelidir. [App Events API](https://shopify.dev/docs/api/app-events/latest) · [Analizler'e işleme](https://shopify.dev/docs/apps/build/app-events/analytics)
- Shopify'ın güncel belgesinde App Events boyut kırılımı 730 günle sınırlıdır. Üç yıllık AdsTable kaynak ve rapor saklama kararı ayrı bir yükümlülüktür. Müşteriye Shopify'da sunulan tarih aralığı belirlenirken bu fark hesaba katılır. [Shopify sorgu ve saklama sınırları](https://shopify.dev/docs/apps/build/app-events/analytics)

### Ana plana işleme sırası

1. EO-05'in 26 adımlık kaydını, sentetik refresh kanıtlarını ve mevcut açık gerçek mağaza maddelerini koru. Shopify gönderim sınırını EO-05 ve EO-06 arasında çapraz bağla.
2. EO-06 altında PR #425 ve #426'yı ayrı kanıtlar olarak bağla. Gönderim ve düzeltme kabulü tamamlanana kadar teknik paketi açık izle.
3. Raporlara erişim yöntemi onaylandığında EO-07-B'yi V1 dışı, EO-07-D'yi yeni kapsam, EO-07-E'yi ertelenmiş olarak işaretle. Eski arayüz sözleşmesini tarihçede koru ve yeni kabul listesine çapraz bağla. EO-07-C'deki gerçek kaynak kanıtlarını yeni rapor teslimine bağla.
4. EO-08'in eşlik, geri alma ve review kontrol listelerini aynı kararla güncelle. Rapor ve uygulama yetkisindeki farkı gerçek mağazanın kabul kaydında göster.

### Bu teslimin sınırı

Rapor satırı dönüşümü mevcut yayımlanmış satış okumasının alanlarını kullanır. Önceden doğrulanmış SKU bağı ve rapor yönü girdi olarak gelir. SKU kaynağı, Indirect ve kanal katkısı kararı burada üretilmez. Quantity Ordered/Sales ile Quantity Contributed To/Contribution To değerleri ayrı kalır. Eksik alan boş kalır. Tutar bildirilen para biriminin en küçük birimine kayıpsız çevrilemiyorsa veya adet kesirliyse dönüşüm sessizce yuvarlamaz. Bu dilim bir App Events isteğini veya bir zamanlayıcıyı başlatmaz.

Dört grafik ve iki tablonun Development sorguları ayrı [PR #425](https://github.com/fyilanli-oss/ads-table-embedded/pull/425) altında bulunur. Bu iki teslimin EO-06 kanıtı olarak bağlanması, rapor teslim yönteminin EO-07'deki ürün sahibi kararı ve EO-08'deki gerçek mağaza kabulüyle birlikte ana tabloya işlenmelidir.

Shopify, para alanında olayın para biriminin şemada tanımlanmasını ve değerlerin en küçük para birimi cinsinden tam sayı gönderilmesini ister. App Events veriyi sorgulanabilir yapar. Hazır raporları mağazanın Raporlar listesine otomatik kaydeden bir yol bu kaynaklarda doğrulanmadı. 30 Kasım 2026. [App Events in Analytics](https://shopify.dev/docs/apps/build/app-events/analytics) · [ShopifyQL API](https://shopify.dev/docs/apps/build/shopifyql/graphql-admin-api)

### Dataset’ten Product ve Channel satırlarına

1 Aralık 2026. İlk dönüşüm kodu Product ve Channel olaylarını doğrulanmış Dataset satırından üretir.

- Her satış Product ve Channel’da bir kez Contribution From olarak Sales ve Quantity Ordered değerlerini artırır. Doğrulanmış Cross Sell, Product’ta reklamı yapılan ürün altında ayrıca Contribution To üretir. Bu satır Sales’e ikinci kez eklenmez.
- Channel’da Cross Sell için tek doğrulanmış hedef yerleşim varsa Same Channel, Other Channels in Campaign veya Other Channels in Other Campaigns gösterilir ve Contribution To kaydı oluşur. Hedef belirsizse Contribution From satırı ve satış tutarı korunur. İlişki Unknown görünür. Non Advertised Products için tam yerleşim kanıtı gerekir.
- Kaynakta reklamı yapılan ürün yoksa Advertised Product Unknown ve Sales Roles Indirect gösterilir. Kaynakta belirtilen bir ürünün doğrulanmış Shopify eşlemesi yoksa yayın bekler.
- Doğrulanmış ad ve SKU bağı kullanılır. Ad kanıtı eksikse mevcut ürün kimliği gösterilir, SKU alanı boş kalır. Kesirli adet, gerekli ölçünün eksikliği ve mevcut TRY olay şemasıyla uyumsuz para birimi yayını bekletir. Bu veriler yuvarlanmadan korunur.

Ölçü alanları ve veri sınırları 1 Aralık 2026’da Shopify belgelerinden kontrol edildi. [Shopify App Events API](https://shopify.dev/docs/api/app-events/latest)
