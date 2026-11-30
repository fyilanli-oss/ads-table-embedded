# EO-06-E · Shopify rapor gönderim provası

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

Prova, bu üç alanın ilgili satırlarda iki okumada da bilinen ve değişmeyen değerler olduğunu doğruladı. Bu alanlar için düzeltme paketine **sıfır fark** eklendiğinde iki olay da zorunlu alan kontrolünden geçti ve satış farkı −₺20 kaldı. Uygulama koduna bu değişiklik henüz eklenmedi. Gerçek Shopify gönderimi ile aynı gün, aynı satır, 1 adet ve ₺80 görünürlüğü Development kabulünde açık.

## Tekrar çalıştırma

[Prova testi](../../../tests/shopify-report-delivery-rehearsal.test.js) sabit Git commit’lerini kullanır. Bu commit’lerin bulunduğu bir klonda Node ve ayrı kurulu PGlite 0.3.14 ile çalışır. Prova çalıştırılırken `ADSTABLE_REPORT_REHEARSAL_PGLITE` değişkenine PGlite’ın yerel `dist/index.js` yolu verilir.

```text
node --test tests/shopify-report-delivery-rehearsal.test.js
```

Bağlı işler: [rapor tanımları #425](https://github.com/fyilanli-oss/ads-table-embedded/pull/425) · [satır dönüştürme #426](https://github.com/fyilanli-oss/ads-table-embedded/pull/426) · [olay hazırlama #427](https://github.com/fyilanli-oss/ads-table-embedded/pull/427) · [teslim kaydı #428](https://github.com/fyilanli-oss/ads-table-embedded/pull/428) · [fark hesabı #429](https://github.com/fyilanli-oss/ads-table-embedded/pull/429).

30 Kasım 2026’da kontrol edilen teknik belgeler. [Shopify App Events](https://shopify.dev/docs/api/app-events/latest) · [Shopify Analytics olay şeması](https://shopify.dev/docs/apps/build/app-events/analytics) · [PGlite](https://pglite.dev/docs/) · [Supabase yerel migration](https://supabase.com/docs/guides/local-development/database-migrations).
