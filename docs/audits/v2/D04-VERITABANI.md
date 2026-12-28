# D04 · Veritabanı mimarisi · D01’den devralınan konular

<a id="g-ret-01"></a>
## G-RET-01 · Saklama süresi sonrası normal temizlik · Açık

28 Aralık 2026 · [F06.10 bulgusu](D01-F-V1-SONUCLAR.md#f06-kapanis) · [D03 tüketim izi](D03-HAM-KAYIT.md#g-ret-01)

Google’da gözlenen altı grubun durumu değişmezse normal temizlikte consumed koşulu sağlanmıyor. Bu durum zaman içinde kayıt birikmesine yol açabilir. Süre dolumunda gerçek silme sonucu henüz ölçülmedi.

D03’ün Google, Meta ve Klaviyo kayıtlarıyla Shopify ürün doğrulama bağlarını kullan. İzole PostgreSQL’de süre sonrasında hangi kayıtların hangi nedenle tutulduğunu göster. evidence.retention_ready, evidence.cleanup_source_retention, evidence.purge_expired_source_pages ve ilişkili analytics.cleanup_dataset_retention koşullarını ayrı değerlendir. Süre, aktif bağımlılık, rapor saklama yükümlülüğü ve tüketim makbuzu engellerini ayır. Bağımlılık kalktıktan sonra kalan kayıtları ve normal temizliğin tekrarında sonucu doğrula. Aktif eşlemeler ve rapor geçmişi korunmalı. Zorunlu gizlilik silmesi ayrı süreçtir. Bu kayıt silme veya korumaları değiştirme izni vermez.
