# Shopify Analizler · İki temel rapor

2 Aralık 2026 ürün sahibi kararı. Shopify Analizler’de **Product level ad analysis** ve **Channel level ad analysis** iki temel AdsTable raporudur. Her biri kendi olay kaynağını okur. Sonraki rapor ve grafikler ilgili temel rapordan türetilir ve aynı kaynağa bağlı kalır.

| Temel rapor | Olay etiketi | Olay kimliği | Gönderilen alan |
| --- | --- | --- | ---: |
| Product level ad analysis | Product ad analysis | `adstable-1.product_ad_analysis` | 14 |
| Channel level ad analysis | Channel ad analysis | `adstable-1.channel_ad_analysis` | 15 |

## Development taslağı

- [İki olayın Shopify şeması](evidence/eo06-shopify-report-foundations/shopify.extension.toml.example)
- [Product level ad analysis sorgusu](evidence/eo06-shopify-report-foundations/product-level-ad-analysis.shopifyql)
- [Channel level ad analysis sorgusu](evidence/eo06-shopify-report-foundations/channel-level-ad-analysis.shopifyql)

İki tablo **Gün** ile başlar. Açılış tarihi **Bugün**, karşılaştırma kapalıdır. İç içe satırlar, ara toplamlar ve genel toplam kullanılır. Dört metrik iki raporda da şu sırayla gelir. **Quantity Ordered → Sales → Quantity Contributed To → Contribution To**. Gün, Shopify’ın olay zamanından hesapladığı boyuttur. Gönderilen alan sayısına dahil edilmez. Taslak, Development provasında önceki kabulde kullanılan TRY para birimini esas alır. [Shopify olay şeması ve alan sınırları](https://shopify.dev/docs/apps/build/app-events/analytics/toml-configuration#limits) · [ShopifyQL gruplama](https://shopify.dev/docs/api/shopifyql/latest/syntax/group-by)

## Development kabulü

Ürün sahibinin yeni sentetik veri seti bekleniyor. Bu taslak veri içermez. Mevcut AdsTable uygulamasında, iki yeni olay mevcut olay tanımları korunarak hazırlanır. Var olan uzantının yerine yalnız bu dosya yayımlanamaz. Mevcut rapor kimlikleri ve sorguları yerinde dururken iki temel rapor Development’ta ayrı olarak doğrulanır.

Kabulde yeni veri setinden beklenen satır, adet ve tutarlar iki raporda karşılaştırılır. Sütun sırası, Gün, açılış tarihi, karşılaştırma, ara toplamlar ve **Boyut ekle** menüsündeki görünen alanlar kontrol edilir. Shopify, metriklerin dayandığı sayısal alanları seçicide ayrıca gösterebilir. Seçici davranışı Development kabulünde gözlemlenir.

Eski olay ve rapor temizliği, mevcut taslağın kapsamı dışında ayrı bir karardır. Taslak Shopify’a yüklenmiş veya yayımlanmış sayılmaz. Yeni mağaza izni istenmez. Resmî belgeler 2 Aralık 2026’da kontrol edildi. [Shopify sürüm oluşturma ve yayın](https://shopify.dev/docs/apps/launch/deployment/deploy-app-versions)
