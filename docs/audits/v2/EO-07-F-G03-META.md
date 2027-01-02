# EO-07-F · Meta kimlik eşleşmesi · Açık

28 Aralık 2026 · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · [G03.5–10](D01-G03-V1.md) · [Gerçek sağlayıcı kabulü](../../EXECUTION_PLAN.md#eo-07-f--gerçek-sağlayıcı-rapor-ve-arayüz-kabulü)

**Soru** — AdsTable’ın gerçek Meta OAuth akışında doğruladığı kullanıcı ile Facebook üzerinden AdsTable kaldırıldığında bildirilen kullanıcı aynı mı? Bu bilgi bildirimi tek bir güncel bağlantıya güvenle bağlamaya yetiyor mu?

Yalnız ayrı canlı işlem onayıyla, ayrılmış test hesabında ve otomatik veri silme kapalıyken uygula.

1. Kullanılan Meta uygulaması ve giriş türünü belirle. Mevcut debug_token doğrulamasındaki uygulama ve kullanıcı kimliğinin ilgili test mağazasının güncel bağlantısına ait olduğunu kontrol et.
2. Kullanıcı Facebook üzerinden AdsTable’ı kaldırdığında gerçek Deauthorize Callback teslimini ve imza doğrulamasını izle. Data Deletion Request bildirimini bunun yerine kullanma.
3. Bildirimin gerçek alanlarını kontrol et. Aynı uygulama bağlamında kullanıcı kimliklerini karşılaştır. Ayrıca eski bağlantıdan geciken bildirimin yeni bağlantıdan ayırt edilebildiğini doğrula. Yalnız kimlik eşitliği silme yetkisi sağlamaz.
4. Tarih, ürün sürümü, kimliklerin eşitlik sonucu, imza sonucu, bağlantının tekilliği ve güncelliği ile kararın gerekçesini kaydet. Ham kimlik, imzalı istek gövdesi, erişim anahtarı veya sır paylaşma.

**Kabul** — Gerçek bildirim doğrulanmış, kullanıcı eşitliği gösterilmiş ve yalnız doğru güncel bağlantı belirlenmiş olmalı. Eşleşme hatalıysa başarısız, teslim veya doğrulama tamamlanamıyorsa çalıştırılamadı olarak kaydet. Her iki durumda da otomatik silmeyi açma. Yerel prova canlı kabul yerine geçmez.

[Meta giriş ve kaldırma belgesi](https://developers.facebook.com/documentation/facebook-login/guides/advanced/manual-flow) · [İmzalı istek alanları](https://developers.facebook.com/docs/reference/login/signed-request)
