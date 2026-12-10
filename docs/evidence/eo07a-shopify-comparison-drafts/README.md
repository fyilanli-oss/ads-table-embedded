# Shopify Development Comparison sorguları

[Product Comparison](product-comparison.shopifyql) ve [Channel Comparison](channel-comparison.shopifyql) sorguları mevcut Conversions olaylarını okur. Shopify Analytics'te geçici bir keşif açıp ShopifyQL düzenleyicisine ilgili sorguyu gir.

| Görünüm | Sorgudaki dönem satırı | Karşılaştırılan dönem |
| --- | --- | --- |
| Günlük | `DURING yesterday` | Dünden önceki gün |
| 7 günlük | `SINCE -7d UNTIL yesterday` | Önceki 7 tamamlanmış gün |

7 günlük görünüm için dönem satırını değiştir. Her iki görünümde `COMPARE TO previous_period` satırı aynı kalır. Shopify önce en düşük Sales değişim yüzdesini, eşitlik halinde önceki dönemin daha yüksek Sales değerini sıralar. Hücreler iki dönemin değerini alt alta gösterir. Değişim yüzdesi Özet satırında görünür.

10 Aralık 2026 Development kontrolünde günlük görünüm 9 Aralık ile 8 Aralık'ı, 7 günlük görünüm 3–9 Aralık ile 26 Kasım–2 Aralık'ı karşılaştırdı. Günlük sıralama provasında her iki tabloda −%80 satırı −%60 satırının üstünde göründü. 7 günlük karşılaştırmada önceki döneme ait sentetik kayıt bulunmadığı için bu kontrol tarih aralığını doğruladı. [İki dönemli prova](https://github.com/fyilanli-oss/ads-table-embedded/pull/471) · [ShopifyQL dönem karşılaştırması](https://shopify.dev/docs/api/shopifyql/latest/syntax/compare-to)
