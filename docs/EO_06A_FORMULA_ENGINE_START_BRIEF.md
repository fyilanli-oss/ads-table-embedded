# EO-06-A formül motoru başlangıç notu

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
| Google · Merchant bağlı PMax | Product | Var | Var | Var | Var | Var | Var |
| Google · Shopping | Channel | Var | Var | Var | Var | Var | Ad Group ürün verisinde var |
| Google · Shopping | Product | Var | Var | Var | Var | Var | Var |
| Google · Search | Channel | Var | Var | Var | Var | Var | Ad Group ürün verisinde var |
| Google · Search | Product | — | — | — | Var | Var | Var |
| Klaviyo · Campaign / Flow | Channel | — | Var | Tahmini maliyet | Var | Var | Shopify Ordered Product kaydında var |
| Klaviyo · Campaign / Flow | Product | — | — | — | Var | Var | Shopify Ordered Product kaydında var |

**Tabloyu okuma.** “Var” ilgili kaynak kapsamını gösterir. “Açık” için doğrulanmış örnek beklenir. “—” ilgili rapor seviyesinde gösterilecek doğrudan bir girdi bulunmadığını belirtir. Ürün kimliği ayrı sütunda, çözülmüş Shopify ürün eşlemesi ise ayrı doğrulama olarak izlenir.

- **Meta katalog.** 30 Kasım 2026 Zey&Rose testinde ürün kırılımında Lotus (`47047621214255`) ve 1.299,90 TRY satın alma değeri görüldü. Ürün bazında harcama da geldi. Aynı satırdaki tıklama toplamı hangi tıklamanın Lotus satışına dönüştüğünü kanıtlamaz. Advertised Product → Sold Product bağı ve Cross-sell açık. [Ürün sorgusu](../app/lib/providers/meta-reporting.server.js#L404-L414)
- **Meta katalog dışı.** Koleksiyon linkiyle tek bir Advertised Product belirlenemez. Doğrudan ürün linki Shopify'da tek ürüne eşlenirse Advertised Product belirlenebilir. Mevcut sorgu URL eşlemesi yapmıyor. Sold Product için ayrı kanıt gerekir. Shopify'ın Meta kanalı Purchase olayını gönderir. Bu olayın ürün kimliğini katalog dışı reklam raporunda okuyabildiğimiz doğrulanmadı. Örnek reklam olduğunda mevcut ürün kırılımında aynı ürün satırındaki kimlik, satın alma ve tutar kontrol edilir. [Shopify veri paylaşımı](https://help.shopify.com/tr/manual/promoting-marketing/analyze-marketing/meta-data-sharing)
- **Google PMax.** Ürün ve satış satırları doğrulanmış tekil geçmiş üyelik üzerinden Asset Group'a bağlanır. Kaynak eşleme ve ön yazım testi mevcut. Kayıtlı Dataset dönüşümünde PMax ürün satırına bu bağın yazılması ayrı bir açık nokta. [Eşleme testi](../tests/google-pmax-source-links.test.js#L39-L47) · [Kayıtlı Dataset dönüşümü](../app/lib/providers/stored-dataset-projection.server.js#L121-L137)
- **Google Search.** Ana sayfaya veya koleksiyona giden örnekte Advertised Product yok. Sold Product, Ad Group düzeyindeki ürün satış kaydından gelir. Product raporundaki Purchase karşılığı Quantity Ordered için `units_sold`, Sales için `revenue_micros` okunur. PMax ve Shopping için aynı satış alanları mevcut. Sentetik yerel testte Shopping 2 adet ve 55,12 TRY, PMax 3 adet ve 90,00 TRY olarak iki mevcut rapor çıktısına ulaştı. Shopify mağazalarında Google ürün satış satırlarının kaynağı için Google & YouTube uygulaması üzerinden ürün bilgisinin Google Ads'e ulaşması gerekir. [Google sorguları](../app/lib/providers/google-reporting.server.js#L216-L227)
- **Klaviyo.** Channel düzeyinde Purchase ve Sales için Placed Order raporu kullanılır. Product düzeyinde Shopify Ordered Product kaydı, ürün kimliğini, Quantity Ordered için adedi ve Sales için satış tutarını sağlar. `delivered` teslim edilen mesaj sayısıdır. Mevcut kod bunu impression alanına bağlıyor. Tabloda reklam gösterimi olarak sayılmadı. Tahmini maliyet Channel seviyesinde kalır. Dağıtımı açık. [Metrik eşlemesi](../app/lib/providers/klaviyo-pd-composition.server.js#L7) · [Satış ve rapor kaynakları](../app/lib/providers/klaviyo-attribution-resolution.server.js#L242-L243) · [Product satış girdileri](../app/lib/providers/stored-klaviyo-dataset.server.js#L98-L122)

### Rapor kararları ve açık işler

- Kampanya tipine ve Product/Channel seviyesine göre mevcut metrikleri göster. Impressions ve Clicks kaynakta geldiği seviyede kalır. CTR ve CPC, ilgili girdiler aynı seviyede varsa toplamlar üzerinden hesaplanabilir.
- Sağlayıcı doğrudan ürün harcaması verdiğinde o değeri kullan. Yalnızca Channel harcaması varsa Product'a dağıtım ancak güvenilir ürün ağırlığı belirlendiğinde değerlendirilecek. Search harcaması şimdilik Channel'da. Satılan ürünün tek başına biliniyor olması dağıtım anahtarı sayılmaz.
- Klaviyo maliyet dağıtımı, Meta katalog dışı Product örnekleri, Meta Cross-sell ve PMax Asset Group bağının kayıtlı Dataset'e aktarımı açık. Bunları Conversions kapsamı ve Contributions kapsamı değerlendirilirken yeniden kontrol et.

### Conversions · Unknown ürün satırı

**7 Aralık 2026 · Kabul örneği.** Google Search ve katalog dışı olduğu doğrulanmış Meta reklamlarında Product Level altında bir `Unknown` satırı gösterilir. Channel Level açıldığında aynı `Unknown` satırı ilgili Channel altında görünür. İki görünümde de Purchase ve Sales aynı Channel satış metriklerinden gelir. Spend ve ROAS Channel üst satırında kalır. Alt satır rapor toplamına ikinci kez girmez.

| Örnek Channel | Channel Spend | Channel Purchase | Channel Sales | Channel ROAS | Unknown Spend | Unknown Purchase | Unknown Sales | Unknown ROAS |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Google Search · Bileklik Ad Group | $80 | 2 | $100 | 1,25× | — | 2 | $100 | — |
| Meta katalog dışı · Koleksiyon linki | $45 | 2 | $90 | 2,00× | — | 2 | $90 | — |
| Meta katalog dışı · Ürün linki | $60 | 3 | $180 | 3,00× | — | 3 | $180 | — |
| **Channel toplamı** | **$185** | **7** | **$370** | **2,00×** | | | | |

- Google Search örneğinde reklam düzeyi metrikleri aynı Ad Group altında bir kez toplanır. Google'ın ayrı ürün satış raporunda ürün kimliği bulunabilir. Bu örnekte `Unknown` satış satırı Channel toplamını temsil eder.
- ROAS, uyumlu para biriminde toplam Sales ÷ toplam Spend olarak hesaplanır. Eksik girdi veya sıfır harcamada ROAS boş kalır. Sağlayıcının doğruladığı sıfır satış ve pozitif harcamayla ROAS sıfırdır.
- Meta'da katalog bağının gözlenmemesi kendi başına katalog dışı reklam kanıtı sayılmaz. Bu sınıflandırma doğrulanana kadar örnek Meta satırları sentetik kabul kapsamındadır. [Meta katalog bağı kanıtı](../app/lib/providers/meta-adset-catalog-reference.server.js#L93-L119)
- Uygulama için açık kalan giriş, Channel Spend ve satın alma metriklerini yeni Conversions okumasına bağlamaktır. Mevcut satış karşılaştırma sözleşmesi satış tutarı ve ürün adedini okur. [Mevcut rapor okuma sözleşmesi](EO_06_V1_REPORT_READ_CONTRACT.md#alanların-kaynağı)
