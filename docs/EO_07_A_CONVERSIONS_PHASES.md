# Conversion geliştirme planı

## Faz 1 — Satışların doğruluğu

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 1.1 | Klaviyo | Açılış atıflı mükerrer satışın düzeltilmesi | 205 TL satış 280 TL görünüyor. | Yerel test geçti | 3 birim ve 75 TRY tek sipariş. Product ve Channel ayrı ayrı 9 birim ve 205 TRY. Önceki sonuç 280 TRY idi. |
| 1.2 | Klaviyo | Organik siparişlerin ayrıştırılması | Klaviyo'nun katkısı olmayan satışlar rapora giriyor. | Yerel test geçti | 25 USD organik sipariş Dataset’te korundu, iki raporun satışına eklenmedi. USD provasında 9 birim, 6 Purchase ve 205 USD satış. |
| 1.3 | Klaviyo | Gönderim günü ile satış günü ilişkisinin düzeltilmesi | Farklı günlerde aynı satışın iki defa sayılma riski var. | Yerel yeniden hesaplama geçti. Otomatik güncelleme açık | Campaign ve Flow ayrı ayrı sınandı. Pazartesi gönderilen mesajın perşembe satışları Conversions’da pazartesiye 2 birim ve 50 USD olarak yazıldı. Perşembe tekrar sayılmadı. Intent satın alma günü perşembe kaldı. Yayımlanmış günün otomatik düzeltilmesi [EO-07-A ortak işinde](https://github.com/fyilanli-oss/ads-table-embedded/blob/fbb983140ad4ce066936ac119518903d6e9a4683/docs/EO_06_V1_REPORT_READ_CONTRACT.md#geçmiş-gün-kayıtlarının-güncellenmesi) izleniyor. |
| 1.4 | Klaviyo | Campaign ve Flow mesaj varyasyonlarının doğrulanması | Click ve maliyet dağıtımı kaybolabilir. | Click ve maliyet dağıtımı yerel testten geçti | [Düzeltme](https://github.com/fyilanli-oss/ads-table-embedded/commit/9f0e362e201c160369bd806b309fe35c90726f0c) · Campaign ve Flow için e-posta A/B, SMS A/B ve tek WhatsApp mesajı. Her seviyede 12 → 14 Click, 142 USD Spend, 9 adet, 6 Purchase ve 205 USD Sales. E-posta 60 ve 40 USD doğru ürünlere döndü. Her SMS mesajı 12 USD’yi 8 ve 4 USD olarak dağıttı. Formül farkı 4.4 ve 4.5’te açık. |

Fazın hedefi: Her satışın doğru kampanyaya, doğru Channel'a, doğru güne ve yalnızca bir kez yazılması.

## Faz 2 — Ürün ve Channel kimlikleri

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 2.1 | Google | Varyantların doğrulanmış Shopify ana ürününde birleştirilmesi | Aynı ürün farklı varyantlarla ayrı görünebilir. | Yerel test ve çift denetim geçti | [#523](https://github.com/fyilanli-oss/ads-table-embedded/commit/6610eb889380fb456e1314d644bfb624019aa93b) · İki varyant tek ana ürün. Shopping ve PMax ayrı ayrı 15 Click, 30 USD Spend, 2 USD CPC, 5 Quantity Ordered, 3 Purchase, 120 USD Sales, 90 USD Sales After Spend ve 4 ROAS. Search ürününde 5 adet ve 120 USD. Search Channel altındaki Unknown 2.4’te açık. Katalogsuz Search yalnız Channel. 3 normal test geçti. Ham kayıt eşlemesi ayrı sınandı. İzole PostgreSQL’de sınırlı şemaya girilen sentetik Dataset’ten yerel HTTP alıcısına 3 Product ve 4 Channel olayı ulaştı. Kısmi veri ve bölünmüş atıf test edilmedi. CI, ortak DB, gerçek gönderim ve ekran kabulü yapılmadı. |
| 2.2 | Klaviyo | Doğrulanmış Shopify ana ürün bilgisinin Conversions'a taşınması | Dataset'teki doğrulanmış kimlik kullanılmıyor. | Yerel test ve çift denetim geçti | [Kod](https://github.com/fyilanli-oss/ads-table-embedded/commit/7b09eed25e0c20940e5d9cd8f9baefbbdb62d945) · Campaign ve Flow için e-posta, SMS ve WhatsApp. 6 normal test ve iki bağımsız denetim geçti. Dataset okuması simüle edildi. 6 satış satırında ana ürün hem Product hem Channel altında doğrulandı. USD yerel gönderiminde her düzeyde 14 Click, 142 USD Spend, 9 adet, 6 Purchase ve 205 USD Sales. Ürün etiketleri hâlâ sayısal (2.3). Eksik veya çelişkili kanıt test edilmedi. 4.4 ve 4.5 açık. CI, merge ve Development kabulü yapılmadı. |
| 2.3 | Google + Klaviyo | Product ve Channel isimlerinin taşınması | Raporda isim yerine ID görünüyor. | Yerel test ve çift denetim geçti | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/f81c72a70e1700647b4da619417f0d15a1f17634) · [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/8ce3da21a35690c83bbf1e1f658ab00c78b4a00d) · 4 Google ve 6 Klaviyo normal test. İki düzeyde doğrulanmış ürün ve Channel adları. Başlıksız eski kayıtta başka doğrulanmış ad yoksa ID korunur. Google okuması ve 7 yerel olay, Klaviyo SQL okumasında 6 mesaj ve ayrıca simüle Dataset üzerinden yerel gönderim. Ortak SQL sayaç hatası düzeltildi. 3 izole INSERT yalnız ilgili koşulu sınadı. CI, merge, ortak DB ve Shopify ekranı doğrulanmadı. |
| 2.4 | Google | Search Channel altında bilinen ürünlerin gösterilmesi | Satılan ürün bilindiği halde Unknown görünüyor. | Yerel test ve çift denetim geçti | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/cbd0d0d3d58666bfd99c653c1516663150c42aa0) · Jewelry Search altında Unknown yerine Lotus Bracelet, iki düzeyde 5 adet ve 120 USD. Ürün bilgisi olmayan Brand Search yalnız Channel, Unknown. Çok ürünlü iki Search türünde ürünler 30 ve 90 USD, Channel only satırı kanal ölçülerini tek kez taşır. İki yuvarlama örneğinde toplamlar 201 sent. 6 yerel test, iki bağımsız kod denetimi. İzole SQL okumasından yerel alıcıya 3 Product ve 4 Channel olayı. Kısmi ve çelişkili veriler sınanmadı. 3.2 ve 3.5 açık. CI sonucu, merge, ortak DB, gerçek gönderim ve Shopify ekran kabulü bu doğrulamaya dahil değil. |
| 2.5 | Google + Klaviyo | Aynı isimli farklı ürün ve kampanyaların kontrolü | Shopify gruplamasında yanlış birleşme riski var. | Açık · Yeni olay tanımlarından önce yeniden ele alınacak | 18.12.2026 · [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/cbd0d0d3d58666bfd99c653c1516663150c42aa0) Shopping, PMax ve iki Search türü, [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/8ce3da21a35690c83bbf1e1f658ab00c78b4a00d) Campaign ve Flow e-posta, SMS, WhatsApp. Sentetik aynı adlar, farklı kimlikler. Yerel satır anahtarı sayısı → dört görünür boyutla grup sayısı Google Product 6→1, Channel 8→2, Klaviyo her düzeyde 16→6 (yardımcı satırlar dahil). E-posta 75 ve 50 USD aynı grupta. Google Dataset girdisinden, Klaviyo yerel günlük akışından sınandı. Development ekranında 1–17 Aralık Product Conversions verisinde Product yalnız SHOW’dan çıkarılıp GROUP BY içinde tutulduğunda sütun görünür kaldı, iki sorgu da 30 veri satırı döndürdü. Product ID, Campaign ID ve Channel ID görünür olabilir. Açık kabul kontrolü (5.2) · Product ve Channel raporlarında kullanıcı her bir ID sütununu arayüzden ayrı ayrı gizlediğinde veya kaldırdığında GROUP BY değişiyor mu? Aynı adlı farklı kimlikler, ayrıntı satırları, ara toplamlar ve genel toplam önce, sonra ve kaydedip yeniden açınca karşılaştırılacak. Gizleme seçeneği yoksa ayrıca belirtilecek. Yeni olay tanımlarından önce olay başına 15 alan sınırıyla birlikte çözülecek. Gerçek ID alanlarıyla bu kontrol ve günler arası ad değişimi henüz sınanmadı. Şema veya etiket değiştirilmedi. |

Fazın hedefi: Kullanıcının hangi ürünün hangi kampanya ve Channel altında satıldığını doğru görebilmesi.

## Faz 3 — Purchase ve Quantity Ordered

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 3.1 | Google | Shopping ve PMax Purchase eşlemesinin kontrolü | Performans eşleşmesi sırasında Purchase kaybolabilir. | Normal akış yerel test ve çift denetim geçti | [#523 testleri](https://github.com/fyilanli-oss/ads-table-embedded/commit/f79667e300348568c5a274fd6243f50ca5fd5136) · 8 test. Şifreli sentetik Shopping ve PMax ham kayıtlarından ürün performansında 1 Purchase, satışta 2 adet. İki Search kontrolü. Ayrı Dataset örneğinde iki ana ürün 1 ve 2 Purchase, Channel 3 Purchase ve 5 adet. Ayrı izole SQL okuması ve yerel HTTP alıcısında 3 Product ve 4 Channel olayı. Tek kesintisiz hat testi 5.1’de. 3.2 yerelde düzeltildi. 4.3 açık. CI, merge ve Development kapsam dışı. |
| 3.2 | Google | Channel Purchase'ın tek ürün üzerinde taşınmasının düzeltilmesi | Kanalın bütün satın almaları tek ürüne aitmiş gibi görünebilir. | Normal akış yerel test ve çift denetim geçti | [#523](https://github.com/fyilanli-oss/ads-table-embedded/commit/f67d9effe77648893f03fa840a95219c96d3eac6) · Shopping ve PMax için Channel altında önce Lotus 3, Silver boş. Artık iki düzeyde Lotus Bracelet 1 Purchase ve 2 adet, Silver Earring 2 Purchase ve 3 adet. Her kanalda 3 Purchase, 5 adet, 15 Click, 30 USD Spend, 2 USD CPC, 120 USD Sales, 90 USD Sales After Spend ve 4 ROAS. Channel Intent 8/6/3 bir kez. 8 test ve korumalar geçti. Sentetik Dataset’ten yerel alıcıya 5 Product ve 6 Channel olayı. Ayrı izole SQL okumasında 3 Product ve 4 Channel. 4.3 ve 5.1 açık. CI, merge ve Development kabulü yapılmadı. |
| 3.3 | Klaviyo | Çok ürünlü siparişlerde Product Purchase kontrolü | Ürün bazındaki satın alma sayısı ile sipariş sayısı ayrışabilir. | Normal akış yerel test ve çift denetim geçti | [Klaviyo testleri](https://github.com/fyilanli-oss/ads-table-embedded/commit/baf3da7971f46ac5b9195bd1add75cb80e4cb856) · Campaign ve Flow için e-posta, SMS ve WhatsApp. Her siparişte iki farklı ürün. Product 12 ürün–sipariş eşleşmesi, Channel 6 sipariş. İki düzeyde 13 adet, 16 Click, 142 USD Spend, 205 USD Sales ve 63 USD Sales After Spend. Eski test mevcut Shopify ana ürün doğrulamasına bağlandı. Tekrarlanan Silver satırları 3 adet ve 1 Purchase. 8 yerel test ve korumalar geçti. Sentetik kaynak, taklit veritabanı ve yerel gönderim. 3.4 ve 3.5 açık. CI sonucu, merge ve Development kabulü bu kayda dahil değil. |
| 3.4 | Klaviyo | Channel Purchase için oluşturulan Unknown satırlarının değerlendirilmesi | Gereksiz ürün satırları oluşuyor. | Karar değişti · Yerel test ve çift denetim geçti | [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/158152847cbe581371f770c828da5a3bd7f3bad0) · 18.12.2026 Fırat onayıyla iki Conversions raporundan Purchase kaldırıldı. Önceki 3.3 ve 3.4 Purchase gösterim beklentileri tarihsel. Campaign ve Flow e-posta, SMS, WhatsApp için 6 çok ürünlü veya 12 ayrı siparişte Product ve Channel başına 12 satır, 13 adet, 16 Click, 142 USD Spend, 205 USD Sales ve 63 USD Sales After Spend. Yalnız Purchase için üretilen Unknown kalmadı. 7 yerel test. Sentetik kaynak ve yerel alıcı. |
| 3.5 | Google + Klaviyo | Quantity Ordered ve Purchase ara toplamlarının doğrulanması | Ürün adedi ile satın alma sayısının karışmasını önlemek gerekiyor. | Karar değişti · Yerel test ve çift denetim geçti | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/2fef69233fa9c132f5d8a46402b9a1efc56184b8) · 8 yerel test. Shopping ve PMax örneklerinde Channel başına 2 + 3 = 5 adet. Search ürün bilgisi varsa 5, yoksa boş. Google ham kayıt ve gönderim aşamaları ayrı sınandı. Klaviyo 3.4. İki düzeyde Click, Spend, CPC, Quantity Ordered, Sales, Sales After Spend ve ROAS. Ham kayıt, Dataset, Intent ve eski kayıt doğrulaması korundu. 3.1–3.3 eski Purchase sütunu kuralları geçersiz. Shopify olay tanımları değişmedi. İki dal ayrı. 5.1–5.6, ortak veritabanı, Meta doğrulaması, Shopify ekranı ve gerçek kabul açık. |

Fazın hedefi: Product ve Channel seviyelerinde her metriğin kendi anlamını koruması.

## Faz 4 — Maliyet dağıtımı ve formüller

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 4.1 | Klaviyo | Email Estimated Spend dağıtımının yeniden doğrulanması | Atıf düzeltmelerinin maliyet dağıtımına etkisi kontrol edilmeli. | Açık | — |
| 4.2 | Klaviyo | SMS ve WhatsApp maliyet dağıtımının doğrulanması | Ürün paylarının Channel toplamıyla tutması gerekiyor. | Açık | — |
| 4.3 | Google + Klaviyo | Gerçek sıfır ile eksik veri ayrımı | Satışsız ürünün maliyeti doğru hesaplanmalı. | Açık | 3.1 kod denetimi · Aynı ana üründe bir varyantın Purchase değeri eksikse Product boş kalabilir, Channel yalnız mevcut değerleri toplayabilir. Bu durum için test çalıştırılmadı. |
| 4.4 | Google + Klaviyo | Product Sales After Spend düzeltmesi | Klaviyo provasında 14 USD fark oluştu. | Açık | Klaviyo 1.4 provasında yerel gönderimdeki dolu Sales After Spend alanları toplamı −48 USD’den 77 USD’ye geldi. Beklenen 205 − 142 = 63 USD. Satışsız dört üründe toplam 14 USD gider eksik. Formül kontrolü durduruldu. |
| 4.5 | Google + Klaviyo | Channel Sales After Spend düzeltmesi | Ürün satırlarından gelen toplam kanal sonucunu bozabiliyor. | Açık | Klaviyo 1.4 provasında yerel gönderimdeki dolu Sales After Spend alanları toplamı −48 USD’den 77 USD’ye geldi. Beklenen 205 − 142 = 63 USD. Satışsız dört üründe toplam 14 USD gider eksik. Formül kontrolü durduruldu. |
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
| 5.6 | Eksikliklerin giderilmesi, CI ve F01 kapsamında son doğrulama | Açık | 2.3 sonrası dalları birleştirirken iki sağlayıcının Dataset alan izinlerini, koruma kayıtlarını ve migration sırasını birlikte kontrol et. Tam yazım tetikleyicisi ve iki sağlayıcının ortak akışı ayrıca sınanacak. |

## Şimdilik ayrı tuttuğumuz işler

| Konu | Durum |
| --- | --- |
| Meta | Mevcut bekleme kararı |
| Raporlama dövizi | Ortak rapor kararları |
| Shopify yeni olay tanımlamaları | Rapor geliştirmelerinden sonra |
| Ortak veritabanına uygulama | Planlanan sonraki aşama |
| Development gönderimi ve Shopify ekran kabulü | Birleşik rapor kontrolünden sonra |
| Comparison | En son |

**1.4 doğrulama sınırı.** 13 normal yerel test geçti. Birleşik e-posta ve SMS A/B provasının varsayılan 100 satırlık test planı ürün kaydında durdu. Aynı girdilerle yalnızca bu test için 200 satır kullanıldı. Günlük çalışma sınırları değişmedi. İki bağımsız denetçi ön incelemede aynı mesajın tıklama kaybını belirledi. İlk test sonrası iki inceleme, mobil varyasyon kapsamını eksik buldu. SMS A/B testi eklendi. Son iki bağımsız incelemede aynı dosya kümesinde (df8a2691) 1.4 için engel bulunmadı. WhatsApp tek mesajla sınandı. Simüle Dataset ve yerel gönderim kullanıldı. Gerçek Shopify gönderimi, ekran kabulü, CI, F01 ve merge yapılmadı.

**1.1–1.3 kod ve test kaydı.** [Klaviyo değişikliği 0a683bea](https://github.com/fyilanli-oss/ads-table-embedded/commit/0a683bea6b44279a0cca933b02b3a4f6bdbd4199) ve [normal akış testleri](https://github.com/fyilanli-oss/ads-table-embedded/blob/0a683bea6b44279a0cca933b02b3a4f6bdbd4199/tests/eo-07a-klaviyo-daily-refresh.test.js). 11 yerel test geçti. İzole PostgreSQL’de okuma işlevi sınırlı şemada ayrıca çalıştırıldı. Son denetimin eksik tutar bulgusu üzerine koruma eklendi. Son kod sürümünde çift denetim kapanışı, tam veritabanı akışı, CI, merge ve Development doğrulaması açık. Kod ayrı dalda. Önceki migration [#523](https://github.com/fyilanli-oss/ads-table-embedded/pull/523) ile sıralı.

Yapılmadı → Geliştirme tamamlandı → Yerel test geçti → Çift denetim geçti → CI geçti → Merge edildi → Development doğrulandı.
