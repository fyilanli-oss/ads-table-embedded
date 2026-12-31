# D06 · Yetkiler ve veri yaşam döngüsü

<a id="g-ret-02"></a>
## [G-RET-02 · Açık](https://github.com/fyilanli-oss/ads-table-embedded/pull/529#issuecomment-8161223734) · 28 Aralık 2026

Shopify, Meta, Google ve Klaviyo için sürelerin gerekçesini, başlangıcını, silme koşullarını ve D04 ile EO-08-C kapsamında yedekten dönüşü denetle. D03 ve D04 bulgularıyla her süre için gerekçeli karar öner. Mevcut süreler yeniden onaylanmadı.

<a id="y01-1-saklama"></a>

### G-RET-02 · Dataset ve ham kaydın saklama sürelerini ayırma önerisi · Açık

30 Aralık 2026 · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · [D04 ilerleme incelemesi](D04-VERITABANI.md#y01-1-ilerleme)

Kullanıcı atıf penceresini sonradan uzatabilir. Her sağlayıcıda desteklenen en uzun ilgili atıf penceresi kapandıktan, son veri kontrolü ve gerekli Shopify düzeltmeleri doğrulandıktan sonra Dataset satırlarının temizlenmesini değerlendir. Açık teslimleri, diğer rapor bağımlılıklarını ve zorunlu saklama koşullarını denetle. Ham kayıtları yalnız izin verilen saklama süresince tutma önerisini D03 ile incele. Ham kayıttan yeniden üretilebilirliği doğrula. Mükerrer gönderimi engelleyen makbuzlar ve kesintisiz ilerleme için gereken asgari bilgiyi D04 ile belirle.

[Mevcut üç yıllık bağlı saklama modeli](../../../contracts/eo-05b-report-retention-v1.json) bu kayıtla değişmez. Zorunlu silme yükümlülükleri önceliklidir. [72 saat](README.md#y01-1-v3) yalnız teknik kesintinin otomatik telafisiyle ilgilidir. Veri silme süresi belirlenmedi ve silme yetkisi verilmedi.

## G03 · Dışarıdan kaldırma ve silme sınırı

[G03 · Sağlayıcı tarafında erişimin kaldırılması](D01-G03-V1.md) · [EO-07-F · Meta kimlik eşleşmesi](EO-07-F-G03-META.md) · Açık, çalıştırılmadı. Erişim hatası, doğrulanmış kaldırma ve zorunlu silme talebini ayrı doğrula.

## D01 · G grubu devri · 28 Aralık 2026

[G01–G10 V1](D01-G-V1.md) · [Aşama dağılımı](D01-G-DEVIR.md) · [EO-07-F](EO-07-F-G.md) · 112 kimlik, 91 yerel kontrol, 21 tamamen devredilen. Sonuçlar açık. Bu denetim için D06 satırlarını kullan.

<a id="y01-1-b6"></a>

## Y01.1 · Bulgu 6 · Temizlik sonrası Shopify makbuzlarını koruma · Açık

Kaynak paketi silinince bağlı Shopify teslim ve rapor görüntüsü kayıtları da silinebiliyor (`20261130193237_eo06e_shopify_report_delivery_ledger.sql` 26–28 ve `20261130205325_eo06e_shopify_report_snapshot_storage.sql` 23–25). Yalnız Dataset satırlarının silinmesi bu zinciri tetiklemiyor.

[D04 ile](D04-VERITABANI.md#y01-1-b1) açık teslim ve düzeltme bağımlılıklarını incele. İzinli temizlik sonrasında tamamlanmış dönemin yeniden ilk gönderime girmediğini ve açık teslimlerin izlenebildiğini kanıtla. Kısmi teslimlerde tek özet yeterli olmaz. [Ortak kabulde](README.md#y01-1-devir) 27’nin telafisi 28’in makbuzlarını değiştirmemeli. [Mevcut saklama koşulları](#y01-1-saklama) sürüyor. Zorunlu silme öncelikli. Bu devir silme yetkisi vermez.

[Ortak ilerleme tasarımı · 6 · Temizlik sonrası tekrar gönderim koruması](README.md#y01-1-ortak-ilerleme) · Uygulama ve kabul açık.

[Y01.1 · Dört adım](README.md#y01-1-dort-adim) · 6 · İzinli temizlikten sonra aynı sürümü yeniden göndermeyi önleyen kanıtı doğrula. Zorunlu silme önceliğini koru.
