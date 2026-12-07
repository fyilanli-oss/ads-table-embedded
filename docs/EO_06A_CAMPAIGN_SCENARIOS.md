# EO-06-A — Kampanya ve rapor senaryoları

**6 Aralık 2026 · Analiz kaydı.** Bu belge, [EO-06-A başlangıç notunu](EO_06A_FORMULA_ENGINE_START_BRIEF.md) tamamlar. Tablo kaynak kapsamını ve henüz karara bağlanmamış noktaları gösterir.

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

## Rapor kararları ve açık işler

- Kampanya tipine ve Product/Channel seviyesine göre mevcut metrikleri göster. Impressions ve Clicks kaynakta geldiği seviyede kalır. CTR ve CPC, ilgili girdiler aynı seviyede varsa toplamlar üzerinden hesaplanabilir.
- Sağlayıcı doğrudan ürün harcaması verdiğinde o değeri kullan. Yalnızca Channel harcaması varsa Product'a dağıtım ancak güvenilir ürün ağırlığı belirlendiğinde değerlendirilecek. Search harcaması şimdilik Channel'da. Satılan ürünün tek başına biliniyor olması dağıtım anahtarı sayılmaz.
- Klaviyo maliyet dağıtımı, Meta katalog dışı Product örnekleri, Meta Cross-sell ve PMax Asset Group bağının kayıtlı Dataset'e aktarımı açık. Bunları Conversions kapsamı ve Contributions kapsamı değerlendirilirken yeniden kontrol et.
