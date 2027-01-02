# D01 · Klaviyo maliyet güncellemesi · Karar eki V1

28 Aralık 2026 · #529 · [Fırat’ın onayladığı karar](D01-F-V1-SONUCLAR.md#f05-kararlar). Bu ek, aşağıdaki kimliklerde eski Change value beklentisinin yerini alır. Ana belgeler ve geçmiş koşum sonuçları korunur. Yeni senaryo eklenmedi. Bu tablo bir denetim sonucu değildir.

**Neden** Kullanıcının kayıtlı bir dönemi değiştirmesi önceki günlerin dağıtılmış maliyetini ve raporlarını değiştirebiliyordu. Bundan sonra ilk tutar ve Update spend, hesabın yerel kayıt gününden itibaren geçerli. Aynı gün son kayıt esas. Eski tutarlar kullanıcıya kapalı. Sağlayıcı kaynaklı geçmiş veri düzeltmeleri bu kararın dışında.

| Önceki senaryo | Yeni kabul |
|---|---|
| [B3](D01-B3-Klaviyo-V1.md) B04.18 | Eski döneme ait açık kalmış form 60 ile gönderilirse reddedilir. Geçmiş tutar değişmez. |
| B04.19 | Güncel dönemi yerinde 180 yapma seçeneği yok. Update spend ile 180 girilirse yeni kayıt oluşur. |
| B04.20 | Eski form girişimleri hiçbir tutarı, tarihi, para birimini veya sürümü değiştirmez. |
| B06.6 | Eski düzeltme isteği Klaviyo hesap sorgusu başlatmaz. |
| B08.13 | Change value gösterilmez. Eski isteğin reddi geçerli bağlantıyı bozmaz. |
| B10.7 | Eski isteğin iki teslimi de reddedilir. Yeni dönem veya düzeltme yazılmaz. |
| [C12](D01-C-V2.md) | B3 güncel beklentileri uygulanır. Fatura dövizi, FX ve zaman dilimi kontrolleri korunur. |
| [D03.6](D01-D-V3.md) | Kayıtlı tutar yerinde 85,25 yapılamaz. Yeni Update spend için ondalık tutar desteği korunur. |
| D04.7 | B hesabından A’nın dönemini değiştirme isteği reddedilir. İki hesap da korunur. |
| D06.2 | 25 Aralık’ta 11 Aralık dönemini değiştirme isteği reddedilir. 120 korunur. |
| D06.3 | Güncel 150 yerinde değişmez. Update spend ile 180 yeni dönem açar. |
| D06.4 | Eski düzeltme isteği öncesi ve sonrası dönem kimlikleri, tarihleri, dövizleri, sürümleri ve tutarları aynıdır. |
| D06.5 | Ortadaki döneme müdahale reddedilir. 90, 120 ve 150 için günlük değerler 3, 4 ve 5 kalır. |
| D06.6 | Aynı günün ilk 120 kaydı değişmez. Son kayıt 150 geçerlidir. |
| D08.7 | Eski düzeltme sürümleri korunur. Yeni dönem açıldığında kullanılan dönem ve sürüm iç kayıtlardan izlenebilir. |
| D12.5 | Geçmiş dönem sıfırlanamaz. Bugün Update spend ile girilen gerçek 0 bugünden itibaren geçerlidir. |
| [E05.11](D01-E-V2.md) | Tekrarlanan eski isteğin kalıcı etkisi yoktur. |
| E06.7 | Yetkili uygulama rolü ilk kaydı ve Update spend işlemini yapabilir. Tarih ve dönem kimliği ile düzeltme yetkilerinin ikisi de kapalıdır. |
| [F05.15 ek kontrol](D01-F-V1-SONUCLAR.md) | Önceki Change value koşumu tarihsel kanıttır. Güncel maliyet işlemi Update spend’dir. Hesap geçişi ve kota kontrolleri ayrıca korunur. |

## 28 Aralık 2026 · Yerel doğrulama · 873787a7

Settings eski formu KLAVIYO_SETUP_ACTION_INVALID ile reddetti. Düzeltme ve güncelleme çağrısı oluşmadı. 277 yerel test geçti. TypeScript, migration takibi, OAuth ve ham kayıt korumaları geçti.

İzole PostgreSQL 17.11, 184 yerel migration sonrası 20261228143000 uygulandı. pg_cron yoktu. İlk prova aracının sorgu gözlemcisi şemasız yetki sorgusunu tanımadı. pg_catalog.has_function_privilege ile temiz başlangıçtan tekrarlandı. İki imzada da uygulama yetkisi açıkken kapandı. Tarih ve UUID çağrıları 42501 ile reddedildi. Önceki dönemler birebir aynı kaldı. 1 Aralık 90 USD korundu. 28 Aralık 120 ve 150 USD ayrı kaydedildi. Son okuma 150 USD.

Tekrar için tests/fixtures/d01-klaviyo-forward-only.mjs içindeki verifyForwardOnlySpend işlevine izole D01 bağlantısı (adstable_runtime), önceki güne ait dönemi bulunan bağlı hesap ve yeni migration’ı ayrı yetkili bağlantıda çalıştıran applyMigration verilir. Yerel koşum F05-forward-59872/check.mjs. Test paketi ürün klasöründe:

~~~powershell
node --test tests/eo-04d-klaviyo*.test.js tests/step07-settings-corrections.test.js tests/permission-settings.test.js tests/permission-explanation-flow.test.js tests/google-meta-settings-flow.test.js tests/d01-settings-bootstrap.test.js tests/oauth-constitution-history.test.js tests/raw-source-constitution.test.js tests/a6-docs-01-turkish-standardization.test.js
~~~

Bu tur önceki bağımsız paketlerin tamamını tekrar çalıştırmadı. Gerçek Shopify ekranı, canlı servisler, ortak DB, CI ve yayın kapsam dışı. F05 hesap geçişi ayrı ve açık.
