# D01 · B3 Klaviyo · FX ve Shopify raporlama dövizi sonrası tekrar

**Durum açık.** EO-05 kur dönüşümü ve EO-07-A Shopify raporlama dövizi çalışmaları tamamlandığında [B3 V1](D01-B3-Klaviyo-V1.md) içindeki aşağıdaki üç senaryo yeniden çalıştırılacak. Ortak rapor takibi [#507](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) ve [#525](https://github.com/fyilanli-oss/ads-table-embedded/issues/525) üzerinden izleniyor.

## Önceki sonuç

Yerel bağımsız tekrarda (b2b04bd7) EUR analiz dövizi ile USD veya CAD fatura dövizi birlikte kullanıldığında Conversions e-posta maliyetini boş döndürdü. Ayrı USD/USD ve CAD/CAD kontrollerinde doğru tutarlar okundu. Bu kontroller farklı dövizli üç sonucu kapatmadı.

## Yeniden doğrulanacak sonuçlar

| Kimlik | Kontrol |
|---|---|
| B04.17 | 11 Aralık’ta önce 120, sonra 150 kaydedildiğinde Settings ve Conversions aynı son kaydı seçmeli. Rapor tutarı, fatura dövizindeki 150 üzerinden doğrulanmalı. |
| B04.22 | Yeni güncelleme yoksa 11 Ocak’ta da 150 tutarındaki son maliyet kaydı geçerli kalmalı. Rapor dövizindeki karşılığı o gün için geçerli kur kuralıyla kontrol edilmeli. |
| B04.23 | Fatura dövizinde 10 Aralık için 90/30 = 3, 11 Aralık için 150/30 = 5 günlük e-posta maliyeti esas alınmalı. İki gün ayrı doğrulanmalı. Mobil harcama e-posta maliyetine eklenmemeli. |

USD ve CAD fatura seçeneklerini EUR analiz döviziyle ayrı ayrı tekrarla. USD/USD ve CAD/CAD kontrollerini de koru. Shopify raporlama dövizini hesap analiz dövizinden bağımsız kaydet. Onaylanan kur ve yuvarlama kuralıyla beklenen karşılığı bağımsız hesapla, Conversions çıktısı ve Shopify raporuyla karşılaştır. Her kimlik için kullanılan dövizleri, kuru, tarihi, beklenen ve gözlenen tutarı ayrı kaydet.

Bu kayıt [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) kapsamında bir tekrar yükümlülüğüdür. B3 V1’in 110 senaryosu, özgün beklentileri ve önceki sonuçları korunur. Raporlama dövizi veya kur yöntemi burada seçilmedi.

<a id="e0613-doviz"></a>

## EO-07-A · Ortak raporlama dövizi seçimi

25 Aralık 2026 · [D01 E06.13](README.md#e0613) · Açık. Bu seçim tüm mağazanın raporlama dövizidir. Klaviyo fatura dövizi ayrı tutulur. İlk denetimde uygulama rolünde app.select_reporting_currency çalıştırma yetkisi görülmedi. Raporlama dövizi geliştirmesinde yetkili uygulama yolunu belirle, kullanıcı seçimini o rol üzerinden kaydet ve aynı mağaza için geri oku. Yalnız okuma, önceden girilmiş değer veya yönetici provası yeterli değildir. E06.13 ve E03.6’ya sonucu bağla. Bu kayıt yetki değişikliği içermez.

<a id="f1011-fx"></a>
### F10.11 · İki kaynak dövizinden ortak raporlama dövizine · Açık

[F10.11 bulgusu](D01-F-V1-SONUCLAR.md#f1011-devir). Analiz dövizi, e-posta fatura dövizi ve mağazanın raporlama dövizini ayrı doğrula. Satış ve maliyeti kendi kaynak dövizlerinden hedefe çevir. Aynı dövizde ikinci dönüşüm yapma. Kur bulunmadığında tutarı sıfır veya farklı dövizle gösterme. B04.17, B04.22 ve B04.23 ile birlikte tekrar sınanacak. [D03 girdisi](D03-HAM-KAYIT.md#f1011-fx) ve [D02 günlük akışı](D02-REFRESH.md#f1011-fx) tamamlanmadan uçtan uca kabul verilmez.
