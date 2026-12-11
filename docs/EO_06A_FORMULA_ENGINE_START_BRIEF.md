# EO-06-A formül motoru başlangıç notu

**V1 kapsam kararı ve EO-06-A kapanışı · 24 Kasım 2026.** Fırat ile alınan karara göre KPI’lar, metrik hesaplamaları ve maliyetlendirme V1’de yer almayacaktır. EO-06-A, V1 kapsamından ertelenerek kapatıldı. Aşağıdaki başlangıç notu önceki kapsamı belgeler.

**Başlangıç 22 Kasım 2026.** İlk iş, kanonik Dataset'ten gelen girdilerle formüllerin hangi toplamlar üzerinden hesaplanacağını ve sentetik örneklerde beklenen sonuçları belirlemek. [Ana sözleşme](../contracts/a6-eo-implementation-master-v1.json#eo06a_start_2026_11_22) · [Paket sırası](A6_EO_IMPLEMENTATION_MASTER_TABLE.md#eo-06--formül-sorgu-ve-aynı-origin-bffapi)

| İş | Başlangıç kapsamı |
|---|---|
| KPI | Uygun yaprak satırlarının pay ve paydasını önce ayrı ayrı topla. CPC ve ROAS dahil oranları toplamların üzerinden hesapla. CPS, gelir ve gelir marjı için kullanılan satış kapsamını ve girdileri kabul örneklerinde belirt. |
| Para birimi | Aynı para birimindeki veya doğrulanmış dönüşümle aynı para birimine çevrilen tutarları kullan. Eksik kur, eksik girdi ve sıfır payda için beklenen sonucu ayrı kaydet. |
| Klaviyo maliyeti | Mevcut tahmini maliyet kaydı üzerinden dağıtımın girdilerini, uygun satırlarını ve tutar korunumu örneğini tanımla. Ham sağlayıcı harcaması ile hesaplanan dağıtım ayrı izlenir. |
| Sentetik kabul | Sabit demo girdilerinden beklenen sonuçları yeniden hesapla. Farklı ağırlıktaki satırlar, çifte sayım, sıfır payda, eksik değer, kur eksikliği ve maliyet dağıtımı için örnek hazırla. |

İlk kabul çıktısı, formül başına **girdi, toplama kapsamı, sonuç ve eksik veri davranışını** gösteren bir tablodur. Desteklenmeyen, eksik, kısmi, eski ve gerçek sıfır durumları korunur. Sorgu ve filtreler EO-06-B, API yanıtları EO-06-C kapsamındadır. [Dataset girdileri](EO_05B_DATASET_STORAGE.md) · [Sabit sentetik referans](A6_EO_DEMO_FIXTURE_EXPORT_REFERENCE.md)

### İlk sentetik formül örneği

Aynı dönemin iki uygun yaprak satırı aynı para birimindedir. İlk satırda 40 TL harcama, 10 tıklama ve 120 TL atfedilen gelir, ikinci satırda 60 TL harcama, 30 tıklama ve 80 TL atfedilen gelir var.

| Formül | Girdi | Beklenen sonuç |
|---|---|---:|
| CPC | 100 TL toplam harcama ÷ 40 toplam tıklama | 2,50 TL |
| ROAS | 200 TL toplam atfedilen gelir ÷ 100 TL toplam harcama | 2,00 |

Bu örnek toplama sırasını sabitler. Satış adedi veya gelir tanımı sağlayıcılar arasında değişiyorsa, aynı toplamda kullanılabilecek girdiler ilgili kabul örneğinde açıkça tanımlanır.

## Kampanya ve rapor senaryoları

**6 Aralık 2026 · Analiz kaydı.** Klaviyo Product kapsamı 7 Aralık 2026’da eklendi.

| Platform · Kampanya | Seviye | Impressions | Clicks | Spend | Purchase | Sales | Sold Product |
|---|---|---|---|---|---|---|---|
| Meta · Katalog | Channel | Var | Var | Var | Var | Var | Product kırılımında |
| Meta · Katalog | Product | Var | Var | Var | Var | Var | 30 Kasım Lotus örneğinde doğrulandı |
| Meta · Katalog dışı, koleksiyon veya ana sayfa linki | Channel | Var | Var | Var | Var | Var | Reklam toplamından okunamıyor |
| Meta · Katalog dışı, koleksiyon veya ana sayfa linki | Product | Açık | Açık | Açık | Açık | Açık | Doğrulanmadı |
| Meta · Katalog dışı, doğrudan ürün linki | Channel | Var | Var | Var | Var | Var | Reklam toplamından okunamıyor |
| Meta · Katalog dışı, doğrudan ürün linki | Product | Açık | Açık | Açık | Açık | Açık | Doğrulanmadı. Benzer reklam örneği bekleniyor. |
| Google · Merchant bağlı PMax | Channel | Var | Var | Var | Var | Var | Ürün satırı doğrulanmış tekil Asset Group bağıyla eşlenebilir |
| Google · Merchant bağlı PMax | Product | Var | Var | Var | Bağlanacak | Var | Var |
| Google · Shopping | Channel | Var | Var | Var | Var | Var | Ad Group ürün verisinde var |
| Google · Shopping | Product | Var | Var | Var | Bağlanacak | Var | Var |
| Google · Search | Channel | Var | Var | Var | Var | Var | Ad Group ürün verisinde var |
| Google · Search | Product | — | — | — | Var | Var | Var |
| Klaviyo · Campaign / Flow | Channel | — | Var | Tahmini maliyet | Var | Var | Shopify Ordered Product kaydında var |
| Klaviyo · Campaign / Flow | Product | — | — | — | Var | Var | Shopify Ordered Product kaydında var |

**Tabloyu okuma.** “Var” ilgili kaynak kapsamını gösterir. “Açık” için doğrulanmış örnek beklenir. “—” ilgili rapor seviyesinde gösterilecek doğrudan bir girdi bulunmadığını belirtir. Ürün kimliği ayrı sütunda, çözülmüş Shopify ürün eşlemesi ise ayrı doğrulama olarak izlenir.

- **Meta katalog.** 30 Kasım 2026 Zey&Rose testinde ürün kırılımında Lotus (`47047621214255`) ve 1.299,90 TRY satın alma değeri görüldü. Ürün bazında harcama da geldi. Aynı satırdaki tıklama toplamı hangi tıklamanın Lotus satışına dönüştüğünü kanıtlamaz. Advertised Product → Sold Product bağı ve Cross-sell açık. [Ürün sorgusu](../app/lib/providers/meta-reporting.server.js#L404-L414)
- **Meta katalog dışı.** Koleksiyon linkiyle tek bir Advertised Product belirlenemez. Doğrudan ürün linki Shopify'da tek ürüne eşlenirse Advertised Product belirlenebilir. Mevcut sorgu URL eşlemesi yapmıyor. Sold Product için ayrı kanıt gerekir. Shopify'ın Meta kanalı Purchase olayını gönderir. Bu olayın ürün kimliğini katalog dışı reklam raporunda okuyabildiğimiz doğrulanmadı. Örnek reklam olduğunda mevcut ürün kırılımında aynı ürün satırındaki kimlik, satın alma ve tutar kontrol edilir. [Shopify veri paylaşımı](https://help.shopify.com/tr/manual/promoting-marketing/analyze-marketing/meta-data-sharing)
- **Google PMax.** Ürün ve satış satırları doğrulanmış tekil geçmiş üyelik üzerinden Asset Group'a bağlanır. Kaynak eşleme ve ön yazım testi mevcut. Kayıtlı Dataset dönüşümünde PMax ürün satırına bu bağın yazılması ayrı bir açık nokta. [Eşleme testi](../tests/google-pmax-source-links.test.js#L39-L47) · [Kayıtlı Dataset dönüşümü](../app/lib/providers/stored-dataset-projection.server.js#L121-L137)
- **Google Search.** Ana sayfaya veya koleksiyona giden örnekte Advertised Product yok. Sold Product, Ad Group düzeyindeki ürün satış kaydından gelir. Product raporundaki Purchase karşılığı Quantity Ordered için `units_sold`, Sales için `revenue_micros` okunur. PMax ve Shopping Product Purchase bağlantısı ayrı iş olarak açık. Shopify mağazalarında Google ürün satış satırlarının kaynağı için Google & YouTube uygulaması üzerinden ürün bilgisinin Google Ads'e ulaşması gerekir. [Google sorguları](../app/lib/providers/google-reporting.server.js#L216-L227)
- **Klaviyo.** Channel düzeyinde Purchase ve Sales için Placed Order raporu kullanılır. Product düzeyinde Shopify Ordered Product kaydı, ürün kimliğini, Quantity Ordered için adedi ve Sales için satış tutarını sağlar. `delivered` teslim edilen mesaj sayısıdır. Mevcut kod bunu impression alanına bağlıyor. Tabloda reklam gösterimi olarak sayılmadı. Tahmini maliyet Channel seviyesinde kalır. Dağıtımı açık. [Metrik eşlemesi](../app/lib/providers/klaviyo-pd-composition.server.js#L7) · [Satış ve rapor kaynakları](../app/lib/providers/klaviyo-attribution-resolution.server.js#L242-L243) · [Product satış girdileri](../app/lib/providers/stored-klaviyo-dataset.server.js#L98-L122)

### Rapor kararları ve açık işler

- Kampanya tipine ve Product/Channel seviyesine göre mevcut metrikleri göster. Impressions ve Clicks kaynakta geldiği seviyede kalır. CTR ve CPC, ilgili girdiler aynı seviyede varsa toplamlar üzerinden hesaplanabilir.
- Sağlayıcı doğrudan ürün harcaması verdiğinde o değeri kullan. Yalnızca Channel harcaması varsa Product'a dağıtım ancak güvenilir ürün ağırlığı belirlendiğinde değerlendirilecek. Search harcaması şimdilik Channel'da. Satılan ürünün tek başına biliniyor olması dağıtım anahtarı sayılmaz.
- Klaviyo maliyet dağıtımı, Meta katalog dışı Product örnekleri, Meta Cross-sell ve PMax Asset Group bağının kayıtlı Dataset'e aktarımı açık. Bunları Conversions kapsamı ve Contributions kapsamı değerlendirilirken yeniden kontrol et.

## 8 Aralık 2026 · Conversions formül kararları

Bu bölüm Product ve Channel Conversions raporlarının kabul kurallarını kaydeder. Yukarıdaki kampanya tablosu kaynak alan envanteridir. Aşağıdaki kurallar raporda gösterilecek kapsamı belirler.

| Kampanya | Product Conversions | Channel Conversions |
|---|---|---|
| Meta kataloglu, Google Merchant bağlı PMax ve Shopping, Klaviyo Campaign ve Flow | Doğrulanan ürün satırları, kullanılabilir metrikler ve varsa ürüne bağlanamayan tutar için `Unknown`. | Aynı yaprak satırları ilgili Channel altında gösterilir. Channel ara toplamı ve ürün satırları dip toplamda bir kez sayılır. |
| Meta katalog dışı ve Google Search | Channel başına `Unknown` ürün satırı. Sales mevcutsa gösterilir. Click, Spend, CPC, Purchase, Quantity Ordered ve ROAS boş kalır. | Aynı `Unknown` satırı kendi Channel'ı altında gösterilir. Channel ara toplamı yalnız Sales'i içerir. |

### Klaviyo Estimated Spend

- Hesap başına aylık tahmini maliyeti 30'a bir kez böl. Aynı rapor günündeki Campaign ve Flow mesajları günlük tutarı teslim edilen mesaj sayısı oranında paylaşır. Yalnız bir tür teslimat yaptıysa günlük payın tamamı o türün mesajlarına gider.
- Mesajın günlük payını, aynı mesaj ve gün için ölçülen link tıklamalarının ürünlere göre payıyla dağıt. Aynı ürüne giden linkler toplanır. Koleksiyon, ana sayfa ve ürüne doğrulanabilir biçimde bağlanamayan linklerin payı `Unknown` satırına gider.
- Teslimat veya tıklama paydası sıfırsa ya da güvenilir biçimde belirlenemiyorsa dağıtılamayan maliyeti ilgili kapsamda `Unknown` olarak göster ve toplama kat. Eksik link kapsamını eldeki linkler üzerinden yüzde 100'e tamamlama. En küçük para birimiyle yuvarlama sonrası kalan birimleri küsurat sırasıyla dağıt. Eşit küsuratlarda sabit girdi kimliği sırasını kullan. Mesaj ve ürün paylarının toplamı, dağıtılan tutarı korur.
- Klaviyo belge kontrolü 8 Aralık 2026. Metric Aggregates zamanı tıklama olayının zamanıdır. Rapor gününü gönderim günüyle eşitleme. Mesaj ve URL kırılımının gerçek hesap yanıtıyla doğrulanması ayrı kabul adımıdır. [Klaviyo Metrics API](https://developers.klaviyo.com/en/reference/metrics) · [Klaviyo Metric Aggregates kılavuzu](https://developers.klaviyo.com/en/docs/using_the_query_metric_aggregates_endpoint)

### CPC, Sales After Spend, ROAS ve dip toplam

- **CPC = Spend ÷ Click.** **ROAS = Sales ÷ Spend.** Satır ve ara toplam oranlarını uygun yaprak değerlerinin toplamlarından hesapla. Gerekli herhangi bir girdi eksikse, tutarlar aynı para biriminde karşılaştırılamıyorsa veya payda sıfırsa oran boş kalır. Doğrulanmış sıfır pay, pozitif payda ile sıfır sonuç verir.
- **Sales After Spend = Sales − Spend.** Product ve Channel tablolarında Sales ile ROAS arasındadır. Her iki grafik de aynı metriği gün ve para birimi bazında kullanır. İki girdi de aynı para biriminde ve tam olmalıdır. Girdi eksikse tablo `—` gösterir ve grafikteki değer boş kalır. Gerçek sıfırla hesap yapılır. Negatif sonuç korunur. Ara ve genel toplamlar aynı kapsamın Sales ve Spend toplamlarından hesaplanır. Klaviyo Estimated Spend ile hesaplanan değer tahminidir.
- Katalog dışı / Search Sales tutarı iki raporun Sales dip toplamına girer. Bu satırlar eksik Spend ve Click taşıdığı için onları içeren genel CPC ve ROAS boş kalır. Toplamsal metriklerden yalnız gözlenen değerler gösterilir ve kısmi toplamlar korunur. Üst satırlar tekrar eklenmez.
- `Purchase` satın alma olayı veya sipariş sayısını, `Quantity Ordered` ürün birim adedini temsil eder. Ürün başına doğrulanmış adet, eksik Purchase yerine kullanılmaz. Klaviyo CPC ve ROAS, paydalarında veya paylarında Estimated Spend kullandıkları için tahminidir.
- [Yerel kabul testi](../tests/eo-06a-conversions-formula-acceptance.test.js) sentetik rapor yapraklarıyla iki görünümde **190 Click, 340,00 TL Spend, 10 Purchase ve 6.044,00 TL Sales** bekler. Genel CPC ve ROAS boştur. Test ayrıca tek tür teslimat, eksik dağıtım, yuvarlama ve gerçek sıfırı kapsar. Bu karar kaydıyla gerçek hesap yanıtı veya rapor entegrasyonu kabulü verilmez.
