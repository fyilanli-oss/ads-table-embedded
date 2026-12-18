# EO-07-A · Conversions geliştirme ve kabul takibi

18 Aralık 2026 · Google Ads ve Klaviyo · Product ve Channel. Meta beklemede.

**Sıradaki karar 1.4.** Önceki konuşmadaki 1.4 başlığı, [#507 denetim kaydında](https://github.com/fyilanli-oss/ads-table-embedded/issues/507#issuecomment-7842648904) ayrı bir madde olarak bulunamadı. Tanımı netleşene kadar Faz 1 açık. Faz 2 başlamadı.

Bu belge Conversions ilerlemesini tutar. #507 ilk bulguları, [#493](https://github.com/fyilanli-oss/ads-table-embedded/pull/493) ortak rapor kararlarını tutar. Aşağıdaki sıra, denetimin yedi başlığını beş fazda gruplar. 1.4 için kapsam uydurulmadı. Her değişiklikte ilgili satırın durumu, kod sürümü, test sonucu ve açık kalan adımı birlikte güncelle.

## Durumların anlamı

Yapılmadı → Geliştirme tamamlandı → Yerel test geçti → Çift denetim geçti → CI geçti → Merge edildi → Development doğrulandı.

Her aşama için aynı kod sürümündeki sonucu ve bağlantısını kaydet. Yalnızca doküman PR’ında geçen CI geliştirmeye yazılmaz. Bir aşamanın yalnız bir kısmı geçtiyse açık bölümü ayrıca göster. Gerçek sağlayıcı kabulü EO-07-F kapsamındadır.

## Faz 1 · Klaviyo satış atfı ve tekilleştirme

| No | İş | Son doğrulanan durum | Sonuç ve açık kısım |
|---|---|---|---|
| 1.1 | Campaign açılışına bağlı satışın iki kez sayılmasını önle | Yerel test geçti | 3 birim ve 75 TRY tek sipariş. Product ve Channel ayrı ayrı 9 birim ve 205 TRY. Önceki sonuç 280 TRY idi. |
| 1.2 | Organik mağaza siparişini Klaviyo satışından ayır | Yerel test geçti | 25 USD organik sipariş Dataset’te korundu, iki raporun satışına eklenmedi. USD provasında 9 birim, 6 Purchase ve 205 USD satış. |
| 1.3 | Mesaj gönderim günü ile satış gününü uzlaştır | Yerel yeniden hesaplama geçti. Otomatik güncelleme açık | Campaign ve Flow ayrı ayrı sınandı. Pazartesi gönderilen mesajın perşembe satışları Conversions’da pazartesiye 2 birim ve 50 USD olarak yazıldı. Perşembe tekrar sayılmadı. Intent satın alma günü perşembe kaldı. Yayımlanmış günün otomatik düzeltilmesi [EO-07-A ortak işinde](https://github.com/fyilanli-oss/ads-table-embedded/blob/fbb983140ad4ce066936ac119518903d6e9a4683/docs/EO_06_V1_REPORT_READ_CONTRACT.md#geçmiş-gün-kayıtlarının-güncellenmesi) izleniyor. |
| 1.4 | Önceki alt maddenin tanımı netleştirilecek | Açık | Kapsam doğrulanmadan yeni bir görev veya tamamlanma durumu atanmaz. |

**Kod ve test kaydı.** [Klaviyo değişikliği 0a683bea](https://github.com/fyilanli-oss/ads-table-embedded/commit/0a683bea6b44279a0cca933b02b3a4f6bdbd4199) ve [normal akış testleri](https://github.com/fyilanli-oss/ads-table-embedded/blob/0a683bea6b44279a0cca933b02b3a4f6bdbd4199/tests/eo-07a-klaviyo-daily-refresh.test.js). 11 yerel test geçti. İzole PostgreSQL’de okuma işlevi sınırlı şemada ayrıca çalıştırıldı. Son denetimin eksik tutar bulgusu üzerine koruma eklendi. Son kod sürümünde çift denetim kapanışı, tam veritabanı akışı, CI, merge ve Development doğrulaması açık. Kod ayrı dalda. Önceki migration [#523](https://github.com/fyilanli-oss/ads-table-embedded/pull/523) ile sıralı.

## Faz 2 · Ortak ürün ve Channel kimliği

| No | İş ve kabul koşulu | Durum |
|---|---|---|
| 2.1 | Google Merchant teklif kimliğini ve Klaviyo ürün kimliğini doğrulanmış Shopify ana ürününe bağla. İki raporda doğru ürün adını göster. | Conversions kabulü açık |
| 2.2 | Aynı ana ürünün varyantlarını ilgili Channel içinde birleştir. Satış ve adet toplamlarını koru. | Açık |
| 2.3 | Product ve Channel satırlarında doğru Channel adını taşı. | Açık |
| 2.4 | Aynı adlı farklı kimliklerin ve aynı ürünün farklı Channel kayıtlarının birbirine karışmadığını doğrula. | Açık |

## Faz 3 · Google Search ve Klaviyo maliyetleri

| No | İş ve kabul koşulu | Durum |
|---|---|---|
| 3.1 | Search’te ürünü bilinen iki Ad Group için Channel altında doğru ürünü göster. Channel metriklerini bir kez say. Ürün satışı olmayan Search’te ürün satırı üretme. | Açık |
| 3.2 | Campaign ve Flow mesaj varyasyonlarını ayır. Click ve CPC kaybını, Spend’in yanlışlıkla Unknown’a taşınmasını kontrol et. | Risk açık |
| 3.3 | Sonraki gün tıklamasını gönderim gününe bağla. Ürün payını ve kanal maliyetini karşılaştır. | Gün bağı yerelde görüldü. Yayımlanmış gün ortak güncelleme işinde açık. |
| 3.4 | SMS ve WhatsApp harcamasını e-posta planından ayrı koru. TRY provasında 100 TRY e-posta, 24 USD SMS ve 18 USD WhatsApp var. | [#493 raporlama dövizi](https://github.com/fyilanli-oss/ads-table-embedded/blob/fbb983140ad4ce066936ac119518903d6e9a4683/docs/EO_06_V1_REPORT_READ_CONTRACT.md#raporlama-dövizi--conversions-ve-contributions) kapsamında açık. |

## Faz 4 · Purchase ve formüller

| No | İş ve kabul koşulu | Durum |
|---|---|---|
| 4.1 | Shopping ve PMax’te tek ürün üzerinde taşınan Channel Purchase değerini ve performans eşleşmesi olmayan satırları incele. Alt satırları ve toplamı ayrı doğrula. | Açık |
| 4.2 | Klaviyo’da Unknown üzerinde taşınan Channel Purchase ile çok ürünlü siparişlerin Product Purchase ve Quantity Ordered değerlerini karşılaştır. | Açık |
| 4.3 | Klaviyo’da 205 USD satış ve 142 USD gider için Sales After Spend 63 USD olmalı. Dolu satırlar 77 USD veriyor. Satışsız dört ürünün 14 USD giderini ve Google Shopping/PMax alt toplamlarını incele. | Açık |
| 4.4 | Doğrulanmış sıfır ile eksik değeri ayır. CPC ve ROAS hesaplamalarını, ShopifyQL kapsamını, yuvarlamaları, ara ve dip toplamları doğrula. | Açık |

## Faz 5 · Çift denetim ve teslim

| No | İş ve kabul koşulu | Durum |
|---|---|---|
| 5.1 | Nihai sürümü iki bağımsız denetçi birbirlerinin bulgularını görmeden inceler. İki rapor geldikten sonra ilk bulgularla karşılaştır. | Açık |
| 5.2 | Normal akışı ham kayıt, Dataset, iş emri kapanışı, gönderim ve Shopify raporunda ayrı ayrı doğrula. CI ve merge için ilgili geliştirme PR’larını bağla. | Açık |
| 5.3 | [#520](https://github.com/fyilanli-oss/ads-table-embedded/pull/520) Development başlatma bağlantısı, son olay tanımları, gün gruplaması, isim, kayıt, yeniden açılış ve Product/Channel ekran kabulünü doğrula. | Açık |

**Test kapsamı.** Google Shopping, PMax ve Search’in ilgili katalog ve feed durumları ile Klaviyo Campaign ve Flow’un e-posta, SMS ve WhatsApp akışları. Product ve Channel boyutları, Click, Spend, CPC, Quantity Ordered, Purchase, Sales, Sales After Spend ve ROAS kontrol edilir. Eksik veri veya formül engeli ortaya çıktığı aşamada Fırat’a bildirilir. Önceki Google yerel referansı 5 Channel, 33 Click, 66 USD Spend, 7 Purchase, 340 USD Sales ve 274 USD Sales After Spend. Bu toplamlar tek başına satır doğruluğunu veya Development kabulünü göstermez.
