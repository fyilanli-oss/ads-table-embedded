# Conversion geliştirme planı

## Faz 1 — Satışların doğruluğu

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 1.1 | Klaviyo | Açılış atıflı mükerrer satışın düzeltilmesi | 205 TL satış 280 TL görünüyor. | Yerel test geçti | 3 birim ve 75 TRY tek sipariş. Product ve Channel ayrı ayrı 9 birim ve 205 TRY. Önceki sonuç 280 TRY idi. |
| 1.2 | Klaviyo | Organik siparişlerin ayrıştırılması | Klaviyo'nun katkısı olmayan satışlar rapora giriyor. | Yerel test geçti | 25 USD organik sipariş Dataset’te korundu, iki raporun satışına eklenmedi. USD provasında 9 birim, 6 Purchase ve 205 USD satış. |
| 1.3 | Klaviyo | Gönderim günü ile satış günü ilişkisinin düzeltilmesi | Farklı günlerde aynı satışın iki defa sayılma riski var. | Yerel yeniden hesaplama geçti. Otomatik güncelleme açık | Campaign ve Flow ayrı ayrı sınandı. Pazartesi gönderilen mesajın perşembe satışları Conversions’da pazartesiye 2 birim ve 50 USD olarak yazıldı. Perşembe tekrar sayılmadı. Intent satın alma günü perşembe kaldı. Yayımlanmış günün otomatik düzeltilmesi [EO-07-A ortak işinde](https://github.com/fyilanli-oss/ads-table-embedded/blob/fbb983140ad4ce066936ac119518903d6e9a4683/docs/EO_06_V1_REPORT_READ_CONTRACT.md#geçmiş-gün-kayıtlarının-güncellenmesi) izleniyor. |
| 1.4 | Klaviyo | Campaign ve Flow mesaj varyasyonlarının doğrulanması | Click ve maliyet dağıtımı kaybolabilir. | Yerel test başarısız · düzeltme açık | [0a683bea](https://github.com/fyilanli-oss/ads-table-embedded/commit/0a683bea6b44279a0cca933b02b3a4f6bdbd4199) ile sentetik Campaign ve Flow e-posta A/B varyasyonları, SMS ve WhatsApp. Simüle Dataset 14 Click, yerel Product ve Channel gönderimleri ayrı ayrı 12 Click. E-posta gideri 60 + 40 USD Unknown satırlarına kaydı. Ürünlerde Click, Spend, CPC ve ROAS eksik. İki seviyede 9 adet, 6 Purchase, 205 USD Sales ve 142 USD Spend korundu. Gönderilen Sales After Spend alanları toplamı −48 USD, beklenen 63 USD. Formül kontrolünde test durduruldu. 4.4 ve 4.5 tekrar kontrol edilecek. Shopify’a veri gönderilmedi. |

Fazın hedefi: Her satışın doğru kampanyaya, doğru Channel'a, doğru güne ve yalnızca bir kez yazılması.

## Faz 2 — Ürün ve Channel kimlikleri

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 2.1 | Google | Varyantların doğrulanmış Shopify ana ürününde birleştirilmesi | Aynı ürün farklı varyantlarla ayrı görünebilir. | Açık | — |
| 2.2 | Klaviyo | Doğrulanmış Shopify ana ürün bilgisinin Conversions'a taşınması | Dataset'teki doğrulanmış kimlik kullanılmıyor. | Açık | — |
| 2.3 | Google + Klaviyo | Product ve Channel isimlerinin taşınması | Raporda isim yerine ID görünüyor. | Açık | — |
| 2.4 | Google | Search Channel altında bilinen ürünlerin gösterilmesi | Satılan ürün bilindiği halde Unknown görünüyor. | Açık | — |
| 2.5 | Google + Klaviyo | Aynı isimli farklı ürün ve kampanyaların kontrolü | Shopify gruplamasında yanlış birleşme riski var. | Açık | — |

Fazın hedefi: Kullanıcının hangi ürünün hangi kampanya ve Channel altında satıldığını doğru görebilmesi.

## Faz 3 — Purchase ve Quantity Ordered

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 3.1 | Google | Shopping ve PMax Purchase eşlemesinin kontrolü | Performans eşleşmesi sırasında Purchase kaybolabilir. | Açık | — |
| 3.2 | Google | Channel Purchase'ın tek ürün üzerinde taşınmasının düzeltilmesi | Kanalın bütün satın almaları tek ürüne aitmiş gibi görünebilir. | Açık | — |
| 3.3 | Klaviyo | Çok ürünlü siparişlerde Product Purchase kontrolü | Ürün bazındaki satın alma sayısı ile sipariş sayısı ayrışabilir. | Açık | — |
| 3.4 | Klaviyo | Channel Purchase için oluşturulan Unknown satırlarının değerlendirilmesi | Gereksiz ürün satırları oluşuyor. | Açık | — |
| 3.5 | Google + Klaviyo | Quantity Ordered ve Purchase ara toplamlarının doğrulanması | Ürün adedi ile satın alma sayısının karışmasını önlemek gerekiyor. | Açık | — |

Fazın hedefi: Product ve Channel seviyelerinde her metriğin kendi anlamını koruması.

## Faz 4 — Maliyet dağıtımı ve formüller

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 4.1 | Klaviyo | Email Estimated Spend dağıtımının yeniden doğrulanması | Atıf düzeltmelerinin maliyet dağıtımına etkisi kontrol edilmeli. | Açık | — |
| 4.2 | Klaviyo | SMS ve WhatsApp maliyet dağıtımının doğrulanması | Ürün paylarının Channel toplamıyla tutması gerekiyor. | Açık | — |
| 4.3 | Google + Klaviyo | Gerçek sıfır ile eksik veri ayrımı | Satışsız ürünün maliyeti doğru hesaplanmalı. | Açık | — |
| 4.4 | Google + Klaviyo | Product Sales After Spend düzeltmesi | Klaviyo provasında 14 USD fark oluştu. | Açık | — |
| 4.5 | Google + Klaviyo | Channel Sales After Spend düzeltmesi | Ürün satırlarından gelen toplam kanal sonucunu bozabiliyor. | Açık | — |
| 4.6 | Google + Klaviyo | CPC ve ROAS kapsam kontrolü | Eksik verilerle yanıltıcı oranlar oluşabilir. | Açık | — |
| 4.7 | Google + Klaviyo | Kuruş yuvarlama ve dip toplam kontrolü | Satır toplamları ile genel toplam farklılaşabilir. | Açık | — |

Fazın hedefi: Harcama ve satışların bütün hesaplamalarda matematiksel olarak tutarlı olması.

## Faz 5 — Birleşik kontrol ve teslim hazırlığı

| Sıra | Yapılacak iş | Durum | Test sonucu |
| --- | --- | --- | --- |
| 5.1 | Google ve Klaviyo bütün normal kampanya senaryolarının ham kayıttan yerel gönderime kadar çalıştırılması | Açık | — |
| 5.2 | Product ve Channel bütün sütunlarının karşılaştırılması | Açık | — |
| 5.3 | Yapılan değişikliklerin Intent ve Contribution üzerindeki etkilerinin kontrolü | Açık | — |
| 5.4 | İki bağımsız denetçinin son incelemesi | Açık | — |
| 5.5 | #507 ile geçmiş bulguların karşılaştırılması | Açık | — |
| 5.6 | Eksikliklerin giderilmesi, CI ve F01 kapsamında son doğrulama | Açık | — |

## Şimdilik ayrı tuttuğumuz işler

| Konu | Durum |
| --- | --- |
| Meta | Mevcut bekleme kararı |
| Raporlama dövizi | Ortak rapor kararları |
| Shopify yeni olay tanımlamaları | Rapor geliştirmelerinden sonra |
| Ortak veritabanına uygulama | Planlanan sonraki aşama |
| Development gönderimi ve Shopify ekran kabulü | Birleşik rapor kontrolünden sonra |
| Comparison | En son |

**Kod ve test kaydı.** [Klaviyo değişikliği 0a683bea](https://github.com/fyilanli-oss/ads-table-embedded/commit/0a683bea6b44279a0cca933b02b3a4f6bdbd4199) ve [normal akış testleri](https://github.com/fyilanli-oss/ads-table-embedded/blob/0a683bea6b44279a0cca933b02b3a4f6bdbd4199/tests/eo-07a-klaviyo-daily-refresh.test.js). 11 yerel test geçti. İzole PostgreSQL’de okuma işlevi sınırlı şemada ayrıca çalıştırıldı. Son denetimin eksik tutar bulgusu üzerine koruma eklendi. Son kod sürümünde çift denetim kapanışı, tam veritabanı akışı, CI, merge ve Development doğrulaması açık. Kod ayrı dalda. Önceki migration [#523](https://github.com/fyilanli-oss/ads-table-embedded/pull/523) ile sıralı.

Yapılmadı → Geliştirme tamamlandı → Yerel test geçti → Çift denetim geçti → CI geçti → Merge edildi → Development doğrulandı.
