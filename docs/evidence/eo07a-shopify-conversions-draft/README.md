# Shopify Conversions Development provası

Product Conversions ve Channel Conversions, mevcut Conversions Dataset çıktısındaki günlük satırları okur. Taslak USD şeması, 10 Aralık 2026'da Development'ta doğrulanan App Events biçimini kullanır. Gün, olay zamanından alınır. Gönderim ve zaman damgası üretimi bu taslakta başlamaz. Mevcut kurallar ve App Events örneği ayrı durur. Yayına çıkacak paketin mevcut olay tanımlarını da içermesi gerekir.

| Shopify sütunu | Kaynak |
| --- | --- |
| Click | Dataset Conversions click |
| Spend | Dataset Conversions spend, USD cent |
| CPC | ShopifyQL Spend ÷ Click |
| Quantity Ordered | Dataset Conversions quantityOrdered |
| Sales | Dataset Conversions sales, USD cent |
| Sales After Spend | Dataset Conversions salesAfterSpend, USD cent |
| ROAS | ShopifyQL Sales ÷ Spend |

Channel, kendi alt ürün satırlarını taşır. Ara toplam Shopify tarafından bu satırlardan hesaplanır. Alt ürünü olmayan Channel tek Unknown satırı olarak taşınır. Katalog kanıtı bulunmayan satış satırları mevcut Dataset anlamını korur. Eksik metrik için olay niteliği yazılmaz, gerçek sıfır gönderilebilir. Klaviyo'nun tahmini Spend niteliği yerel kanıt çıktısında işaretlenir ve görünür sunumu kabulde doğrulanır.

## Development kabulü

- Her iki sorgu İngilizce etiketler, Dün ve Sales azalan sıralamayla açılır.
- Aynı Channel için iki ürünle dip toplamlar kontrol edilir. CPC ve ROAS toplam tutarlardan hesaplanır. Spend eksik ve sıfır olduğunda geçerli olmayan formül değerleri boş kalır.
- Kataloglu ve Unknown satır aynı toplamda olduğunda kısmi verinin ROAS, CPC veya Sales After Spend olarak yanlış sunulması engellenmeden sorgular kullanıcıya açılmaz. Shopify'ın yerel hesaplaması önceki provada tam satırlarla doğrulandı. Karışık kapsam hâlâ açık.
- USD cent olarak tam gösterilemeyen tutarlar taslakta durur. Mikro hassasiyetli tutarlar için toplamı koruyan yuvarlama kuralı Development verisiyle doğrulanır.
- Ürün ve Channel etiketi doğrulanmış ad varsa onu kullanır. Nihai yayından önce isim çakışmaları, görünür Shop Product eşlemesi ve Klaviyo Estimated Spend sunumu doğrulanır.
- Shopify'a yeni olay gönderimi, App Events şema yayını, Settings bağlantısı ve merge ayrı karar gerektirir.

[Shopify App Events şeması](https://shopify.dev/docs/apps/build/app-events/analytics/toml-configuration) · [ShopifyQL hesaplanan sütunlar](https://shopify.dev/docs/api/shopifyql/latest/syntax/from-and-show)
