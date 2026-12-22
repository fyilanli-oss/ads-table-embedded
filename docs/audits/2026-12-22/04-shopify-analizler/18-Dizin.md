# 18 · Dizin

[Denetim](18-Bagimsiz.md) · [Yapısal kayıt](18-Bulgular.json)

- 18-01 P0 · Tek otomatik zincir yok
- 18-02 P0 · Taşma gerçek boş sonuç gibi taşınıyor
- 18-03 P0 · Aynı adlı kayıtlar ayırt edilemiyor
- 18-04 P0 · Net tutar ve para toplamları ayrışabilir
- 18-05 P0 · Eksik kapsam ve tahmin etiketi kaybolur
- 18-06 P0 · Çözülemeyen kanal tüm görünümü durdurabilir
- 18-07 P0 · Geç düzeltme güncel olaylara bağlı değil
- 18-08 P1 · Makbuz ve gerçek katkı satırları farklı ayrıntıda
- 18-09 P1 · Purchase ürün başına sipariş sayısıdır
- 18-10 P1 · Yalnız adet kanıtı olan satır eklenmez
- 18-11 P1 · Lead Units ile tüm satılan adetler farklı
- 18-12 P1 · Eski yolda Search için ayrı davranış var
- 18-13 P1 · Yeni kimlikli taslak ile eski gönderim ayrışıyor
- 18-14 P1 · Karşı bacak her zaman iki seviyede oluşmuyor
- 18-15 P1 · Yerel katalog kırılımı reklam farkını taşımaz
- 18-16 P1 · MMS ve Push kapsamı kanıtlanmıyor
- 18-17 P1 · Günlük tahmin ile aylık tutar farkı
- 18-18 P1 · Mobil maliyet erken yuvarlanır
- 18-19 P1 · Yalnız USD kabul ediliyor
- 18-20 P1 · Kısmi teslim toplu belirsizliğe döner
- 18-21 P1 · 202 görünürlük teyidi sağlamaz
- 18-22 P1 · ShopifyQL toplam davranışı açık
- 18-23 P1 · Seri ağ ve veri tabanı yükü
- 18-24 P2 · Şema değişikliği dağınık
- 18-25 P2 · Yerel test uçtan uca kabul sağlamaz
- 18-26 P1 · Doğrulanmış ana ürün ve Search sınırı
- 18-27 P1 · Karşı bacak ayrı ölçüdür
- 18-28 P1 · Belirsiz cevapta kör tekrar yok
- 18-29 P1 · Hesap ve mağaza ayrımı

## Metindeki kaynak numaraları

- 0 · `app/lib/reporting/channel-intent.server.js`
- 1 · `app/lib/reporting/compare-calendar.server.js`
- 2 · `app/lib/reporting/compare-request.server.js`
- 3 · `app/lib/reporting/contribution-draft.js`
- 4 · `app/lib/reporting/conversion-labels.server.js`
- 5 · `app/lib/reporting/conversion-metrics.server.js`
- 6 · `app/lib/reporting/google-conversions-request.server.js`
- 7 · `app/lib/reporting/google-product-conversions.server.js`
- 8 · `app/lib/reporting/klaviyo-conversion-clicks.server.js`
- 9 · `app/lib/reporting/meta-klaviyo-conversions.server.js`
- 10 · `app/lib/reporting/meta-product-intent.server.js`
- 11 · `app/lib/reporting/product-funnel.server.js`
- 12 · `app/lib/reporting/report-catalog-evidence.server.js`
- 13 · `app/lib/reporting/shopify-conversions-delivery.server.js`
- 14 · `app/lib/reporting/shopify-conversions-draft-templates.js`
- 15 · `app/lib/reporting/shopify-conversions-draft.server.js`
- 16 · `app/lib/reporting/shopify-google-conversions-delivery.server.js`
- 17 · `app/lib/reporting/shopify-initial-report-dispatch.server.js`
- 18 · `app/lib/reporting/shopify-initial-report-publication.server.js`
- 19 · `app/lib/reporting/shopify-initial-report-schema.server.js`
- 20 · `app/lib/reporting/shopify-initial-report-snapshot-writer.server.js`
- 21 · `app/lib/reporting/shopify-intent-draft.server.js`
- 22 · `app/lib/reporting/shopify-product-funnel-delivery.server.js`
- 23 · `app/lib/reporting/shopify-report-correction.server.js`
- 24 · `app/lib/reporting/shopify-report-dataset-loader.server.js`
- 25 · `app/lib/reporting/shopify-report-event.server.js`
- 26 · `app/lib/reporting/shopify-report-publication-snapshot.server.js`
- 27 · `app/lib/reporting/shopify-report-row.server.js`
- 28 · `app/lib/reporting/shopify-report-snapshot-repository.server.js`
- 29 · `app/lib/reporting/shopify-report-templates.js`
- 30 · `app/lib/reporting/shopify-reread-report-delivery.server.js`
- sql · `supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql`
- auth · `supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql`
- test · `tests/shopify-google-conversions-delivery.test.js`
